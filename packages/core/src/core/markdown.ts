// markdown-it's default export is a value only; the instance type is its named `MarkdownIt` export
import MarkdownItConstructor, { type MarkdownIt, type Token } from 'markdown-it';
import { decodeHTMLAttribute } from 'entities';
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';
import path from 'node:path';
import type { StatiConfig, TocEntry } from '../types/index.js';
import { addBasePath, findHtmlTags, getAttribute, slugify } from './utils/index.js';
import { isDevelopment } from '../env.js';
import { installImageRule, selectEagerImage, IMAGES_ENV_KEY } from '../images/markdown-rule.js';
import type { PageImages } from '../images/runtime.js';

/**
 * Result of rendering markdown content.
 */
export interface MarkdownResult {
  /** The rendered HTML content */
  html: string;
  /** Table of contents entries extracted from headings */
  toc: TocEntry[];
}

/** A TOC entry with the place of its heading in the Markdown, which the search index reads. */
export interface TocHeading extends TocEntry {
  /**
   * The first line of the heading and the line after its last, counted from 0. Unset for a
   * heading a plugin adds that isn't in the source.
   */
  sourceLines?: readonly [start: number, end: number];
}

/** What a parse with {@link createMarkdownProcessor}'s processor leaves in its env */
export type MarkdownSourceEnv = {
  /**
   * The source the block parser read, which {@link TocHeading.sourceLines} counts. It differs
   * from the content given when a plugin rewrites it first, as include plugins do.
   */
  parsedSource?: string;
};

/**
 * Cached markdown processor for dev mode to avoid re-creating on each rebuild.
 * This significantly improves rebuild performance by avoiding repeated plugin loading.
 */
let cachedMarkdownProcessor: MarkdownIt | null = null;

/**
 * Clear the cached markdown processor.
 * Call this when the config changes or when starting a fresh build.
 */
export function clearMarkdownProcessorCache(): void {
  cachedMarkdownProcessor = null;
}

/**
 * Load a markdown plugin, trying different resolution strategies
 */
async function loadMarkdownPlugin(pluginName: string) {
  const fullPluginName = `markdown-it-${pluginName}`;

  // Try importing from current working directory first (for projects using Stati)
  try {
    const require = createRequire(pathToFileURL(path.resolve(process.cwd(), 'package.json')));
    const pluginPath = require.resolve(fullPluginName);
    return await import(pathToFileURL(pluginPath).href);
  } catch {
    // Fallback to standard resolution (for core package dependencies)
    return await import(fullPluginName);
  }
}

/**
 * Creates and configures a MarkdownIt processor based on the provided configuration.
 * Supports both plugin array format and configure function format.
 * In development mode, caches the processor to avoid recreating it on each rebuild.
 */
export async function createMarkdownProcessor(config: StatiConfig): Promise<MarkdownIt> {
  // In dev mode, return cached processor if available
  // This avoids recreating the processor and reloading plugins on each rebuild
  if (isDevelopment() && cachedMarkdownProcessor) {
    return cachedMarkdownProcessor;
  }

  const md = new MarkdownItConstructor({
    html: true,
    linkify: true,
    typographer: true,
  });

  // Image dimensions, lazy loading and responsive variants. Installed first so plugins and
  // markdown.configure can still replace the image rule.
  installImageRule(md);

  // Apply plugins from array format
  if (config.markdown?.plugins) {
    for (const plugin of config.markdown.plugins) {
      if (typeof plugin === 'string') {
        // Plugin name only
        try {
          const pluginModule = await loadMarkdownPlugin(plugin);
          const pluginFunction = pluginModule.default || pluginModule;
          md.use(pluginFunction);
        } catch (error) {
          console.warn(`Failed to load markdown plugin: markdown-it-${plugin}`, error);
        }
      } else if (Array.isArray(plugin) && plugin.length >= 1) {
        // Plugin name with options [name, options]
        const [pluginName, options] = plugin;
        try {
          const pluginModule = await loadMarkdownPlugin(pluginName);
          const pluginFunction = pluginModule.default || pluginModule;
          md.use(pluginFunction, options);
        } catch (error) {
          console.warn(`Failed to load markdown plugin: markdown-it-${pluginName}`, error);
        }
      }
    }
  }

  // Apply user configuration function (this runs after plugins for override capability)
  if (config.markdown?.configure) {
    config.markdown.configure(md);
  }

  // Added last, so it sees the source after every rule that rewrites it ahead of the block parser
  md.core.ruler.before('block', 'stati_parsed_source', (state) => {
    // The first parse wins: a plugin may parse a fragment with the same env later
    (state.env as MarkdownSourceEnv).parsedSource ??= state.src;
  });

  // Cache in dev mode
  if (isDevelopment()) {
    cachedMarkdownProcessor = md;
  }

  return md;
}

/**
 * Extracts text content from an inline token, handling nested children.
 * Recursively processes all token types to capture text from links, images,
 * code, and other inline elements. Inline HTML tags are markup, not text; a line break or a
 * `<br>` counts as a space.
 *
 * @param token - The inline token to extract text from
 * @returns Plain text content
 */
function extractTextFromToken(token: Token): string {
  // Handle tokens with children by recursively extracting from all children
  if (token.children && token.children.length > 0) {
    return token.children.map((child) => extractTextFromToken(child)).join('');
  }

  if (token.type === 'softbreak' || token.type === 'hardbreak') {
    return ' ';
  }

  if (token.type === 'html_inline') {
    return /^<br\b/i.test(token.content) ? ' ' : '';
  }

  // For leaf tokens, return their content
  // This handles 'text', 'code_inline', and other inline token types
  return token.content || '';
}

/** Every tag name, to read the ids of raw HTML */
const ANY_TAG = { has: () => true };

/**
 * Collects the ids the author gave: `id` attributes on tokens, as markdown-it-attrs sets them,
 * and in raw HTML. Generated heading ids stay clear of them, wherever they are on the page.
 *
 * @param tokens - Tokens to read, with their children
 * @param ids - The set to add to
 * @returns The ids
 */
function collectAuthoredIds(tokens: Token[], ids = new Set<string>()): Set<string> {
  for (const token of tokens) {
    const id = token.attrGet('id');
    if (id) {
      ids.add(String(id));
    }
    if (token.type === 'html_block' || token.type === 'html_inline') {
      for (const { attributes } of findHtmlTags(token.content, ANY_TAG)) {
        const value = getAttribute(attributes, 'id')?.value;
        if (value) {
          // Raw HTML still contains character references. Reserve the id the browser sees.
          ids.add(decodeHTMLAttribute(value));
        }
      }
    }
    if (token.children) {
      collectAuthoredIds(token.children, ids);
    }
  }
  return ids;
}

/**
 * Extracts TOC entries from tokens and injects anchor IDs into heading tokens. A heading that
 * already has an id keeps it; the others get one from their text that nothing else on the page
 * uses.
 *
 * @param tokens - The parsed markdown tokens
 * @param tocEnabled - Whether TOC extraction is enabled
 * @returns Array of TOC entries
 */
function extractAndInjectAnchors(tokens: Token[], tocEnabled: boolean): TocHeading[] {
  if (!tocEnabled) {
    return [];
  }

  const toc: TocHeading[] = [];
  const usedIds = collectAuthoredIds(tokens);
  const nextSuffix = new Map<string, number>();

  for (let i = 0; i < tokens.length; i++) {
    const token = tokens[i];
    if (!token) continue;

    if (token.type === 'heading_open') {
      // Extract level from tag (h1, h2, etc.)
      const level = parseInt(token.tag.slice(1), 10);

      // Only include levels 2-6 in TOC (skip h1)
      if (level >= 2 && level <= 6) {
        // Get the inline token that follows (contains heading text)
        const inlineToken = tokens[i + 1];
        if (inlineToken && inlineToken.type === 'inline') {
          const text = extractTextFromToken(inlineToken).trim();
          let id = String(token.attrGet('id') ?? '');

          if (!id) {
            // Fallback for empty slugs (e.g., headings with only emojis or special characters)
            const baseId = slugify(text) || 'heading';
            // Resume where this slug left off, skipping ids reserved by other headings or HTML.
            let suffix = nextSuffix.get(baseId) ?? 0;
            do {
              id = suffix === 0 ? baseId : `${baseId}-${suffix}`;
              suffix++;
            } while (usedIds.has(id));
            nextSuffix.set(baseId, suffix);
            usedIds.add(id);

            // Inject the id attribute into the heading_open token
            token.attrSet('id', id);
          }

          toc.push({ id, text, level, ...(token.map && { sourceLines: token.map }) });
        }
      }
    }
  }

  return toc;
}

/**
 * Extracts table of contents entries from markdown content without rendering HTML.
 * This is more efficient than renderMarkdown when only TOC data is needed.
 *
 * @param content - The markdown content to extract TOC from
 * @param md - The configured MarkdownIt instance
 * @param env - Receives the source the parser read, for a caller that cuts it at the headings
 * @returns Array of TOC entries extracted from headings (levels 2-6), with their source lines
 */
export function extractToc(
  content: string,
  md: MarkdownIt,
  env: MarkdownSourceEnv = {},
): TocHeading[] {
  const tokens = md.parse(content, env);
  return extractAndInjectAnchors(tokens, true);
}

/**
 * Options for {@link renderMarkdown}.
 */
export interface RenderMarkdownOptions {
  /** Image state of the page being rendered; without it images are left as authored */
  images?: PageImages | undefined;
  /**
   * The path the site is served from (`getBasePath()`). Root-absolute link and image URLs get
   * it in front of them; relative, absolute and `#hash` URLs stay as they are.
   */
  basePath?: string | undefined;
}

/**
 * Puts the base path in front of the root-absolute URLs of links and, when the image rule does
 * not handle them, images. Raw HTML in the Markdown stays as written.
 *
 * @param tokens - Tokens to change, with their children
 * @param basePath - The base path
 * @param images - Whether images are handled by the image rule, which adds the base path itself
 */
function addBasePathToTokens(tokens: Token[], basePath: string, images: boolean): void {
  for (const token of tokens) {
    const attribute =
      token.type === 'link_open' ? 'href' : token.type === 'image' && !images ? 'src' : undefined;
    const value = attribute ? token.attrGet(attribute) : null;
    if (attribute && value) {
      token.attrSet(attribute, addBasePath(String(value), basePath));
    }
    if (token.children) {
      addBasePathToTokens(token.children, basePath, images);
    }
  }
}

/**
 * Renders markdown content to HTML with optional TOC extraction.
 *
 * @param content - The markdown content to render
 * @param md - The configured MarkdownIt instance
 * @param tocEnabled - Whether to extract TOC and inject heading anchors (default: true)
 * @param options - Page-specific rendering state
 * @returns Object containing rendered HTML and TOC entries
 */
export function renderMarkdown(
  content: string,
  md: MarkdownIt,
  tocEnabled: boolean = true,
  options: RenderMarkdownOptions = {},
): MarkdownResult {
  // The same env object goes to parsing and rendering so renderer rules see the page's state
  const env: Record<string, unknown> = options.images ? { [IMAGES_ENV_KEY]: options.images } : {};

  // Parse content into tokens
  const tokens = md.parse(content, env);

  // Extract TOC and inject anchor IDs; templates get the entries without their source lines
  const toc = extractAndInjectAnchors(tokens, tocEnabled).map(({ id, text, level }) => ({
    id,
    text,
    level,
  }));

  if (options.images) {
    options.images.eagerToken = selectEagerImage(tokens);
  }

  if (options.basePath) {
    addBasePathToTokens(tokens, options.basePath, options.images !== undefined);
  }

  // Render tokens to HTML
  const html = md.renderer.render(tokens, md.options, env);

  return { html, toc };
}
