import { act } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DEFAULT_USER_SETTINGS, type UserSettings } from '@/config/userSettings';
import { setLocale } from '@/i18n';
import { createRenderRegistry } from '@/test-utils/renderReact';
import AppHeader from './AppHeader';

const renders = createRenderRegistry();

beforeEach(() => setLocale('zh-CN'));

afterEach(() => {
  renders.cleanup();
  setLocale('zh-CN');
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe('AppHeader', () => {
  it('closes settings when swapping documents', () => {
    const events: string[] = [];
    const { host } = mountHeader({ canSwapDocuments: true }, events);
    act(() => host.querySelector<HTMLButtonElement>('.settings-trigger')?.click());
    expect(host.querySelector('.settings-popover')).not.toBeNull();
    act(() => host.querySelector<HTMLButtonElement>('.swap-documents-trigger')?.click());
    expect(host.querySelector('.settings-popover')).toBeNull();
    expect(events).toContain('swapDocuments');
  });

  it('resets all settings including appearance', () => {
    const events: string[] = [];
    const { host, settingsChanges } = mountHeader({ appearanceMode: 'dark' }, events);
    act(() => host.querySelector<HTMLButtonElement>('.settings-trigger')?.click());
    const reset = host.querySelector<HTMLButtonElement>('.settings-reset-button');
    expect(reset?.textContent?.trim()).toBe('恢复默认');
    act(() => reset?.click());
    expect(settingsChanges).toEqual([{ ...DEFAULT_USER_SETTINGS }]);
    expect(events).toContain(`appearanceMode:${DEFAULT_USER_SETTINGS.appearanceMode}`);
    expect(events).toContain('settingsReset');
  });

  it('shows the comparison level in settings and hides reset for defaults', () => {
    const { host } = mountHeader();
    expect(host.querySelector('.header-actions')?.textContent).not.toContain('字符');
    act(() => host.querySelector<HTMLButtonElement>('.settings-trigger')?.click());
    expect(host.querySelector('.granularity-segmented [aria-checked="true"]')?.textContent).toBe('字符');
    expect(host.querySelector('.settings-reset-button')).toBeNull();
    expect(
      Array.from(host.querySelectorAll('.settings-section--framed > legend')).map((node) => node.textContent?.trim())
    ).toEqual(['比对粒度', '比对规则', '查看方式']);
  });

  it.each([
    ['MacIntel', '⌥ + ↑ / ↓', 'Option + ↑ / ↓'],
    ['Win32', 'Alt + ↑ / ↓', 'Alt + ↑ / ↓'],
    ['Linux x86_64', 'Alt + ↑ / ↓', 'Alt + ↑ / ↓']
  ])('displays a single navigation shortcut for %s', (platform, shortcut, title) => {
    vi.spyOn(navigator, 'platform', 'get').mockReturnValue(platform);
    const { host } = mountHeader();
    act(() => host.querySelector<HTMLButtonElement>('.settings-trigger')?.click());
    const rows = host.querySelectorAll('.settings-shortcuts__row');
    expect(rows).toHaveLength(1);
    expect(rows[0]?.querySelector('dt')?.textContent).toBe('差异导航');
    expect(rows[0]?.querySelector('kbd')?.textContent).toBe(shortcut);
    expect(rows[0]?.querySelector('kbd')?.title).toBe(title);
  });

  it('resets from the brand after its motion', () => {
    vi.useFakeTimers();
    const events: string[] = [];
    const { host } = mountHeader({ canSwapDocuments: true, canResetDocuments: true }, events);
    act(() => host.querySelector<HTMLButtonElement>('.swap-documents-trigger')?.click());
    const brand = host.querySelector<HTMLButtonElement>('.brand-zone')!;
    act(() => brand.click());
    expect(events).toContain('swapDocuments');
    expect(events).not.toContain('resetDocuments');
    expect(brand.classList.contains('is-resetting')).toBe(true);
    act(() => {
      vi.advanceTimersByTime(240);
    });
    expect(events).toContain('resetDocuments');
    expect(brand.classList.contains('is-resetting')).toBe(false);
  });

  it('closes settings on Escape with focus restoration and outside pointer without stealing focus', () => {
    const { host } = mountHeader();
    const trigger = host.querySelector<HTMLButtonElement>('.settings-trigger')!;
    act(() => trigger.click());
    act(() => {
      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    });
    expect(host.querySelector('.settings-popover')).toBeNull();
    expect(document.activeElement).toBe(trigger);

    const outside = document.createElement('button');
    document.body.append(outside);
    act(() => trigger.click());
    outside.focus();
    act(() => {
      outside.dispatchEvent(new Event('pointerdown', { bubbles: true }));
    });
    expect(host.querySelector('.settings-popover')).toBeNull();
    expect(document.activeElement).toBe(outside);
    outside.remove();
  });

  it('switches locale and supports hiding the repository link', () => {
    const { host } = mountHeader({ showGithubLink: false });
    expect(host.querySelector('.github-link')).toBeNull();
    act(() => host.querySelector<HTMLButtonElement>('.settings-trigger')?.click());
    expect(host.textContent).toContain('结构标记');
    act(() => host.querySelector<HTMLButtonElement>('.language-trigger')?.click());
    expect(host.querySelector('.settings-popover')).toBeNull();
    expect(host.querySelector('.language-icon')?.classList).toContain('is-en');
  });

  it('emits a settings change from every toggle and theme swatch', () => {
    const events: string[] = [];
    const { host } = mountHeader({}, events);
    act(() => host.querySelector<HTMLButtonElement>('.settings-trigger')?.click());

    host.querySelectorAll<HTMLButtonElement>('.settings-toggle').forEach((toggle) => act(() => toggle.click()));
    act(() => host.querySelectorAll<HTMLButtonElement>('.theme-color-swatch')[1]?.click());

    expect(events.filter((event) => !event.startsWith('settingsOpen'))).toEqual([
      'ignoreSpaces:false',
      'ignoreFullHalfWidth:false',
      'filterLayoutNoise:true',
      'showDiffMap:false',
      'syncScroll:false',
      'showTableHints:true',
      'enableDiffIgnore:true',
      'themeColor:blue'
    ]);
  });

  it('selects similar-difference levels including off', () => {
    const events: string[] = [];
    const { host } = mountHeader({ enableDiffIgnore: true }, events);
    act(() => host.querySelector<HTMLButtonElement>('.settings-trigger')?.click());
    const options = host.querySelectorAll<HTMLButtonElement>('.similar-level-segmented button');
    expect(options).toHaveLength(4);
    expect(options[2]?.getAttribute('aria-checked')).toBe('true');
    act(() => options[1]?.click());
    act(() => options[0]?.click());
    expect(events.filter((event) => !event.startsWith('settingsOpen'))).toEqual([
      'similarDiffLevel:strict',
      'enableSimilarDiffs:false'
    ]);
  });

  it('toggles the appearance mode and closes settings from the toolbar', () => {
    const events: string[] = [];
    const { host } = mountHeader({}, events);
    act(() => host.querySelector<HTMLButtonElement>('.settings-trigger')?.click());
    act(() => host.querySelector<HTMLButtonElement>('.appearance-trigger')?.click());
    expect(host.querySelector('.settings-popover')).toBeNull();
    expect(events).toContain('appearanceMode:dark');

    const github = host.querySelector<HTMLAnchorElement>('.github-link')!;
    github.addEventListener('click', (event) => event.preventDefault());
    act(() => host.querySelector<HTMLButtonElement>('.settings-trigger')?.click());
    act(() => github.click());
    expect(host.querySelector('.settings-popover')).toBeNull();
  });

  it('selects settings with arrow keys and gives each radio group one tab stop', () => {
    const events: string[] = [];
    const { host } = mountHeader({ enableDiffIgnore: true }, events);
    act(() => host.querySelector<HTMLButtonElement>('.settings-trigger')?.click());
    const groups = Array.from(host.querySelectorAll<HTMLElement>('[role="radiogroup"]'));
    expect(groups).toHaveLength(3);
    for (const group of groups) {
      const options = Array.from(group.querySelectorAll<HTMLButtonElement>('[role="radio"]'));
      expect(options.filter((option) => option.tabIndex === 0)).toHaveLength(1);
      expect(options.find((option) => option.tabIndex === 0)?.getAttribute('aria-checked')).toBe('true');
    }

    for (const [group, key, expectedName] of [
      [groups[0]!, 'ArrowRight', '语义'],
      [groups[1]!, 'ArrowLeft', '琥珀'],
      [groups[2]!, 'End', '宽松']
    ] as const) {
      const selected = group.querySelector<HTMLButtonElement>('[aria-checked="true"]')!;
      const event = new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true });
      act(() => {
        selected.focus();
        selected.dispatchEvent(event);
      });
      expect(event.defaultPrevented).toBe(true);
      const focused = document.activeElement;
      expect(focused?.getAttribute('aria-label') || focused?.textContent?.trim()).toBe(expectedName);
    }
    expect(events.filter((event) => !event.startsWith('settingsOpen'))).toEqual([
      'diffGranularity:semantic',
      'themeColor:amber',
      'similarDiffLevel:loose'
    ]);
  });

  it('leaves modified navigation keys and the current boundary selection alone', () => {
    const { host, settingsChanges } = mountHeader();
    act(() => host.querySelector<HTMLButtonElement>('.settings-trigger')?.click());
    const selected = host.querySelector<HTMLButtonElement>('.granularity-segmented [aria-checked="true"]')!;
    for (const modifier of ['altKey', 'ctrlKey', 'metaKey'] as const) {
      const event = new KeyboardEvent('keydown', {
        key: 'ArrowLeft',
        [modifier]: true,
        bubbles: true,
        cancelable: true
      });
      act(() => {
        selected.dispatchEvent(event);
      });
      expect(event.defaultPrevented).toBe(false);
    }
    const end = new KeyboardEvent('keydown', { key: 'End', bubbles: true, cancelable: true });
    act(() => {
      selected.dispatchEvent(end);
    });
    expect(end.defaultPrevented).toBe(true);
    expect(settingsChanges).toEqual([]);
  });
});

function mountHeader(
  overrides: Partial<
    UserSettings & { canSwapDocuments: boolean; canResetDocuments: boolean; showGithubLink: boolean }
  > = {},
  events: string[] = []
) {
  const settings: UserSettings = { ...DEFAULT_USER_SETTINGS, ...overrides };
  const settingsChanges: UserSettings[] = [];
  const onSettingsChange = (nextSettings: UserSettings) => {
    settingsChanges.push(nextSettings);
    (Object.keys(settings) as Array<keyof UserSettings>).forEach((key) => {
      if (settings[key] !== nextSettings[key]) events.push(`${key}:${nextSettings[key]}`);
    });
  };
  return {
    ...renders.render(
      <AppHeader
        canSwapDocuments={Boolean(overrides.canSwapDocuments)}
        canResetDocuments={Boolean(overrides.canResetDocuments)}
        showGithubLink={overrides.showGithubLink ?? true}
        settings={settings}
        systemAppearance="light"
        onSettingsChange={onSettingsChange}
        onSwapDocuments={() => events.push('swapDocuments')}
        onResetDocuments={() => events.push('resetDocuments')}
        onSettingsReset={() => events.push('settingsReset')}
        onSettingsOpenChange={(value) => events.push(`settingsOpen:${value}`)}
      />
    ),
    settingsChanges
  };
}
