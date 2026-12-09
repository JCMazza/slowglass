/** Public API of the `notebook` feature (owner W4; SPEC-030 Notebook read, SPEC-035 Notebook edit). Other code imports only this file. */
export { NotebookScreen } from './ui/notebook-screen';
/** For the composition root (K_t from the KeyVault) and the future Learn path (write gate step 7). */
export { createTombstoneHasher, canonical, type Spo, type TombstoneHasher } from './model/tombstone-key';
export { isTombstoned } from './data/notebook-actions';
