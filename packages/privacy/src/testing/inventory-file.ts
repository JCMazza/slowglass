/** Test helper: reads and parses the committed `privacy/inventory.yaml`. Node-only; never shipped. */
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { parse } from 'yaml';

export const INVENTORY_PATH = fileURLToPath(new URL('../../../../privacy/inventory.yaml', import.meta.url));
export const STORE_ANSWERS_PATH = fileURLToPath(
  new URL('../../../../privacy/generated/store-answers.md', import.meta.url),
);

export function readInventoryFile(): unknown {
  return parse(readFileSync(INVENTORY_PATH, 'utf8'), { uniqueKeys: true });
}
