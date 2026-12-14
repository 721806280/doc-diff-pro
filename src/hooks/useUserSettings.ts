import { useEffect, useLayoutEffect, useMemo, useState } from 'react';
import { readSavedUserSettings, writeSavedUserSettings } from '@/config/userSettings';
import { applyThemeVariables, clearThemeVariables, getThemeStyle } from '@/utils/themeColor';
import { useSystemColorScheme } from './useSystemColorScheme';

/** Own saved preferences and keep the app and its portal overlays on one theme. */
export function useUserSettings(showAppearanceControls: boolean) {
  const [settings, setSettings] = useState(readSavedUserSettings);
  const systemAppearance = useSystemColorScheme(settings.appearanceMode === 'auto' || showAppearanceControls);
  const appearance = settings.appearanceMode === 'auto' ? systemAppearance : settings.appearanceMode;
  const themeStyle = useMemo(() => getThemeStyle(settings.themeColor, appearance), [appearance, settings.themeColor]);

  useLayoutEffect(() => {
    applyThemeVariables(document.documentElement.style, themeStyle);
    return () => clearThemeVariables(document.documentElement.style);
  }, [themeStyle]);

  useEffect(() => {
    writeSavedUserSettings(settings);
  }, [settings]);

  return { settings, setSettings, systemAppearance, themeStyle };
}
