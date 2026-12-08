import { useCallback, useEffect, useRef, useState } from 'react';
import { triggerGentleHaptic } from '../utils/interactiveButtons';

export type ActionFeedbackState = 'idle' | 'loading' | 'success' | 'error';

export function useActionFeedback(resetDelayMs = 1500) {
  const [states, setStates] = useState<Record<string, ActionFeedbackState>>({});
  const inFlightRef = useRef<Set<string>>(new Set());
  const timersRef = useRef<Record<string, number>>({});

  useEffect(() => {
    const timers = timersRef.current;
    return () => {
      Object.values(timers).forEach((t) => window.clearTimeout(t));
    };
  }, []);

  const setKeyState = useCallback(
    (key: string, next: ActionFeedbackState, autoReset = false) => {
      if (timersRef.current[key]) {
        window.clearTimeout(timersRef.current[key]);
        delete timersRef.current[key];
      }
      setStates((prev) => ({ ...prev, [key]: next }));
      if (autoReset) {
        timersRef.current[key] = window.setTimeout(() => {
          setStates((prev) => {
            if (prev[key] !== next) return prev;
            const copy = { ...prev };
            delete copy[key];
            return copy;
          });
          delete timersRef.current[key];
        }, resetDelayMs);
      }
    },
    [resetDelayMs]
  );

  const getState = useCallback(
    (key: string): ActionFeedbackState => states[key] || 'idle',
    [states]
  );

  const isLoading = useCallback(
    (key: string): boolean => states[key] === 'loading',
    [states]
  );

  const classForState = useCallback((state: ActionFeedbackState): string => {
    if (state === 'success') return 'rafiqi-btn-state-success';
    if (state === 'error') return 'rafiqi-btn-state-error';
    return '';
  }, []);

  const runAction = useCallback(
    async <T,>(
      key: string,
      fn: () => Promise<T>,
      onError?: (err: unknown) => void
    ): Promise<T | undefined> => {
      if (inFlightRef.current.has(key)) {
        return undefined;
      }
      inFlightRef.current.add(key);
      setKeyState(key, 'loading', false);

      try {
        const result = await fn();
        setKeyState(key, 'success', true);
        triggerGentleHaptic(14);
        return result;
      } catch (err) {
        setKeyState(key, 'error', true);
        triggerGentleHaptic([18, 45, 18]);
        onError?.(err);
        return undefined;
      } finally {
        inFlightRef.current.delete(key);
      }
    },
    [setKeyState]
  );

  return {
    getState,
    isLoading,
    classForState,
    runAction,
  };
}
