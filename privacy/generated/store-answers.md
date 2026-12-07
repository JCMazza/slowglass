# Store answers (generated)

<!-- Generated from privacy/inventory.yaml by @slowglass/privacy. Do not edit by hand:
     change the inventory, then run `pnpm --filter @slowglass/privacy test -u` and review the diff. -->

DRAFT pending counsel review (privacy spec §15). Only items with status `v1` are counted; planned
items (Life Chapters, the taste log) appear here when they ship.

## Apple App Privacy label

Data used to track you: none. Every type below is collected for the listed purposes only.

| Data type | Linked to the user | Tracking | Purposes | Inventory items |
| --- | --- | --- | --- | --- |
| DeviceID | Yes | No | AppFunctionality | install.token, update.client-id |
| Health | Yes | No | AppFunctionality | health.notes |
| OtherUserContent | Yes | No | AppFunctionality | chat.messages, chat.websearch, notebook.notes, reports |
| PurchaseHistory | Yes | No | AppFunctionality | purchases |
| UserID | Yes | No | AppFunctionality | household.id |

### NSPrivacyCollectedDataTypes (for `expo.ios.privacyManifests`)

```json
{
  "NSPrivacyTracking": false,
  "NSPrivacyTrackingDomains": [],
  "NSPrivacyCollectedDataTypes": [
    {
      "NSPrivacyCollectedDataType": "NSPrivacyCollectedDataTypeDeviceID",
      "NSPrivacyCollectedDataTypeLinked": true,
      "NSPrivacyCollectedDataTypeTracking": false,
      "NSPrivacyCollectedDataTypePurposes": [
        "NSPrivacyCollectedDataTypePurposeAppFunctionality"
      ]
    },
    {
      "NSPrivacyCollectedDataType": "NSPrivacyCollectedDataTypeHealth",
      "NSPrivacyCollectedDataTypeLinked": true,
      "NSPrivacyCollectedDataTypeTracking": false,
      "NSPrivacyCollectedDataTypePurposes": [
        "NSPrivacyCollectedDataTypePurposeAppFunctionality"
      ]
    },
    {
      "NSPrivacyCollectedDataType": "NSPrivacyCollectedDataTypeOtherUserContent",
      "NSPrivacyCollectedDataTypeLinked": true,
      "NSPrivacyCollectedDataTypeTracking": false,
      "NSPrivacyCollectedDataTypePurposes": [
        "NSPrivacyCollectedDataTypePurposeAppFunctionality"
      ]
    },
    {
      "NSPrivacyCollectedDataType": "NSPrivacyCollectedDataTypePurchaseHistory",
      "NSPrivacyCollectedDataTypeLinked": true,
      "NSPrivacyCollectedDataTypeTracking": false,
      "NSPrivacyCollectedDataTypePurposes": [
        "NSPrivacyCollectedDataTypePurposeAppFunctionality"
      ]
    },
    {
      "NSPrivacyCollectedDataType": "NSPrivacyCollectedDataTypeUserID",
      "NSPrivacyCollectedDataTypeLinked": true,
      "NSPrivacyCollectedDataTypeTracking": false,
      "NSPrivacyCollectedDataTypePurposes": [
        "NSPrivacyCollectedDataTypePurposeAppFunctionality"
      ]
    }
  ]
}
```

## Google Play Data safety

- Collects or shares required user data types: Yes
- Data is encrypted in transit: Yes
- Users can request that data is deleted: Yes
- Independent security review: No

| Category / type | Collected | Shared | Ephemeral | Optional | Purposes | Inventory items |
| --- | --- | --- | --- | --- | --- | --- |
| App activity / Other user-generated content | Yes | No | No | Yes | App functionality | chat.websearch, notebook.notes, reports |
| App info and performance / Crash logs | Yes | No | No | Yes | Analytics | diagnostics.crashes |
| App info and performance / Diagnostics | Yes | No | No | Yes | Analytics | diagnostics.performance |
| Device or other IDs / Device or other IDs | Yes | No | No | No | App functionality; Fraud prevention, security, and compliance | household.id, install.token, update.client-id |
| Financial info / Purchase history | Yes | No | No | Yes | App functionality | purchases |
| Health and fitness / Health info | Yes | No | No | Yes | App functionality | health.notes |
| Messages / Other in-app messages | Yes | No | No | Yes | App functionality | chat.messages |

## Policy recipient table

| Recipient | Role | Receives | Why | Keeps it for | Where |
| --- | --- | --- | --- | --- | --- |
| Anthropic, PBC | processor | Your messages with Hollis; Hollis's notebook; Notes about your health and feelings; Web searches for errands | Writes Hollis's replies when you allow cloud thinking. | 30 days; up to 2 years for messages its safety systems flag. Never used to train models. | US |
| Cloudflare, Inc. | processor | Your messages with Hollis; Hollis's notebook; Notes about your health and feelings; Web searches for errands; Messages you report; Install token; IP address | Runs the relay that carries messages between your phone and the AI provider. | Passes messages through without keeping them. Keeps a random install token for up to 35 days to stop abuse. | US |
| Slowglass LLC | self | Messages you report; Crisis-card count | Reviews messages you report, and counts crisis-card showings with no identifier. | Reports for 90 days; the anonymous crisis count for 3 years. | US |
| 650 Industries, Inc. (Expo) | processor | Update client id; IP address | Delivers app updates. | An update client id, as set out in Expo's policy. | US |
| RevenueCat, Inc. | processor | Household id; Purchase record | Checks your subscription with Apple or Google. | A random household id and your purchase record, while you subscribe and as the law requires after. | US |
| Functional Software, Inc. (Sentry) | processor | Crash reports; Performance diagnostics | Receives crash reports, only if you turn them on. | [30 days], with no message text and no identifier. | US |
| Apple Inc. | platform | Purchase record; Your backup | Handles App Store purchases, and your own iCloud backup if you turn it on. | As set out in Apple's policy. Backups are encrypted with a key only you hold. | US |
| Google LLC | platform | Purchase record; Your backup | Handles Google Play purchases, and your own Android backup if you turn it on. | As set out in Google's policy. Backups are encrypted with a key only you hold. | US |
