import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { playPanelImpacts } from './panelImpact';

const track = { animate: vi.fn() };
const value = { animate: vi.fn() };
const portrait = { animate: vi.fn() };
const panel = {
  getBoundingClientRect: () => ({ left: 650, top: 350, width: 100, height: 100 }),
  querySelector: vi.fn(selector => selector.endsWith('.toe-stat-track') ? track : selector.endsWith(':last-child') ? value : portrait),
  animate: vi.fn(),
};

describe('local stat animation', () => {
  beforeEach(() => {
    vi.stubGlobal('window', { innerWidth: 1000, innerHeight: 800 });
    vi.stubGlobal('document', { querySelector: selector => selector === '[data-death-panel="2"]' ? panel : null });
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.clearAllMocks();
  });

  it('directs HP recoil away from the centre, then restores the seat', () => {
    const effects = playPanelImpacts({ type: 'HP_DAMAGE', hitIndices: [1, 2] });
    expect(effects).toHaveLength(3);
    expect(panel.querySelector).toHaveBeenCalledWith('[data-stat-label="HP"] .toe-stat-track');
    const [frames, timing] = panel.animate.mock.calls[0];
    expect(timing.delay).toBe(350);
    expect(frames[1].translate).toBe('7.5px 0px');
    expect(value.animate.mock.calls[0][1].delay).toBe(350);
    expect(track.animate.mock.calls[0][0][0].filter).toContain('brightness(2.7)');
    expect(frames.at(-1).translate).toBe('0px 0px');
    expect(portrait.animate).not.toHaveBeenCalled();
  });

  it('uses the SAN impact delay for both the track and portrait, leaving the seat still', () => {
    playPanelImpacts({ type: 'SAN_DAMAGE', hitIndices: [2] });
    expect(panel.querySelector).toHaveBeenCalledWith('[data-stat-label="SAN"] .toe-stat-track');
    for (const target of [track, portrait, value]) expect(target.animate.mock.calls[0][1].delay).toBe(460);
    expect(panel.animate).not.toHaveBeenCalled();
  });

  it.each(['HP_DAMAGE', 'SAN_DAMAGE', 'HP_HEAL', 'SAN_HEAL'])('respects a zero queue offset and reduced motion for %s', type => {
    const effects = playPanelImpacts({ type, hitIndices: [2], impactAtMs: 0 }, true);
    expect(effects).toHaveLength(1);
    expect(track.animate.mock.calls[0][1].delay).toBe(0);
    expect(value.animate).not.toHaveBeenCalled();
    expect(panel.animate).not.toHaveBeenCalled();
    expect(portrait.animate).not.toHaveBeenCalled();
  });
});
