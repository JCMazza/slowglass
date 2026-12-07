/**
 * The OS age-signal port (SPEC-014 SG-AGE-001/002; SPEC-030 §6.1). Proposed for core/ports (O); it lives here
 * until then so AppDeps can name it. The adapter (expo-age-range: Declared Age Range on iOS 26+, Play Age
 * Signals on Android) maps every "no usable signal" case to `none`, including iOS below 26, whose synthetic
 * `lowerBound: 18` must never count as adult (SPEC-014 D9). Raw signal fields never leave the adapter.
 */
export type AgeSignalResult =
  | { readonly kind: 'adult' }
  | { readonly kind: 'minor' }
  | {
      readonly kind: 'none';
      readonly reason: 'unsupported' | 'not-shared' | 'verification-required' | 'unavailable';
    };

export interface AgeSignal {
  /** Never rejects; any failure is `none` (the date-of-birth question follows). */
  request(): Promise<AgeSignalResult>;
}

/** Stub adapter until the platform adapter lands: always "no signal", so the neutral DOB question runs. */
export const noAgeSignal: AgeSignal = {
  request: () => Promise.resolve({ kind: 'none', reason: 'unsupported' }),
};
