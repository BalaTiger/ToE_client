// Align the selected clip's attack with the visual cue. Long SAN intros
// can start partway through the source. Short HP transients wait instead.
export function playStatImpactSound(audio, offsetMs, impactMs) {
  let remaining = Math.max(0, impactMs - offsetMs);
  let timer, scheduledAt, paused = false, started = false, cancelled = false;
  const start = () => {
    if (cancelled || paused) return;
    try {
      if (!started) {
        audio.pause();
        audio.currentTime = Math.max(0, offsetMs - impactMs) / 1000;
        started = true;
      }
      audio.play().catch(() => {});
    } catch { /* An unavailable sound must never hold up a stat cue. */ }
  };
  const schedule = () => {
    scheduledAt = performance.now();
    if (remaining > 0) timer = setTimeout(start, remaining);
    else start();
  };
  schedule();
  return {
    setPaused(next) {
      if (cancelled || next === paused) return;
      paused = next;
      if (started) {
        if (paused) audio.pause();
        else if (!audio.ended) start();
      } else if (paused) {
        clearTimeout(timer);
        remaining = Math.max(0, remaining - (performance.now() - scheduledAt));
      } else schedule();
    },
    cancel() {
      // A hit that already sounded can decay after the queue advances.
      cancelled = true;
      clearTimeout(timer);
    },
  };
}
