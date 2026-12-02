import { useCallback, useMemo, useSyncExternalStore } from 'react';
import type { AppearanceMode, ColorScheme } from '@/utils/themeColor';

const SYSTEM_DARK_QUERY = '(prefers-color-scheme: dark)';

export function useColorScheme(mode: AppearanceMode): ColorScheme {
  const query = useMemo(() => (mode === 'auto' ? window.matchMedia?.(SYSTEM_DARK_QUERY) : undefined), [mode]);
  const subscribe = useCallback(
    (onChange: () => void) => {
      query?.addEventListener('change', onChange);
      return () => query?.removeEventListener('change', onChange);
    },
    [query]
  );
  return useSyncExternalStore(subscribe, () => (mode === 'dark' || query?.matches ? 'dark' : 'light'));
}
