/**
 * Public API of the `paywall` feature (owner W5; SPEC-033). Other code imports only this file. This slice is
 * the screen and a local preview only: no billing SDK, no store products, no network.
 */
export { PaywallFlow, type PaywallFlowProps } from './ui/paywall-flow';
