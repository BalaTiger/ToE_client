import { readFileSync } from 'node:fs';
import { afterEach, expect, it, vi } from 'vitest';
import { buildPublicUrl } from './url';

const manifest = JSON.parse(readFileSync(new URL('../../public/resource-manifest.json', import.meta.url), 'utf8'));
afterEach(() => vi.unstubAllGlobals());

it.each(['/img/bg/battle/earth_shadow.webp', '/img/ui/coastal/corner-b-journal.webp'])(
  'uses the released revision for cached artwork %s', path => {
    vi.stubGlobal('window', {});
    const { revision } = manifest.resources.find(item => item.path === path);
    expect(buildPublicUrl(path)).toBe(path + '?v=' + revision);
    expect(buildPublicUrl(path.slice(1))).toBe(buildPublicUrl(path));
  },
);

it('keeps other assets and existing query strings intact', () => {
  vi.stubGlobal('window', { __PUBLIC_BASE__: './' });
  expect(buildPublicUrl('/img/bg/bg_main.webp')).toBe('./img/bg/bg_main.webp');
  expect(buildPublicUrl('/img/bg/battle/earth_shadow.webp?v=custom')).toBe('./img/bg/battle/earth_shadow.webp?v=custom');
});
