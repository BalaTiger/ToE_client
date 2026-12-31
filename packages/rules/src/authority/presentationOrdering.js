const list = value => Array.isArray(value) ? value : [];

/** Preserve explicit stat boundaries. A cue without a stat anchor may still
 * need to precede another cue, e.g. an earthquake before a second draw. */
export function orderPresentationEntries(entries, endSlot = 0) {
  const byId = new Map(entries.map((entry, index) => [entry.sourceEventId, index]));
  const outgoing = entries.map(() => new Set()), incoming = entries.map(() => 0);
  const edge = (from, to) => {
    if (from === undefined || to === undefined || from === to) return;
    outgoing[from].add(to);
  };
  entries.forEach((entry, index) => {
    list(entry.beforeEventIds).forEach(id => edge(index, byId.get(id)));
    list(entry.afterEventIds).forEach(id => edge(byId.get(id), index));
  });
  // Use the latest possible slot for unanchored cues, propagating only the
  // producer's explicit edges. Standalone cues stay after all stats.
  const visiting = new Set();
  const slotFor = index => {
    const entry = entries[index];
    if (entry.slot !== null) return entry.slot;
    if (visiting.has(index)) throw new TypeError('Cyclic presentation cue order');
    visiting.add(index);
    let slot = endSlot;
    for (const to of outgoing[index]) slot = Math.min(slot, slotFor(to));
    entry.slot = slot;
    visiting.delete(index);
    return entry.slot;
  };
  entries.forEach((_, index) => slotFor(index));
  outgoing.forEach((targets, from) => {
    for (const to of targets) {
      if (entries[from].slot > entries[to].slot) throw new TypeError('Conflicting presentation stat/cue order');
      if (entries[from].slot === entries[to].slot) incoming[to] += 1;
      else targets.delete(to);
    }
  });
  const remaining = new Set(entries.map((_, index) => index)), result = [];
  while (remaining.size) {
    const next = [...remaining].find(index => incoming[index] === 0);
    if (next === undefined) throw new TypeError('Cyclic presentation cue order');
    remaining.delete(next); result.push(entries[next]);
    outgoing[next].forEach(index => { incoming[index] -= 1; });
  }
  return result;
}
