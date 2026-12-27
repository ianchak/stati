/**
 * Search index generator tests.
 * @module search/generator.test
 */

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import {
  stripMarkdown,
  generateContentHash,
  buildBreadcrumb,
  extractSectionsFromMarkdown,
  shouldExcludePage,
  compileSearchExclude,
  isGeneratedPageExcludedFromSearch,
  generateSearchIndex,
  collectSearchFields,
  writeSearchIndex,
  computeSearchIndexFilename,
} from '../../src/search/generator.js';
import {
  createMarkdownProcessor,
  extractToc,
  type MarkdownSourceEnv,
  type TocHeading,
} from '../../src/core/markdown.js';
import type { SearchConfig, SearchIndex } from '../../src/types/search.js';
import type { FrontMatter, PageModel } from '../../src/types/content.js';
import type { Logger } from '../../src/types/logging.js';

// Mock fs-extra functions
const { mockWriteFile, mockEnsureDir } = vi.hoisted(() => ({
  mockWriteFile: vi.fn(),
  mockEnsureDir: vi.fn(),
}));

vi.mock('fs-extra', () => ({
  default: {
    writeFile: mockWriteFile,
    ensureDir: mockEnsureDir,
  },
}));

describe('stripMarkdown', () => {
  it('removes code blocks', () => {
    const markdown = 'Before\n```js\nconst x = 1;\n```\nAfter';
    expect(stripMarkdown(markdown)).toBe('Before After');
  });

  it('removes code blocks that open after a list marker or in a quote', () => {
    expect(stripMarkdown('- item\n- ```js\n  const x = 1;\n  ```\n- after')).toBe('item after');
    expect(stripMarkdown('1. ~~~\n   code\n   ~~~\n2. after')).toBe('after');
    expect(stripMarkdown('> ```\n> quoted code\n> ```\n\nAfter')).toBe('After');
  });

  it('removes a code block that is never closed, to the end of the text', () => {
    expect(stripMarkdown('Before\n```js\nconst x = 1;\nmore code')).toBe('Before');
    expect(stripMarkdown('Before\n~~~\ncode\n')).toBe('Before');
    expect(stripMarkdown('- ```\n  code')).toBe('');
  });

  it('keeps the text after the block when a fence closes', () => {
    expect(stripMarkdown('```\ncode\n```\nAfter\n```\nmore\n```\nEnd')).toBe('After End');
  });

  it('does not take three backticks around text for a fence', () => {
    expect(stripMarkdown('```inline``` span\nand more text')).toBe('inline span and more text');
  });

  it('keeps inline code text without backticks', () => {
    const markdown = 'Use `const` to declare constants';
    expect(stripMarkdown(markdown)).toBe('Use const to declare constants');
  });

  it('protects inline code from emphasis and HTML stripping', () => {
    const markdown = 'Set `max_age_days` and call `<%~ include() %>` here';
    expect(stripMarkdown(markdown)).toBe('Set max_age_days and call <%~ include() %> here');
  });

  it('keeps inline code that uses longer backtick delimiters', () => {
    const markdown = 'Wrap it as `` `code` `` or ```a `` b``` in text';
    expect(stripMarkdown(markdown)).toBe('Wrap it as `code` or a `` b in text');
  });

  it('removes table pipes and delimiter rows', () => {
    const markdown = '| Option | Type |\n| --- | :---: |\n| `ttlSeconds` | number |';
    expect(stripMarkdown(markdown)).toBe('Option Type ttlSeconds number');
  });

  it('removes images', () => {
    const markdown = 'Check this ![alt text](image.png) picture';
    expect(stripMarkdown(markdown)).toBe('Check this picture');
  });

  it('converts links to just text', () => {
    const markdown = 'Visit [our site](https://example.com) today';
    expect(stripMarkdown(markdown)).toBe('Visit our site today');
  });

  it('removes bold and italic markers', () => {
    const markdown = 'This is **bold** and *italic* and ***both***';
    expect(stripMarkdown(markdown)).toBe('This is bold and italic and both');
  });

  it('removes heading markers', () => {
    const markdown = '## Section Title\nContent here';
    expect(stripMarkdown(markdown)).toBe('Section Title Content here');
  });

  it('removes blockquote markers', () => {
    const markdown = '> This is a quote\n> Another line';
    expect(stripMarkdown(markdown)).toBe('This is a quote Another line');
  });

  it('removes list markers', () => {
    const markdown = '- Item one\n- Item two\n1. Numbered';
    expect(stripMarkdown(markdown)).toBe('Item one Item two Numbered');
  });

  it('handles empty input', () => {
    expect(stripMarkdown('')).toBe('');
  });

  it('handles plain text', () => {
    expect(stripMarkdown('No markdown here')).toBe('No markdown here');
  });

  it('removes strikethrough text', () => {
    const markdown = 'This has ~~deleted~~ text';
    expect(stripMarkdown(markdown)).toBe('This has deleted text');
  });

  it('removes reference-style link definitions', () => {
    const markdown = 'Text here\n[id]: https://example.com "Title"\nMore text';
    expect(stripMarkdown(markdown)).toBe('Text here More text');
  });

  it('removes HTML tags', () => {
    const markdown = 'Text with <strong>HTML</strong> and <em>tags</em>';
    expect(stripMarkdown(markdown)).toBe('Text with HTML and tags');
  });

  it('removes horizontal rules', () => {
    const markdown = 'Before\n---\nAfter';
    expect(stripMarkdown(markdown)).toBe('Before After');
  });

  it('removes asterisk horizontal rules', () => {
    const markdown = 'Before\n***\nAfter';
    expect(stripMarkdown(markdown)).toBe('Before After');
  });

  it('removes underscore emphasis', () => {
    const markdown = 'This is __bold__ and _italic_';
    expect(stripMarkdown(markdown)).toBe('This is bold and italic');
  });
});

describe('generateContentHash', () => {
  it('generates 8-character hash', () => {
    const hash = generateContentHash('test content');
    expect(hash).toHaveLength(8);
  });

  it('produces consistent hashes', () => {
    const hash1 = generateContentHash('same content');
    const hash2 = generateContentHash('same content');
    expect(hash1).toBe(hash2);
  });

  it('produces different hashes for different content', () => {
    const hash1 = generateContentHash('content A');
    const hash2 = generateContentHash('content B');
    expect(hash1).not.toBe(hash2);
  });
});

describe('buildBreadcrumb', () => {
  it('returns title for root URL', () => {
    expect(buildBreadcrumb('/', 'Home')).toBe('Home');
  });

  it('returns title for empty URL', () => {
    expect(buildBreadcrumb('', 'Home')).toBe('Home');
  });

  it('builds breadcrumb from URL segments', () => {
    expect(buildBreadcrumb('/getting-started/installation', 'Installation')).toBe(
      'Getting Started > Installation',
    );
  });

  it('handles single segment URL', () => {
    expect(buildBreadcrumb('/about', 'About')).toBe('About');
  });

  it('handles deep nesting', () => {
    expect(buildBreadcrumb('/api/hooks/use-state', 'useState')).toBe('API > Hooks > useState');
  });

  it('keeps known acronyms uppercase', () => {
    expect(buildBreadcrumb('/cli/commands', 'Commands')).toBe('CLI > Commands');
    expect(buildBreadcrumb('/seo-guides/basics', 'Basics')).toBe('SEO Guides > Basics');
  });
});

describe('extractSectionsFromMarkdown', () => {
  const defaultConfig: SearchConfig = {
    enabled: true,
    headingLevels: [2, 3],
    maxContentLength: 1000,
    maxPreviewLength: 500,
  };

  it('creates page-level document', () => {
    const toc: TocHeading[] = [];
    const markdown = '# Page Title\n\nIntroduction text.';
    const docs = extractSectionsFromMarkdown(
      toc,
      markdown,
      '/test',
      'Test Page',
      undefined,
      defaultConfig,
    );

    expect(docs).toHaveLength(1);
    expect(docs[0]).toMatchObject({
      id: '/test#top',
      url: '/test',
      anchor: '',
      title: 'Test Page',
      heading: 'Test Page',
      level: 1,
    });
  });

  it('extracts heading sections', () => {
    const toc: TocHeading[] = [
      { id: 'section-one', text: 'Section One', level: 2, sourceLines: [4, 5] },
      { id: 'subsection', text: 'Subsection', level: 3, sourceLines: [8, 9] },
    ];
    const markdown = `# Page Title

Intro

## Section One

Content of section one.

### Subsection

Content of subsection.`;
    const docs = extractSectionsFromMarkdown(
      toc,
      markdown,
      '/test',
      'Test Page',
      undefined,
      defaultConfig,
    );

    expect(docs).toHaveLength(3);
    expect(docs[1]).toMatchObject({
      id: '/test#section-one',
      anchor: 'section-one',
      heading: 'Section One',
      level: 2,
    });
    expect(docs[2]).toMatchObject({
      id: '/test#subsection',
      anchor: 'subsection',
      heading: 'Subsection',
      level: 3,
    });
  });

  it('ignores headings outside configured levels', () => {
    const toc: TocHeading[] = [{ id: 'h4', text: 'H4 Heading', level: 4, sourceLines: [2, 3] }];
    const markdown = `# Title

#### H4 Heading

Content`;
    const docs = extractSectionsFromMarkdown(
      toc,
      markdown,
      '/test',
      'Test',
      undefined,
      defaultConfig,
    );

    expect(docs).toHaveLength(1); // Only page-level
  });

  it('includes tags when provided', () => {
    const toc: TocHeading[] = [];
    const markdown = '# Title\n\nContent';
    const tags = ['tag1', 'tag2'] as const;
    const docs = extractSectionsFromMarkdown(toc, markdown, '/test', 'Test', tags, defaultConfig);

    expect(docs[0]?.tags).toEqual(['tag1', 'tag2']);
  });

  it('truncates content to maxContentLength', () => {
    const longContent = 'A'.repeat(2000);
    const toc: TocHeading[] = [{ id: 'section', text: 'Section', level: 2, sourceLines: [0, 1] }];
    const markdown = `## Section\n\n${longContent}`;
    const config: SearchConfig = { ...defaultConfig, maxContentLength: 100 };
    const docs = extractSectionsFromMarkdown(toc, markdown, '/test', 'Test', undefined, config);

    const sectionDoc = docs.find((d) => d.anchor === 'section');
    expect(sectionDoc?.content.length).toBeLessThanOrEqual(100);
  });
});

describe('shouldExcludePage', () => {
  const createPage = (overrides: Partial<PageModel> = {}): PageModel => ({
    slug: 'test',
    url: '/test',
    sourcePath: '/src/test.md',
    content: 'content',
    frontMatter: {},
    ...overrides,
  });

  it('excludes draft pages', () => {
    const page = createPage({ frontMatter: { draft: true } });
    const config: SearchConfig = { enabled: true };
    expect(shouldExcludePage(page, config)).toBe(true);
  });

  it.each(['no', 'false', 'true', 1])(
    'indexes a page whose draft is %s, which only true makes a draft',
    (draft) => {
      const page = createPage({ frontMatter: { draft } as unknown as FrontMatter });
      expect(shouldExcludePage(page, { enabled: true })).toBe(false);
    },
  );

  it('excludes home page by default', () => {
    const page = createPage({ url: '/' });
    const config: SearchConfig = { enabled: true };
    expect(shouldExcludePage(page, config)).toBe(true);
  });

  it('excludes empty URL (home page) by default', () => {
    const page = createPage({ url: '' });
    const config: SearchConfig = { enabled: true };
    expect(shouldExcludePage(page, config)).toBe(true);
  });

  it('includes home page when configured', () => {
    const page = createPage({ url: '/' });
    const config: SearchConfig = { enabled: true, includeHomePage: true };
    expect(shouldExcludePage(page, config)).toBe(false);
  });

  it('excludes pages matching exclude patterns', () => {
    const page = createPage({ url: '/private/secret' });
    const config: SearchConfig = { enabled: true, exclude: ['/private/**'] };
    expect(shouldExcludePage(page, config)).toBe(true);
  });

  it('includes non-matching pages', () => {
    const page = createPage({ url: '/public/page' });
    const config: SearchConfig = { enabled: true, exclude: ['/private/**'] };
    expect(shouldExcludePage(page, config)).toBe(false);
  });

  // search.exclude matches the whole URL, unlike the sitemap's excludePatterns
  it('exclude: a pattern without wildcards leaves out that URL only, not the URLs below it', () => {
    const config: SearchConfig = { enabled: true, exclude: ['/blog'] };
    expect(shouldExcludePage(createPage({ url: '/blog' }), config)).toBe(true);
    expect(shouldExcludePage(createPage({ url: '/blog/post' }), config)).toBe(false);
  });

  it('matches with exclude patterns compiled once by compileSearchExclude', () => {
    const config: SearchConfig = { enabled: true, exclude: ['/private/**'] };
    const isExcludedUrl = compileSearchExclude({ enabled: true, exclude: ['/other/**'] });

    // The compiled patterns decide, not config.exclude
    expect(shouldExcludePage(createPage({ url: '/other/a' }), config, isExcludedUrl)).toBe(true);
    expect(shouldExcludePage(createPage({ url: '/private/a' }), config, isExcludedUrl)).toBe(false);
  });

  describe('generated and pagination pages', () => {
    const generated = { key: 'css', label: 'CSS', items: [], template: 'tags/[tag].md' };
    const config: SearchConfig = { enabled: true };

    it('excludes generated pages unless their template sets search: true', () => {
      expect(shouldExcludePage(createPage({ url: '/tags/css', generated }), config)).toBe(true);
      expect(
        shouldExcludePage(
          createPage({ url: '/tags/css', generated, frontMatter: { search: true } }),
          config,
        ),
      ).toBe(false);
      expect(isGeneratedPageExcludedFromSearch(createPage())).toBe(false);
    });

    it('always excludes later pages of a listing', () => {
      const pagination = {
        pageNumber: 2,
        totalPages: 2,
        items: [],
        urls: ['/blog', '/blog/page/2'],
      };
      expect(shouldExcludePage(createPage({ url: '/blog/page/2', pagination }), config)).toBe(true);
      expect(
        shouldExcludePage(
          createPage({
            url: '/tags/css/page/2',
            generated,
            pagination,
            frontMatter: { search: true },
          }),
          config,
        ),
      ).toBe(true);
      // The first page of a listing is the page itself
      expect(
        shouldExcludePage(createPage({ pagination: { ...pagination, pageNumber: 1 } }), config),
      ).toBe(false);
    });
  });

  describe('the 404 page', () => {
    const config: SearchConfig = { enabled: true };

    it('excludes the page at /404 or /404/', () => {
      expect(shouldExcludePage(createPage({ url: '/404' }), config)).toBe(true);
      expect(shouldExcludePage(createPage({ url: '/404/' }), config)).toBe(true);
    });

    it('includes it when it sets search: true, unless an exclude pattern matches', () => {
      const optedIn = createPage({ url: '/404', frontMatter: { search: true } });
      expect(shouldExcludePage(optedIn, config)).toBe(false);
      expect(shouldExcludePage(optedIn, { enabled: true, exclude: ['/404'] })).toBe(true);
    });

    it('includes a page named 404 in a subfolder', () => {
      expect(shouldExcludePage(createPage({ url: '/docs/404' }), config)).toBe(false);
    });
  });
});

describe('generateSearchIndex', () => {
  const createPage = (url: string, title: string, draft = false): PageModel => ({
    slug: url.split('/').pop() || 'index',
    url,
    sourcePath: `/src${url}.md`,
    content: '',
    frontMatter: { title, draft },
  });

  const createSearchablePage = (
    url: string,
    title: string,
    markdownContent: string,
    toc: TocHeading[] = [],
    draft = false,
  ) => ({
    page: createPage(url, title, draft),
    toc,
    markdownContent,
  });

  it('generates search index with correct structure', () => {
    const searchablePages = [createSearchablePage('/about', 'About', '# About\n\nAbout content')];
    const config: SearchConfig = { enabled: true, includeHomePage: true };

    const index = generateSearchIndex(searchablePages, config);

    expect(index).toMatchObject({
      version: '1.0.0',
      basePath: expect.any(String),
      documentCount: expect.any(Number),
      generatedAt: expect.any(String),
      documents: expect.any(Array),
    });
  });

  it('gives a site served from the root an empty base path', () => {
    const searchablePages = [createSearchablePage('/about', 'About', '# About\n\nAbout content')];

    const index = generateSearchIndex(searchablePages, { enabled: true });

    expect(index.basePath).toBe('');
  });

  it('records the base path and keeps each url relative to the site root', () => {
    const searchablePages = [createSearchablePage('/about', 'About', '# About\n\nAbout content')];

    const index = generateSearchIndex(searchablePages, { enabled: true }, undefined, '/sub');

    expect(index.basePath).toBe('/sub');
    expect(index.documents.map((d) => d.url)).toEqual(['/about']);
    expect(index.documents.map((d) => d.id)).toEqual(['/about#top']);
  });

  it('excludes draft pages', () => {
    const searchablePages = [
      createSearchablePage('/published', 'Published', '# Published\n\nContent'),
      createSearchablePage('/draft', 'Draft', '# Draft\n\nContent', [], true),
    ];
    const config: SearchConfig = { enabled: true };

    const index = generateSearchIndex(searchablePages, config);

    const urls = index.documents.map((d) => d.url);
    expect(urls).toContain('/published');
    expect(urls).not.toContain('/draft');
  });

  it('sets correct ISO timestamp', () => {
    const searchablePages = [createSearchablePage('/test', 'Test', '# Test\n\nContent')];
    const config: SearchConfig = { enabled: true };

    const index = generateSearchIndex(searchablePages, config);

    expect(() => new Date(index.generatedAt)).not.toThrow();
  });

  it('warns once through the logger about an invalid exclude pattern and keeps the others', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const logger = { warning: vi.fn() } as unknown as Logger;
    const searchablePages = [
      createSearchablePage('/a', 'A', '# A\n\nContent'),
      createSearchablePage('/b', 'B', '# B\n\nContent'),
      createSearchablePage('/private/c', 'C', '# C\n\nContent'),
    ];
    const config: SearchConfig = { enabled: true, exclude: ['/[x', '/private/**'] };

    const index = generateSearchIndex(searchablePages, config, logger);

    expect(index.documents.map((d) => d.url)).toEqual(['/a', '/b']);
    expect(logger.warning).toHaveBeenCalledTimes(1);
    expect(logger.warning).toHaveBeenCalledWith(
      'Ignoring invalid pattern "/[x" in search.exclude: Unclosed character class at position 1',
    );
    expect(warn).not.toHaveBeenCalled();
  });
});

describe('search.fields', () => {
  const logger = (): Logger => ({ warning: vi.fn() }) as unknown as Logger;

  describe('collectSearchFields', () => {
    const collect = (frontMatter: Record<string, unknown>, names: string[], log?: Logger) =>
      collectSearchFields(frontMatter as FrontMatter, names, '/news/story', log);

    it('returns nothing without field names', () => {
      expect(collect({ title: 'T', description: 'D' }, [])).toBeUndefined();
      expect(collectSearchFields({ title: 'T' }, undefined, '/story')).toBeUndefined();
    });

    it('copies strings, numbers, booleans, arrays and objects as they are', () => {
      const values = {
        description: 'A story',
        rank: 3,
        featured: false,
        authors: ['Ada', 'Grace'],
        meta: { region: 'EU', tags: ['a'], parent: null },
      };
      expect(collect(values, Object.keys(values))).toEqual(values);
    });

    it('writes dates as ISO strings, nested ones too', () => {
      const date = new Date('2026-10-25T09:15:00.000Z');
      expect(collect({ date, history: [{ at: date }] }, ['date', 'history'])).toEqual({
        date: '2026-10-25T09:15:00.000Z',
        history: [{ at: '2026-10-25T09:15:00.000Z' }],
      });
    });

    it('leaves out fields the page does not set, or sets to null or undefined', () => {
      const log = logger();
      expect(
        collect({ description: null, section: undefined }, ['description', 'section', 'date'], log),
      ).toBeUndefined();
      expect(log.warning).not.toHaveBeenCalled();
    });

    it('does not read inherited properties', () => {
      expect(collect({}, ['constructor', 'toString', '__proto__'])).toBeUndefined();
    });

    it('keeps a field named __proto__ as an own property', () => {
      const frontMatter = JSON.parse('{"__proto__": {"x": 1}}') as Record<string, unknown>;
      const fields = collect(frontMatter, ['__proto__'])!;
      expect(Object.keys(fields)).toEqual(['__proto__']);
      expect(JSON.stringify(fields)).toBe('{"__proto__":{"x":1}}');
    });

    it('lists a repeated field name once', () => {
      expect(collect({ section: 'World' }, ['section', 'section'])).toEqual({ section: 'World' });
    });

    it('skips values JSON cannot hold, with a warning that names the page and the field', () => {
      const log = logger();
      const circular: Record<string, unknown> = {};
      circular.self = circular;
      class Point {
        x = 1;
      }
      const bad: Record<string, unknown> = {
        fn: () => 1,
        symbol: Symbol('s'),
        big: BigInt(10),
        nan: Number.NaN,
        infinite: Number.POSITIVE_INFINITY,
        badDate: new Date('not a date'),
        instance: new Point(),
        map: new Map(),
        sparse: [1, undefined],
        nestedFn: { a: { b: () => 1 } },
        nestedBadDate: [{ at: new Date('x') }],
        circular,
        loop: [circular],
      };

      const fields = collect({ ok: 'kept', ...bad }, ['ok', ...Object.keys(bad)], log);

      expect(fields).toEqual({ ok: 'kept' });
      expect(log.warning).toHaveBeenCalledTimes(Object.keys(bad).length);
      expect(log.warning).toHaveBeenCalledWith(
        'Search field "fn" of /news/story cannot be written as JSON and is left out of the search index.',
      );
    });

    it('skips them quietly without a logger', () => {
      expect(collect({ fn: () => 1 }, ['fn'])).toBeUndefined();
    });

    it('accepts the same object in two places, since that is no cycle', () => {
      const shared = { a: 1 };
      expect(collect({ pair: [shared, shared] }, ['pair'])).toEqual({
        pair: [{ a: 1 }, { a: 1 }],
      });
    });

    it('accepts objects without a prototype', () => {
      const bare = Object.assign(Object.create(null) as Record<string, unknown>, { a: 1 });
      expect(collect({ bare }, ['bare'])).toEqual({ bare: { a: 1 } });
    });
  });

  describe('in documents', () => {
    const page = (url: string, frontMatter: Record<string, unknown>): PageModel => ({
      slug: url.split('/').pop() || 'index',
      url,
      sourcePath: `/src${url}.md`,
      content: '',
      frontMatter: { title: 'Story', ...frontMatter } as FrontMatter,
    });
    const searchable = (p: PageModel, markdown: string, toc: TocHeading[] = []) => ({
      page: p,
      toc,
      markdownContent: markdown,
    });
    const toc: TocHeading[] = [{ id: 'part', text: 'Part', level: 2, sourceLines: [2, 3] }];
    const markdown = 'Intro.\n\n## Part\n\nDetails.';

    it('puts the fields on the page-level document only', () => {
      const date = new Date('2026-10-25T09:15:00.000Z');
      const story = page('/news/story', { description: 'Standfirst', date, section: 'World' });
      const index = generateSearchIndex([searchable(story, markdown, toc)], {
        enabled: true,
        fields: ['description', 'date', 'section'],
      });

      expect(index.documents).toHaveLength(2);
      expect(index.documents[0]).toMatchObject({
        id: '/news/story#top',
        level: 1,
        fields: { description: 'Standfirst', date: '2026-10-25T09:15:00.000Z', section: 'World' },
      });
      expect(index.documents[1]).toMatchObject({ id: '/news/story#part', level: 2 });
      expect(index.documents[1]).not.toHaveProperty('fields');
    });

    it('leaves out the fields a page lacks, and the key when it has none', () => {
      const index = generateSearchIndex(
        [
          searchable(page('/a', { description: 'Only this' }), markdown),
          searchable(page('/b', {}), markdown),
        ],
        { enabled: true, fields: ['description', 'section'] },
      );

      expect(index.documents[0]!.fields).toEqual({ description: 'Only this' });
      expect(index.documents[1]).not.toHaveProperty('fields');
    });

    it('writes the same documents without fields as with an empty or unmatched list', () => {
      const pages = [searchable(page('/a', { description: 'D', tags: ['x'] }), markdown, toc)];
      const documents = (config: SearchConfig) =>
        JSON.stringify(generateSearchIndex(pages, config).documents);

      const without = documents({ enabled: true });
      expect(documents({ enabled: true, fields: [] })).toBe(without);
      expect(documents({ enabled: true, fields: ['section'] })).toBe(without);
      expect(without).not.toContain('fields');
    });

    it('changes the serialized documents when a listed field changes', () => {
      const config: SearchConfig = { enabled: true, fields: ['description'] };
      const documents = (description: string) =>
        JSON.stringify(
          generateSearchIndex([searchable(page('/a', { description }), markdown)], config)
            .documents,
        );

      expect(documents('one')).not.toBe(documents('two'));
      expect(documents('one')).toBe(documents('one'));
    });

    it('warns through the logger it is given', () => {
      const log = logger();
      generateSearchIndex(
        [searchable(page('/a', { description: () => 1 }), markdown)],
        { enabled: true, fields: ['description'] },
        log,
      );

      expect(log.warning).toHaveBeenCalledWith(
        'Search field "description" of /a cannot be written as JSON and is left out of the search index.',
      );
    });

    it('takes the fields of a page-level document from extractSectionsFromMarkdown', () => {
      const docs = extractSectionsFromMarkdown(
        toc,
        markdown,
        '/a',
        'A',
        undefined,
        { enabled: true },
        { section: 'World' },
      );
      expect(docs[0]!.fields).toEqual({ section: 'World' });
      expect(docs[1]).not.toHaveProperty('fields');
    });
  });
});

describe('writeSearchIndex', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockWriteFile.mockResolvedValue(undefined);
    mockEnsureDir.mockResolvedValue(undefined);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('writes search index to output directory', async () => {
    const searchIndex: SearchIndex = {
      version: '1.0.0',
      basePath: '',
      generatedAt: new Date().toISOString(),
      documentCount: 2,
      documents: [
        {
          id: '/test#top',
          url: '/test',
          anchor: '',
          title: 'Test',
          heading: 'Test',
          level: 1,
          content: 'Test content',
          breadcrumb: 'Test',
        },
      ],
    };

    const result = await writeSearchIndex(searchIndex, '/dist', 'search-index-abc123.json');

    expect(mockEnsureDir).toHaveBeenCalledWith('/dist');
    expect(mockWriteFile).toHaveBeenCalledWith(
      expect.stringContaining('search-index-abc123.json'),
      expect.any(String),
      'utf-8',
    );
    expect(result).toMatchObject({
      enabled: true,
      indexPath: '/search-index-abc123.json',
      documentCount: 2,
    });
  });

  it('returns correct metadata with document count', async () => {
    const searchIndex: SearchIndex = {
      version: '1.0.0',
      basePath: '',
      generatedAt: new Date().toISOString(),
      documentCount: 5,
      documents: [],
    };

    const result = await writeSearchIndex(searchIndex, '/output', 'search.json');

    expect(result.documentCount).toBe(5);
    expect(result.indexPath).toBe('/search.json');
    expect(result.enabled).toBe(true);
  });

  it('serializes index as compact JSON', async () => {
    const searchIndex: SearchIndex = {
      version: '1.0.0',
      basePath: '',
      generatedAt: '2024-01-01T00:00:00.000Z',
      documentCount: 1,
      documents: [],
    };

    await writeSearchIndex(searchIndex, '/dist', 'index.json');

    const writtenContent = mockWriteFile.mock.calls[0]?.[1] as string;
    // Compact JSON should not have newlines or indentation
    expect(writtenContent).not.toContain('\n');
    expect(JSON.parse(writtenContent)).toEqual(searchIndex);
  });

  describe('skipIfUnchanged optimization', () => {
    // Import the module to reset its internal state
    let writeSearchIndexModule: typeof import('../../src/search/generator.js');

    beforeEach(async () => {
      vi.clearAllMocks();
      mockWriteFile.mockResolvedValue(undefined);
      mockEnsureDir.mockResolvedValue(undefined);

      // Reset the module to clear cached state between tests
      vi.resetModules();
      writeSearchIndexModule = await import('../../src/search/generator.js');
    });

    afterEach(() => {
      vi.clearAllMocks();
    });

    it('writes file on first call even with skipIfUnchanged=true', async () => {
      const searchIndex: SearchIndex = {
        version: '1.0.0',
        basePath: '',
        generatedAt: '2024-01-01T00:00:00.000Z',
        documentCount: 2,
        documents: [
          {
            id: '/test#top',
            url: '/test',
            anchor: '',
            title: 'Test',
            heading: 'Test',
            level: 1,
            content: 'Test content',
            breadcrumb: 'Test',
          },
        ],
      };

      await writeSearchIndexModule.writeSearchIndex(searchIndex, '/dist', 'index.json', true);

      expect(mockWriteFile).toHaveBeenCalledTimes(1);
    });

    it('skips write when content hash matches (same count, same content)', async () => {
      const searchIndex: SearchIndex = {
        version: '1.0.0',
        basePath: '',
        generatedAt: '2024-01-01T00:00:00.000Z',
        documentCount: 2,
        documents: [
          {
            id: '/test#top',
            url: '/test',
            anchor: '',
            title: 'Test',
            heading: 'Test',
            level: 1,
            content: 'Test content',
            breadcrumb: 'Test',
          },
        ],
      };

      // First write
      await writeSearchIndexModule.writeSearchIndex(searchIndex, '/dist', 'index.json', true);
      expect(mockWriteFile).toHaveBeenCalledTimes(1);

      // Second write with identical content - should skip
      await writeSearchIndexModule.writeSearchIndex(searchIndex, '/dist', 'index.json', true);
      expect(mockWriteFile).toHaveBeenCalledTimes(1); // Still 1, not 2
    });

    it('writes when document count changes (fast path)', async () => {
      const searchIndex1: SearchIndex = {
        version: '1.0.0',
        basePath: '',
        generatedAt: '2024-01-01T00:00:00.000Z',
        documentCount: 2,
        documents: [
          {
            id: '/test#top',
            url: '/test',
            anchor: '',
            title: 'Test',
            heading: 'Test',
            level: 1,
            content: 'Test content',
            breadcrumb: 'Test',
          },
        ],
      };

      const searchIndex2: SearchIndex = {
        ...searchIndex1,
        documentCount: 3,
        documents: [
          ...searchIndex1.documents,
          {
            id: '/new#top',
            url: '/new',
            anchor: '',
            title: 'New',
            heading: 'New',
            level: 1,
            content: 'New content',
            breadcrumb: 'New',
          },
        ],
      };

      await writeSearchIndexModule.writeSearchIndex(searchIndex1, '/dist', 'index.json', true);
      await writeSearchIndexModule.writeSearchIndex(searchIndex2, '/dist', 'index.json', true);

      expect(mockWriteFile).toHaveBeenCalledTimes(2);
    });

    it('writes when content changes but count stays same (hash detects change)', async () => {
      const searchIndex1: SearchIndex = {
        version: '1.0.0',
        basePath: '',
        generatedAt: '2024-01-01T00:00:00.000Z',
        documentCount: 2,
        documents: [
          {
            id: '/test#top',
            url: '/test',
            anchor: '',
            title: 'Test',
            heading: 'Test',
            level: 1,
            content: 'Original content',
            breadcrumb: 'Test',
          },
        ],
      };

      const searchIndex2: SearchIndex = {
        version: '1.0.0',
        basePath: '',
        generatedAt: '2024-01-01T00:00:00.000Z',
        documentCount: 2, // Same count
        documents: [
          {
            id: '/test#top',
            url: '/test',
            anchor: '',
            title: 'Test',
            heading: 'Test',
            level: 1,
            content: 'Modified content', // Different content
            breadcrumb: 'Test',
          },
        ],
      };

      await writeSearchIndexModule.writeSearchIndex(searchIndex1, '/dist', 'index.json', true);
      await writeSearchIndexModule.writeSearchIndex(searchIndex2, '/dist', 'index.json', true);

      // Should write both times because content hash differs
      expect(mockWriteFile).toHaveBeenCalledTimes(2);
    });

    it('always writes when skipIfUnchanged=false', async () => {
      const searchIndex: SearchIndex = {
        version: '1.0.0',
        basePath: '',
        generatedAt: '2024-01-01T00:00:00.000Z',
        documentCount: 2,
        documents: [
          {
            id: '/test#top',
            url: '/test',
            anchor: '',
            title: 'Test',
            heading: 'Test',
            level: 1,
            content: 'Test content',
            breadcrumb: 'Test',
          },
        ],
      };

      // Multiple writes with skipIfUnchanged=false
      await writeSearchIndexModule.writeSearchIndex(searchIndex, '/dist', 'index.json', false);
      await writeSearchIndexModule.writeSearchIndex(searchIndex, '/dist', 'index.json', false);
      await writeSearchIndexModule.writeSearchIndex(searchIndex, '/dist', 'index.json', false);

      expect(mockWriteFile).toHaveBeenCalledTimes(3);
    });

    it('returns correct metadata when skipping write', async () => {
      const searchIndex: SearchIndex = {
        version: '1.0.0',
        basePath: '',
        generatedAt: '2024-01-01T00:00:00.000Z',
        documentCount: 5,
        documents: [],
      };

      // First write
      const result1 = await writeSearchIndexModule.writeSearchIndex(
        searchIndex,
        '/dist',
        'search.json',
        true,
      );
      expect(result1.documentCount).toBe(5);
      expect(result1.enabled).toBe(true);

      // Second write (skipped)
      const result2 = await writeSearchIndexModule.writeSearchIndex(
        searchIndex,
        '/dist',
        'search.json',
        true,
      );
      expect(result2.documentCount).toBe(5);
      expect(result2.enabled).toBe(true);
      expect(result2.indexPath).toBe('/search.json');
    });

    it('handles empty documents array', async () => {
      const searchIndex: SearchIndex = {
        version: '1.0.0',
        basePath: '',
        generatedAt: '2024-01-01T00:00:00.000Z',
        documentCount: 0,
        documents: [],
      };

      await writeSearchIndexModule.writeSearchIndex(searchIndex, '/dist', 'index.json', true);
      await writeSearchIndexModule.writeSearchIndex(searchIndex, '/dist', 'index.json', true);

      expect(mockWriteFile).toHaveBeenCalledTimes(1); // Should skip second write
    });
  });
});

describe('computeSearchIndexFilename', () => {
  it('returns hashed filename by default', () => {
    const config: SearchConfig = { enabled: true };
    const filename = computeSearchIndexFilename(config, 'build-123');

    expect(filename).toMatch(/^search-index-[a-f0-9]{8}\.json$/);
  });

  it('returns non-hashed filename when hashFilename is false', () => {
    const config: SearchConfig = { enabled: true, hashFilename: false };
    const filename = computeSearchIndexFilename(config, 'build-123');

    expect(filename).toBe('search-index.json');
  });

  it('uses custom indexName', () => {
    const config: SearchConfig = { enabled: true, indexName: 'custom-search', hashFilename: false };
    const filename = computeSearchIndexFilename(config);

    expect(filename).toBe('custom-search.json');
  });

  it('generates consistent hash for same build ID', () => {
    const config: SearchConfig = { enabled: true };
    const filename1 = computeSearchIndexFilename(config, 'same-build-id');
    const filename2 = computeSearchIndexFilename(config, 'same-build-id');

    expect(filename1).toBe(filename2);
  });

  it('generates different hash for different build IDs', () => {
    const config: SearchConfig = { enabled: true };
    const filename1 = computeSearchIndexFilename(config, 'build-1');
    const filename2 = computeSearchIndexFilename(config, 'build-2');

    expect(filename1).not.toBe(filename2);
  });

  it('generates hash using timestamp when no build ID provided', () => {
    const config: SearchConfig = { enabled: true };
    const filename = computeSearchIndexFilename(config);

    expect(filename).toMatch(/^search-index-[a-f0-9]{8}\.json$/);
  });
});

describe('buildBreadcrumb edge cases', () => {
  it('handles URL with only slashes', () => {
    // After filtering '/' which becomes [], segments.length === 0
    expect(buildBreadcrumb('///', 'Title')).toBe('Title');
  });

  it('handles URL that becomes empty after filtering', () => {
    expect(buildBreadcrumb('/', 'Home')).toBe('Home');
  });
});

describe('extractSectionsFromMarkdown edge cases', () => {
  const defaultConfig: SearchConfig = {
    enabled: true,
    headingLevels: [2, 3],
    maxContentLength: 1000,
    maxPreviewLength: 500,
  };

  it('skips empty sections', () => {
    const toc: TocHeading[] = [
      { id: 'empty-section', text: 'Empty Section', level: 2, sourceLines: [0, 1] },
      { id: 'filled-section', text: 'Filled Section', level: 2, sourceLines: [4, 5] },
    ];
    // Section with only whitespace should be skipped
    const markdown = `## Empty Section



## Filled Section

This has actual content.`;

    const docs = extractSectionsFromMarkdown(
      toc,
      markdown,
      '/test',
      'Test Page',
      undefined,
      defaultConfig,
    );

    // Should have page-level doc + filled section, but not empty section
    const emptySection = docs.find((d) => d.anchor === 'empty-section');
    const filledSection = docs.find((d) => d.anchor === 'filled-section');

    expect(emptySection).toBeUndefined();
    expect(filledSection).toBeDefined();
  });

  it('handles heading with markdown formatting in text', () => {
    const toc: TocHeading[] = [
      { id: 'bold-heading', text: 'Bold Heading', level: 2, sourceLines: [0, 1] },
    ];
    const markdown = `## **Bold Heading**

Content here.`;

    const docs = extractSectionsFromMarkdown(
      toc,
      markdown,
      '/test',
      'Test',
      undefined,
      defaultConfig,
    );

    // The heading should be matched despite markdown formatting
    expect(docs.length).toBeGreaterThan(1);
  });

  it('handles TOC entries with no matching headings in content', () => {
    const toc: TocHeading[] = [{ id: 'missing-heading', text: 'Missing Heading', level: 2 }];
    const markdown = `# Page Title

Some content but no h2 headings.`;

    const docs = extractSectionsFromMarkdown(
      toc,
      markdown,
      '/test',
      'Test',
      undefined,
      defaultConfig,
    );

    // Should only have page-level document
    expect(docs).toHaveLength(1);
    expect(docs[0]?.level).toBe(1);
  });

  it('uses default config values when not specified', () => {
    const toc: TocHeading[] = [{ id: 'section', text: 'Section', level: 2, sourceLines: [0, 1] }];
    const markdown = `## Section

Content`;
    const minimalConfig: SearchConfig = { enabled: true };

    const docs = extractSectionsFromMarkdown(
      toc,
      markdown,
      '/test',
      'Test',
      undefined,
      minimalConfig,
    );

    // Should work with defaults
    expect(docs.length).toBeGreaterThan(0);
  });

  it('omits tags property when no tags provided', () => {
    const toc: TocHeading[] = [];
    const markdown = '# Title';
    const config: SearchConfig = { enabled: true };

    const docs = extractSectionsFromMarkdown(toc, markdown, '/test', 'Test', undefined, config);

    expect(docs[0]?.tags).toBeUndefined();
  });

  it('omits tags property when empty array provided', () => {
    const toc: TocHeading[] = [];
    const markdown = '# Title';
    const config: SearchConfig = { enabled: true };

    const docs = extractSectionsFromMarkdown(toc, markdown, '/test', 'Test', [] as const, config);

    expect(docs[0]?.tags).toBeUndefined();
  });
});

describe('search sections from real headings', () => {
  const sectionsOf = async (markdown: string, config: SearchConfig = { enabled: true }) => {
    const md = await createMarkdownProcessor({ site: { title: 'T', baseUrl: 'https://x.test' } });
    return extractSectionsFromMarkdown(
      extractToc(markdown, md),
      markdown,
      '/p',
      'P',
      undefined,
      config,
    ).map(({ anchor, heading, content }) => [anchor, heading, content]);
  };

  it('gives headings with the same text their own anchors', async () => {
    const sections = await sectionsOf('## Example\n\nfirst\n\n## Example\n\nsecond');

    expect(sections.slice(1)).toEqual([
      ['example', 'Example', 'first'],
      ['example-1', 'Example', 'second'],
    ]);
  });

  it('ignores heading lines inside code fences', async () => {
    const sections = await sectionsOf(
      '## Usage\n\nbefore\n\n```md\n## Example\ncode\n```\n\nafter\n\n## Example\n\nreal',
    );

    expect(sections.slice(1)).toEqual([
      ['usage', 'Usage', 'before after'],
      ['example', 'Example', 'real'],
    ]);
  });

  it('finds headings with inline markup, setext and quoted headings', async () => {
    const sections = await sectionsOf(
      [
        'Intro',
        '## See [the docs](/docs) & more',
        'a',
        'Setext *title*\n---',
        'b',
        '> ## Quoted',
        '> c',
        '## Closing hashes ##',
        'd',
      ].join('\n\n'),
    );

    expect(sections).toEqual([
      ['', 'P', 'Intro'],
      ['see-the-docs-and-more', 'See the docs & more', 'a'],
      ['setext-title', 'Setext title', 'b'],
      ['quoted', 'Quoted', 'c'],
      ['closing-hashes', 'Closing hashes', 'd'],
    ]);
  });

  it('splits sections the same whatever the line endings', async () => {
    const sections = await sectionsOf('Intro\r\n\r\n## One\r\n\r\na\r\rTwo\r---\rb');

    expect(sections).toEqual([
      ['', 'P', 'Intro'],
      ['one', 'One', 'a'],
      ['two', 'Two', 'b'],
    ]);
  });

  it('keeps headings of other levels in the section above them', async () => {
    const sections = await sectionsOf('## A\n\na\n\n### B\n\nb', {
      enabled: true,
      headingLevels: [2],
    });

    expect(sections.slice(1)).toEqual([['a', 'A', 'a B b']]);
  });

  it('cuts sections from the source the parser read, not from the one it was given', async () => {
    const md = await createMarkdownProcessor({
      site: { title: 'T', baseUrl: 'https://x.test' },
      markdown: {
        // Stands in for an include plugin, which rewrites the source before it is parsed
        configure: (md) => {
          md.core.ruler.before('block', 'test_include', (state) => {
            state.src = state.src.replace('@include', '## Included\n\nfrom the file');
          });
          // And for a plugin that parses a fragment of its own with the page's env
          md.core.ruler.after('block', 'test_fragment', (state) => {
            if (state.src !== 'fragment') state.md.parse('fragment', state.env);
          });
        },
      },
    });
    const env: MarkdownSourceEnv = {};
    const content = '@include\n\n## Own\n\nown text';

    const docs = extractSectionsFromMarkdown(
      extractToc(content, md, env),
      env.parsedSource ?? content,
      '/p',
      'P',
      undefined,
      { enabled: true },
    );

    expect(docs.slice(1).map((doc) => [doc.anchor, doc.content])).toEqual([
      ['included', 'from the file'],
      ['own', 'own text'],
    ]);
  });

  it('names a section after the page when its heading has no text', async () => {
    const md = await createMarkdownProcessor({ site: { title: 'T', baseUrl: 'https://x.test' } });
    const content = '## <img src="logo.svg">\n\ntext';

    const docs = extractSectionsFromMarkdown(
      extractToc(content, md),
      content,
      '/p',
      'P',
      undefined,
      {
        enabled: true,
      },
    );

    expect(docs[1]).toMatchObject({ anchor: 'heading', heading: 'P', breadcrumb: 'P' });
  });

  it('makes no section for a TOC entry without source lines', () => {
    const docs = extractSectionsFromMarkdown(
      [{ id: 'a', text: 'A', level: 2 }],
      '## A\n\na',
      '/p',
      'P',
      undefined,
      { enabled: true },
    );

    expect(docs.map((doc) => doc.anchor)).toEqual(['']);
  });
});
