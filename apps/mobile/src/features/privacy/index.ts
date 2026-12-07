/**
 * Public API of the `privacy` feature (owner W4). Other code imports only this file. For now it holds the
 * interim device-side read of the cloud consent gate (SPEC-030 SG-CHAT-007); the privacy centre comes later.
 */
export { cloudConsentGranted, type CloudNotice } from './data/cloud-consent';
