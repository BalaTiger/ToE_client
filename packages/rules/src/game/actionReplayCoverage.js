import { statEventIdentity } from './ruleResolutionTransaction.js';
import { getVisualEventIdsCoveredByAnimationQueue } from './visualEventTransactionCompiler.js';

// aiStep may return the completed current action together with the already
// resolved next turn. Keep the latter's staged events out of the current
// action replay; they are presented by the queued turn-start transaction.
export function scopeActionReplayMetadata(state, {
  excludedVisualEventIds = null,
  excludedStatEventIds = null,
  excludedStatEvents = null,
} = {}) {
  const visualEvents = Array.isArray(state?._visualEvents) ? state._visualEvents : [];
  const excludedVisualIds = new Set(excludedVisualEventIds instanceof Set
    ? [...excludedVisualEventIds]
    : (Array.isArray(excludedVisualEventIds) ? excludedVisualEventIds : []));
  const excludedStatKeys = new Set((excludedStatEventIds instanceof Set
    ? [...excludedStatEventIds]
    : (Array.isArray(excludedStatEventIds) ? excludedStatEventIds : []))
    .map(id => statEventIdentity({ id })));
  (Array.isArray(excludedStatEvents) ? excludedStatEvents : []).forEach(event => {
    if (event) excludedStatKeys.add(statEventIdentity(event));
  });
  const explicitlyExcludedEvents = visualEvents.filter(event => event?.id && excludedVisualIds.has(event.id));
  explicitlyExcludedEvents.forEach(event => {
    (Array.isArray(event?.statEvents) ? event.statEvents : []).forEach(statEvent => {
      if (statEvent) excludedStatKeys.add(statEventIdentity(statEvent));
    });
  });
  const turnStartStatKeys = new Set(
    visualEvents
      .filter(event => !!event?.turnStartStage)
      .flatMap(event => Array.isArray(event?.statEvents) ? event.statEvents : [])
      .map(statEventIdentity)
  );
  const actionVisualEvents = visualEvents.filter(event => (
    !event?.turnStartStage
    && (!event?.id || !excludedVisualIds.has(event.id))
  ));
  const actionStatEvents = (Array.isArray(state?._statEvents) ? state._statEvents : [])
    .filter(event => !turnStartStatKeys.has(statEventIdentity(event))
      && !excludedStatKeys.has(statEventIdentity(event)));
  const actionStatEventSeq = actionStatEvents.reduce(
    (max, event) => Number.isFinite(event?.seq) ? Math.max(max, event.seq) : max,
    0
  );
  return {
    visualEvents: actionVisualEvents,
    statEvents: actionStatEvents,
    statEventSeq: actionStatEventSeq,
  };
}
export function getActionQueueCoverage(
  state,
  queue,
  _getQueueEventIds,
  consumedEventIds = null,
  { previousState = null, eventIds: ownedEventIds = null } = {},
) {
  const isConsumed = id => !!id && (
    consumedEventIds?.has?.(id)
    || (Array.isArray(consumedEventIds) && consumedEventIds.includes(id))
  );
  // Explicit ownership is authoritative even when the same serialized event
  // is already present in a previous snapshot (for example after reconnect).
  // The previous-state diff remains only as a compatibility fallback for
  // callers that have not migrated to transaction/event-id ownership yet.
  const previousIds = new Set(
    (Array.isArray(previousState?._visualEvents) ? previousState._visualEvents : [])
      .map(event => event?.id)
      .filter(Boolean),
  );
  const ownedIds = ownedEventIds == null
    ? null
    : new Set((ownedEventIds instanceof Set
      ? [...ownedEventIds]
      : Array.isArray(ownedEventIds) ? ownedEventIds : []).filter(Boolean));
  const candidateVisualEvents = ownedIds
    ? (Array.isArray(state?._visualEvents) ? state._visualEvents : [])
    : scopeActionReplayMetadata(state).visualEvents;
  const visualEvents = candidateVisualEvents
    .filter(event => (
      !isConsumed(event?.id)
      && (ownedIds || !previousState || !previousIds.has(event?.id))
      && (!ownedIds || ownedIds.has(event?.id))
    ));
  const eventIds = visualEvents
    .map(event => event?.id)
    .filter(Boolean);
  // The compiler proves complete stat projection coverage (including both
  // impacts of HP_SAN loss) and required non-stat steps. A caller's list of
  // observed visual ids is membership evidence, never proof of completion.
  const coveredSet = new Set(getVisualEventIdsCoveredByAnimationQueue(
    { ...state, _visualEvents: visualEvents }, queue,
  ));
  return {
    eventIds,
    coveredEventIds: eventIds.filter(id => coveredSet.has(id)),
    uncoveredEventIds: eventIds.filter(id => !coveredSet.has(id)),
  };
}
