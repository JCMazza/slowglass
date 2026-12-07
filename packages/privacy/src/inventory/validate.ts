/**
 * Inventory validation (SPEC-029 SG-PRIV-001, 002, 005). Schema first, then cross-references: every
 * recipient, consent purpose and store location must be declared, and nothing may be used for tracking.
 * @complexity time O(i·(s + r + k)) for i items with s stores, r recipients, k consent keys; space O(i + r)
 */
import { PURPOSES } from '@slowglass/contracts';
import { err, ok, parseAt, type Boundary, type Result, type ValidationError } from '@slowglass/core';
import { Inventory, type InventoryItem } from './schema';
import { OFF_DEVICE_KEPT, type StoreLocation } from './store-types';

/** The inventory is a reviewed, committed content file; `content-bundle` is the closest boundary until
 * an `inventory` boundary lands (proposed to O). */
export const INVENTORY_BOUNDARY: Boundary = 'content-bundle';

interface Ctx {
  readonly recipients: ReadonlyMap<string, 'v1' | 'planned'>;
  readonly planned: ReadonlySet<string>;
}
const CORE_PURPOSES: ReadonlySet<string> = new Set(PURPOSES);
const LEAVES_DEVICE: ReadonlySet<StoreLocation> = new Set(['relay-transit', 'relay-state', 'recipient']);

function duplicates(ids: readonly string[]): string[] {
  const seen = new Set<string>();
  return ids.filter((id) => (seen.has(id) ? true : (seen.add(id), false)));
}

function recipientProblems(item: InventoryItem, ctx: Ctx): string[] {
  const named = new Set(item.recipients);
  const unknown = item.recipients
    .filter((r) => !ctx.recipients.has(r))
    .map((r) => `recipients: undeclared recipient ${r}`);
  const notYet =
    item.status === 'v1'
      ? item.recipients
          .filter((r) => ctx.recipients.get(r) === 'planned')
          .map((r) => `recipients: ${r} is planned`)
      : [];
  const stores = item.stores.flatMap((s, i) => {
    if (s.where !== 'recipient')
      return s.recipient === undefined ? [] : [`stores.${String(i)}: recipient only on a recipient store`];
    if (s.recipient === undefined) return [`stores.${String(i)}: recipient store names no recipient`];
    return named.has(s.recipient) ? [] : [`stores.${String(i)}: ${s.recipient} missing from recipients`];
  });
  return [...unknown, ...notYet, ...stores];
}

function consentProblems(item: InventoryItem, ctx: Ctx): string[] {
  const keys = item.consent.keys.flatMap((key) => {
    const at = key.lastIndexOf(':');
    const purpose = key.slice(0, at);
    const recipient = key.slice(at + 1);
    const purposeOk = CORE_PURPOSES.has(purpose) || (item.status === 'planned' && ctx.planned.has(purpose));
    return [
      ...(purposeOk ? [] : [`consent: undeclared purpose ${purpose}`]),
      ...(recipient === '-' || ctx.recipients.has(recipient)
        ? []
        : [`consent: undeclared recipient ${recipient}`]),
    ];
  });
  const missing =
    item.consent.basis === 'consent' && item.consent.keys.length === 0
      ? ['consent: basis consent with no key']
      : [];
  return [...keys, ...missing];
}

/** A v1 item kept off the device must be declared to both stores, or carry a note saying why not. */
function undeclaredKept(item: InventoryItem): boolean {
  const kept = item.stores.some((s) => OFF_DEVICE_KEPT.has(s.where));
  const both = item.apple !== null && item.play !== null;
  return item.status === 'v1' && kept && !both && item.note === undefined;
}

function declarationProblems(item: InventoryItem): string[] {
  const leaves = item.stores.some((s) => LEAVES_DEVICE.has(s.where));
  const declared = item.apple !== null || item.play !== null;
  return [
    ...(item.apple?.tracking === true ? ['apple: tracking is never allowed'] : []),
    ...(declared && !leaves ? ['declared to a store but never leaves the device'] : []),
    ...(undeclaredKept(item)
      ? ['kept off the device but not declared to both stores; add a note saying why']
      : []),
  ];
}

/** Every problem, as `items[<id>].<path>: <reason>` (no user data: the inventory is a reviewed file). */
export function inventoryProblems(inv: Inventory): string[] {
  const ctx: Ctx = {
    recipients: new Map(inv.recipients.map((r) => [r.id, r.status])),
    planned: new Set(inv.plannedPurposes),
  };
  const dupes = [
    ...duplicates(inv.items.map((i) => i.id)).map((id) => `items[${id}]: duplicate id`),
    ...duplicates(inv.recipients.map((r) => r.id)).map((id) => `recipients[${id}]: duplicate id`),
    ...inv.recipients
      .filter((r) => r.role !== 'self' && r.policyUrl === undefined)
      .map((r) => `recipients[${r.id}]: policyUrl is required`),
    ...inv.plannedPurposes
      .filter((p) => CORE_PURPOSES.has(p))
      .map((p) => `plannedPurposes: ${p} is not planned`),
  ];
  const perItem = inv.items.flatMap((item) =>
    [...recipientProblems(item, ctx), ...consentProblems(item, ctx), ...declarationProblems(item)].map(
      (p) => `items[${item.id}].${p}`,
    ),
  );
  return [...dupes, ...perItem];
}

/** Parse and cross-check a parsed `inventory.yaml`. */
export function validateInventory(input: unknown): Result<Inventory, ValidationError> {
  const parsed = parseAt(Inventory, input, INVENTORY_BOUNDARY);
  if (!parsed.ok) return parsed;
  const problems = inventoryProblems(parsed.value);
  return problems.length === 0
    ? ok(parsed.value)
    : err({ kind: 'validation', code: 'SchemaMismatch', boundary: INVENTORY_BOUNDARY, paths: problems });
}
