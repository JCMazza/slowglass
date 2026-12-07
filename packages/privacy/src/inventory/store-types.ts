/**
 * Closed lists of store data types and purposes (SPEC-029 SG-PRIV-002). Apple keys are the
 * `NSPrivacyCollectedDataType…` suffixes; Play names are "Category / Type" as on the Data safety form.
 */
export const APPLE_DATA_TYPES = [
  'Name',
  'EmailAddress',
  'PhoneNumber',
  'PhysicalAddress',
  'OtherUserContactInfo',
  'Health',
  'Fitness',
  'PaymentInfo',
  'CreditInfo',
  'OtherFinancialInfo',
  'PreciseLocation',
  'CoarseLocation',
  'SensitiveInfo',
  'Contacts',
  'EmailsOrTextMessages',
  'PhotosorVideos',
  'AudioData',
  'GameplayContent',
  'CustomerSupport',
  'OtherUserContent',
  'BrowsingHistory',
  'SearchHistory',
  'UserID',
  'DeviceID',
  'PurchaseHistory',
  'ProductInteraction',
  'AdvertisingData',
  'OtherUsageData',
  'CrashData',
  'PerformanceData',
  'OtherDiagnosticData',
  'EnvironmentScanning',
  'Hands',
  'Head',
  'OtherDataTypes',
] as const;
export type AppleDataType = (typeof APPLE_DATA_TYPES)[number];

export const APPLE_PURPOSES = [
  'ThirdPartyAdvertising',
  'DeveloperAdvertising',
  'Analytics',
  'ProductPersonalization',
  'AppFunctionality',
  'Other',
] as const;
export type ApplePurpose = (typeof APPLE_PURPOSES)[number];

export const PLAY_DATA_TYPES = [
  'Location / Approximate location',
  'Location / Precise location',
  'Personal info / Name',
  'Personal info / Email address',
  'Personal info / User IDs',
  'Personal info / Address',
  'Personal info / Phone number',
  'Personal info / Race and ethnicity',
  'Personal info / Political or religious beliefs',
  'Personal info / Sexual orientation',
  'Personal info / Other info',
  'Financial info / User payment info',
  'Financial info / Purchase history',
  'Financial info / Credit score',
  'Financial info / Other financial info',
  'Health and fitness / Health info',
  'Health and fitness / Fitness info',
  'Messages / Emails',
  'Messages / SMS or MMS',
  'Messages / Other in-app messages',
  'Photos and videos / Photos',
  'Photos and videos / Videos',
  'Audio files / Voice or sound recordings',
  'Audio files / Music files',
  'Audio files / Other audio files',
  'Files and docs / Files and docs',
  'Calendar / Calendar events',
  'Contacts / Contacts',
  'App activity / App interactions',
  'App activity / In-app search history',
  'App activity / Installed apps',
  'App activity / Other user-generated content',
  'App activity / Other actions',
  'Web browsing / Web browsing history',
  'App info and performance / Crash logs',
  'App info and performance / Diagnostics',
  'App info and performance / Other app performance data',
  'Device or other IDs / Device or other IDs',
] as const;
export type PlayDataType = (typeof PLAY_DATA_TYPES)[number];

export const PLAY_PURPOSES = [
  'App functionality',
  'Analytics',
  'Developer communications',
  'Advertising or marketing',
  'Fraud prevention, security, and compliance',
  'Personalization',
  'Account management',
] as const;
export type PlayPurpose = (typeof PLAY_PURPOSES)[number];

/** Where a copy of the data lives. `relay-transit` passes through and is not kept. */
export const STORE_LOCATIONS = [
  'device',
  'device-secure',
  'os-backup',
  'relay-transit',
  'relay-state',
  'recipient',
] as const;
export type StoreLocation = (typeof STORE_LOCATIONS)[number];
/** Locations where data is kept off the device (what the stores call "collected"). */
export const OFF_DEVICE_KEPT: ReadonlySet<StoreLocation> = new Set(['relay-state', 'recipient']);
