import { useCallback, useEffect, useRef, useState } from 'react';
import { _getZoomCompensatedRect } from '../utils/dom';
import { captureDeathPanelSnapshot, DEATH_SNAPSHOT_TIMEOUT_MS } from '../utils/deathPanelSnapshot';
import { impactTime, playPanelImpacts } from '../components/anim/panelImpact';
import { useTimerSet } from './useTimerSet';

const PETRIFY_PANEL_CLEAR_MS = 3800;

export function useDamageAnimationEffects({ anim, paused = false, onGuillotineReady, playHpDamageSound, playSanDamageSound, playHpRecoverSound, playSanRecoverSound, playGuillotineDeathSound, playPetrifyDeathSound }) {
  const localEffects = useRef([]);
  const damageSound = useRef(null);
  useEffect(() => {
    const animations = playPanelImpacts(anim, window.matchMedia?.('(prefers-reduced-motion: reduce)').matches);
    localEffects.current = animations;
    return () => animations.forEach(animation => animation.cancel());
  }, [anim]);
  useEffect(() => {
    for (const animation of localEffects.current) {
      if (paused && animation.playState === 'running') animation.pause();
      else if (!paused && animation.playState === 'paused') animation.play();
    }
  }, [anim, paused]);

  const [damage, setDamage] = useState(null);
  const [guillotineTargets, setGuillotineTargets] = useState([]);
  const [petrifyTargets, setPetrifyTargets] = useState([]);
  const [hpHealIndices, setHpHealIndices] = useState([]);
  const [sanHealIndices, setSanHealIndices] = useState([]);
  const [preparedGuillotine, setPreparedGuillotine] = useState(null);
  const deathCaptureAbortRef = useRef(null);
  const guillotineStartedRef = useRef(null);
  const { addTimer, clearTimers } = useTimerSet();

  const clearDamageAnimations = useCallback(() => {
    deathCaptureAbortRef.current?.abort();
    deathCaptureAbortRef.current = null;
    guillotineStartedRef.current = null;
    clearTimers();
    setDamage(null);
    setGuillotineTargets([]);
    setPetrifyTargets([]);
    setHpHealIndices([]);
    setSanHealIndices([]);
    setPreparedGuillotine(null);
  }, [clearTimers]);

  useEffect(() => clearDamageAnimations, [clearDamageAnimations]);

  useEffect(() => {
    let cancelled = false;
    let raf1 = 0;
    let raf2 = 0;
    const schedule = (fn) => {
      raf1 = requestAnimationFrame(() => {
        raf2 = requestAnimationFrame(() => {
          if (!cancelled) fn();
        });
      });
    };
    const cleanupRaf = () => {
      cancelled = true;
      cancelAnimationFrame(raf1);
      cancelAnimationFrame(raf2);
    };

    if (!anim) {
      schedule(clearDamageAnimations);
      return cleanupRaf;
    }

    if (['HP_DAMAGE', 'SAN_DAMAGE'].includes(anim.type) && anim.hitIndices?.length) {
      const hp = anim.type === 'HP_DAMAGE';
      const impact = impactTime(anim);
      const started = performance.now();
      const playDamage = hp ? playHpDamageSound : playSanDamageSound;
      const cue = playDamage?.({ impactDelayMs: impact });
      damageSound.current = cue;
      schedule(() => {
        const impactMs = localEffects.current.length ? impact : Math.max(0, impact - (performance.now() - started));
        const pts = anim.hitIndices.flatMap(pi => {
          const panel = document.querySelector(`[data-death-panel="${pi}"]`);
          if (!panel) return [];
          const anchor = panel.querySelector('.toe-coastal-portrait img') || panel;
          const r = _getZoomCompensatedRect(anchor);
          return [{ pi, cx: r.left + r.width / 2, cy: r.top + r.height / 2, impactMs,
            size: Math.min(180, Math.max(84, r.width * 2.1)), animKey: `${anim._playbackId ?? started}-${pi}` }];
        });
        setDamage({ anim, targets: pts });
      });
      return () => {
        cleanupRaf();
        damageSound.current = null;
        if (typeof cue === 'function') cue();
        else cue?.cancel?.();
      };
    }

    if (anim.type === 'HP_HEAL' && anim.hitIndices?.length) {
      playHpRecoverSound?.();
      schedule(() => {
        setHpHealIndices(anim.hitIndices);
        addTimer(() => setHpHealIndices([]), 1300);
      });
      return cleanupRaf;
    }

    if (anim.type === 'SAN_HEAL' && anim.hitIndices?.length) {
      playSanRecoverSound?.();
      schedule(() => {
        setSanHealIndices(anim.hitIndices);
        addTimer(() => setSanHealIndices([]), 1300);
      });
      return cleanupRaf;
    }

    if (anim.type === 'HP_SAN_HEAL' && anim.hitIndices?.length) {
      playHpRecoverSound?.();
      playSanRecoverSound?.();
      schedule(() => {
        setHpHealIndices(anim.hitIndices);
        setSanHealIndices(anim.hitIndices);
        addTimer(() => setHpHealIndices([]), 1300);
        addTimer(() => setSanHealIndices([]), 1300);
      });
      return cleanupRaf;
    }

    if (anim.type === 'GUILLOTINE' && anim.hitIndices?.length) {
      const abort = new AbortController();
      deathCaptureAbortRef.current = abort;
      schedule(async () => {
        const pts = await Promise.all(anim.hitIndices.map(idx => captureDeathPanelSnapshot(idx, {
          signal: abort.signal,
          timeoutMs: DEATH_SNAPSHOT_TIMEOUT_MS,
        })));
        if (!cancelled && !abort.signal.aborted) {
          setPreparedGuillotine({ anim, targets: pts.filter(Boolean), signal: abort.signal });
        }
      });
      return () => {
        cleanupRaf();
        abort.abort();
        if (deathCaptureAbortRef.current === abort) deathCaptureAbortRef.current = null;
      };
    }

    if (anim.type === 'PETRIFY_DEATH' && anim.hitIndices?.length) {
      playPetrifyDeathSound?.();
      schedule(async () => {
        const pts = await Promise.all(anim.hitIndices.map(idx => captureDeathPanelSnapshot(idx)));
        if (!cancelled) setPetrifyTargets(pts.filter(Boolean));
        addTimer(() => setPetrifyTargets([]), PETRIFY_PANEL_CLEAR_MS);
      });
      return cleanupRaf;
    }

    if (anim.type === 'DEATH') {
      schedule(() => {
        setGuillotineTargets([]);
        setPetrifyTargets([]);
      });
      return cleanupRaf;
    }

    return cleanupRaf;
  }, [anim, playHpDamageSound, playSanDamageSound, playHpRecoverSound, playSanRecoverSound, playPetrifyDeathSound, addTimer, clearDamageAnimations]);

  useEffect(() => {
    damageSound.current?.setPaused?.(paused);
  }, [anim, paused, playHpDamageSound, playSanDamageSound]);

  useEffect(() => {
    // Portals mount after two layout frames. Seek their CSS effects to the
    // actual WAAPI timeline, including any pause, instead of guessing the lag.
    const track = localEffects.current[0];
    if (!damage || damage.anim !== anim || !track) return;
    const kind = anim.type === 'HP_DAMAGE' ? 'hp' : 'san';
    const overlay = document.querySelector(`[data-stat-effect="${kind}"]`);
    for (const effect of overlay?.getAnimations?.({ subtree: true }) ?? []) {
      if (track.startTime != null && track.playState === 'running') effect.startTime = track.startTime;
      else if (track.currentTime != null) effect.currentTime = track.currentTime;
    }
  }, [damage, anim]);

  useEffect(() => {
    if (anim?.type !== 'GUILLOTINE' || preparedGuillotine?.anim !== anim || paused) return;
    if (guillotineStartedRef.current === anim || preparedGuillotine.signal.aborted) return;
    // The panel stays visible during capture. Start the cut, sound and queue
    // clock together only after the image (or bounded failure fallback) exists.
    const frame = requestAnimationFrame(() => {
      if (preparedGuillotine.signal.aborted) return;
      guillotineStartedRef.current = anim;
      setGuillotineTargets(preparedGuillotine.targets);
      try {
        playGuillotineDeathSound?.();
      } catch (err) {
        console.warn('[death-snapshot] death sound failed', err);
      }
      onGuillotineReady?.(anim);
    });
    return () => cancelAnimationFrame(frame);
  }, [anim, preparedGuillotine, paused, playGuillotineDeathSound, onGuillotineReady]);

  // The queue can advance directly to another hit without an idle render.
  // Never reuse the previous step's positions or tint during measurement.
  const hp = damage?.anim === anim && anim?.type === 'HP_DAMAGE';
  const san = damage?.anim === anim && anim?.type === 'SAN_DAMAGE';
  return {
    hitIndices: hp ? anim.hitIndices : [],
    knifeTargets: hp ? damage.targets : [],
    sanHitIndices: san ? anim.hitIndices : [],
    sanTargets: san ? damage.targets : [],
    guillotineTargets,
    petrifyTargets,
    hpHealIndices,
    sanHealIndices,
    clearDamageAnimations,
  };
}
