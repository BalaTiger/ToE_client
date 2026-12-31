import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { playStatImpactSound } from './statImpactSound';

const clip = () => ({ currentTime: 0, pause: vi.fn(), play: vi.fn().mockResolvedValue() });
beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

it.each([30, 50, 60, 90])('places an HP transient at 350ms for a %dms attack', offset => {
  const audio = clip();
  playStatImpactSound(audio, offset, 350);
  vi.advanceTimersByTime(349 - offset);
  expect(audio.play).not.toHaveBeenCalled();
  vi.advanceTimersByTime(1);
  expect(audio.play).toHaveBeenCalledOnce();
  expect(audio.currentTime).toBe(0);
});

it('pauses and resumes the remaining delay or the same SAN clip, without replaying the intro', () => {
  const audio = clip();
  const cue = playStatImpactSound(audio, 90, 460);
  vi.advanceTimersByTime(270);
  cue.setPaused(true);
  vi.advanceTimersByTime(3000);
  cue.setPaused(false);
  vi.advanceTimersByTime(99);
  expect(audio.play).not.toHaveBeenCalled();
  vi.advanceTimersByTime(1);
  expect(audio.play).toHaveBeenCalledOnce();
  audio.currentTime = .05;
  cue.setPaused(true);
  cue.setPaused(false);
  expect(audio.play).toHaveBeenCalledTimes(2);
  expect(audio.currentTime).toBe(.05);
});

it('skips excess SAN lead-in and drops stale delayed hits', () => {
  const audio = clip();
  playStatImpactSound(audio, 800, 460);
  expect(audio.currentTime).toBeCloseTo(.34);
  const late = playStatImpactSound(audio, 60, 350);
  late.cancel();
  vi.advanceTimersByTime(600);
  expect(audio.play).toHaveBeenCalledOnce();
});
