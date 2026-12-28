/**
 * RSS feed generation utilities for Stati
 * @module rss/generator
 */

import { isAbsolute, relative } from 'node:path';
import type { PageModel } from '../types/content.js';
import type { StatiConfig } from '../types/config.js';
import type { RSSFeedConfig, RSSGenerationResult } from '../types/rss.js';
import type { Logger } from '../types/logging.js';
import {
  compileUrlPatterns,
  createFallbackLogger,
  escapeHtml,
  getPagePublishedDate,
  isDraftPage,
  isNotFoundPage,
  isPathWithinDirectory,
  isVirtualPage,
  removeInvalidXmlChars,
  resolveAbsoluteUrl,
  resolveSrcDir,
} from '../core/utils/index.js';

/** XML 1.0 NameStartChar and NameChar code point ranges, without the colon */
const NAME_START_RANGES: Array<[number, number]> = [
  [0x41, 0x5a],
  [0x5f, 0x5f],
  [0x61, 0x7a],
  [0xc0, 0xd6],
  [0xd8, 0xf6],
  [0xf8, 0x2ff],
  [0x370, 0x37d],
  [0x37f, 0x1fff],
  [0x200c, 0x200d],
  [0x2070, 0x218f],
  [0x2c00, 0x2fef],
  [0x3001, 0xd7ff],
  [0xf900, 0xfdcf],
  [0xfdf0, 0xfffd],
  [0x10000, 0xeffff],
];
const NAME_RANGES: Array<[number, number]> = [
  ...NAME_START_RANGES,
  [0x2d, 0x2e],
  [0x30, 0x39],
  [0xb7, 0xb7],
  [0x300, 0x36f],
  [0x203f, 0x2040],
];
const toCharClass = (ranges: Array<[number, number]>): string =>
  ranges.map(([from, to]) => `${String.fromCodePoint(from)}-${String.fromCodePoint(to)}`).join('');
const NAME_START_CHARS = toCharClass(NAME_START_RANGES);
const NAME_CHARS = toCharClass(NAME_RANGES);

/** A plain or prefixed XML name; names that start with `xml` in any case are reserved */
const XML_NAME = new RegExp(
  `^(?![Xx][Mm][Ll])[${NAME_START_CHARS}][${NAME_CHARS}]*(?::[${NAME_START_CHARS}][${NAME_CHARS}]*)?$`,
  'u',
);

/** What an item's mapping callbacks and warnings need */
interface ItemContext {
  config: StatiConfig;
  feedConfig: RSSFeedConfig;
  logger: Logger;
  /** Custom element names already reported, so a bad name warns once per feed */
  warnedElementNames: Set<string>;
}

/**
 * Formats a date for RSS pubDate field (RFC 822)
 * @param date - Date to format
 * @returns RFC 822 formatted date string
 */
function formatRSSDate(date: Date): string {
  return date.toUTCString();
}

/**
 * Converts a date string or Date object to RFC 822 format
 * @param dateInput - Date string or Date object
 * @returns RFC 822 formatted date string or undefined if invalid
 */
function parseAndFormatDate(dateInput: Date | string | undefined): string | undefined {
  if (!dateInput) return undefined;

  let date: Date;
  if (typeof dateInput === 'string') {
    date = new Date(dateInput);
  } else {
    date = dateInput;
  }

  if (isNaN(date.getTime())) {
    return undefined;
  }

  return formatRSSDate(date);
}

/**
 * Compiles a feed's `contentPatterns` or `excludePatterns`, which match source files by prefix: a
 * pattern without `*` or `?` also matches the files below it. A pattern is matched against the
 * file's path from the source directory (`blog/post.md`), so the folders the project sits in
 * don't count. One that starts with `**\/` may name the source directory too
 * (`**\/site/blog/**`), so it is matched against the path from the project folder, and an
 * absolute pattern against the absolute path. A file outside the source directory, as a page
 * added by a hook may have, is matched by its path as given.
 * @param patterns - The patterns
 * @param srcDir - The source directory, absolute
 * @param option - Names the option in the warning about an invalid pattern
 * @param logger - Receives those warnings
 * @returns Whether any pattern matches a source path
 */
function compileSourcePatterns(
  patterns: readonly string[] | undefined,
  srcDir: string,
  option: string,
  logger: Logger,
): (sourcePath: string) => boolean {
  const absolute: string[] = [];
  const anyDepth: string[] = [];
  const fromSrcDir: string[] = [];
  for (const pattern of patterns ?? []) {
    if (isAbsolute(pattern)) absolute.push(pattern);
    else if (/^\*\*[\\/]/.test(pattern)) anyDepth.push(pattern);
    else fromSrcDir.push(pattern);
  }

  const compile = (list: string[]) => compileUrlPatterns(list, { prefix: true, option, logger });
  const matchesAbsolute = compile(absolute);
  const matchesFromProject = compile(anyDepth);
  const matchesFromSrcDir = compile(fromSrcDir);

  return (sourcePath) => {
    const inSrcDir = isPathWithinDirectory(srcDir, sourcePath);
    const fromProject = inSrcDir ? relative(process.cwd(), sourcePath) : sourcePath;
    return (
      matchesAbsolute(sourcePath) ||
      matchesFromProject(fromProject) ||
      matchesFromSrcDir(inSrcDir ? relative(srcDir, sourcePath) : sourcePath)
    );
  };
}

/**
 * Filters pages based on feed configuration
 * @param pages - All pages
 * @param config - Stati configuration
 * @param feedConfig - Feed configuration
 * @param logger - Receives a warning for each pattern that is not a valid glob
 * @returns Filtered pages
 */
function filterPages(
  pages: PageModel[],
  config: StatiConfig,
  feedConfig: RSSFeedConfig,
  logger: Logger,
): PageModel[] {
  const { contentPatterns, excludePatterns } = feedConfig;
  const srcDir = resolveSrcDir(config);
  const feed = `RSS feed '${feedConfig.filename}'`;
  const isIncluded = compileSourcePatterns(
    contentPatterns,
    srcDir,
    `the contentPatterns of ${feed}`,
    logger,
  );
  const isExcluded = compileSourcePatterns(
    excludePatterns,
    srcDir,
    `the excludePatterns of ${feed}`,
    logger,
  );
  const hasContentPatterns = contentPatterns !== undefined && contentPatterns.length > 0;

  // Generated and pagination pages share their template's source path, so patterns can't
  // tell them apart from content; feeds list content only, and never the 404 page or a draft
  // (built only with --include-drafts)
  let filtered = pages.filter(
    (page) =>
      !isDraftPage(page) &&
      !isVirtualPage(page) &&
      !isNotFoundPage(page) &&
      (!hasContentPatterns || isIncluded(page.sourcePath)) &&
      !isExcluded(page.sourcePath),
  );

  // Apply custom filter function if provided
  if (feedConfig.filter) {
    filtered = filtered.filter(feedConfig.filter);
  }

  return filtered;
}

/**
 * Sorts pages based on feed configuration
 * @param pages - Pages to sort
 * @param feedConfig - Feed configuration
 * @returns Sorted pages
 */
function sortPages(pages: PageModel[], feedConfig: RSSFeedConfig): PageModel[] {
  const sorted = [...pages];
  const sortBy = feedConfig.sortBy || 'date-desc';

  if (sortBy === 'custom' && feedConfig.sortFn) {
    return sorted.sort(feedConfig.sortFn);
  }

  // Each page's date once, not once per comparison
  const dates = new Map<PageModel, Date | undefined>();
  const dateOf = (page: PageModel): Date | undefined => {
    if (!dates.has(page)) dates.set(page, getPagePublishedDate(page));
    return dates.get(page);
  };

  return sorted.sort((a, b) => {
    switch (sortBy) {
      case 'date-desc':
      case 'date-asc': {
        const dateA = dateOf(a);
        const dateB = dateOf(b);
        if (!dateA && !dateB) return 0;
        if (!dateA) return 1;
        if (!dateB) return -1;
        const comparison = dateA.getTime() - dateB.getTime();
        return sortBy === 'date-asc' ? comparison : -comparison;
      }
      case 'title-asc':
      case 'title-desc': {
        const titleA = String(a.frontMatter.title || '').toLowerCase();
        const titleB = String(b.frontMatter.title || '').toLowerCase();
        const comparison = titleA.localeCompare(titleB);
        return sortBy === 'title-asc' ? comparison : -comparison;
      }
      default:
        return 0;
    }
  });
}

/**
 * Type guard to ensure we have a valid record-like object
 * @param value - Value to check
 * @returns True if value is a non-null object
 */
function isValidRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && value !== undefined && typeof value === 'object';
}

/**
 * Gets a value from page using field mapping with improved type safety
 * @param page - Page to extract value from
 * @param mapping - Field mapping (property name or function)
 * @param defaultProp - Default property name to use
 * @param logger - Logger instance for warnings
 * @returns Extracted value or undefined
 */
function getFieldValue<T>(
  page: PageModel,
  mapping: string | ((page: PageModel) => T) | undefined,
  defaultProp?: string,
  logger?: Logger,
): T | undefined {
  if (typeof mapping === 'function') {
    try {
      return mapping(page);
    } catch (error) {
      // Log error but don't crash - return undefined for invalid mappings
      if (logger) {
        const errorMessage = error instanceof Error ? error.message : String(error);
        logger.warning(`Field mapping function failed for page ${page.slug}: ${errorMessage}`);
      }
      return undefined;
    }
  }

  const prop = mapping || defaultProp;
  if (!prop) return undefined;

  // Type-safe access to frontMatter properties using type guard
  // FrontMatter interface allows index signature for custom properties
  if (!isValidRecord(page.frontMatter)) {
    return undefined;
  }

  const value = page.frontMatter[prop];

  // Return value with proper type checking
  return value !== undefined && value !== null ? (value as T) : undefined;
}

/**
 * Wraps text in a CDATA section. A `]]>` in the text would end the section early, so each
 * one is split across two sections: the first ends after its `]]`, the next starts with `>`.
 * @param text - Text to wrap, written unescaped
 * @returns The CDATA section or sections
 */
function toCdata(text: string): string {
  return `<![CDATA[${text.replaceAll(']]>', ']]]]><![CDATA[>')}]]>`;
}

function describeError(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

/**
 * Runs a mapping callback for one page. A callback that throws is reported as a warning
 * that names the feed and page, so one bad page cannot take the feed down.
 * @returns The callback's result, or undefined when it threw
 */
function callMapping<T>(
  context: ItemContext,
  page: PageModel,
  what: string,
  outcome: string,
  call: () => T,
): T | undefined {
  try {
    return call();
  } catch (error) {
    context.logger.warning(
      `RSS feed '${context.feedConfig.filename}': ${what} failed for page ${page.slug} (${outcome}): ${describeError(error)}`,
    );
    return undefined;
  }
}

/**
 * Formats an author for the `<author>` element: text as written, or an author object
 * (`name`, `email`) as `email (name)`, which is the form RSS expects. A list of authors
 * is joined with commas.
 * @returns The author text, or undefined when the value has none
 */
function formatAuthor(value: unknown): string | undefined {
  if (typeof value === 'string') {
    return value.trim() || undefined;
  }
  if (typeof value === 'number') {
    return String(value);
  }
  if (Array.isArray(value)) {
    return value.map(formatAuthor).filter(Boolean).join(', ') || undefined;
  }
  if (!isValidRecord(value)) {
    return undefined;
  }
  const name = typeof value.name === 'string' ? value.name.trim() : '';
  const email = typeof value.email === 'string' ? value.email.trim() : '';
  if (email && name) return `${email} (${name})`;
  return email || name || undefined;
}

/**
 * Builds the XML lines of one item.
 * @returns The lines, or undefined when the item has to be left out
 */
function buildItem(page: PageModel, context: ItemContext): string[] | undefined {
  const { config, feedConfig, logger } = context;
  const itemMapping = feedConfig.itemMapping || {};

  // Link: an item without one is left out, since a guessed URL would send readers elsewhere
  let link: string | undefined;
  if (itemMapping.link) {
    // Wrapped, so a callback that threw (already reported) differs from one that returned nothing
    const called = callMapping(context, page, 'link mapping', 'item skipped', () => ({
      url: itemMapping.link!(page, config) as unknown,
    }));
    if (!called) return undefined;
    const mapped = called.url;
    if (typeof mapped !== 'string' || !mapped.trim()) {
      logger.warning(
        `RSS feed '${feedConfig.filename}': link mapping returned no URL for page ${page.slug} (item skipped)`,
      );
      return undefined;
    }
    link = resolveAbsoluteUrl(mapped.trim(), config.site.baseUrl);
  } else {
    link = resolveAbsoluteUrl(page.url, config.site.baseUrl);
  }

  const lines: string[] = [`    <item>`];

  // Title
  const title = getFieldValue<string>(page, itemMapping.title, 'title', logger);
  if (title) {
    lines.push(`      <title>${escapeHtml(title)}</title>`);
  }

  lines.push(`      <link>${escapeHtml(link)}</link>`);

  // Description (or full content); a body of only whitespace falls back to the description
  if (itemMapping.includeContent && page.content?.trim()) {
    lines.push(`      <description>${toCdata(page.content)}</description>`);
  } else {
    const description = getFieldValue<string>(page, itemMapping.description, 'description', logger);
    if (description) {
      lines.push(`      <description>${escapeHtml(description)}</description>`);
    }
  }

  // Pub date
  const pubDate = itemMapping.pubDate
    ? getFieldValue<Date | string>(page, itemMapping.pubDate, undefined, logger)
    : getPagePublishedDate(page);
  const formattedPubDate = parseAndFormatDate(pubDate);
  if (formattedPubDate) {
    lines.push(`      <pubDate>${formattedPubDate}</pubDate>`);
  }

  // Author
  const rawAuthor = getFieldValue<unknown>(page, itemMapping.author, 'author', logger);
  const author = formatAuthor(rawAuthor);
  if (author) {
    lines.push(`      <author>${escapeHtml(author)}</author>`);
  } else if (rawAuthor !== undefined && typeof rawAuthor !== 'string') {
    logger.warning(
      `RSS feed '${feedConfig.filename}': the author of page ${page.slug} is neither text nor an object with name or email (author left out)`,
    );
  }

  // Category/categories
  const category = getFieldValue<string | string[] | undefined>(
    page,
    itemMapping.category,
    'tags',
    logger,
  );
  if (category) {
    const categories = Array.isArray(category) ? category : [category];
    for (const cat of categories) {
      lines.push(`      <category>${escapeHtml(cat)}</category>`);
    }
  }

  // GUID: a permalink only when it is an absolute URL
  let guid: string | undefined = link;
  if (itemMapping.guid) {
    const called = callMapping(context, page, 'guid mapping', 'guid left out', () => ({
      value: itemMapping.guid!(page, config) as unknown,
    }));
    guid = called ? String(called.value ?? '') || link : undefined;
  }
  if (guid !== undefined) {
    const isPermaLink = /^https?:\/\//i.test(guid);
    lines.push(`      <guid isPermaLink="${isPermaLink}">${escapeHtml(guid)}</guid>`);
  }

  // Enclosure
  if (feedConfig.enclosure) {
    const enclosure = callMapping(context, page, 'enclosure mapping', 'enclosure left out', () =>
      feedConfig.enclosure!(page),
    );
    if (enclosure) {
      if (typeof enclosure.url !== 'string' || !enclosure.url) {
        logger.warning(
          `RSS feed '${feedConfig.filename}': the enclosure of page ${page.slug} has no url (enclosure left out)`,
        );
      } else {
        // RSS requires a length; 0 means unknown
        const length =
          Number.isFinite(enclosure.length) && enclosure.length >= 0
            ? Math.trunc(enclosure.length)
            : 0;
        lines.push(
          `      <enclosure url="${escapeHtml(resolveAbsoluteUrl(enclosure.url, config.site.baseUrl))}" length="${length}" type="${escapeHtml(enclosure.type)}" />`,
        );
      }
    }
  }

  // Custom elements
  if (feedConfig.customItemElements) {
    const customElements = callMapping(
      context,
      page,
      'customItemElements',
      'extra elements left out',
      () => feedConfig.customItemElements!(page),
    );
    if (isValidRecord(customElements)) {
      for (const [key, value] of Object.entries(customElements)) {
        if (!XML_NAME.test(key)) {
          if (!context.warnedElementNames.has(key)) {
            context.warnedElementNames.add(key);
            logger.warning(
              `RSS feed '${feedConfig.filename}': customItemElements key '${key}' is not a valid XML element name (element left out)`,
            );
          }
          continue;
        }
        if (value !== undefined && value !== null) {
          lines.push(`      <${key}>${escapeHtml(String(value))}</${key}>`);
        }
      }
    }
  }

  lines.push(`    </item>`);
  return lines;
}

/**
 * Generates RSS XML for a single feed
 * @param pages - All pages in the site
 * @param config - Stati configuration
 * @param feedConfig - Feed configuration
 * @param logger - Logger instance for warnings (optional)
 * @returns RSS generation result
 */
export function generateRSSFeed(
  pages: PageModel[],
  config: StatiConfig,
  feedConfig: RSSFeedConfig,
  logger?: Logger,
): RSSGenerationResult {
  const context: ItemContext = {
    config,
    feedConfig,
    logger: logger ?? createFallbackLogger(),
    warnedElementNames: new Set(),
  };

  // Filter and sort pages
  const matched = filterPages(pages, config, feedConfig, context.logger);
  let feedPages = sortPages(matched, feedConfig);

  // Limit to maxItems if specified
  if (feedConfig.maxItems && feedConfig.maxItems > 0) {
    feedPages = feedPages.slice(0, feedConfig.maxItems);
  }

  // Build feed metadata
  const feedLink = resolveAbsoluteUrl(feedConfig.link || config.site.baseUrl, config.site.baseUrl);
  const feedTitle = feedConfig.title;
  const feedDescription = feedConfig.description;

  // Start building XML
  const xmlLines: string[] = [];
  xmlLines.push('<?xml version="1.0" encoding="UTF-8"?>');

  // Build namespace attributes
  const namespaces = feedConfig.namespaces || {};
  const nsAttrs = Object.entries(namespaces)
    .map(([prefix, uri]) => `xmlns:${prefix}="${escapeHtml(uri)}"`)
    .join(' ');

  xmlLines.push(`<rss version="2.0"${nsAttrs ? ' ' + nsAttrs : ''}>`);
  xmlLines.push('  <channel>');
  xmlLines.push(`    <title>${escapeHtml(feedTitle)}</title>`);
  xmlLines.push(`    <link>${escapeHtml(feedLink)}</link>`);
  xmlLines.push(`    <description>${escapeHtml(feedDescription)}</description>`);

  // Optional channel elements
  if (feedConfig.language) {
    xmlLines.push(`    <language>${escapeHtml(feedConfig.language)}</language>`);
  }

  if (feedConfig.copyright) {
    xmlLines.push(`    <copyright>${escapeHtml(feedConfig.copyright)}</copyright>`);
  }

  if (feedConfig.managingEditor) {
    xmlLines.push(`    <managingEditor>${escapeHtml(feedConfig.managingEditor)}</managingEditor>`);
  }

  if (feedConfig.webMaster) {
    xmlLines.push(`    <webMaster>${escapeHtml(feedConfig.webMaster)}</webMaster>`);
  }

  // Publication date and last build date (use same timestamp for consistency)
  const buildDate = new Date();
  xmlLines.push(`    <pubDate>${formatRSSDate(buildDate)}</pubDate>`);

  // Last build date
  xmlLines.push(`    <lastBuildDate>${formatRSSDate(buildDate)}</lastBuildDate>`);

  if (feedConfig.category) {
    xmlLines.push(`    <category>${escapeHtml(feedConfig.category)}</category>`);
  }

  // Generator
  xmlLines.push(`    <generator>Stati Static Site Generator</generator>`);

  if (feedConfig.ttl) {
    xmlLines.push(`    <ttl>${feedConfig.ttl}</ttl>`);
  }

  // Image
  if (feedConfig.image) {
    xmlLines.push(`    <image>`);
    xmlLines.push(
      `      <url>${escapeHtml(resolveAbsoluteUrl(feedConfig.image.url, config.site.baseUrl))}</url>`,
    );
    xmlLines.push(`      <title>${escapeHtml(feedConfig.image.title)}</title>`);
    xmlLines.push(
      `      <link>${escapeHtml(resolveAbsoluteUrl(feedConfig.image.link, config.site.baseUrl))}</link>`,
    );
    if (feedConfig.image.width) {
      xmlLines.push(`      <width>${feedConfig.image.width}</width>`);
    }
    if (feedConfig.image.height) {
      xmlLines.push(`      <height>${feedConfig.image.height}</height>`);
    }
    xmlLines.push(`    </image>`);
  }

  // Add items
  let itemCount = 0;
  for (const page of feedPages) {
    const item = buildItem(page, context);
    if (item) {
      xmlLines.push(...item);
      itemCount++;
    }
  }

  xmlLines.push('  </channel>');
  xmlLines.push('</rss>');

  // Feed text such as a pasted body can hold characters XML has no way to write
  const xml = removeInvalidXmlChars(xmlLines.join('\n'));

  return {
    filename: feedConfig.filename,
    itemCount,
    sizeInBytes: Buffer.byteLength(xml, 'utf8'),
    xml,
  };
}

/**
 * Generates all RSS feeds configured in the site
 * @param pages - All pages in the site
 * @param config - Stati configuration
 * @param logger - Logger instance for warnings (optional)
 * @returns Array of RSS generation results, without the feeds that failed
 */
export function generateRSSFeeds(
  pages: PageModel[],
  config: StatiConfig,
  logger?: Logger,
): RSSGenerationResult[] {
  const rssConfig = config.rss;
  if (!rssConfig || !rssConfig.enabled || !rssConfig.feeds) {
    return [];
  }

  const log = logger ?? createFallbackLogger();
  const results: RSSGenerationResult[] = [];

  // A feed that cannot be generated is reported and the others still are
  for (const feedConfig of rssConfig.feeds) {
    try {
      results.push(generateRSSFeed(pages, config, feedConfig, log));
    } catch (error) {
      log.error(`Failed to generate RSS feed '${feedConfig.filename}': ${describeError(error)}`);
    }
  }

  return results;
}
