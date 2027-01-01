import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { loadConfig, clearConfigCache } from '../src/config/loader.js';
import { validateConfigBlocks } from '../src/config/blocks.js';
import { ConfigValidationError } from '../src/config/errors.js';
import {
  resolveDevPaths,
  resolveOutDir,
  resolveSrcDir,
  resolveStaticDir,
} from '../src/core/utils/paths.utils.js';

const check = (config: Record<string, unknown>) => () => validateConfigBlocks(config);

describe('validateConfigBlocks', () => {
  it('accepts a config that sets options in every block', () => {
    const fn = () => undefined;

    expect(
      check({
        srcDir: 'site',
        outDir: null,
        // Templates read the site's own values too, such as site.author
        site: {
          title: 'T',
          baseUrl: 'https://example.com/docs/',
          defaultLocale: 'en-US',
          author: 'Ada',
          nav: [],
        },
        sitemap: {
          enabled: true,
          excludePatterns: ['/private'],
          priorityRules: [{ pattern: '/', priority: 1 }],
          filter: fn,
        },
        robots: { enabled: true, userAgents: [{ userAgent: '*', disallow: [''] }], sitemap: true },
        rss: {
          enabled: true,
          feeds: [
            {
              filename: 'feed.xml',
              title: 'F',
              description: 'D',
              image: { url: '/a.png', title: 'a', link: '/' },
              itemMapping: { title: 'title', pubDate: fn, includeContent: true },
              namespaces: { content: 'http://purl.org/rss/1.0/modules/content/' },
            },
          ],
        },
        search: { enabled: true, headingLevels: [2, 3], exclude: [] },
        seo: { defaultAuthor: { name: 'Ada', twitter: '@ada' }, autoInject: false },
        isg: { enabled: false, aging: [{ untilDays: 1, ttlSeconds: 60 }] },
        typescript: { enabled: true, bundles: [{ entryPoint: 'a.ts', bundleName: 'a' }] },
        collections: { summaryFields: ['title'], generate: fn },
        hooks: { beforeAll: fn },
      }),
    ).not.toThrow();
  });

  it.each(['sitemap', 'robots', 'rss', 'search', 'typescript'])(
    'lets false turn %s off, and rejects true',
    (name) => {
      expect(check({ [name]: false })).not.toThrow();
      expect(check({ [name]: true })).toThrow(
        `${name} must be an object such as { enabled: true } (got true).`,
      );
    },
  );

  it.each([
    [{ sitemap: { exclude: [] } }, 'Unknown option sitemap.exclude. Did you mean excludePatterns?'],
    [{ sitemap: { defaultPriorty: 1 } }, 'Did you mean defaultPriority?'],
    [{ site: { baseURL: 'https://a.dev' } }, 'Unknown option site.baseURL. Did you mean baseUrl?'],
    [{ isg: { zzz: 1 } }, 'Unknown option isg.zzz. Allowed options: enabled,'],
    [{ rss: { feeds: [{ includeContent: true }] } }, 'Unknown option rss.feeds[0].includeContent.'],
    [{ search: { exclude: '/private' } }, 'search.exclude must be an array of strings'],
    [{ search: { headingLevels: ['2'] } }, 'search.headingLevels must be an array of numbers'],
    [{ search: { maxContentLength: '10' } }, 'search.maxContentLength must be a number'],
    [{ search: { enabled: 'yes' } }, 'search.enabled must be true or false (got "yes").'],
    [{ sitemap: { filter: 'x' } }, 'sitemap.filter must be a function (got "x").'],
    [{ sitemap: { priorityRules: [{ pattern: '/' }] } }, 'priorityRules[0].priority is required'],
    [{ robots: { userAgents: {} } }, 'robots.userAgents must be an array (got {}).'],
    [{ robots: { sitemap: 1 } }, 'robots.sitemap must be a URL, true or false'],
    [
      { rss: { feeds: [{ itemMapping: { title: 1 } }] } },
      'a front matter field name or a function',
    ],
    [{ seo: { defaultAuthor: {} } }, 'seo.defaultAuthor.name is required.'],
    [{ isg: false }, 'isg must be an object (got false).'],
    [{ isg: { aging: {} } }, 'isg.aging must be an array'],
    [{ typescript: { bundles: [{ bundleName: 'a' }] } }, 'bundles[0].entryPoint is required.'],
    [{ hooks: { beforeall: () => {} } }, 'Did you mean beforeAll?'],
    [{ outDir: 1 }, 'outDir must be a string (got 1).'],
    [{ sitemap: { filter: () => true, news: [], enabled: () => {} } }, 'got a function'],
  ])('rejects %o', (config, message) => {
    expect(check(config)).toThrow(ConfigValidationError);
    expect(check(config)).toThrow(message);
  });

  it.each(['example.com', 'localhost:3000', '/docs', '', 42, 1n])(
    'rejects the base URL %s',
    (baseUrl) => {
      expect(check({ site: { baseUrl } })).toThrow('site.baseUrl must be an absolute URL');
    },
  );
});

describe('loadConfig', () => {
  let dir: string;

  beforeEach(async () => {
    clearConfigCache();
    dir = await mkdtemp(join(tmpdir(), 'stati-blocks-'));
  });

  afterEach(async () => {
    await rm(dir, { recursive: true, force: true });
  });

  const load = async (source: string) => {
    await writeFile(join(dir, 'stati.config.mjs'), source);
    return loadConfig(dir);
  };

  it('names the config file in a nested option error', async () => {
    await expect(load("export default { site: { baseUrl: 'example.com' } };")).rejects.toThrow(
      /Invalid configuration in .*stati\.config\.mjs:\nsite\.baseUrl must be an absolute URL/,
    );
  });

  it('uses the default base URL for one that is unset', async () => {
    const config = await load('export default { site: { title: "T", baseUrl: undefined } };');

    expect(config.site.baseUrl).toBe('http://localhost:3000');
  });

  it('rejects a config that exports a function', async () => {
    await expect(load('export default async () => ({ outDir: "out" });')).rejects.toThrow(
      'The config exports a function',
    );
  });
});

describe('absolute directories', () => {
  const absolute = resolve(tmpdir(), 'stati-absolute');

  it('keeps an absolute srcDir, outDir and staticDir', () => {
    const config = {
      site: { title: 'T', baseUrl: 'https://example.com' },
      srcDir: join(absolute, 'site'),
      outDir: join(absolute, 'out'),
      staticDir: join(absolute, 'public'),
    };

    const expected = { srcDir: config.srcDir, outDir: config.outDir, staticDir: config.staticDir };
    expect(resolveDevPaths(config)).toEqual(expected);
    expect(resolveSrcDir(config)).toBe(config.srcDir);
    expect(resolveOutDir(config)).toBe(config.outDir);
    expect(resolveStaticDir(config)).toBe(config.staticDir);
  });
});
