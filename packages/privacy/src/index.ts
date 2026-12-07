/**
 * @slowglass/privacy (W6). Privacy inventory v0 and the generators built on it: App Store privacy label,
 * `NSPrivacyCollectedDataTypes`, Play Data safety answers and the policy recipient table (SPEC-029 §3.2).
 * Consent ledger logic and the ConsentToken mint land here in a later slice.
 */
export * from './inventory/schema';
export * from './inventory/store-types';
export { inventoryProblems, validateInventory, INVENTORY_BOUNDARY } from './inventory/validate';
export * from './labels/labels';
export * from './labels/recipients';
export { renderStoreAnswers } from './labels/render';
