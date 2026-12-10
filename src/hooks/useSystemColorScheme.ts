import { useCallback, useMemo, useSyncExternalStore } from 'react';
import type { ColorScheme } from '@/utils/themeColor';

const SYSTEM_DARK_QUERY = '(prefers-color-scheme: dark)';

export function useSystemColorScheme(enabled: boolean): ColorScheme {
  const query = useMemo(() => (enabled ? window.matchMedia?.(SYSTEM_DARK_QUERY) : undefined), [enabled]);
  const subscribe = useCallback(
    (onChange: () => void) => {
      query?.addEventListener('change', onChange);
      return () => query?.removeEventListener('change', onChange);
    },
    [query]
  );
  return useSyncExternalStore(subscribe, () => (query?.matches ? 'dark' : 'light'));
}
