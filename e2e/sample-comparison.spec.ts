import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { PDFDict, PDFDocument, PDFName, PDFStream, PageSizes } from 'pdf-lib';

test('downloads the sample comparison directly as a landscape PDF', async ({ page }) => {
  const mobile = test.info().project.name.startsWith('mobile');
  if (mobile) await page.emulateMedia({ colorScheme: 'dark' });
  await page.goto('./');
  await page.locator('.local-processing-strip button').click();

  await expect(page.locator('.floating-navigator')).toBeVisible({ timeout: 30_000 });
  await expect(page.locator('.docx-render-content')).toHaveCount(2);
  await expect(page.locator('.summary-chip.similarity')).toHaveCount(1);
  await expect(page.locator('.warning-chip').first()).toBeVisible();

  const exportButton = page.locator('.nav-triggers .btn-action-nav--next + .navigator-export');
  await expect(exportButton).toBeVisible();
  for (const width of mobile ? [600, 414, 320] : [null]) {
    if (width !== null) await page.setViewportSize({ width, height: 844 });
    expect(
      await exportButton.evaluate((button) => {
        const controls = button.closest('.navigator-controls')!;
        const next = button.previousElementSibling!.getBoundingClientRect();
        const action = button.getBoundingClientRect();
        const row = button.parentElement!.getBoundingClientRect();
        const progress = controls.querySelector('.diff-progress')!.getBoundingClientRect();
        const gap = parseFloat(getComputedStyle(controls).columnGap);
        return (
          Math.abs(action.top - next.top) < 1 &&
          next.right <= action.left &&
          action.right <= controls.getBoundingClientRect().right + 1 &&
          Math.abs(progress.top + progress.height / 2 - (action.top + action.height / 2)) < 1 &&
          Math.abs(row.left - progress.right - gap) < 1
        );
      })
    ).toBe(true);
    const percentage = page.locator('.diff-progress-meta strong');
    if (width === 320) await expect(percentage).toBeHidden();
    else await expect(percentage).toBeVisible();
  }

  const downloading = page.waitForEvent('download');
  await exportButton.click();
  const download = await downloading;
  expect(download.suggestedFilename()).toMatch(/^sample-baseline_vs_sample-revised_comparison_\d{8}-\d{6}-\d{3}\.pdf$/);
  const pdf = await PDFDocument.load(await readFile(await download.path()));
  expect(pdf.getPageCount()).toBeGreaterThan(1);
  const [height, width] = PageSizes.A4;
  for (const sheet of pdf.getPages()) {
    expect(sheet.getSize()).toEqual({ width, height });
  }
  expect(await paymentChartVisible(page, pdf)).toEqual([true, true]);
  await expect(exportButton).toBeEnabled();
});

test('continues a row taller than a page across PDF pages', async ({ page }) => {
  await page.goto('./');
  const inputs = page.locator('input[type="file"]');
  await inputs.nth(0).setInputFiles(resolve('e2e/fixtures/long-table-semantic-original.docx'));
  await inputs.nth(1).setInputFiles(resolve('e2e/fixtures/long-table-semantic-revised.docx'));

  const downloading = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Export', exact: true }).click();
  const pdf = await PDFDocument.load(await readFile(await (await downloading).path()));
  expect(pdf.getPageCount()).toBeGreaterThan(1);
});

async function paymentChartVisible(page: Page, pdf: PDFDocument): Promise<boolean[]> {
  const rasters = pdf.getPages().flatMap((sheet) => {
    const images = sheet.node.Resources()!.lookup(PDFName.of('XObject'), PDFDict);
    return images.keys().map((key) => Buffer.from(images.lookup(key, PDFStream).getContents()).toString('base64'));
  });
  return page.evaluate(async (rasters) => {
    const canvas = document.createElement('canvas');
    canvas.width = 320;
    canvas.height = 226;
    const context = canvas.getContext('2d', { willReadFrequently: true })!;
    const visible = [false, false];
    for (const bytes of rasters) {
      const image = new Image();
      image.src = 'data:image/jpeg;base64,' + bytes;
      await image.decode();
      context.drawImage(image, 0, 0, canvas.width, canvas.height);
      for (let pane = 0; pane < visible.length; pane++) {
        if (visible[pane]) continue;
        const pixels = context.getImageData(pane * 160, 25, 160, 187).data;
        let matching = 0;
        for (let pixel = 0; pixel < pixels.length; pixel += 4) {
          // The payment chart uses #2894bc for the go-live payment bar.
          if (
            Math.abs(pixels[pixel]! - 40) < 14 &&
            Math.abs(pixels[pixel + 1]! - 148) < 14 &&
            Math.abs(pixels[pixel + 2]! - 188) < 14
          )
            matching++;
        }
        visible[pane] = matching >= 100;
      }
      if (visible.every(Boolean)) break;
    }
    return visible;
  }, rasters);
}

/**
 * Contract figures illustrate their neighboring clauses while demonstrating
 * modified payments, an unchanged service chain, a removed acceptance rule and
 * a newly added data-incident response obligation.
 */
test('shows every kind of figure difference in the sample comparison', async ({ page }) => {
  await page.goto('./');
  await page.locator('.local-processing-strip button').click();
  await expect(page.locator('.floating-navigator')).toBeVisible({ timeout: 30_000 });

  const baseline = page.locator('.view-dock-panel').first();
  const revised = page.locator('.view-dock-panel').last();

  // The revised payment chart and the removed acceptance flow.
  await expect(baseline.locator('del[data-diff-image] img')).toHaveCount(2);
  // The revised payment chart and the added incident-response diagram.
  await expect(revised.locator('ins[data-diff-image] img')).toHaveCount(2);

  // The chart appears on both sides under one difference id: the same figure,
  // revised, rather than one removed beside one added.
  const revisedChartId = await baseline
    .locator('del[data-diff-image]:has(img[data-ddv-image-change="revised"])')
    .getAttribute('data-diff-id');
  await expect(revised.locator(`ins[data-diff-image][data-diff-id="${revisedChartId}"]`)).toHaveCount(1);

  // The service chain is byte-identical — six figures rendered, four marked.
  await expect(page.locator('.docx-render-content img')).toHaveCount(6);

  // Each figure belongs beside its contract clause, with enough source pixels
  // for a readable enlarged preview rather than a stretched thumbnail.
  for (const [pane, sections] of [
    [baseline, ['第一条服务范围', '第二条交付与验收', '第三条费用与支付']],
    [revised, ['第一条服务范围', '第三条费用与支付', '第五条数据安全与保密']]
  ] as const) {
    const figures = await pane.locator('.docx-render-content img').evaluateAll((images) =>
      images.map((image) => {
        const root = image.closest('.docx-render-content');
        let block: Element = image;
        while (block.parentElement && block.parentElement !== root) block = block.parentElement;
        let heading = block.previousElementSibling;
        while (heading && !heading.matches('h2')) heading = heading.previousElementSibling;
        return {
          section: heading?.textContent?.replace(/\s/g, ''),
          // Lazy off-screen images have no decoded surface yet. The parser
          // reserves their dimensions from the verified container header.
          width: (image as HTMLImageElement).naturalWidth || Number(image.getAttribute('width'))
        };
      })
    );
    expect(figures.map((figure) => figure.section)).toEqual(sections);
    expect(figures.every((figure) => figure.width >= 1500)).toBe(true);
  }

  // Every marked figure carries the label the review list previews it by. The
  // word in front of the dimensions is localized, so only the shape is asserted.
  await expect(baseline.locator('del[data-diff-image]').first()).toHaveAttribute('data-diff-image', /\S+ \d+×\d+/);
});

test('opens a full-size preview without losing image-difference focus', async ({ page }) => {
  await page.goto('./');
  await page.locator('.local-processing-strip button').click();
  await expect(page.locator('.floating-navigator')).toBeVisible({ timeout: 30_000 });

  const image = page.locator('del[data-diff-image] img[data-ddv-image-change="revised"]').first();
  const source = await image.getAttribute('src');
  await image.click();

  const preview = page.locator('.image-preview-overlay');
  await expect(preview).toBeVisible();
  await expect(preview.locator('.image-preview-difference-canvas')).toBeVisible();
  await page.getByRole('button', { name: /^(差异叠加|Difference overlay)$/ }).click();
  await expect(preview.locator('.image-preview-pane[data-side="A"] .image-preview-image')).toHaveAttribute(
    'src',
    source ?? ''
  );
  await expect(preview.locator('.image-preview-image')).toHaveCount(2);
  await expect(page.locator('del[data-diff-image].focus-diff')).toHaveCount(1);

  await page.keyboard.press('Escape');
  await expect(preview).toBeHidden();
});

/**
 * The native equation and VML text box survive conversion. Word/WPS may also
 * save a DrawingML alternative and an empty image marker for that same text
 * box; neither is another piece of missing content.
 */
test('retains centered equations without reporting them as missing content', async ({ page }) => {
  await page.goto('./');
  await page.locator('.local-processing-strip button').click();
  await expect(page.locator('.floating-navigator')).toBeVisible({ timeout: 30_000 });

  await expect(page.locator('.warning-chip.uncomparable')).toHaveCount(0);
  const equations = page.locator('.docx-render-content math');
  await expect(equations).toHaveCount(2);
  for (const equation of await equations.all()) {
    await expect(equation).toContainText('阶段付款金额');
    await expect(equation.locator('..')).toHaveCSS('text-align', 'center');
  }
  await expect(page.locator('.docx-render-content math ins, .docx-render-content math del')).toHaveCount(0);
  const archiveNote = '履约资料：源代码、部署包、测试报告与验收记录应完整归档。';
  await expect(page.locator('.docx-render-content')).toContainText([archiveNote, archiveNote]);
});

test('keeps one active document pane on mobile', async ({ page, isMobile }) => {
  test.skip(!isMobile, 'Mobile layout only');
  await page.goto('./');
  await page.locator('.local-processing-strip button').click();
  await expect(page.locator('.mobile-pane-switch')).toBeVisible({ timeout: 30_000 });

  const revised = page.locator('.mobile-pane-switch__option.is-revised');
  await revised.click();
  await expect(revised).toHaveAttribute('aria-checked', 'true');
  await expect(page.locator('.view-dock-panel.mobile-pane-active')).toHaveCount(1);
});

/**
 * Scroll sync writes the follower's `scrollTop` on every frame. When the panes
 * carried `scroll-behavior: smooth`, each write restarted an animation: the
 * follower fired several scroll events per driver event, fell hundreds of
 * pixels behind, and slid on for most of a second after the reader stopped.
 */
test('keeps the follower pane in step with the scrolled pane', async ({ page, isMobile }) => {
  test.skip(isMobile, 'Only one pane is visible below the mobile breakpoint');
  await page.goto('./');
  await page.locator('.local-processing-strip button').click();
  await expect(page.locator('.floating-navigator')).toBeVisible({ timeout: 30_000 });

  const panes = page.locator('.render-viewport');
  await panes.evaluateAll((elements) => {
    const counts = [0, 0];
    elements.forEach((element, index) => element.addEventListener('scroll', () => counts[index]!++));
    (window as unknown as { scrollCounts: number[] }).scrollCounts = counts;
  });

  const box = await panes.first().boundingBox();
  await page.mouse.move(box!.x + box!.width / 2, box!.y + box!.height / 2);
  const steps = 8;
  const delta = 120;
  const sourceTop = () => panes.first().evaluate((element) => element.scrollTop);
  const targetTop = await panes
    .first()
    .evaluate(
      (element, distance) => Math.min(element.scrollTop + distance, element.scrollHeight - element.clientHeight),
      steps * delta
    );
  for (let step = 0; step < steps; step++) {
    await page.mouse.wheel(0, delta);
    await page.waitForTimeout(50);
  }
  // mouse.wheel resolves before WebKit applies every wheel event. Wait for the
  // source to finish, then allow one frame for the follower's scroll sync.
  await expect.poll(sourceTop, { intervals: [16] }).toBe(targetTop);
  await page.evaluate(() => new Promise<void>((resolve) => requestAnimationFrame(() => resolve())));

  const followerTop = () => panes.last().evaluate((element) => element.scrollTop);
  const settledTop = await followerTop();
  expect(settledTop).toBeGreaterThan(0);
  // Nothing left animating once the reader has stopped.
  await page.waitForTimeout(500);
  expect(await sourceTop()).toBe(targetTop);
  expect(await followerTop()).toBe(settledTop);

  const [driver, follower] = await page.evaluate(() => (window as unknown as { scrollCounts: number[] }).scrollCounts);
  expect(follower).toBeLessThanOrEqual(driver! + 2);
});
