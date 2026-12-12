import { describe, expect, it } from 'vitest';
import { createComparisonPdfFileName } from './comparisonPdfFileName';

const time = new Date(2026, 11, 12, 17, 45, 30, 123);
const stamp = '20261212-174530-123';

describe('comparison PDF file names', () => {
  it('identifies both versions with a local timestamp', () => {
    expect(createComparisonPdfFileName('contract-v1.docx', 'contract-v2.DOCX', 'comparison', time)).toBe(
      `contract-v1_vs_contract-v2_comparison_${stamp}.pdf`
    );
  });

  it('preserves Chinese names and the localized report label', () => {
    expect(createComparisonPdfFileName('采购合同（原稿）.docx', '采购合同（修订）.docx', '比对结果', time)).toBe(
      `采购合同（原稿）_vs_采购合同（修订）_比对结果_${stamp}.pdf`
    );
  });

  it('includes an identical document name once', () => {
    expect(createComparisonPdfFileName('合同.docx', '合同.DOCX', '比对结果', time)).toBe(`合同_比对结果_${stamp}.pdf`);
  });

  it('cleans unsafe characters and trailing punctuation', () => {
    expect(createComparisonPdfFileName('A:/bad?\n .DOCX', 'B\\new*.docx', 'comparison', time)).toBe(
      `A-bad_vs_B-new_comparison_${stamp}.pdf`
    );
  });

  it('uses pane names when both source stems are unusable', () => {
    expect(createComparisonPdfFileName('.docx', '<>:*?.DOCX', 'comparison', time)).toBe(
      `A_vs_B_comparison_${stamp}.pdf`
    );
  });

  it('bounds UTF-8 length while retaining both version suffixes', () => {
    const title = '采购合同'.repeat(80);
    const name = createComparisonPdfFileName(`${title}_v1.docx`, `${title}_v2.docx`, '比对结果', time);
    expect(new TextEncoder().encode(name).length).toBeLessThanOrEqual(200);
    expect(name).toMatch(/^采购合同.*….*_v1_vs_采购合同.*….*_v2_比对结果_20261212-174530-123\.pdf$/);
  });

  it('reuses a short source name’s space before shortening the other name', () => {
    const revised = 'revised'.repeat(15);
    expect(createComparisonPdfFileName('A.docx', `${revised}.docx`, 'comparison', time)).toBe(
      `A_vs_${revised}_comparison_${stamp}.pdf`
    );
  });

  it('keeps long emoji names valid without splitting surrogate pairs', () => {
    const title = '😀'.repeat(100);
    const name = createComparisonPdfFileName(`${title}-v1.docx`, `${title}-v2.docx`, 'comparison', time);
    expect(name.isWellFormed()).toBe(true);
    expect(new TextEncoder().encode(name).length).toBeLessThanOrEqual(200);
    expect(name).toContain('-v1_vs_');
    expect(name).toContain('-v2_comparison_');
  });

  it('distinguishes exports made within the same second', () => {
    const later = new Date(time.getTime() + 1);
    expect(createComparisonPdfFileName('A.docx', 'B.docx', 'comparison', later)).not.toBe(
      createComparisonPdfFileName('A.docx', 'B.docx', 'comparison', time)
    );
  });
});
