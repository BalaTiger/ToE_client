// Both preload and rendering must bypass the previous cache-first WebPs.
const battleArtRevisions = new Map([
  ['img/bg/battle/earth_shadow.webp', 'd154e59f2cdfa4b7'],
  ['img/ui/coastal/corner-b-journal.webp', '9ed64d3b6e6391ab'],
]);

export function buildPublicUrl(path) {
  const fallbackBase = typeof __TOE_PUBLIC_BASE__ !== 'undefined' ? __TOE_PUBLIC_BASE__ : '/';
  const base = ((window.__PUBLIC_BASE__) || fallbackBase).replace(/\/?$/, '/');
  const relative = String(path).replace(/^\/+/, '');
  const revision = battleArtRevisions.get(relative);
  return `${base}${relative}${revision ? '?v=' + revision : ''}`;
}
