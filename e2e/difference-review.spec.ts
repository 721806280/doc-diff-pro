import { expect, test, type Page } from '@playwright/test';

const SETTINGS_KEY = 'doc-diff-settings';

/**
 * Seeds user settings before the app boots. Difference ignore is off by
 * default, and driving the settings panel for every test would test the panel
 * rather than the review workflow.
 */
async function seedSettings(page: Page, settings: Record<string, unknown>): Promise<void> {
  await page.addInitScript(
    ([key, value]) => {
      window.localStorage.setItem(key as string, JSON.stringify(value));
    },
    [SETTINGS_KEY, settings]
  );
}

async function loadSampleComparison(page: Page): Promise<void> {
  await page.goto('./');
  await page.locator('.local-processing-strip button').click();
  await expect(page.locator('.floating-navigator')).toBeVisible({ timeout: 30_000 });
}

/** The progressbar publishes the active difference as aria-valuenow. */
function activeDiffPosition(page: Page) {
  return page.locator('.diff-progress');
}

test.describe('difference review', () => {
  test.beforeEach(async ({ page }) => {
    await seedSettings(page, {
      diffGranularity: 'char',
      enableDiffIgnore: true,
      enableSimilarDiffs: true,
      showTableHints: true,
      showDiffMap: true,
      syncScroll: true
    });
  });

  test('steps through differences with Alt+ArrowDown and Alt+ArrowUp', async ({ page }) => {
    await loadSampleComparison(page);

    const position = activeDiffPosition(page);
    await expect(position).toHaveAttribute('aria-valuenow', '1');

    await page.keyboard.press('Alt+ArrowDown');
    await expect(position).toHaveAttribute('aria-valuenow', '2');

    // Keyboard focus and an accessible name travel with the navigation, so a
    // screen reader announces what was moved to rather than just a scroll.
    const focused = page.locator('[data-diff-id].focus-diff:focus');
    await expect(focused).toHaveCount(1);
    await expect(focused).toHaveAttribute('role', 'group');
    await expect(focused).toHaveAttribute('aria-label', /2/);

    await page.keyboard.press('Alt+ArrowDown');
    await expect(position).toHaveAttribute('aria-valuenow', '3');

    await page.keyboard.press('Alt+ArrowUp');
    await expect(position).toHaveAttribute('aria-valuenow', '2');
  });

  test('moves between differences with the previous and next buttons', async ({ page }) => {
    await loadSampleComparison(page);

    const position = activeDiffPosition(page);
    await page.locator('.btn-action-nav--next').click();
    await expect(position).toHaveAttribute('aria-valuenow', '2');

    await page.locator('.btn-action-nav--previous').click();
    await expect(position).toHaveAttribute('aria-valuenow', '1');
  });

  // Regression guard: the ignore popover used to appear only after a direct
  // click, because the visibility predicate was fed an array index instead of
  // a bounding rect whenever no preferred element had been recorded.
  test('shows the ignore popover after keyboard navigation', async ({ page }) => {
    await loadSampleComparison(page);

    await page.keyboard.press('Alt+ArrowDown');

    await expect(page.locator('.diff-action-popover')).toBeVisible();
  });

  test('ignores and restores a difference', async ({ page }) => {
    await loadSampleComparison(page);

    // aria-valuemax carries the active difference count, which is what
    // ignoring and restoring changes. aria-valuenow also moves, so comparing
    // the rendered "n/m" text would be comparing two moving parts.
    const progress = activeDiffPosition(page);
    const before = await progress.getAttribute('aria-valuemax');

    await page.locator('.diff-action-popover__button--main').first().click();
    await expect(progress).not.toHaveAttribute('aria-valuemax', before ?? '');

    // The restore control lives in the ignored-difference dialog.
    await page.locator('.summary-chip.ignored').click();
    await page.locator('.ignored-diff-restore-all').click();

    await expect(progress).toHaveAttribute('aria-valuemax', before ?? '');
  });

  test('toggles ignore with the I shortcut', async ({ page }) => {
    await loadSampleComparison(page);

    // The shortcut is only armed once a difference is active. The popover is
    // rendered under the same condition, so waiting for it removes the race
    // between the navigator appearing and the active difference committing.
    await expect(page.locator('.diff-action-popover')).toBeVisible();

    const progress = activeDiffPosition(page);
    const before = await progress.getAttribute('aria-valuemax');

    await page.keyboard.press('i');

    await expect(progress).not.toHaveAttribute('aria-valuemax', before ?? '');
  });

  for (const mode of ['contenteditable', 'plaintext-only', 'shadow-input']) {
    test(`keeps editing keys in a same-page ${mode} editor`, async ({ page }) => {
      await loadSampleComparison(page);
      await page.evaluate((mode) => {
        const host = document.createElement('div');
        host.style.cssText =
          'position:fixed;left:12px;bottom:12px;width:180px;min-height:32px;background:white;z-index:2000;';
        const editor = document.createElement(mode === 'shadow-input' ? 'input' : 'div');
        editor.setAttribute('role', 'textbox');
        editor.setAttribute('aria-label', 'Host editor');
        if (mode !== 'shadow-input') editor.setAttribute('contenteditable', mode === 'contenteditable' ? '' : mode);
        editor.style.cssText = 'min-height:32px;width:180px;';
        if (mode === 'shadow-input') host.attachShadow({ mode: 'open' }).append(editor);
        else host.append(editor);
        document.body.append(host);
      }, mode);
      await page.getByRole('textbox', { name: 'Host editor' }).click();
      await page.keyboard.press('i');
      await page.keyboard.press('Alt+ArrowDown');
      await expect(page.locator('.summary-chip.ignored')).toHaveCount(0);
      await expect(activeDiffPosition(page)).toHaveAttribute('aria-valuenow', '1');
    });
  }

  test('jumps to a difference from the difference map', async ({ page, isMobile }) => {
    test.skip(isMobile, 'The difference map is hidden below 820px');
    await loadSampleComparison(page);

    const markers = page.locator('.diff-map__marker');
    await expect(markers.first()).toBeVisible();
    await expect(markers.first()).toHaveAttribute('aria-current', 'true');

    // Markers are 16x12 dots positioned by percentage, so a coordinate-based
    // click can land on an overlapping neighbour even with force. Dispatch on
    // the element itself. The map lists only differences it could place, so
    // assert against the marker rather than assuming nth marker == nth diff.
    const third = markers.nth(2);
    await third.dispatchEvent('click');

    await expect(third).toHaveAttribute('aria-current', 'true');
    await expect(markers.first()).not.toHaveAttribute('aria-current', 'true');
  });

  // The contacts table in the samples differs by exactly one whole inserted
  // row, which is the shape the structure resolver reports on. If a future
  // sample edit disturbs the surrounding rows, the resolver goes quiet and
  // this test is what says so.
  test('shows a table structure hint for an inserted row', async ({ page, isMobile }) => {
    // The inserted row lives in the revised pane, and narrow screens render
    // only one pane at a time, so it is genuinely not clickable there.
    test.skip(isMobile, 'Only one pane is visible below the mobile breakpoint');
    // Seed once in beforeEach: Playwright does not guarantee the order of
    // multiple init scripts, so a second one could silently lose this setting.
    await page.clock.install({ time: new Date('2026-01-01T00:00:00Z') });
    await loadSampleComparison(page);

    // Pause before opening the tip so slow WebKit actionability checks cannot
    // race its three-second dismiss timer. Let initial page loading run normally.
    await page.clock.pauseAt(new Date('2026-01-01T01:00:00Z'));

    const inserted = page.locator('table ins[data-diff-id]').last();
    await inserted.scrollIntoViewIfNeeded();
    await inserted.click();

    const tip = page.locator('.table-hint-tip');
    await expect(tip).toBeVisible();
    await expect(page.locator('.table-structure-diff').first()).toBeVisible();

    // The tip auto-dismisses; a pointer resting on it holds it open.
    await tip.hover();
    await page.clock.fastForward(3600);
    await expect(tip).toBeVisible();

    await page.mouse.move(10, 10);
    await expect(tip).toBeHidden();
  });
});

test.describe('narrow screens', () => {
  test.beforeEach(async ({ page }) => {
    await seedSettings(page, { enableDiffIgnore: true, showDiffMap: true, syncScroll: true });
  });

  test('keeps the active difference when switching panes', async ({ page, isMobile }) => {
    test.skip(!isMobile, 'Mobile layout only');
    await loadSampleComparison(page);

    await page.keyboard.press('Alt+ArrowDown');
    const position = activeDiffPosition(page);
    await expect(position).toHaveAttribute('aria-valuenow', '2');

    await page.locator('.mobile-pane-switch__option.is-revised').click();

    await expect(position).toHaveAttribute('aria-valuenow', '2');
    await expect(page.locator('.view-dock-panel.mobile-pane-active')).toHaveCount(1);
  });
});
