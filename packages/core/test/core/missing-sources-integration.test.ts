/**
 * Builds that would otherwise succeed without saying anything is wrong: no source directory,
 * no pages or no public base URL. And absolute folders, which must work in a real build.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { join } from 'node:path';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { loadConfig } from '../../src/config/loader.js';
import { setEnv } from '../../src/env.js';
import type { StatiConfig } from '../../src/types/index.js';
import { createSiteFixture, page, type SiteFixture } from './site-fixture.js';

vi.mock('../../src/config/loader.js', () => ({
  loadConfig: vi.fn(),
}));

const LAYOUT = '<html><head></head><body><%~ stati.content %></body></html>';
const LOCAL = 'http://localhost:3000';

describe('missing sources and settings in a build', () => {
  let site: SiteFixture;
  let external: string | undefined;

  const start = async (config: Partial<StatiConfig> = {}): Promise<void> => {
    site = await createSiteFixture(vi.mocked(loadConfig), config);
  };

  beforeEach(() => {
    setEnv('production');
  });

  afterEach(async () => {
    setEnv('development');
    await site.cleanup();
    if (external) await rm(external, { recursive: true, force: true });
    external = undefined;
  });

  it('warns when the source directory does not exist', async () => {
    await start({ srcDir: 'content' });

    const { warnings } = await site.build();

    expect(warnings.join('\n')).toMatch(/source directory .*content does not exist/);
  });

  it('warns when the source directory has no pages', async () => {
    await start();

    const { warnings } = await site.build();

    expect(warnings.join('\n')).toMatch(/No pages found in .*site/);
  });

  it('warns a production build that uses the default base URL', async () => {
    await start({ site: { title: 'T', baseUrl: LOCAL } });
    await site.write('site/layout.eta', LAYOUT);
    await site.write('site/index.md', page({ title: 'Home' }, 'Home'));

    expect((await site.build()).warnings.join('\n')).toContain(`site.baseUrl is ${LOCAL}`);

    setEnv('development');
    expect((await site.build({ force: true })).warnings.join('\n')).not.toContain('site.baseUrl');
  });

  it('says nothing about a site with pages and a public URL', async () => {
    await start();
    await site.write('site/layout.eta', LAYOUT);
    await site.write('site/index.md', page({ title: 'Home' }, 'Home'));

    expect((await site.build()).warnings).toEqual([]);
  });

  it('builds from and into absolute directories, with bundles', async () => {
    external = await mkdtemp(join(tmpdir(), 'stati-absolute-'));
    await start({
      srcDir: join(external, 'site'),
      outDir: join(external, 'out'),
      staticDir: join(external, 'public'),
      typescript: { enabled: true, srcDir: join(external, 'src') },
    });
    const { mkdir, writeFile, readFile, readdir } = await import('node:fs/promises');
    for (const folder of ['site', 'public', 'src']) {
      await mkdir(join(external, folder));
    }
    await writeFile(join(external, 'site', 'layout.eta'), LAYOUT);
    await writeFile(join(external, 'site', 'index.md'), page({ title: 'Home' }, 'Home'));
    await writeFile(join(external, 'public', 'a.txt'), 'static');
    await writeFile(join(external, 'src', 'main.ts'), 'console.log(1);');

    await site.build();

    const html = await readFile(join(external, 'out', 'index.html'), 'utf-8');
    expect(html).toMatch(/<script type="module" src="\/_assets\/main-[^"]+\.js">/);
    expect(await readdir(join(external, 'out', '_assets'))).toHaveLength(1);
    expect(await readFile(join(external, 'out', 'a.txt'), 'utf-8')).toBe('static');
  });
});
