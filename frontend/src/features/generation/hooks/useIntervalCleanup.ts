import { useEffect, useRef } from 'react';

export interface IntervalRefs {
  scriptTimeout?: NodeJS.Timeout | null;
  imageTimeout?: NodeJS.Timeout | null;
  scriptInterval?: NodeJS.Timeout | null;
  imageInterval?: NodeJS.Timeout | null;
  gameHintInterval?: NodeJS.Timeout | null;
  arrowAnimation?: NodeJS.Timeout | null;
  pollingInterval?: NodeJS.Timeout | null;
}

/**
 * Hook for managing and cleaning up intervals/timeouts
 */
export function useIntervalCleanup() {
  const refs = useRef<IntervalRefs>({});

  const cleanup = () => {
    Object.values(refs.current).forEach(ref => {
      if (ref) {
        if ('clearTimeout' in global && typeof ref === 'object') {
          clearTimeout(ref as NodeJS.Timeout);
        }
        if ('clearInterval' in global && typeof ref === 'object') {
          clearInterval(ref as NodeJS.Timeout);
        }
      }
    });
    refs.current = {};
  };

  useEffect(() => {
    return cleanup;
  }, []);

  return { refs: refs.current, cleanup };
}

