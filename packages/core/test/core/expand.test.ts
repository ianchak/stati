import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  expandPages,
  getPaginationUrl,
  getTemplateParam,
  paginateItems,
  replacePlaceholders,
  substituteFrontMatter,
} from '../../src/core/expand.js';
import type { Logger, PageModel, StatiConfig } from '../../src/types/index.js';

const SRC = `${process.cwd().replace(/\\/g, '/')}/site`;

function makePage(path: string, frontMatter: Record<string, unknown> = {}, extra = {}): PageModel {
  const name = path.replace(/\.md$/, '');
  const slug = name === 'index' ? '/' : `/${name.replace(/\/index$/, '')}`;
  return {
    slug,
    url: slug,
    sourcePath: `${SRC}/${path}`,
    frontMatter,
    content: '',
    ...extra,
  };
}

const config: StatiConfig = {
  srcDir: 'site',
  site: { title: 'Test', baseUrl: 'https://example.com' },
};

describe('replacePlaceholders', () => {
  it('replaces the parameter with the label', () => {
    expect(replacePlaceholders('Posts tagged {tag}', 'tag', 'CSS')).toBe('Posts tagged CSS');
    expect(replacePlaceholders('{tag} and {tag}', 'tag', 'JS')).toBe('JS and JS');
  });

  it('turns {{param}} into the literal {param}', () => {
    expect(replacePlaceholders('Write {{tag}} for {tag}', 'tag', 'CSS')).toBe(
      'Write {tag} for CSS',
    );
  });

  it('leaves other braces alone', () => {
    expect(replacePlaceholders('{author} {tags} { tag } {{other}}', 'tag', 'CSS')).toBe(
      '{author} {tags} { tag } {{other}}',
    );
  });

  it('inserts labels with replacement patterns literally', () => {
    expect(replacePlaceholders('{tag}', 'tag', '$& $1')).toBe('$& $1');
  });

  it('handles parameter names with a hyphen', () => {
    expect(replacePlaceholders('{release-year}', 'release-year', '2026')).toBe('2026');
  });
});

describe('substituteFrontMatter', () => {
  it('fills in nested strings and copies everything else', () => {
    const published = new Date('2026-01-01');
    const source = {
      title: 'About {tag}',
      seo: { description: '{tag} posts', keywords: ['{tag}', 'blog'] },
      count: 3,
      published,
      generate: { from: 'tags', note: '{tag}' },
      permalink: '/topics/[tag]/{tag}',
    };
    const result = substituteFrontMatter(source, 'tag', 'CSS');

    expect(result).toEqual({
      title: 'About CSS',
      seo: { description: 'CSS posts', keywords: ['CSS', 'blog'] },
      count: 3,
      published,
      generate: { from: 'tags', note: '{tag}' },
      permalink: '/topics/[tag]/{tag}',
    });
    expect(result.seo).not.toBe(source.seo);
    expect(result.published).not.toBe(published);
    expect(source.title).toBe('About {tag}');
  });
});

describe('pagination URLs', () => {
  it('follows the first page URL', () => {
    expect(getPaginationUrl('/blog', 'page', 1)).toBe('/blog');
    expect(getPaginationUrl('/blog', 'page', 2)).toBe('/blog/page/2');
    expect(getPaginationUrl('/blog/', 'page', 3)).toBe('/blog/page/3/');
    expect(getPaginationUrl('/', 'p', 2)).toBe('/p/2');
  });

  it('slices items and links pages', () => {
    const items = [1, 2, 3, 4, 5].map((n) => makePage(`p${n}.md`));
    const pages = paginateItems('/blog', items, { size: 2, path: 'page' });

    expect(pages.map((p) => p.items.map((item) => item.url))).toEqual([
      ['/p1', '/p2'],
      ['/p3', '/p4'],
      ['/p5'],
    ]);
    expect(pages[0]).toMatchObject({ pageNumber: 1, totalPages: 3, nextUrl: '/blog/page/2' });
    expect(pages[0]!.prevUrl).toBeUndefined();
    expect(pages[2]).toMatchObject({
      prevUrl: '/blog/page/2',
      urls: ['/blog', '/blog/page/2', '/blog/page/3'],
    });
    expect(pages[2]!.nextUrl).toBeUndefined();
    // One list of URLs for the whole listing, so memory grows with pages, not pages squared
    expect(pages[0]!.urls).toBe(pages[2]!.urls);
  });

  it('always has a first page', () => {
    expect(paginateItems('/blog', [], { size: 10, path: 'page' })).toEqual([
      { pageNumber: 1, totalPages: 1, items: [], urls: ['/blog'] },
    ]);
  });
});

describe('getTemplateParam', () => {
  it('reads the name between brackets of the file name only', () => {
    expect(getTemplateParam(makePage('blog/tags/[tag].md'))).toBe('tag');
    expect(getTemplateParam(makePage('blog/[x]/post.md'))).toBeUndefined();
    expect(getTemplateParam(makePage('blog/post.md'))).toBeUndefined();
  });
});

describe('expandPages', () => {
  let warnings: string[];
  let logger: Logger;

  beforeEach(() => {
    warnings = [];
    logger = {
      info: vi.fn(),
      success: vi.fn(),
      warning: (message: string) => warnings.push(message),
      error: vi.fn(),
      status: vi.fn(),
      building: vi.fn(),
      processing: vi.fn(),
      stats: vi.fn(),
    };
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  const blog = () => [
    makePage('index.md'),
    makePage('blog/index.md'),
    makePage('blog/a.md', { tags: ['CSS', 'css', 'Go'], year: 2025 }),
    makePage('blog/b.md', { tags: 'Go', year: 2026 }),
  ];

  it('expands keys from any string, number or list field', async () => {
    const template = makePage('blog/years/[year].md', {
      title: '{year}',
      generate: { from: 'year' },
    });
    const pages = await expandPages([...blog(), template], config, logger);
    const generated = pages.filter((page) => page.generated);

    expect(generated.map((page) => page.url)).toEqual(['/blog/years/2025', '/blog/years/2026']);
    expect(generated[0]!.frontMatter.title).toBe('2025');
    expect(generated[0]!.frontMatter.collection).toBe('/blog');
    expect(generated[0]!.slug).toBe('/blog/years/2025');
  });

  it('gives generated and pagination pages the word count and reading time of their template', async () => {
    const template = makePage(
      'blog/tags/[tag].md',
      { generate: { from: 'tags', paginate: { size: 1 } } },
      { wordCount: 460, readingTime: 2 },
    );
    const pages = await expandPages([...blog(), template], config, logger);
    const generated = pages.filter((page) => page.generated);

    // /blog/tags/css, /blog/tags/go and the second page of go
    expect(generated).toHaveLength(3);
    for (const page of generated) {
      expect(page.wordCount).toBe(460);
      expect(page.readingTime).toBe(2);
    }
    // A template that has not been through the loader has no counts to give
    const bare = await expandPages(
      [...blog(), makePage('blog/tags/[tag].md', { generate: { from: 'tags' } })],
      config,
      logger,
    );
    expect(bare.find((page) => page.generated)!.wordCount).toBeUndefined();
  });

  it('lists a page once when two of its values share a key', async () => {
    const template = makePage('blog/tags/[tag].md', { generate: { from: 'tags' } });
    const pages = await expandPages([...blog(), template], config, logger);
    const css = pages.find((page) => page.url === '/blog/tags/css')!;

    expect(css.generated!.items.map((page) => page.url)).toEqual(['/blog/a']);
    expect(warnings).toContainEqual(expect.stringContaining('"css" and "CSS" both become'));
    // A string value counts like a one-item list
    expect(pages.find((page) => page.url === '/blog/tags/go')!.generated!.items).toHaveLength(2);
  });

  it('skips a template with an invalid parameter name', async () => {
    const template = makePage('blog/[my tag].md', { generate: { from: 'tags' } });
    const pages = await expandPages([...blog(), template], config, logger);

    expect(pages).toHaveLength(4);
    expect(warnings).toContainEqual(
      expect.stringContaining('"my tag" is not a valid template parameter'),
    );
  });

  it('warns about generate outside a template, paginate in a template and unknown collections', async () => {
    const template = makePage('blog/tags/[tag].md', {
      paginate: 5,
      generate: { from: 'tags' },
    });
    const misplaced = makePage('blog/c.md', { generate: { from: 'tags' }, collection: '/nowhere' });
    await expandPages([...blog(), template, misplaced], config, logger);

    expect(warnings).toContainEqual(expect.stringContaining('use generate.paginate'));
    expect(warnings).toContainEqual(
      expect.stringContaining('blog/c.md: generate only works in a [param].md template'),
    );
    expect(warnings).toContainEqual(
      expect.stringContaining(
        'blog/c.md: collection "/nowhere" is not the URL of a collection index page',
      ),
    );
  });

  it('warns about a non-mapping generate value and an invalid generate.paginate', async () => {
    const listTemplate = makePage('blog/tags/[tag].md', { generate: 'tags' });
    const badPaginate = makePage('blog/years/[year].md', {
      generate: { from: 'year', paginate: { size: 2, path: 'a/b' } },
    });
    const pages = await expandPages([...blog(), listTemplate, badPaginate], config, logger);

    expect(warnings).toContainEqual(expect.stringContaining('generate must be a mapping'));
    expect(warnings).toContainEqual(
      expect.stringContaining('generate.paginate.path must be a single URL segment'),
    );
    // The invalid path falls back to the default segment
    expect(pages.find((page) => page.url === '/blog/years/2025')!.pagination!.urls).toEqual([
      '/blog/years/2025',
    ]);
  });

  it('validates collections.generate entries', async () => {
    const template = makePage('people/[person].md', { title: '{person}' });
    const entries = [
      { url: 'no-slash', template: 'people/[person].md' },
      { url: '/people/x', template: './people/[person]' },
      { url: '/people/y', template: 'people/[nobody].md' },
      { template: 'people/[person].md' },
      'not an entry',
    ];
    const pages = await expandPages(
      [...blog(), template],
      {
        ...config,
        collections: { generate: () => entries as never },
      },
      logger,
    );

    const generated = pages.filter((page) => page.generated);
    expect(generated.map((page) => page.url)).toEqual(['/people/x']);
    expect(generated[0]!.generated).toMatchObject({ key: 'x', label: 'x', items: [] });
    expect(generated[0]!.frontMatter.title).toBe('x');
    expect(warnings).toContainEqual(expect.stringContaining('needs a URL starting with "/"'));
    expect(warnings).toContainEqual(expect.stringContaining('"people/[nobody].md"'));
    expect(warnings).toContainEqual(
      expect.stringContaining('every entry needs a url and a template'),
    );
  });

  it('ignores a generate hook that does not return a list', async () => {
    const pages = await expandPages(
      blog(),
      {
        ...config,
        collections: { generate: () => 'nope' as never },
      },
      logger,
    );

    expect(pages).toHaveLength(4);
    expect(warnings).toContainEqual(expect.stringContaining('must return an array of pages'));
  });

  it('warns about a permalink without the parameter and uses the file location', async () => {
    const template = makePage('blog/tags/[tag].md', {
      permalink: '/tags/',
      generate: { from: 'tags' },
    });
    const pages = await expandPages([...blog(), template], config, logger);

    expect(pages.some((page) => page.url === '/blog/tags/go')).toBe(true);
    expect(warnings).toContainEqual(expect.stringContaining('permalink must contain [tag]'));
  });

  it('gives later pagination pages a copy of the front matter and the first page collection', async () => {
    const home = makePage('index.md', { title: 'Home', seo: { title: 'Home' }, paginate: 1 });
    const pages = await expandPages([home, ...blog().slice(1)], config, logger);
    const pageTwo = pages.find((page) => page.url === '/page/2')!;

    expect(home.pagination).toMatchObject({ pageNumber: 1, totalPages: 1 });
    // The root collection holds /blog only, so there is no second page
    expect(pageTwo).toBeUndefined();

    const listing = makePage('blog/index.md', { seo: { title: 'Blog' }, paginate: 1 });
    const expanded = await expandPages(
      [makePage('index.md'), listing, ...blog().slice(2)],
      config,
      logger,
    );
    const second = expanded.find((page) => page.url === '/blog/page/2')!;

    expect(second.frontMatter.collection).toBe('/blog');
    expect(second.frontMatter.seo).toEqual({ title: 'Blog' });
    expect(second.frontMatter.seo).not.toBe(listing.frontMatter.seo);
    expect(second.sourcePath).toBe(listing.sourcePath);
    expect(second.slug).toBe('/blog/page/2');
  });

  it('builds one of two pages with the same URL, the last in path order, and names both', async () => {
    const about = makePage('about.md');
    const other = makePage('other.md', {}, { url: '/about' });
    const pages = await expandPages([about, makePage('index.md'), other], config, logger);

    expect(pages.map((page) => page.sourcePath)).toEqual([`${SRC}/index.md`, `${SRC}/other.md`]);
    expect(warnings).toEqual([
      'about.md and other.md both have the URL /about; only other.md is built. Give each page its own URL.',
    ]);
  });

  it('prefers a URL that does not end in /index among pages writing one file', async () => {
    const home = makePage('index.md');
    const nested = makePage('index/index.md', {}, { url: '/index' });
    const docs = makePage('docs.md', {}, { url: '/docs/' });
    const docsIndex = makePage('docs/index/index.md', {}, { url: '/docs/index' });
    const pages = await expandPages([docs, docsIndex, home, nested], config, logger);

    expect(pages.map((page) => page.url)).toEqual(['/docs/', '/']);
    expect(warnings).toEqual([
      'docs/index/index.md (URL /docs/index) and docs.md (URL /docs/) both write docs/index.html; only docs.md is built. Give each page its own URL.',
      'index/index.md (URL /index) and index.md (URL /) both write index.html; only index.md is built. Give each page its own URL.',
    ]);
  });

  it('keeps the last of three pages with one URL', async () => {
    const files = ['a.md', 'b.md', 'c.md'].map((file) => makePage(file, {}, { url: '/x' }));
    const pages = await expandPages(files, config, logger);

    expect(pages).toEqual([files[2]]);
    expect(warnings).toEqual([
      expect.stringContaining('a.md and c.md both have the URL /x'),
      expect.stringContaining('b.md and c.md both have the URL /x'),
    ]);
  });

  it('builds both of two pages whose files differ only in letter case, and warns', async () => {
    const upper = makePage('About.md');
    const lower = makePage('other.md', {}, { url: '/about' });
    const pages = await expandPages([upper, lower], config, logger);

    expect(pages).toEqual([upper, lower]);
    expect(warnings).toEqual([
      'About.md (URL /About) and other.md (URL /about) write files that differ only in letter case, which Windows and macOS keep as one file. Give each page its own URL.',
    ]);
  });

  it('numbers pagination URLs around the URLs real pages have, keeping every item', async () => {
    const listing = makePage('blog/index.md', { paginate: 1 });
    const posts = [1, 2, 3, 4].map((n) => makePage(`blog/post-${n}.md`));
    const clash = makePage('blog/p/3.md');
    listing.frontMatter.paginate = { size: 2, path: 'p' };
    const pages = await expandPages([listing, ...posts, clash], config, logger);

    const listings = pages.filter((page) => page.pagination);
    expect(listings.map((page) => page.url)).toEqual(['/blog', '/blog/p/2', '/blog/p/4']);
    expect(listings.map((page) => page.pagination!.pageNumber)).toEqual([1, 2, 3]);
    expect(listings[1]!.pagination).toMatchObject({ totalPages: 3, nextUrl: '/blog/p/4' });
    expect(listings[2]!.pagination).toMatchObject({
      prevUrl: '/blog/p/2',
      urls: ['/blog', '/blog/p/2', '/blog/p/4'],
    });
    // The clashing page is one of the listed posts too, so five items on three pages
    expect(listings.flatMap((page) => page.pagination!.items)).toHaveLength(5);
    expect(pages.filter((page) => page.url === '/blog/p/3')).toEqual([clash]);
    expect(warnings).toEqual([
      'Pagination of blog/index.md would use the URL /blog/p/3, which another page already has; its page URLs skip that number',
    ]);
  });

  it('skips a generated page that would write the file of a real page', async () => {
    // /blog/tags/ and /blog/tags/index both write blog/tags/index.html
    const tagsIndex = makePage('blog/tags/index.md', {}, { url: '/blog/tags/' });
    const post = makePage('blog/c.md', { tags: ['Index'] });
    const template = makePage('blog/tags/[tag].md', { generate: { from: 'tags' } });
    const pages = await expandPages([...blog(), tagsIndex, post, template], config, logger);

    expect(pages.some((page) => page.url === '/blog/tags/index')).toBe(false);
    expect(pages.some((page) => page.url === '/blog/tags/css')).toBe(true);
    expect(warnings).toContainEqual(
      expect.stringContaining(
        'blog/tags/[tag].md for "Index" would use the URL /blog/tags/index, which writes the same file as /blog/tags/ (blog/tags/index.html); it is skipped',
      ),
    );
  });

  it('warns about a paginate value that is neither a size nor a mapping', async () => {
    const listing = makePage('blog/index.md', { paginate: 'five' });
    const pages = await expandPages(
      [makePage('index.md'), listing, ...blog().slice(2)],
      config,
      logger,
    );

    expect(warnings).toContainEqual(
      expect.stringContaining('blog/index.md: paginate must be a page size or { size, path }'),
    );
    expect(pages.some((page) => page.pagination)).toBe(false);
  });
});
