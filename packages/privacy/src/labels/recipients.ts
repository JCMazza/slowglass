/**
 * Policy recipient table (privacy spec SG-LBL-001; SPEC-029 SG-PRIV-012): who receives what, why, for how
 * long and where. Only `v1` items and recipients appear; rows keep the inventory's recipient order.
 * @complexity time O(r·i) for r recipients and i items; space O(r + i)
 */
import type { Inventory, InventoryRecipient } from '../inventory/schema';

export interface RecipientRow {
  readonly id: string;
  readonly legalName: string;
  readonly role: InventoryRecipient['role'];
  readonly receives: readonly string[];
  readonly purpose: string;
  readonly retention: string;
  readonly location: InventoryRecipient['location'];
  readonly policyUrl: string | undefined;
}

export function recipientRows(inv: Inventory): RecipientRow[] {
  const items = inv.items.filter((i) => i.status === 'v1');
  return inv.recipients
    .filter((r) => r.status === 'v1')
    .map((r) => ({
      id: r.id,
      legalName: r.legalName,
      role: r.role,
      receives: items.filter((i) => i.recipients.includes(r.id)).map((i) => i.name),
      purpose: r.purpose,
      retention: r.retention,
      location: r.location,
      policyUrl: r.policyUrl,
    }))
    .filter((r) => r.receives.length > 0);
}
