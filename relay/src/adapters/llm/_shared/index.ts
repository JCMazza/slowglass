/**
 * Shared helpers for relay model adapters (W3; created in M0). Every adapter validates requests the same
 * way (InvalidRequest for non user/assistant roles or an unsigned continuation), maps forced tool choice
 * deterministically when caps lack it (never a 400), and decodes SSE bytes incrementally.
 */
export * from './request';
export * from './sse-lines';
export * from './events';
