import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DiceFace } from './DiceFace';
import { DiceRollAnim } from './GenericAnimOverlay';

beforeEach(() => vi.stubGlobal('window', { __PUBLIC_BASE__: '/' }));
afterEach(() => vi.unstubAllGlobals());

describe('engraved dice presentation', () => {
  it('draws exactly the declared number of pips for all six results', () => {
    for (let value = 1; value <= 6; value++) {
      const markup = renderToStaticMarkup(<DiceFace value={value} />);
      expect(markup.match(/data-dice-pip="true"/g)).toHaveLength(value);
      expect(markup).toContain(`aria-label="骰子 ${value} 点"`);
      expect(markup).not.toMatch(/[⚀-⚅]/u);
    }
  });

  it('keeps the single-die sentinel out of the rendered roll', () => {
    const single = renderToStaticMarkup(<DiceRollAnim anim={{ d1: 4, d2: 0, rollerName: '你' }} />);
    const double = renderToStaticMarkup(<DiceRollAnim anim={{ d1: 4, d2: 6, rollerName: '你' }} />);
    expect(single.match(/class="toe-die-cube"/g)).toHaveLength(1);
    expect(single).not.toContain('data-dice-value="0"');
    expect(double.match(/class="toe-die-cube"/g)).toHaveLength(2);
    expect(double).toContain('掷出 4、6 点');
    const faces = [...double.matchAll(/data-dice-value="(\d)"/g)].map(match => Number(match[1]));
    expect(faces).toHaveLength(12);
    expect([faces[0], faces[6]]).toEqual([4, 6]);
    for (let i = 0; i < faces.length; i += 2) expect(faces[i] + faces[i + 1]).toBe(7);
  });
});
