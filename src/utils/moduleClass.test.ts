import { describe, expect, it } from 'vitest';
import { createModuleClass } from './moduleClass';

describe('createModuleClass', () => {
  it('joins semantic and scoped module class names while skipping falsy tokens', () => {
    const cx = createModuleClass({ panel: '_panel_1', active: '_active_2' });

    expect(cx('panel', false, null, undefined, 'plain', 'active')).toBe('panel _panel_1 plain active _active_2');
  });
});
