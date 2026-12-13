import type { RefObject } from 'react';
import { headerClass } from '@/components/HeaderIcons';
import type { UserSettings } from '@/config/userSettings';
import { useI18n } from '@/i18n';
import { getReviewNavigationModifier } from '@/utils/diffReview';
import { handleRadioGroupKeyDown } from '@/utils/radioGroup';
import { getThemeSwatchStyle, THEME_COLORS } from '@/utils/themeColor';

type SimilarOption = UserSettings['similarDiffLevel'] | 'off';
const SIMILAR_OPTIONS: SimilarOption[] = ['off', 'strict', 'balanced', 'loose'];

type SettingsPopoverProps = {
  popoverRef: RefObject<HTMLDivElement | null>;
  settings: UserSettings;
  usingDefaults: boolean;
  onSettingsChange: (settings: UserSettings) => void;
  onResetSettings: () => void;
};

export default function SettingsPopover({
  popoverRef,
  settings,
  usingDefaults,
  onSettingsChange,
  onResetSettings
}: SettingsPopoverProps) {
  const { messages: i18n } = useI18n();
  const navigationModifier = getReviewNavigationModifier();

  function updateSetting<Key extends keyof UserSettings>(key: Key, value: UserSettings[Key]): void {
    onSettingsChange({ ...settings, [key]: value });
  }

  function setSimilarOption(value: SimilarOption): void {
    if (value === 'off') {
      updateSetting('enableSimilarDiffs', false);
      return;
    }
    onSettingsChange({ ...settings, enableSimilarDiffs: true, similarDiffLevel: value });
  }

  return (
    <div
      ref={popoverRef}
      className={headerClass('settings-popover')}
      role="dialog"
      aria-labelledby="compare-settings-title"
    >
      <div className={headerClass('settings-popover__header')}>
        <div className={headerClass('settings-popover__title')}>
          <span className={headerClass('settings-popover__mark')} aria-hidden="true">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M15 4l5 5" />
              <path d="M13 6l5 5" />
              <path d="M4 20l10.5-10.5" />
            </svg>
          </span>
          <span id="compare-settings-title">{i18n.header.compareSettingsAria}</span>
        </div>
        {!usingDefaults && (
          <button
            type="button"
            className={headerClass('settings-reset-button')}
            aria-label={i18n.header.resetSettingsTitle}
            title={i18n.header.resetSettingsTitle}
            onClick={onResetSettings}
          >
            <svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2.25">
              <path d="M7.2 7.8A6.9 6.9 0 1 1 5.9 13" />
              <path d="M7.2 4.7v3.2H4" />
              <path d="M12 8.9v3.8l2.5 1.5" />
            </svg>
            <span>{i18n.header.resetSettingsLabel}</span>
          </button>
        )}
      </div>

      <fieldset className={headerClass('settings-section', 'settings-section--framed')}>
        <legend className={headerClass('settings-section__title')}>{i18n.header.diffGranularityLabel}</legend>
        <div
          className={headerClass('granularity-segmented')}
          role="radiogroup"
          tabIndex={-1}
          aria-label={i18n.header.diffGranularityLabel}
          onKeyDown={handleRadioGroupKeyDown}
        >
          {(['semantic', 'word', 'char'] as const).map((value) => (
            <button
              key={value}
              type="button"
              role="radio"
              className={headerClass('granularity-segmented__option', settings.diffGranularity === value && 'active')}
              aria-checked={settings.diffGranularity === value}
              tabIndex={settings.diffGranularity === value ? 0 : -1}
              title={i18n.header.granularityOptions[value]}
              onClick={() => updateSetting('diffGranularity', value)}
            >
              {i18n.header.granularityCompactOptions[value]}
            </button>
          ))}
        </div>
      </fieldset>

      <fieldset className={headerClass('settings-section', 'settings-section--framed')}>
        <legend className={headerClass('settings-section__title')}>{i18n.header.compareRulesLabel}</legend>
        <div
          className={headerClass('settings-toggle-list', 'settings-toggle-list--primary')}
          aria-label={i18n.header.compareRulesLabel}
        >
          <SettingsToggle
            label={i18n.header.ignoreSpaces}
            title={i18n.header.ignoreSpacesTitle}
            active={settings.ignoreSpaces}
            onClick={() => updateSetting('ignoreSpaces', !settings.ignoreSpaces)}
          />
          <SettingsToggle
            label={i18n.header.ignoreFullHalfWidth}
            title={i18n.header.ignoreFullHalfWidthTitle}
            active={settings.ignoreFullHalfWidth}
            onClick={() => updateSetting('ignoreFullHalfWidth', !settings.ignoreFullHalfWidth)}
          />
          <SettingsToggle
            label={i18n.header.filterLayoutNoise}
            title={i18n.header.filterLayoutNoiseTitle}
            active={settings.filterLayoutNoise}
            onClick={() => updateSetting('filterLayoutNoise', !settings.filterLayoutNoise)}
          />
        </div>
      </fieldset>

      <fieldset className={headerClass('settings-section', 'settings-section--framed', 'settings-section--view')}>
        <legend className={headerClass('settings-section__title')}>{i18n.header.viewOptionsLabel}</legend>
        <div
          className={headerClass('theme-color-control')}
          role="radiogroup"
          tabIndex={-1}
          aria-label={i18n.header.themeColorLabel}
          onKeyDown={handleRadioGroupKeyDown}
        >
          <span>{i18n.header.themeColorLabel}</span>
          <div className={headerClass('theme-color-swatches')}>
            {THEME_COLORS.map((option) => (
              <button
                key={option}
                type="button"
                role="radio"
                className={headerClass('theme-color-swatch', settings.themeColor === option && 'active')}
                style={getThemeSwatchStyle(option)}
                aria-checked={settings.themeColor === option}
                tabIndex={settings.themeColor === option ? 0 : -1}
                aria-label={i18n.header.themeColorOptions[option]}
                title={i18n.header.themeColorOptions[option]}
                onClick={() => updateSetting('themeColor', option)}
              >
                <span className={headerClass('theme-color-swatch__dot')} aria-hidden="true" />
              </button>
            ))}
          </div>
        </div>
        <div
          className={headerClass('settings-toggle-list', 'settings-toggle-list--plain')}
          aria-label={i18n.header.viewOptionsLabel}
        >
          <SettingsToggle
            label={i18n.header.showDiffMap}
            title={i18n.header.showDiffMapTitle}
            active={settings.showDiffMap}
            onClick={() => updateSetting('showDiffMap', !settings.showDiffMap)}
          />
          <SettingsToggle
            label={i18n.header.syncScroll}
            title={i18n.header.syncScrollTitle}
            active={settings.syncScroll}
            onClick={() => updateSetting('syncScroll', !settings.syncScroll)}
          />
          <SettingsToggle
            label={i18n.header.showTableHints}
            title={i18n.header.showTableHintsTitle}
            active={settings.showTableHints}
            onClick={() => updateSetting('showTableHints', !settings.showTableHints)}
          />
          <SettingsToggle
            label={i18n.header.enableDiffIgnore}
            title={i18n.header.enableDiffIgnoreTitle}
            active={settings.enableDiffIgnore}
            onClick={() => updateSetting('enableDiffIgnore', !settings.enableDiffIgnore)}
          />
          {settings.enableDiffIgnore && (
            <div className={headerClass('settings-subgroup')}>
              <div
                className={headerClass('similar-level-control')}
                role="radiogroup"
                tabIndex={-1}
                aria-label={i18n.header.enableSimilarDiffs}
                onKeyDown={handleRadioGroupKeyDown}
              >
                <span>{i18n.header.enableSimilarDiffs}</span>
                <div className={headerClass('similar-level-segmented')}>
                  {SIMILAR_OPTIONS.map((option) => {
                    const active =
                      option === 'off'
                        ? !settings.enableSimilarDiffs
                        : settings.enableSimilarDiffs && settings.similarDiffLevel === option;
                    return (
                      <button
                        key={option}
                        type="button"
                        role="radio"
                        aria-checked={active}
                        tabIndex={active ? 0 : -1}
                        className={headerClass(active && 'active')}
                        title={
                          option === 'off'
                            ? i18n.header.enableSimilarDiffsOffTitle
                            : i18n.header.similarDiffLevelTitle[option]
                        }
                        onClick={() => setSimilarOption(option)}
                      >
                        {option === 'off' ? i18n.header.enableSimilarDiffsOff : i18n.header.similarDiffLevel[option]}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          )}
        </div>
      </fieldset>

      <dl className={headerClass('settings-shortcuts')} aria-label={i18n.header.shortcutsLabel}>
        <div className={headerClass('settings-shortcuts__row')}>
          <dt>{i18n.header.shortcutNavigate}</dt>
          <dd>
            <kbd title={`${navigationModifier} + ↑ / ↓`}>
              {navigationModifier === 'Option' ? '⌥' : navigationModifier} + ↑ / ↓
            </kbd>
          </dd>
        </div>
        {settings.enableDiffIgnore && (
          <div className={headerClass('settings-shortcuts__row')}>
            <dt>{i18n.header.shortcutIgnore}</dt>
            <dd>
              <kbd>I</kbd>
            </dd>
          </div>
        )}
      </dl>
    </div>
  );
}

function SettingsToggle({
  label,
  title,
  active,
  onClick
}: {
  label: string;
  title: string;
  active: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      className={headerClass('settings-toggle', active && 'active')}
      title={title}
      aria-pressed={active}
      onClick={onClick}
    >
      <span className={headerClass('settings-toggle__label')}>{label}</span>
      <span className={headerClass('settings-toggle__switch')} aria-hidden="true">
        <span className={headerClass('settings-toggle__switch-thumb')} />
      </span>
    </button>
  );
}
