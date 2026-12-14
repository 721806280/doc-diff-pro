import { describe, expect, it } from 'vitest';
import { StructuralMarkerTracker } from './structuralMarker';

describe('StructuralMarkerTracker', () => {
  it.each(['1.2.3.', '说明２．３、', '第十一、', '(壹2)', '（ＡＢ）', 'IV)', 'a.', '内容(iii)'])(
    'recognizes a structural suffix: %s',
    (text) => {
      const tracker = new StructuralMarkerTracker();
      for (const character of text) tracker.append(character);
      expect(tracker.endsWithMarker()).toBe(true);
    }
  );

  it.each(['word123.', 'Alpha.', 'x(AB)', '(12A)', '说明', '1.2.tail', 'AB.', 'zIV)'])(
    'keeps ordinary text and incomplete markers: %s',
    (text) => {
      const tracker = new StructuralMarkerTracker();
      for (const character of text) tracker.append(character);
      expect(tracker.endsWithMarker()).toBe(false);
    }
  );

  it('handles a long ordinal and resets recognition at a new line', () => {
    const tracker = new StructuralMarkerTracker();
    for (const character of '1'.repeat(5_000) + '.') tracker.append(character);
    expect(tracker.endsWithMarker()).toBe(true);
    tracker.reset();
    expect(tracker.endsWithMarker()).toBe(false);
    for (const character of 'x' + '1'.repeat(5_000) + '.') tracker.append(character);
    expect(tracker.endsWithMarker()).toBe(false);
  });
});
