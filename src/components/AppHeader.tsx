import { useEffect, useId, useMemo, useRef, useState } from 'react';
import {
  AppearanceIcon,
  BrandLogoIcon,
  ClearDocumentsIcon,
  GithubIcon,
  headerClass,
  LanguageIcon,
  SettingsSlidersIcon,
  SwapDocumentsIcon
} from '@/components/HeaderIcons';
import SettingsPopover from '@/components/SettingsPopover';
import { DEFAULT_USER_SETTINGS, type UserSettings } from '@/config/userSettings';
import { useTimeoutRef } from '@/hooks/useTimeoutRef';
import { useI18n } from '@/i18n';
import { createFocusTrap } from '@/utils/focusTrap';
import type { AppearanceMode, ColorScheme } from '@/utils/themeColor';

type AppHeaderProps = {
  canSwapDocuments: boolean;
  canResetDocuments: boolean;
  showGithubLink: boolean;
  settings: UserSettings;
  systemAppearance: ColorScheme;
  onSettingsChange: (settings: UserSettings) => void;
  onSwapDocuments: () => void;
  onResetDocuments: () => void;
  onSettingsReset: () => void;
  onSettingsOpenChange: (open: boolean) => void;
};

const GITHUB_REPOSITORY_URL = 'https://github.com/721806280/doc-diff-pro';
const NEXT_APPEARANCE_MODE: Record<ColorScheme, Record<AppearanceMode, AppearanceMode>> = {
  light: { auto: 'dark', dark: 'light', light: 'auto' },
  dark: { auto: 'light', light: 'dark', dark: 'auto' }
};

export default function AppHeader({
  canSwapDocuments,
  canResetDocuments,
  showGithubLink,
  settings,
  systemAppearance,
  onSettingsChange,
  onSwapDocuments,
  onResetDocuments,
  onSettingsReset,
  onSettingsOpenChange
}: AppHeaderProps) {
  const { locale, messages: i18n, setLocale } = useI18n();
  const [open, setOpen] = useState(false);
  const [brandResetting, setBrandResetting] = useState(false);
  const appearanceStatusId = useId();
  const controlRef = useRef<HTMLDivElement>(null);
  const popoverRef = useRef<HTMLDivElement>(null);
  const focusTrap = useMemo(createFocusTrap, []);
  const restoreFocus = useRef(true);
  const brandResetTimer = useTimeoutRef();
  const brandResetPending = useRef(false);

  const usingDefaults = Object.entries(DEFAULT_USER_SETTINGS).every(
    ([key, value]) => settings[key as keyof UserSettings] === value
  );
  const { appearanceMode } = settings;
  const followsSystem = appearanceMode === 'auto';
  const appearance = followsSystem ? systemAppearance : appearanceMode;
  const nextAppearanceMode = NEXT_APPEARANCE_MODE[systemAppearance][appearanceMode];
  const appearanceLabel = i18n.header.switchAppearanceMode[nextAppearanceMode];
  const appearanceStatus = followsSystem
    ? i18n.header.appearanceModeStatus.auto[systemAppearance]
    : i18n.header.appearanceModeStatus[appearance];

  useEffect(() => {
    onSettingsOpenChange(open);
    if (!open) return;
    focusTrap.activate(popoverRef.current);
    return () => {
      focusTrap.deactivate({ restoreFocus: restoreFocus.current });
      restoreFocus.current = true;
    };
  }, [focusTrap, onSettingsOpenChange, open]);

  useEffect(() => {
    function handlePointerDown(event: PointerEvent): void {
      if (!open || !(event.target instanceof Node) || controlRef.current?.contains(event.target)) return;
      restoreFocus.current = false;
      setOpen(false);
    }

    function handleKeyDown(event: KeyboardEvent): void {
      if (!open) return;
      if (event.key === 'Escape') {
        setOpen(false);
        return;
      }
      focusTrap.handleKeydown(event);
    }

    document.addEventListener('pointerdown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('pointerdown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [focusTrap, open]);

  useEffect(
    () => () => {
      brandResetPending.current = false;
      focusTrap.deactivate({ restoreFocus: false });
    },
    [focusTrap]
  );

  function closeSettings(shouldRestoreFocus = true): void {
    restoreFocus.current = shouldRestoreFocus;
    setOpen(false);
  }

  function resetFromBrand(): void {
    if (!canResetDocuments || brandResetPending.current) return;
    closeSettings(false);
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) {
      onResetDocuments();
      return;
    }
    brandResetPending.current = true;
    setBrandResetting(true);
    brandResetTimer.set(() => {
      brandResetPending.current = false;
      setBrandResetting(false);
      onResetDocuments();
    }, 240);
  }

  function resetSettings(): void {
    if (usingDefaults) return;
    onSettingsChange({ ...DEFAULT_USER_SETTINGS });
    onSettingsReset();
  }

  function updateSetting<Key extends keyof UserSettings>(key: Key, value: UserSettings[Key]): void {
    onSettingsChange({ ...settings, [key]: value });
  }

  return (
    <header className={headerClass('app-toolbar', open && 'app-toolbar--settings-open')}>
      <h1 className={headerClass('visually-hidden')}>DocDiff Pro</h1>
      <button
        type="button"
        className={headerClass('brand-zone', brandResetting && 'is-resetting')}
        disabled={!canResetDocuments}
        aria-label={canResetDocuments ? i18n.header.newComparisonTitle : 'DocDiff Pro'}
        title={canResetDocuments ? i18n.header.newComparisonTitle : undefined}
        onClick={resetFromBrand}
      >
        <span className={headerClass('brand-logo-glow')} aria-hidden="true">
          <BrandLogoIcon />
        </span>
        <span className={headerClass('brand-text')} aria-hidden="true">
          <span className={headerClass('brand-title')}>
            DocDiff <span className={headerClass('badge-pro')}>Pro</span>
          </span>
        </span>
      </button>

      <div ref={controlRef} className={headerClass('header-actions')}>
        {canSwapDocuments && (
          <button
            type="button"
            className={headerClass('toolbar-icon-button', 'swap-documents-trigger')}
            aria-label={i18n.header.swapDocumentsTitle}
            title={i18n.header.swapDocumentsTitle}
            onClick={() => {
              closeSettings(false);
              onSwapDocuments();
            }}
          >
            <SwapDocumentsIcon />
          </button>
        )}

        {canResetDocuments && (
          <button
            type="button"
            className={headerClass('toolbar-icon-button', 'clear-documents-trigger')}
            aria-label={i18n.header.clearDocumentsTitle}
            title={i18n.header.clearDocumentsTitle}
            onClick={() => {
              closeSettings(false);
              onResetDocuments();
            }}
          >
            <ClearDocumentsIcon />
          </button>
        )}

        <div className={headerClass('settings-control', open && 'settings-control--open')}>
          <button
            type="button"
            className={headerClass('toolbar-icon-button', 'settings-trigger', open && 'active')}
            aria-label={i18n.header.compareSettingsAria}
            aria-expanded={open}
            aria-haspopup="dialog"
            title={i18n.header.compareSettingsAria}
            onClick={(event) => {
              if (open) closeSettings();
              else {
                // Safari does not focus buttons on a pointer click. Save the
                // trigger as the return target before the dialog takes focus.
                event.currentTarget.focus({ preventScroll: true });
                setOpen(true);
              }
            }}
          >
            <SettingsSlidersIcon />
            {!usingDefaults && <span className={headerClass('settings-trigger__dot')} aria-hidden="true" />}
          </button>

          {open && (
            <SettingsPopover
              popoverRef={popoverRef}
              settings={settings}
              usingDefaults={usingDefaults}
              onSettingsChange={onSettingsChange}
              onResetSettings={resetSettings}
            />
          )}
        </div>

        <button
          type="button"
          className={headerClass('toolbar-icon-button', 'appearance-trigger')}
          aria-label={appearanceLabel}
          aria-describedby={appearanceStatusId}
          title={`${appearanceStatus} · ${appearanceLabel}`}
          onClick={() => {
            closeSettings(false);
            updateSetting('appearanceMode', nextAppearanceMode);
          }}
        >
          <AppearanceIcon followsSystem={followsSystem} appearance={appearance} />
          <span id={appearanceStatusId} hidden>
            {appearanceStatus}
          </span>
        </button>

        <button
          type="button"
          className={headerClass('toolbar-icon-button', 'language-trigger')}
          aria-label={`${i18n.header.languageLabel}: ${locale === 'en' ? i18n.header.chinese : i18n.header.english}`}
          title={`${i18n.header.languageLabel}: ${locale === 'en' ? i18n.header.chinese : i18n.header.english}`}
          onClick={() => {
            closeSettings(false);
            setLocale(locale === 'en' ? 'zh-CN' : 'en');
          }}
        >
          <LanguageIcon isEnglish={locale === 'en'} />
        </button>

        {showGithubLink && (
          <a
            className={headerClass('toolbar-icon-button', 'github-link')}
            href={GITHUB_REPOSITORY_URL}
            aria-label={i18n.header.githubLabel}
            title={i18n.header.githubLabel}
            target="_blank"
            rel="noreferrer"
            onClick={() => closeSettings(false)}
          >
            <GithubIcon />
          </a>
        )}
      </div>
    </header>
  );
}
