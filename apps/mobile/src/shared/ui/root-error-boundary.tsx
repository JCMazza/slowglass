/**
 * Root boundary (STANDARDS §7.1): wraps everything except the crisis line. It sits above DepsProvider,
 * so it reports nothing itself; "Share diagnostics" arrives with the ring-buffer export (W6).
 */
import type { ReactNode } from 'react';
import { ErrorBoundary } from 'react-error-boundary';
import { FoggedGlass } from './fogged-glass';

export function RootErrorBoundary({ children }: { readonly children: ReactNode }) {
  return (
    <ErrorBoundary
      fallbackRender={({ resetErrorBoundary }) => (
        <FoggedGlass onRetry={resetErrorBoundary} testID="root-error" />
      )}
    >
      {children}
    </ErrorBoundary>
  );
}
