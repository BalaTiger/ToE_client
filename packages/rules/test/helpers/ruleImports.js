// Run in the Node ESM loader. Check real resolved edges, including re-exports
// and relative aliases, without depending on source formatting or bundling.
const root = new URL('../../src/', import.meta.url).href;
const adapters = new Set([
  'index.js', 'offline.js', 'authority/policies.js', 'authority/roleStrategy.js',
  'game/headlessSimulator.js', 'game/multiplayerAiTakeover.js',
]);
export function isAdapter(file) {
  return adapters.has(file) || /^game\/ai(?:[A-Z]|\.)/.test(file);
}

export async function resolve(specifier, context, nextResolve) {
  const result = await nextResolve(specifier, context);
  if (!context.parentURL?.startsWith(root) || !result.url.startsWith(root)) return result;
  const from = context.parentURL.slice(root.length);
  const to = result.url.slice(root.length);
  if (!isAdapter(from) && (isAdapter(to) || to === 'authority/timeouts.js')) {
    throw new Error(`Rules must not load policy or simulator code: ${from} -> ${to}`);
  }
  if (from === 'authority/roleStrategy.js' && !['constants/card.js', 'game/coreUtils.js'].includes(to)) {
    throw new Error(`The live strategy must use its seat view: ${from} -> ${to}`);
  }
  return result;
}
