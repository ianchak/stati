/**
 * Validation of the nested configuration blocks: the options each one knows and their types.
 * Value ranges that have their own checks, such as `isg.ttlSeconds`, stay with their modules.
 * @module config/blocks
 */

import type {
  AuthorConfig,
  BuildHooks,
  BundleConfig,
  CollectionsConfig,
  ISGConfig,
  RobotsTxtConfig,
  RSSConfig,
  RSSFeedConfig,
  SearchConfig,
  SEOConfig,
  SiteConfig,
  SitemapConfig,
  TypeScriptConfig,
} from '../types/index.js';
import { ConfigValidationError } from './errors.js';
import { findSimilarNames, isValidUrl } from '../core/utils/index.js';

/** Checks a value that is set, throwing for a wrong one */
type Check = (value: unknown, path: string) => void;

/** A check for every option of `T`, so a new option fails to compile until it has one */
type Shape<T> = Record<keyof T, Check>;

function describe(value: unknown): string {
  if (typeof value === 'function') return 'a function';
  try {
    return JSON.stringify(value) ?? String(value);
  } catch {
    return String(value);
  }
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** Whether an option is left out: `null` counts as not set */
function isUnset(value: unknown): boolean {
  return value === undefined || value === null;
}

function expect(test: (value: unknown) => boolean, expected: string): Check {
  return (value, path) => {
    if (!test(value)) {
      throw new ConfigValidationError(`${path} must be ${expected} (got ${describe(value)}).`);
    }
  };
}

const string = expect((value) => typeof value === 'string', 'a string');
const boolean = expect((value) => typeof value === 'boolean', 'true or false');
const number = expect((value) => Number.isFinite(value), 'a number');
const func = expect((value) => typeof value === 'function', 'a function');
const object = expect(isPlainObject, 'an object');
const stringArray = expect(
  (value) => Array.isArray(value) && value.every((item) => typeof item === 'string'),
  "an array of strings, such as ['/private/**']",
);
const numberArray = expect(
  (value) => Array.isArray(value) && value.every((item) => Number.isFinite(item)),
  'an array of numbers, such as [2, 3]',
);
/** For options another module checks */
const checkedElsewhere: Check = () => {};

function arrayOf(check: Check): Check {
  const isArray = expect(Array.isArray, 'an array');
  return (value, path) => {
    isArray(value, path);
    (value as unknown[]).forEach((item, index) => check(item, `${path}[${index}]`));
  };
}

/**
 * Checks an object's options: each one must be in the shape, and pass its check when set.
 *
 * @param value - The object
 * @param shape - A check for each option
 * @param path - The object's path in the config, `''` for the config itself
 * @param required - Options that must be set
 */
function checkShape(
  value: Record<string, unknown>,
  shape: Record<string, Check>,
  path: string,
  required: readonly string[] = [],
): void {
  const known = Object.keys(shape);
  for (const key of Object.keys(value)) {
    if (!Object.hasOwn(shape, key)) {
      const similar = findSimilarNames(key, known);
      throw new ConfigValidationError(
        similar.length > 0
          ? `Unknown option ${path}.${key}. Did you mean ${similar.join(' or ')}?`
          : `Unknown option ${path}.${key}. Allowed options: ${known.join(', ')}.`,
      );
    }
  }
  for (const key of required) {
    if (isUnset(value[key])) {
      throw new ConfigValidationError(`${path}.${key} is required.`);
    }
  }
  for (const [key, check] of Object.entries(shape)) {
    if (!isUnset(value[key])) {
      check(value[key], `${path}.${key}`);
    }
  }
}

function shape(checks: Record<string, Check>, required: readonly string[] = []): Check {
  return (value, path) => {
    object(value, path);
    checkShape(value as Record<string, unknown>, checks, path, required);
  };
}

const baseUrl = expect(
  (value) => typeof value === 'string' && /^https?:\/\//i.test(value) && isValidUrl(value),
  "an absolute URL, such as 'https://example.com'",
);

const site: Shape<SiteConfig> = {
  title: string,
  baseUrl,
  defaultLocale: string,
  description: string,
};

const sitemap: Shape<SitemapConfig> = {
  enabled: boolean,
  defaultPriority: checkedElsewhere,
  defaultChangeFreq: checkedElsewhere,
  excludePatterns: stringArray,
  includePatterns: stringArray,
  filter: func,
  transformUrl: func,
  transformEntry: func,
  priorityRules: arrayOf(shape({ pattern: string, priority: number }, ['pattern', 'priority'])),
  generateIndex: boolean,
  news: checkedElsewhere,
};

const robots: Shape<RobotsTxtConfig> = {
  enabled: boolean,
  userAgents: arrayOf(
    shape({ userAgent: string, allow: stringArray, disallow: stringArray }, ['userAgent']),
  ),
  allow: stringArray,
  disallow: stringArray,
  crawlDelay: number,
  sitemap: expect(
    (value) => typeof value === 'string' || typeof value === 'boolean',
    'a URL, true or false',
  ),
  customLines: stringArray,
};

/** An item mapping that is a front matter field name or a function */
const fieldOrFunction = expect(
  (value) => typeof value === 'string' || typeof value === 'function',
  'a front matter field name or a function',
);

const itemMapping: Shape<NonNullable<RSSFeedConfig['itemMapping']>> = {
  title: fieldOrFunction,
  description: fieldOrFunction,
  link: func,
  pubDate: fieldOrFunction,
  author: fieldOrFunction,
  category: fieldOrFunction,
  guid: func,
  includeContent: boolean,
};

const feed: Shape<RSSFeedConfig> = {
  filename: string,
  title: string,
  description: string,
  link: string,
  language: string,
  copyright: string,
  managingEditor: string,
  webMaster: string,
  category: string,
  ttl: number,
  image: shape({
    url: string,
    title: string,
    link: string,
    width: number,
    height: number,
  }),
  contentPatterns: stringArray,
  excludePatterns: stringArray,
  filter: func,
  maxItems: number,
  sortBy: string,
  sortFn: func,
  itemMapping: shape(itemMapping),
  enclosure: func,
  namespaces: object,
  customItemElements: func,
};

const rss: Shape<RSSConfig> = {
  enabled: boolean,
  feeds: arrayOf(shape(feed)),
};

const search: Shape<SearchConfig> = {
  enabled: boolean,
  indexName: string,
  hashFilename: boolean,
  maxContentLength: number,
  maxPreviewLength: number,
  headingLevels: numberArray,
  exclude: stringArray,
  includeHomePage: boolean,
  autoInjectMetaTag: boolean,
  fields: checkedElsewhere,
};

const author: Shape<AuthorConfig> = {
  name: string,
  email: string,
  url: string,
  twitter: string,
};

const seo: Shape<SEOConfig> = {
  defaultAuthor: shape(author, ['name']),
  twitter: checkedElsewhere,
  articles: checkedElsewhere,
  autoInject: boolean,
  debug: boolean,
};

const isg: Shape<ISGConfig> = {
  enabled: boolean,
  ttlSeconds: checkedElsewhere,
  maxAgeCapDays: checkedElsewhere,
  aging: arrayOf(shape({ untilDays: checkedElsewhere, ttlSeconds: checkedElsewhere })),
};

const bundle: Shape<BundleConfig> = {
  entryPoint: string,
  bundleName: string,
  include: stringArray,
  exclude: stringArray,
};

const typescript: Shape<TypeScriptConfig> = {
  enabled: boolean,
  srcDir: string,
  outDir: string,
  hash: boolean,
  minify: boolean,
  bundles: arrayOf(shape(bundle, ['entryPoint', 'bundleName'])),
  autoInject: boolean,
};

const collections: Shape<CollectionsConfig> = {
  summaryFields: stringArray,
  generate: func,
};

const hooks: Shape<BuildHooks> = {
  beforeAll: func,
  afterAll: func,
  beforeRender: func,
  afterRender: func,
};

/** Blocks that `false` turns off, as leaving them out does */
const OPTIONAL_FEATURES: Record<string, Record<string, Check>> = {
  sitemap,
  robots,
  rss,
  search,
  typescript,
};

const BLOCKS: Record<string, Record<string, Check>> = { seo, isg, collections, hooks };

/**
 * Checks `site`. Sites add values of their own for templates, such as `site.author`, so other
 * names are accepted, except one of Stati's options written in another letter case.
 */
function checkSite(value: unknown): void {
  object(value, 'site');
  const known = Object.keys(site);
  const block = value as Record<string, unknown>;
  for (const key of Object.keys(block)) {
    const meant = known.find((name) => name.toLowerCase() === key.toLowerCase());
    if (meant && meant !== key) {
      throw new ConfigValidationError(`Unknown option site.${key}. Did you mean ${meant}?`);
    }
  }
  checkShape(
    Object.fromEntries(Object.entries(block).filter(([key]) => Object.hasOwn(site, key))),
    site,
    'site',
  );
}

/**
 * Checks the folder options and the nested blocks of the configuration.
 *
 * @param userConfig - The configuration as the config file exports it
 * @throws {ConfigValidationError} For an option a block does not know, naming similar ones, a
 *   value of the wrong type, a `site.baseUrl` that is not an absolute http(s) URL, or a missing
 *   required option such as `seo.defaultAuthor.name`
 */
export function validateConfigBlocks(userConfig: Record<string, unknown>): void {
  for (const key of ['srcDir', 'outDir', 'staticDir']) {
    if (!isUnset(userConfig[key])) {
      string(userConfig[key], key);
    }
  }

  if (!isUnset(userConfig.site)) {
    checkSite(userConfig.site);
  }

  for (const [name, checks] of Object.entries(BLOCKS)) {
    if (!isUnset(userConfig[name])) {
      shape(checks)(userConfig[name], name);
    }
  }

  for (const [name, checks] of Object.entries(OPTIONAL_FEATURES)) {
    const block = userConfig[name];
    if (isUnset(block) || block === false) {
      continue;
    }
    if (!isPlainObject(block)) {
      throw new ConfigValidationError(
        `${name} must be an object such as { enabled: true } (got ${describe(block)}).`,
      );
    }
    checkShape(block, checks, name);
  }
}
