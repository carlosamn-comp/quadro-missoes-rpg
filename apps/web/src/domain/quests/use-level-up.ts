import { useEffect, useRef, useState } from 'react';
import { getLevelTitle } from './get-level-title';

const CELEBRATION_DURATION_MS = 5000;

export function useLevelUp(level: number, isReady: boolean): string | null {
  const previousLevelRef = useRef<number | null>(null);
  const [celebrationLevel, setCelebrationLevel] = useState<number | null>(null);

  useEffect(() => {
    const previous = previousLevelRef.current;
    // The first successful read establishes a baseline; later refetches keep it.
    if (previous === null) {
      if (isReady) {
        previousLevelRef.current = level;
      }
      return;
    }

    previousLevelRef.current = level;
    if (level > previous) {
      setCelebrationLevel(level);
    } else if (level < previous) {
      setCelebrationLevel(null);
    }
  }, [level, isReady]);

  useEffect(() => {
    if (celebrationLevel === null) {
      return;
    }
    const timeout = setTimeout(() => setCelebrationLevel(null), CELEBRATION_DURATION_MS);
    return () => clearTimeout(timeout);
  }, [celebrationLevel]);

  return celebrationLevel === level ? `Subiu para o nível ${level}: ${getLevelTitle(level)}!` : null;
}
