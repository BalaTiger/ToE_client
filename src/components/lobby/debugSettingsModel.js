import {
  EXPANSIONS,
  FIXED_ZONE_CARD_VARIANTS_BY_KEY,
  LETTERS,
  NUMS,
} from '../../constants/card';
import {
  DEFAULT_EXPANSION_KEY,
  EXPANSION_RANDOM_KEY,
  STARS_CALL_KEY,
  TEMPORARY_STARS_CALL_KEY,
} from '../../game/setup';
import { ROLE_CULTIST, ROLE_HUNTER, ROLE_TREASURE } from '../../game/coreUtils';

export const DEBUG_ROLE_COMPOSITION_RANDOM = 'random';
export const DEBUG_ROLE_COMPOSITION_OPTIONS = [
  { key: DEBUG_ROLE_COMPOSITION_RANDOM, label: '按正式规则随机', counts: null },
  { key: '2-2-1', label: '寻宝者 : 追猎者 : 邪祀者 = 2 : 2 : 1', counts: { [ROLE_TREASURE]: 2, [ROLE_HUNTER]: 2, [ROLE_CULTIST]: 1 } },
];

export function getDebugRoleComposition(key) {
  return DEBUG_ROLE_COMPOSITION_OPTIONS.find(option => option.key === key)
    || DEBUG_ROLE_COMPOSITION_OPTIONS[0];
}

export const DEBUG_ZONE_CARD_KEYS = LETTERS.flatMap(letter => NUMS.map(number => `${letter}${number}`));

export function getExpansionZoneCards(expansionKey) {
  return DEBUG_ZONE_CARD_KEYS.flatMap(key => (FIXED_ZONE_CARD_VARIANTS_BY_KEY[key] || [])
    .filter(card => card.expansion === expansionKey)
    .map(card => ({ ...card, key })));
}

export function getPlayableExpansionKeys() {
  return Object.entries(EXPANSIONS)
    .filter(([key, expansion]) => {
      const expectedZoneCount = (expansion.zoneSlotCount || 16) * (expansion.zoneCardsPerSlot || 3);
      const expectedGodCount = (expansion.godCardKeys || []).length * (expansion.godCopies || 4);
      return getExpansionZoneCards(key).length === expectedZoneCount && expectedGodCount === 24;
    })
    .map(([key]) => key);
}

export function getDebugExpansionOptions() {
  const playableExpansionKeys = getPlayableExpansionKeys();
  const options = [
    {
      key: EXPANSION_RANDOM_KEY,
      label: '随机主题',
      deckExpansionKey: DEFAULT_EXPANSION_KEY,
      temporaryStarsCall: false,
    },
    ...playableExpansionKeys.map(key => ({
      key,
      label: EXPANSIONS[key]?.name || key,
      deckExpansionKey: key,
      temporaryStarsCall: false,
    })),
  ];
  if (EXPANSIONS[STARS_CALL_KEY] && playableExpansionKeys.includes(DEFAULT_EXPANSION_KEY)) {
    options.push({
      key: TEMPORARY_STARS_CALL_KEY,
      label: `${EXPANSIONS[STARS_CALL_KEY]?.name || STARS_CALL_KEY}（临时）`,
      deckExpansionKey: DEFAULT_EXPANSION_KEY,
      temporaryStarsCall: true,
    });
  }
  return options;
}

export function getDebugExpansionSelection(debugExpansionKey) {
  const expansionOptions = getDebugExpansionOptions();
  const playableExpansionKeys = expansionOptions.map(option => option.key);
  const selectedOption = expansionOptions.find(option => option.key === debugExpansionKey)
    || expansionOptions.find(option => option.key === DEFAULT_EXPANSION_KEY)
    || expansionOptions[0];
  const selectedExpansionKey = selectedOption?.key || DEFAULT_EXPANSION_KEY;
  const selectedDeckExpansionKey = selectedOption?.deckExpansionKey || (
    playableExpansionKeys.includes(debugExpansionKey)
    ? debugExpansionKey
    : DEFAULT_EXPANSION_KEY
  );
  return { expansionOptions, playableExpansionKeys, selectedExpansionKey, selectedDeckExpansionKey, selectedOption };
}

export function getDebugGodKeysForSelection(selectedExpansionKey, selectedDeckExpansionKey) {
  const deckGodKeys = EXPANSIONS[selectedDeckExpansionKey]?.godCardKeys || [];
  if (selectedExpansionKey === TEMPORARY_STARS_CALL_KEY) {
    return [...new Set([...deckGodKeys, 'CTH'])];
  }
  return deckGodKeys;
}

export function getDebugCardSelection({
  selectedExpansionKey,
  selectedDeckExpansionKey,
  debugForceZoneCardKey,
  debugForceZoneCardName,
  debugForceGodCardKey,
}) {
  const deckExpansionKey = selectedDeckExpansionKey || selectedExpansionKey;
  const zoneCards = getExpansionZoneCards(deckExpansionKey);
  const selectedZoneCard = zoneCards.find(card => card.key === debugForceZoneCardKey && card.name === debugForceZoneCardName)
    || zoneCards[0];
  const godKeys = getDebugGodKeysForSelection(selectedExpansionKey, deckExpansionKey);
  const selectedGodKey = godKeys.includes(debugForceGodCardKey) ? debugForceGodCardKey : godKeys[0];
  return {
    zoneCards,
    selectedZoneKey: selectedZoneCard?.key || debugForceZoneCardKey,
    selectedZoneName: selectedZoneCard?.name || debugForceZoneCardName,
    godKeys,
    selectedGodKey,
  };
}

export function encodeDebugZoneCardValue(card) {
  return `zone:${card.key}:${card.name}`;
}

export function encodeDebugGodCardValue(godKey) {
  return `god:${godKey}`;
}

export function decodeDebugCardValue(value) {
  const [kind, key, ...nameParts] = value.split(':');
  return {
    kind,
    key,
    name: nameParts.join(':'),
  };
}

export function getFirstZoneCardForSlot(zoneCards, keyPrefix) {
  return zoneCards.find(card => card.key === keyPrefix)
    || zoneCards.find(card => card.key?.startsWith?.(keyPrefix))
    || null;
}

export function getExpansionDefaults(expansionKey) {
  const { selectedExpansionKey, selectedDeckExpansionKey } = getDebugExpansionSelection(expansionKey);
  const zoneCards = getExpansionZoneCards(selectedDeckExpansionKey);
  return {
    zoneCard: zoneCards[0] || null,
    godKey: getDebugGodKeysForSelection(selectedExpansionKey, selectedDeckExpansionKey)?.[0] || null,
  };
}

// Revalidate saved choices against the current deck, including after a content update.
export function resolveGmSettings(settings = {}) {
  const { expansionOptions, selectedExpansionKey, selectedDeckExpansionKey } = getDebugExpansionSelection(settings.debugExpansionKey);
  const { zoneCards, godKeys, selectedGodKey, selectedZoneKey, selectedZoneName } = getDebugCardSelection({
    ...settings, selectedExpansionKey, selectedDeckExpansionKey,
  });
  const zone = zoneCards.find(card => card.key === selectedZoneKey && card.name === selectedZoneName);
  const god = settings.debugForceCardType === 'god';
  const values = {
    debugExpansionKey: selectedExpansionKey,
    debugRoleCompositionKey: getDebugRoleComposition(settings.debugRoleCompositionKey).key,
    debugTutorialPromptMode: ['show', 'hide'].includes(settings.debugTutorialPromptMode) ? settings.debugTutorialPromptMode : 'default',
    debugForceCard: settings.debugForceCard ? '1' : null,
    debugForceCardTarget: /^ai[1-4]$/.test(settings.debugForceCardTarget) ? settings.debugForceCardTarget : 'player',
    debugForceCardKeep: ['keep', 'discard'].includes(settings.debugForceCardKeep) ? settings.debugForceCardKeep : 'auto',
    debugForceCardType: god ? 'god' : 'zone',
    debugForceZoneCardKey: selectedZoneKey, debugForceZoneCardName: selectedZoneName, debugForceGodCardKey: selectedGodKey,
  };
  return { values, expansionOptions, zoneCards, godKeys, zone, canChoose: !god && !zone?.forced };
}

export function getGmSetup(settings) {
  if (!settings.localDebugMode) return null;
  const { values, canChoose } = resolveGmSettings(settings);
  return {
    expansionKey: values.debugExpansionKey,
    roleCounts: getDebugRoleComposition(values.debugRoleCompositionKey).counts,
    guideMode: values.debugTutorialPromptMode,
    debugDraw: values.debugForceCard ? {
      target: values.debugForceCardTarget, keep: canChoose ? values.debugForceCardKeep : 'auto',
      type: values.debugForceCardType, zoneKey: values.debugForceZoneCardKey,
      zoneName: values.debugForceZoneCardName, godKey: values.debugForceGodCardKey,
    } : undefined,
  };
}
