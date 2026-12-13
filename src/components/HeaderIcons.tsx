import type { ColorScheme } from '@/utils/themeColor';
import styles from './AppHeader.module.css';

export function headerClass(...names: Array<string | false | null | undefined>): string {
  return names
    .filter((name): name is string => Boolean(name))
    .map((name) => (styles[name] ? `${name} ${styles[name]}` : name))
    .join(' ');
}

export function BrandLogoIcon() {
  return (
    <svg viewBox="0 0 32 32" fill="none">
      <g className={headerClass('brand-logo__document', 'brand-logo__document--accent')}>
        <rect
          className={headerClass('brand-logo__page', 'brand-logo__page--accent')}
          x="3"
          y="3"
          width="12"
          height="26"
          rx="2"
          strokeWidth="1.5"
        />
        <path
          className={headerClass('brand-logo__line', 'brand-logo__line--accent')}
          d="M6 9h6M6 13h6M6 17h5"
          strokeWidth="1.5"
          strokeLinecap="round"
        />
      </g>
      <g className={headerClass('brand-logo__document', 'brand-logo__document--revision')}>
        <rect
          className={headerClass('brand-logo__page', 'brand-logo__page--revision')}
          x="17"
          y="3"
          width="12"
          height="26"
          rx="2"
          strokeWidth="1.5"
        />
        <path
          className={headerClass('brand-logo__line', 'brand-logo__line--revision')}
          d="M20 9h6M20 13h6M20 17h5"
          strokeWidth="1.5"
          strokeLinecap="round"
        />
      </g>
      <g className={headerClass('brand-logo__plus')}>
        <path d="M14 16h4" strokeWidth="2" strokeLinecap="round" />
        <path d="M16 14v4" strokeWidth="2" strokeLinecap="round" />
      </g>
    </svg>
  );
}

export function SwapDocumentsIcon() {
  return (
    <svg
      className={headerClass('session-action-icon')}
      viewBox="0 0 24 24"
      aria-hidden="true"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.9"
    >
      <path d="M7 7h11" />
      <path d="M15 4l3 3-3 3" />
      <path d="M17 17H6" />
      <path d="M9 14l-3 3 3 3" />
    </svg>
  );
}

export function ClearDocumentsIcon() {
  return (
    <svg
      className={headerClass('session-action-icon')}
      viewBox="0 0 24 24"
      aria-hidden="true"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.9"
    >
      <path d="M4 7h16" />
      <path d="M10 11v6M14 11v6" />
      <path d="M6 7l1 12a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2l1-12" />
      <path d="M9 7V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v3" />
    </svg>
  );
}

export function SettingsSlidersIcon() {
  return (
    <svg
      className={headerClass('settings-sliders-icon')}
      viewBox="0 0 24 24"
      aria-hidden="true"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.05"
    >
      <path d="M4.5 8h15" />
      <circle cx="9" cy="8" r="2.4" fill="var(--bg-panel-solid)" />
      <path d="M4.5 16h15" />
      <circle cx="15" cy="16" r="2.4" fill="var(--bg-panel-solid)" />
    </svg>
  );
}

export function AppearanceIcon({ followsSystem, appearance }: { followsSystem: boolean; appearance: ColorScheme }) {
  return (
    <svg
      className={headerClass('appearance-icon')}
      viewBox="0 0 24 24"
      aria-hidden="true"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.8}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {followsSystem && (
        <g className={headerClass('appearance-icon__system')}>
          <rect x="2.5" y="3.5" width="19" height="13.5" rx="2" />
          <path d="M12 17v3.5m-4 0h8" />
        </g>
      )}
      <g
        transform={followsSystem ? 'translate(6.5 4.75) scale(0.46)' : undefined}
        strokeWidth={followsSystem ? 2.5 : undefined}
      >
        {appearance === 'light' ? (
          <>
            <circle cx="12" cy="12" r="4" />
            <path d="M12 3v2m0 14v2M3 12h2m14 0h2M5.64 5.64l1.4 1.4m9.92 9.92 1.4 1.4m0-12.72-1.4 1.4m-9.92 9.92-1.4 1.4" />
          </>
        ) : (
          <path d="M20.4 13.75A8.6 8.6 0 1 1 10.25 3.6a7.5 7.5 0 0 0 10.15 10.15Z" />
        )}
      </g>
    </svg>
  );
}

export function LanguageIcon({ isEnglish }: { isEnglish: boolean }) {
  return (
    <svg
      className={headerClass('language-icon', isEnglish && 'is-en')}
      viewBox="0 0 24 24"
      aria-hidden="true"
      fill="none"
    >
      <text className={headerClass('language-icon__symbol', 'language-icon__symbol--zh')} x="1.2" y="12">
        中
      </text>
      <path
        className={headerClass('language-icon__corner', 'language-icon__corner--top')}
        d="M16 4L19.5 4Q21 4 21 5.5L21 8"
      />
      <text className={headerClass('language-icon__symbol', 'language-icon__symbol--en')} x="12.2" y="22">
        A
      </text>
      <path className={headerClass('language-icon__corner')} d="M8 20L4.5 20Q3 20 3 18.5L3 16" />
    </svg>
  );
}

export function GithubIcon() {
  return (
    <svg
      className={headerClass('github-icon')}
      viewBox="0 0 24 24"
      aria-hidden="true"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.85"
    >
      <path d="M9 19c-4.3 1.4 -4.3 -2.5 -6 -3m12 5v-3.5c0 -1 .1 -1.4 -.5 -2c2.8 -.3 5.5 -1.4 5.5 -6a4.6 4.6 0 0 0 -1.3 -3.2a4.2 4.2 0 0 0 -.1 -3.2s-1.1 -.3 -3.5 1.3a12.3 12.3 0 0 0 -6.2 0c-2.4 -1.6 -3.5 -1.3 -3.5 -1.3a4.2 4.2 0 0 0 -.1 3.2a4.6 4.6 0 0 0 -1.3 3.2c0 4.6 2.7 5.7 5.5 6c-.6 .6 -.6 1.2 -.5 2v3.5" />
    </svg>
  );
}
