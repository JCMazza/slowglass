/**
 * Per-route-group fallback (STANDARDS §7.2). Every screen re-exports it as `ErrorBoundary`. Reports the
 * error name only (no message: it can hold user text) as a Defect through the Logger port.
 */
import { useEffect } from 'react';
import type { ErrorBoundaryProps } from 'expo-router';
import { Defect } from '@slowglass/core';
import { useDeps } from '../lib/deps';
import { FoggedGlass } from './fogged-glass';

export function RouteErrorBoundary({ error, retry }: ErrorBoundaryProps) {
  const { logger } = useDeps();
  useEffect(() => {
    logger.error(new Defect(`render:${error.name}`));
  }, [error, logger]);
  return <FoggedGlass onRetry={() => void retry()} testID="route-error" />;
}
