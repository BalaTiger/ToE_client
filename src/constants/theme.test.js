import { describe, expect, it, vi } from 'vitest';
import { BATTLE_CAMERA_BY_EXPANSION, getBattleCamera, SAILING_WAVE_MS, SAILING_WAVES, SAILING_DURATION_MS } from './theme';
import { GLOBAL_STYLES } from '../components/GlobalStyles';

vi.mock('../utils/url', () => ({ buildPublicUrl: path => path }));

describe('theme-bound exploration camera', () => {
  it.each([
    [1600, 1000], [1900, 1000], [1280, 720], [844, 390], [390, 844],
  ])('keeps the visible sea horizon stationary through cover and zoom at %i × %i', (width, height) => {
    const camera = getBattleCamera('群星呼唤', { width, height });
    const coverScale = Math.max(width / 1597, height / 985);
    const coveredHeight = 985 * coverScale;
    const horizon = (height - coveredHeight) / 2 + coveredHeight * 0.32;
    const origin = Number.parseFloat(camera.origin.split(' ')[1]) / 100 * height;
    expect(origin).toBeCloseTo(horizon, 3);
    for (const scale of [1, 1.11, 1.24]) {
      expect(origin + (horizon - origin) * scale).toBeCloseTo(horizon, 3);
    }
    // The cover geometry above is valid for a viewport-sized scroll background.
    expect(camera).toMatchObject({ inset: '0px', attachment: 'scroll' });
  });

  it('preserves every other theme and the unknown-theme walking fallback', () => {
    for (const theme of ['地神的潜影', '先贤的馈赠', '析骨为柴', 'unknown']) {
      expect(getBattleCamera(theme, { width: 1900, height: 1000 })).toBe(BATTLE_CAMERA_BY_EXPANSION['地神的潜影']);
    }
    expect(getBattleCamera('群星呼唤')).toBe(BATTLE_CAMERA_BY_EXPANSION['群星呼唤']);
  });

  it('advances a full step on each bow wave without backing up or moving the horizon', () => {
    const sea = GLOBAL_STYLES.split('@keyframes toeDrawBackgroundSea')[1].split('@keyframes')[0];
    const stops = [...sea.matchAll(/([\d.]+)%\s*\{[^}]*scale\(([\d.]+)\)/g)];
    expect(stops.map(match => Number(match[2]))).toEqual([1, 1.08, 1.16, 1.24]);
    expect(stops).toHaveLength(SAILING_WAVES + 1);
    stops.forEach(([, percent], i) => expect(Number(percent) * SAILING_DURATION_MS / 100).toBeCloseTo(i * SAILING_WAVE_MS, 1));
    expect(GLOBAL_STYLES).toContain('animation-duration:2760ms');
    expect(GLOBAL_STYLES).toContain('--toe-sailing-wave:920ms');
    expect(GLOBAL_STYLES).toContain('--toe-sailing-waves:3');
    expect(sea).not.toMatch(/translate|rotate/);
    expect(GLOBAL_STYLES).toContain('2.76s ease-in-out both');
  });
});
