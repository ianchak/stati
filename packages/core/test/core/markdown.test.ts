import { describe, it, expect, vi, beforeEach } from 'vitest';
import type { Token } from 'markdown-it';
import {
  createMarkdownProcessor,
  renderMarkdown,
  extractToc,
  clearMarkdownProcessorCache,
} from '../../src/core/markdown.js';
import { setEnv } from '../../src/env.js';
import type { MarkdownIt } from '../../src/index.js';
import type { StatiConfig } from '../../src/types/index.js';

describe('markdown.ts', () => {
  const baseConfig: StatiConfig = {
    srcDir: 'src',
    outDir: 'dist',
    staticDir: 'static',
    site: {
      title: 'Test Site',
      baseUrl: 'https://example.com',
    },
  };

  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe('createMarkdownProcessor', () => {
    it('should create MarkdownIt processor with default options', async () => {
      const md = await createMarkdownProcessor(baseConfig);

      expect(md).toBeDefined();
      expect(md.options.html).toBe(true);
      expect(md.options.linkify).toBe(true);
      expect(md.options.typographer).toBe(true);
    });

    it('should apply user configuration when provided', async () => {
      const configureFn = vi.fn();
      const configWithMarkdown: StatiConfig = {
        ...baseConfig,
        markdown: {
          configure: configureFn,
        },
      };

      const md = await createMarkdownProcessor(configWithMarkdown);

      expect(configureFn).toHaveBeenCalledWith(md);
    });

    it('should pass configure an instance of the exported MarkdownIt type', async () => {
      let received: MarkdownIt | undefined;

      const md = await createMarkdownProcessor({
        ...baseConfig,
        markdown: {
          configure: (instance) => {
            received = instance;
          },
        },
      });

      expect(received).toBe(md);
    });

    it('should work without markdown configuration', async () => {
      const config: StatiConfig = {
        ...baseConfig,
      };

      const md = await createMarkdownProcessor(config);

      expect(md).toBeDefined();
      expect(md.options.html).toBe(true);
    });

    it('should work with empty markdown configuration', async () => {
      const config: StatiConfig = {
        ...baseConfig,
        markdown: {},
      };

      const md = await createMarkdownProcessor(config);

      expect(md).toBeDefined();
      expect(md.options.html).toBe(true);
    });

    it('should allow custom configuration to override defaults', async () => {
      const config: StatiConfig = {
        ...baseConfig,
        markdown: {
          configure: (md) => {
            md.set({ html: false, linkify: false });
          },
        },
      };

      const md = await createMarkdownProcessor(config);

      expect(md.options.html).toBe(false);
      expect(md.options.linkify).toBe(false);
      expect(md.options.typographer).toBe(true); // should keep this default
    });
  });

  describe('renderMarkdown', () => {
    it('should render basic markdown to HTML', async () => {
      const md = await createMarkdownProcessor(baseConfig);
      const content = '# Hello World\n\nThis is a paragraph.';

      const result = renderMarkdown(content, md);

      expect(result.html).toContain('<h1>Hello World</h1>');
      expect(result.html).toContain('<p>This is a paragraph.</p>');
    });

    it('should render markdown with links', async () => {
      const md = await createMarkdownProcessor(baseConfig);
      const content = '[GitHub](https://github.com)';

      const result = renderMarkdown(content, md);

      expect(result.html).toContain('<a href="https://github.com">GitHub</a>');
    });

    it('should render markdown with HTML when html option is enabled', async () => {
      const md = await createMarkdownProcessor(baseConfig);
      const content = '# Title\n\n<div class="custom">Custom HTML</div>';

      const result = renderMarkdown(content, md);

      expect(result.html).toContain('<h1>Title</h1>');
      expect(result.html).toContain('<div class="custom">Custom HTML</div>');
    });

    it('should apply typographer transformations', async () => {
      const md = await createMarkdownProcessor(baseConfig);
      const content = 'Hello "world" -- this is a test...';

      const result = renderMarkdown(content, md);

      // Typographer should convert quotes and dashes - check for actual transformations
      expect(result.html).not.toContain('"world"'); // Should not contain straight quotes
      expect(result.html).toContain('world'); // Should still contain the word
      expect(result.html).toContain('–'); // En dash from --
      expect(result.html).toContain('…'); // Ellipsis from ...

      // Ensure original content was transformed
      expect(result.html).not.toContain('--'); // Double dash should be converted
      expect(result.html).not.toContain('...'); // Triple dot should be converted
    });

    it('should linkify URLs when linkify is enabled', async () => {
      const md = await createMarkdownProcessor(baseConfig);
      const content = 'Visit https://example.com for more info.';

      const result = renderMarkdown(content, md);

      expect(result.html).toContain('<a href="https://example.com">https://example.com</a>');
    });

    it('should leave domains without a scheme and file names as text', async () => {
      const md = await createMarkdownProcessor(baseConfig);
      const content = 'See www.example.com, README.md and config.sh for details.';

      const result = renderMarkdown(content, md);

      expect(result.html).not.toContain('<a');
    });

    it('should linkify domains without a scheme when configure turns fuzzy links on', async () => {
      const md = await createMarkdownProcessor({
        ...baseConfig,
        markdown: {
          configure: (md) => {
            md.linkify.set({ fuzzyLink: true });
          },
        },
      });

      const result = renderMarkdown('Visit www.example.com today.', md);

      expect(result.html).toContain('<a href="http://www.example.com">www.example.com</a>');
    });

    it('should link email-shaped text and stop URLs at a user name, as the docs describe', async () => {
      const md = await createMarkdownProcessor(baseConfig);

      const result = renderMarkdown('Install react@18.3.1 from https://git@github.com/o/r.git', md);

      expect(result.html).toContain('<a href="mailto:react@18.3.1">react@18.3.1</a>');
      expect(result.html).toContain('<a href="https://git">https://git</a>@github.com/o/r.git');
    });

    it('should apply the email and user name linkify options that configure sets', async () => {
      const md = await createMarkdownProcessor({
        ...baseConfig,
        markdown: {
          configure: (md) => {
            md.linkify.set({ fuzzyEmail: false, urlAuth: true });
          },
        },
      });

      const result = renderMarkdown('Install react@18.3.1 from https://git@github.com/o/r.git', md);

      expect(result.html).not.toContain('mailto:');
      expect(result.html).toContain(
        '<a href="https://git@github.com/o/r.git">https://git@github.com/o/r.git</a>',
      );
    });

    it('should handle empty content', async () => {
      const md = await createMarkdownProcessor(baseConfig);
      const content = '';

      const result = renderMarkdown(content, md);

      expect(result.html).toBe('');
    });

    it('should handle content with only whitespace', async () => {
      const md = await createMarkdownProcessor(baseConfig);
      const content = '   \n\n  \t  \n';

      const result = renderMarkdown(content, md);

      expect(result.html.trim()).toBe('');
    });

    it('should render complex markdown with multiple elements', async () => {
      const md = await createMarkdownProcessor(baseConfig);
      const content = `# Main Title

## Subtitle

This is a paragraph with **bold** and *italic* text.

- List item 1
- List item 2
  - Nested item

\`\`\`javascript
console.log('code block');
\`\`\`

> This is a blockquote.`;

      const result = renderMarkdown(content, md);

      expect(result.html).toContain('<h1>Main Title</h1>');
      expect(result.html).toContain('<h2 id="subtitle">Subtitle</h2>');
      expect(result.html).toContain('<strong>bold</strong>');
      expect(result.html).toContain('<em>italic</em>');
      expect(result.html).toContain('<ul>');
      expect(result.html).toContain('<li>List item 1</li>');
      expect(result.html).toContain('<pre><code class="language-javascript">');
      expect(result.html).toContain('<blockquote>');
    });
  });

  describe('TOC extraction', () => {
    it('should extract TOC entries from headings', async () => {
      const md = await createMarkdownProcessor(baseConfig);
      const content = `# Page Title

## Introduction

Some text.

## Getting Started

More content.

### Installation

Install instructions.

## Conclusion`;

      const result = renderMarkdown(content, md);

      expect(result.toc).toHaveLength(4);
      expect(result.toc[0]).toEqual({ id: 'introduction', text: 'Introduction', level: 2 });
      expect(result.toc[1]).toEqual({ id: 'getting-started', text: 'Getting Started', level: 2 });
      expect(result.toc[2]).toEqual({ id: 'installation', text: 'Installation', level: 3 });
      expect(result.toc[3]).toEqual({ id: 'conclusion', text: 'Conclusion', level: 2 });
    });

    it('should not include h1 in TOC', async () => {
      const md = await createMarkdownProcessor(baseConfig);
      const content = `# Main Title

## Section One

### Subsection`;

      const result = renderMarkdown(content, md);

      expect(result.toc).toHaveLength(2);
      expect(result.toc[0]!.text).toBe('Section One');
      expect(result.toc[1]!.text).toBe('Subsection');
    });

    it('should handle duplicate heading IDs', async () => {
      const md = await createMarkdownProcessor(baseConfig);
      const content = `## Intro

Some text.

## Intro

More text.

## Intro`;

      const result = renderMarkdown(content, md);

      expect(result.toc).toHaveLength(3);
      expect(result.toc[0]).toEqual({ id: 'intro', text: 'Intro', level: 2 });
      expect(result.toc[1]).toEqual({ id: 'intro-1', text: 'Intro', level: 2 });
      expect(result.toc[2]).toEqual({ id: 'intro-2', text: 'Intro', level: 2 });
    });

    it('should inject anchor IDs into heading HTML', async () => {
      const md = await createMarkdownProcessor(baseConfig);
      const content = `## Getting Started

## Installation`;

      const result = renderMarkdown(content, md);

      expect(result.html).toContain('<h2 id="getting-started">Getting Started</h2>');
      expect(result.html).toContain('<h2 id="installation">Installation</h2>');
    });

    it('should return empty TOC when tocEnabled is false', async () => {
      const md = await createMarkdownProcessor(baseConfig);
      const content = `## Section One

## Section Two`;

      const result = renderMarkdown(content, md, false);

      expect(result.toc).toEqual([]);
      expect(result.html).not.toContain('id="section-one"');
      expect(result.html).not.toContain('id="section-two"');
    });

    it('should return MarkdownResult structure', async () => {
      const md = await createMarkdownProcessor(baseConfig);
      const content = '## Test';

      const result = renderMarkdown(content, md);

      expect(result).toHaveProperty('html');
      expect(result).toHaveProperty('toc');
      expect(typeof result.html).toBe('string');
      expect(Array.isArray(result.toc)).toBe(true);
    });

    it('should handle headings with special characters', async () => {
      const md = await createMarkdownProcessor(baseConfig);
      const content = `## What's New?

## Getting Started!

## API: Configuration`;

      const result = renderMarkdown(content, md);

      expect(result.toc[0]!.id).toBe('what-s-new');
      expect(result.toc[1]!.id).toBe('getting-started');
      expect(result.toc[2]!.id).toBe('api-configuration');
    });

    it('should handle empty headings', async () => {
      const md = await createMarkdownProcessor(baseConfig);
      const content = `##

## Valid Heading`;

      const result = renderMarkdown(content, md);

      // Empty heading might still be processed but with empty text
      expect(result.toc.find((t) => t.text === 'Valid Heading')).toBeDefined();
    });

    it('should handle all heading levels 2-6', async () => {
      const md = await createMarkdownProcessor(baseConfig);
      const content = `## Level 2

### Level 3

#### Level 4

##### Level 5

###### Level 6`;

      const result = renderMarkdown(content, md);

      expect(result.toc).toHaveLength(5);
      expect(result.toc[0]!.level).toBe(2);
      expect(result.toc[1]!.level).toBe(3);
      expect(result.toc[2]!.level).toBe(4);
      expect(result.toc[3]!.level).toBe(5);
      expect(result.toc[4]!.level).toBe(6);
    });

    it('should handle headings with inline code', async () => {
      const md = await createMarkdownProcessor(baseConfig);
      const content = '## Using `console.log`';

      const result = renderMarkdown(content, md);

      // The text extraction includes both regular text and code_inline tokens
      expect(result.toc[0]!.text).toBe('Using console.log');
      expect(result.toc[0]!.id).toBe('using-console-log');
    });

    it('should extract text from headings with links', async () => {
      const md = await createMarkdownProcessor(baseConfig);
      const content = '## Read the [documentation](https://example.com) here';

      const result = renderMarkdown(content, md);

      // Should extract text from both plain text and link text
      expect(result.toc[0]!.text).toBe('Read the documentation here');
      expect(result.toc[0]!.id).toBe('read-the-documentation-here');
    });

    it('should extract text from headings with multiple inline elements', async () => {
      const md = await createMarkdownProcessor(baseConfig);
      const content = '## Using `fetch` with [Promises](https://example.com) and **async**';

      const result = renderMarkdown(content, md);

      // Should extract all text: code, link text, and bold text
      expect(result.toc[0]!.text).toBe('Using fetch with Promises and async');
      expect(result.toc[0]!.id).toBe('using-fetch-with-promises-and-async');
    });

    it('should extract text from headings with nested formatting', async () => {
      const md = await createMarkdownProcessor(baseConfig);
      const content = '## The [**bold link**](https://example.com) example';

      const result = renderMarkdown(content, md);

      // Should recursively extract text from nested inline elements
      expect(result.toc[0]!.text).toBe('The bold link example');
      expect(result.toc[0]!.id).toBe('the-bold-link-example');
    });

    it('should handle headings with image alt text', async () => {
      const md = await createMarkdownProcessor(baseConfig);
      const content = '## Icon ![star](star.png) rating system';

      const result = renderMarkdown(content, md);

      // Should extract image alt text along with other text
      expect(result.toc[0]!.text).toBe('Icon star rating system');
      expect(result.toc[0]!.id).toBe('icon-star-rating-system');
    });

    it('should handle complex headings with multiple link types', async () => {
      const md = await createMarkdownProcessor(baseConfig);
      const content = '## Compare [Option A](a.html) vs [Option B](b.html)';

      const result = renderMarkdown(content, md);

      // Should extract text from all links
      expect(result.toc[0]!.text).toBe('Compare Option A vs Option B');
      expect(result.toc[0]!.id).toBe('compare-option-a-vs-option-b');
    });

    it('should handle headings with only inline code', async () => {
      const md = await createMarkdownProcessor(baseConfig);
      const content = '## `Array.prototype.map()`';

      const result = renderMarkdown(content, md);

      expect(result.toc[0]!.text).toBe('Array.prototype.map()');
      expect(result.toc[0]!.id).toBe('array-prototype-map');
    });

    it('should handle headings with only a link', async () => {
      const md = await createMarkdownProcessor(baseConfig);
      const content = '## [Installation Guide](https://example.com/install)';

      const result = renderMarkdown(content, md);

      expect(result.toc[0]!.text).toBe('Installation Guide');
      expect(result.toc[0]!.id).toBe('installation-guide');
    });
  });

  describe('plugin array configuration', () => {
    it('should handle empty plugins array', async () => {
      const config: StatiConfig = {
        ...baseConfig,
        markdown: {
          plugins: [],
        },
      };

      const md = await createMarkdownProcessor(config);

      expect(md).toBeDefined();
      expect(md.options.html).toBe(true);
    });

    it('should warn and continue when plugin fails to load', async () => {
      const consoleSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});

      const config: StatiConfig = {
        ...baseConfig,
        markdown: {
          plugins: ['nonexistent-plugin'],
        },
      };

      const md = await createMarkdownProcessor(config);

      expect(md).toBeDefined();
      expect(consoleSpy).toHaveBeenCalledWith(
        expect.stringContaining('Failed to load markdown plugin: markdown-it-nonexistent-plugin'),
        expect.any(Error),
      );

      consoleSpy.mockRestore();
    });

    it('should apply both plugins array and configure function', async () => {
      const configureFn = vi.fn();
      const config: StatiConfig = {
        ...baseConfig,
        markdown: {
          plugins: [], // Empty array for this test
          configure: configureFn,
        },
      };

      const md = await createMarkdownProcessor(config);

      expect(configureFn).toHaveBeenCalledWith(md);
    });

    it('should handle plugin array with options', async () => {
      const consoleSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});

      const config: StatiConfig = {
        ...baseConfig,
        markdown: {
          plugins: [['nonexistent-plugin', { option: 'value' }]],
        },
      };

      // Should not throw, should warn about missing plugin
      const md = await createMarkdownProcessor(config);

      expect(md).toBeDefined();
      expect(consoleSpy).toHaveBeenCalledWith(
        expect.stringContaining('Failed to load markdown plugin: markdown-it-nonexistent-plugin'),
        expect.any(Error),
      );

      consoleSpy.mockRestore();
    });

    it('should handle mixed plugin formats in array', async () => {
      const consoleSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});

      const config: StatiConfig = {
        ...baseConfig,
        markdown: {
          plugins: ['nonexistent-plugin-1', ['nonexistent-plugin-2', { option: 'value' }]],
        },
      };

      const md = await createMarkdownProcessor(config);

      expect(md).toBeDefined();
      expect(consoleSpy).toHaveBeenCalledTimes(2);

      consoleSpy.mockRestore();
    });
  });

  describe('TOC edge cases', () => {
    it('should handle headings with only bold text', async () => {
      const md = await createMarkdownProcessor(baseConfig);
      const content = '## **Bold Heading**';

      const result = renderMarkdown(content, md);

      // Bold text is wrapped in strong, text extraction should still work
      expect(result.toc).toHaveLength(1);
      expect(result.toc[0]!.text).toBe('Bold Heading');
    });

    it('should handle headings with only italic text', async () => {
      const md = await createMarkdownProcessor(baseConfig);
      const content = '## *Italic Heading*';

      const result = renderMarkdown(content, md);

      expect(result.toc).toHaveLength(1);
      expect(result.toc[0]!.text).toBe('Italic Heading');
    });

    it('should handle headings with mixed formatting', async () => {
      const md = await createMarkdownProcessor(baseConfig);
      const content = '## Hello **bold** and *italic* world';

      const result = renderMarkdown(content, md);

      expect(result.toc).toHaveLength(1);
      // Only text and code_inline tokens are extracted
      expect(result.toc[0]!.text).toBe('Hello bold and italic world');
    });

    it('should handle headings with links', async () => {
      const md = await createMarkdownProcessor(baseConfig);
      const content = '## Visit [our site](https://example.com)';

      const result = renderMarkdown(content, md);

      expect(result.toc).toHaveLength(1);
      // Link text should be included
      expect(result.toc[0]!.text).toBe('Visit our site');
    });

    it('should handle content with no headings', async () => {
      const md = await createMarkdownProcessor(baseConfig);
      const content = 'Just some paragraph text without any headings.';

      const result = renderMarkdown(content, md);

      expect(result.toc).toEqual([]);
      expect(result.html).toContain('<p>Just some paragraph text');
    });

    it('should handle content with only h1 headings', async () => {
      const md = await createMarkdownProcessor(baseConfig);
      const content = `# Title One

# Title Two`;

      const result = renderMarkdown(content, md);

      // h1 headings are not included in TOC
      expect(result.toc).toEqual([]);
    });

    it('should handle heading immediately followed by another heading', async () => {
      const md = await createMarkdownProcessor(baseConfig);
      const content = `## First
## Second
### Third`;

      const result = renderMarkdown(content, md);

      expect(result.toc).toHaveLength(3);
      expect(result.toc[0]!.text).toBe('First');
      expect(result.toc[1]!.text).toBe('Second');
      expect(result.toc[2]!.text).toBe('Third');
    });

    it('should handle heading with numbers at the start', async () => {
      const md = await createMarkdownProcessor(baseConfig);
      const content = '## 1. Getting Started';

      const result = renderMarkdown(content, md);

      expect(result.toc[0]!.text).toBe('1. Getting Started');
      expect(result.toc[0]!.id).toBe('1-getting-started');
    });

    it('should handle heading with emoji', async () => {
      const md = await createMarkdownProcessor(baseConfig);
      const content = '## 🚀 Quick Start';

      const result = renderMarkdown(content, md);

      expect(result.toc).toHaveLength(1);
      expect(result.toc[0]!.text).toBe('🚀 Quick Start');
    });

    it('should handle very long heading text', async () => {
      const md = await createMarkdownProcessor(baseConfig);
      const longText =
        'This is a very long heading that contains many words and might be truncated in some displays but should still work correctly';
      const content = `## ${longText}`;

      const result = renderMarkdown(content, md);

      expect(result.toc[0]!.text).toBe(longText);
      expect(result.toc[0]!.id).toBe(
        'this-is-a-very-long-heading-that-contains-many-words-and-might-be-truncated-in-some-displays-but-should-still-work-correctly',
      );
    });

    it('should handle heading with only code', async () => {
      const md = await createMarkdownProcessor(baseConfig);
      const content = '## `config.js`';

      const result = renderMarkdown(content, md);

      expect(result.toc).toHaveLength(1);
      expect(result.toc[0]!.text).toBe('config.js');
      expect(result.toc[0]!.id).toBe('config-js');
    });

    it('should maintain TOC order matching document order', async () => {
      const md = await createMarkdownProcessor(baseConfig);
      const content = `## First Section

Some content.

### Nested Under First

#### Deeply Nested

## Second Section

### Nested Under Second`;

      const result = renderMarkdown(content, md);

      expect(result.toc).toHaveLength(5);
      expect(result.toc.map((t) => t.text)).toEqual([
        'First Section',
        'Nested Under First',
        'Deeply Nested',
        'Second Section',
        'Nested Under Second',
      ]);
    });
  });

  describe('markdown.toc config option integration', () => {
    it('should respect tocEnabled parameter when true', async () => {
      const md = await createMarkdownProcessor(baseConfig);
      const content = '## Test Heading';

      const result = renderMarkdown(content, md, true);

      expect(result.toc).toHaveLength(1);
      expect(result.html).toContain('id="test-heading"');
    });

    it('should respect tocEnabled parameter when false', async () => {
      const md = await createMarkdownProcessor(baseConfig);
      const content = '## Test Heading';

      const result = renderMarkdown(content, md, false);

      expect(result.toc).toEqual([]);
      expect(result.html).not.toContain('id=');
    });

    it('should default tocEnabled to true', async () => {
      const md = await createMarkdownProcessor(baseConfig);
      const content = '## Default Behavior';

      // Call without the third parameter
      const result = renderMarkdown(content, md);

      expect(result.toc).toHaveLength(1);
      expect(result.html).toContain('id="default-behavior"');
    });
  });

  describe('extractToc', () => {
    it('should extract TOC entries without rendering HTML', async () => {
      const md = await createMarkdownProcessor(baseConfig);
      const content = `# Page Title

## Introduction

Some text.

## Getting Started

More content.

### Installation`;

      const toc = extractToc(content, md);

      expect(toc).toHaveLength(3);
      expect(toc[0]).toMatchObject({ id: 'introduction', text: 'Introduction', level: 2 });
      expect(toc[1]).toMatchObject({ id: 'getting-started', text: 'Getting Started', level: 2 });
      expect(toc[2]).toMatchObject({ id: 'installation', text: 'Installation', level: 3 });
    });

    it('should return same TOC as renderMarkdown', async () => {
      const md = await createMarkdownProcessor(baseConfig);
      const content = `## Section One

### Subsection A

## Section Two`;

      const tocOnly = extractToc(content, md);
      const renderResult = renderMarkdown(content, md);

      expect(tocOnly).toMatchObject(renderResult.toc);
      expect(tocOnly).toHaveLength(renderResult.toc.length);
    });

    it('should not include h1 in TOC', async () => {
      const md = await createMarkdownProcessor(baseConfig);
      const content = `# Main Title

## Section`;

      const toc = extractToc(content, md);

      expect(toc).toHaveLength(1);
      expect(toc[0]!.text).toBe('Section');
    });

    it('should handle duplicate heading IDs', async () => {
      const md = await createMarkdownProcessor(baseConfig);
      const content = `## Test

## Test

## Test`;

      const toc = extractToc(content, md);

      expect(toc).toHaveLength(3);
      expect(toc[0]!.id).toBe('test');
      expect(toc[1]!.id).toBe('test-1');
      expect(toc[2]!.id).toBe('test-2');
    });

    it('should handle empty content', async () => {
      const md = await createMarkdownProcessor(baseConfig);

      const toc = extractToc('', md);

      expect(toc).toEqual([]);
    });

    it('should handle content with no headings', async () => {
      const md = await createMarkdownProcessor(baseConfig);
      const content = 'Just some paragraph text without any headings.';

      const toc = extractToc(content, md);

      expect(toc).toEqual([]);
    });

    it('should handle headings with special characters', async () => {
      const md = await createMarkdownProcessor(baseConfig);
      const content = `## What's New?

## API: Configuration`;

      const toc = extractToc(content, md);

      expect(toc[0]!.id).toBe('what-s-new');
      expect(toc[1]!.id).toBe('api-configuration');
    });

    it('should handle headings with inline code', async () => {
      const md = await createMarkdownProcessor(baseConfig);
      const content = '## Using `extractToc`';

      const toc = extractToc(content, md);

      expect(toc[0]!.text).toBe('Using extractToc');
      expect(toc[0]!.id).toBe('using-extracttoc');
    });

    it('should handle all heading levels 2-6', async () => {
      const md = await createMarkdownProcessor(baseConfig);
      const content = `## Level 2
### Level 3
#### Level 4
##### Level 5
###### Level 6`;

      const toc = extractToc(content, md);

      expect(toc).toHaveLength(5);
      expect(toc.map((t) => t.level)).toEqual([2, 3, 4, 5, 6]);
    });

    it('should be more efficient than renderMarkdown for TOC-only use cases', async () => {
      const md = await createMarkdownProcessor(baseConfig);
      const content = `## Section 1
Some content here.
## Section 2
More content.
## Section 3
Even more content with **bold** and *italic* text.`;

      // extractToc should work without producing HTML output
      const toc = extractToc(content, md);

      expect(toc).toHaveLength(3);
      // Verify we got valid TOC data
      expect(toc.every((entry) => entry.id && entry.text && entry.level)).toBe(true);
    });
  });

  describe('heading anchor ids', () => {
    // Stands in for markdown-it-attrs: a trailing {#id} on a heading becomes its id attribute
    const withHeadingIds: StatiConfig = {
      ...baseConfig,
      markdown: {
        configure: (md) => {
          md.core.ruler.push('test_heading_ids', (state) => {
            state.tokens.forEach((token, index) => {
              const inline = state.tokens[index + 1];
              if (token.type !== 'heading_open' || !inline?.children) return;
              const last = inline.children.at(-1);
              const match = last?.type === 'text' ? / *\{#([^}]*)\}$/.exec(last.content) : null;
              if (!last || !match) return;
              token.attrSet('id', match[1]!);
              last.content = last.content.slice(0, match.index);
            });
          });
        },
      },
    };

    const htmlIds = (html: string) => [...html.matchAll(/ id="([^"]*)"/g)].map((match) => match[1]);

    it('never generates an id another heading already has', async () => {
      const md = await createMarkdownProcessor(baseConfig);

      const { html, toc } = renderMarkdown('## Foo\n\n## Foo\n\n## Foo 1\n\n## Foo', md);

      expect(toc.map((entry) => entry.id)).toEqual(['foo', 'foo-1', 'foo-1-1', 'foo-2']);
      expect(htmlIds(html)).toEqual(['foo', 'foo-1', 'foo-1-1', 'foo-2']);
    });

    it('stays clear of ids in raw HTML, but not of ones in comments', async () => {
      const md = await createMarkdownProcessor(baseConfig);
      const content = [
        '## Raw',
        '## Inline',
        '## Commented',
        '<h2 id="raw">Raw HTML heading</h2>',
        'Text with <a id="inline"></a> an anchor.',
        '<!-- <div id="commented"></div> -->',
      ].join('\n\n');

      const { toc } = renderMarkdown(content, md);

      expect(toc.map((entry) => entry.id)).toEqual(['raw-1', 'inline-1', 'commented']);
    });

    it('reserves decoded HTML ids when choosing anchors for rendering and search', async () => {
      const md = await createMarkdownProcessor(baseConfig);
      const content = [
        '## A B',
        '## A B',
        '## A B',
        '<div id="a&#45;b"></div>',
        'Text with <a id="a-b&#x2d;2"></a> an anchor.',
        '<span id="a-b-&#52"></span>',
        '<div id="a-b-&amp;#53;"></div>',
      ].join('\n\n');

      const { html, toc } = renderMarkdown(content, md);
      const expected = ['a-b-1', 'a-b-3', 'a-b-5'];
      expect(toc.map((entry) => entry.id)).toEqual(expected);
      expect(extractToc(content, md).map((entry) => entry.id)).toEqual(expected);
      expect(html).toContain('<div id="a&#45;b"></div>');
      expect(html).toContain('<h2 id="a-b-5">A B</h2>');
    });

    it('keeps an id the heading already has', async () => {
      const md = await createMarkdownProcessor(withHeadingIds);

      const { html, toc } = renderMarkdown('## Custom {#custom-id}', md);

      expect(html).toContain('<h2 id="custom-id">Custom</h2>');
      expect(toc).toEqual([{ id: 'custom-id', text: 'Custom', level: 2 }]);
    });

    it('generates no id that a later heading or an h1 sets itself', async () => {
      const md = await createMarkdownProcessor(withHeadingIds);
      const content = '# Title {#intro}\n\n## Intro\n\n## Setup\n\n## Install {#setup}';

      const { toc } = renderMarkdown(content, md);

      expect(toc.map((entry) => entry.id)).toEqual(['intro-1', 'setup-1', 'setup']);
    });

    it('generates an id for a heading whose id attribute is empty', async () => {
      const md = await createMarkdownProcessor(withHeadingIds);

      const { toc } = renderMarkdown('## Empty {#}', md);

      expect(toc[0]?.id).toBe('empty');
    });

    it('leaves inline HTML out of the id and the text', async () => {
      const md = await createMarkdownProcessor(baseConfig);
      const content =
        '## Hello <em>World</em>\n\n## <a name="x"></a> Anchored\n\n## Two<br />lines\n\n## <span></span>';

      const { html, toc } = renderMarkdown(content, md);

      expect(toc.map(({ id, text }) => [id, text])).toEqual([
        ['hello-world', 'Hello World'],
        ['anchored', 'Anchored'],
        ['two-lines', 'Two lines'],
        ['heading', ''],
      ]);
      expect(html).toContain('<h2 id="hello-world">Hello <em>World</em></h2>');
    });

    it('counts the line breaks of a setext heading as spaces', async () => {
      const md = await createMarkdownProcessor(baseConfig);

      const { toc } = renderMarkdown('Line one\nLine two\\\nLine three\n---', md);

      expect(toc[0]).toMatchObject({
        id: 'line-one-line-two-line-three',
        text: 'Line one Line two Line three',
      });
    });

    it('gives the source lines of each heading to extractToc only', async () => {
      const md = await createMarkdownProcessor(baseConfig);
      const content = 'Intro\n\n## One\n\nTwo\n---\n';

      expect(extractToc(content, md).map((entry) => entry.sourceLines)).toEqual([
        [2, 3],
        [4, 6],
      ]);
      expect(renderMarkdown(content, md).toc.map((entry) => Object.keys(entry))).toEqual([
        ['id', 'text', 'level'],
        ['id', 'text', 'level'],
      ]);
    });
  });

  describe('Markdown processor caching', () => {
    beforeEach(() => {
      clearMarkdownProcessorCache();
    });

    it('should cache processor in development mode', async () => {
      // Set environment to development
      setEnv('development');

      const config: StatiConfig = {
        ...baseConfig,
        markdown: {
          configure: vi.fn(),
        },
      };

      // First call should create processor
      const md1 = await createMarkdownProcessor(config);
      expect(config.markdown!.configure).toHaveBeenCalledTimes(1);

      // Second call should return cached processor
      const md2 = await createMarkdownProcessor(config);
      expect(config.markdown!.configure).toHaveBeenCalledTimes(1); // Still just once

      // Should be the same instance
      expect(md1).toBe(md2);
    });

    it('should not cache processor in production mode', async () => {
      // Set environment to production
      setEnv('production');

      const config: StatiConfig = {
        ...baseConfig,
        markdown: {
          configure: vi.fn(),
        },
      };

      // First call
      await createMarkdownProcessor(config);
      expect(config.markdown!.configure).toHaveBeenCalledTimes(1);

      // Second call should create new processor
      await createMarkdownProcessor(config);
      expect(config.markdown!.configure).toHaveBeenCalledTimes(2); // Called twice

      // May or may not be the same instance in production
      // (depends on implementation, but configure should be called twice)
    });

    it('should clear cache when clearMarkdownProcessorCache is called', async () => {
      setEnv('development');

      const config: StatiConfig = {
        ...baseConfig,
        markdown: {
          configure: vi.fn(),
        },
      };

      // Create processor (gets cached)
      await createMarkdownProcessor(config);
      expect(config.markdown!.configure).toHaveBeenCalledTimes(1);

      // Clear cache
      clearMarkdownProcessorCache();

      // Create processor again (should not use cache)
      await createMarkdownProcessor(config);
      expect(config.markdown!.configure).toHaveBeenCalledTimes(2);
    });

    it('should cache processor with plugins', async () => {
      setEnv('development');

      const config: StatiConfig = {
        ...baseConfig,
        markdown: {
          plugins: ['anchor'],
          configure: vi.fn(),
        },
      };

      // Create processor with plugins
      const md1 = await createMarkdownProcessor(config);

      // Create again - should use cache
      const md2 = await createMarkdownProcessor(config);

      expect(md1).toBe(md2);
      // Configure should only be called once even with plugins
      expect(config.markdown!.configure).toHaveBeenCalledTimes(1);
    });

    it('should handle cache with different configs', async () => {
      setEnv('development');

      const config1: StatiConfig = {
        ...baseConfig,
        markdown: {
          configure: vi.fn(),
        },
      };

      const config2: StatiConfig = {
        ...baseConfig,
        markdown: {
          configure: vi.fn(),
        },
      };

      // Create processor with first config
      const md1 = await createMarkdownProcessor(config1);
      expect(config1.markdown!.configure).toHaveBeenCalledTimes(1);

      // Create with second config (cache should still work since same base config)
      const md2 = await createMarkdownProcessor(config2);

      // In current implementation, cache is global so md2 uses cached processor
      // configure on config2 might not be called if cache is hit
      expect(md1).toBe(md2);
    });

    it('should recreate processor after cache clear', async () => {
      setEnv('development');

      // Create initial processor
      const md1 = await createMarkdownProcessor(baseConfig);
      const content = '# Test';
      const result1 = renderMarkdown(content, md1);

      // Clear cache
      clearMarkdownProcessorCache();

      // Create new processor
      const md2 = await createMarkdownProcessor(baseConfig);
      const result2 = renderMarkdown(content, md2);

      // Both should produce same output
      expect(result1.html).toBe(result2.html);
    });

    it('should cache processor across multiple renders in dev mode', async () => {
      setEnv('development');

      const configureSpy = vi.fn();
      const config: StatiConfig = {
        ...baseConfig,
        markdown: {
          configure: configureSpy,
        },
      };

      // Multiple operations
      const md1 = await createMarkdownProcessor(config);
      renderMarkdown('# Page 1', md1);

      const md2 = await createMarkdownProcessor(config);
      renderMarkdown('# Page 2', md2);

      const md3 = await createMarkdownProcessor(config);
      renderMarkdown('# Page 3', md3);

      // Configure should only be called once
      expect(configureSpy).toHaveBeenCalledTimes(1);
      // All should be same instance
      expect(md1).toBe(md2);
      expect(md2).toBe(md3);
    });
  });

  describe('renderMarkdown with a base path', () => {
    const render = async (content: string, basePath: string | undefined, images = false) => {
      const md = await createMarkdownProcessor(baseConfig);
      return renderMarkdown(content, md, true, {
        ...(basePath !== undefined && { basePath }),
        ...(images && {
          images: {
            renderMarkdownImage: (token: Token) => ({ src: String(token.attrGet('src')) }),
          } as never,
        }),
      }).html;
    };

    it('puts the base path in front of root-absolute links and images', async () => {
      const html = await render(
        '[a](/about) ![b](/pic.png) *[c](/deep/x?y=1#z)* > [d](/quote)\n\n- [e](/list)',
        '/sub',
      );

      expect(html).toContain('<a href="/sub/about">a</a>');
      expect(html).toContain('<img src="/sub/pic.png" alt="b">');
      expect(html).toContain('<a href="/sub/deep/x?y=1#z">c</a>');
      expect(html).toContain('<a href="/sub/quote">d</a>');
      expect(html).toContain('<a href="/sub/list">e</a>');
    });

    it('leaves other URLs, raw HTML and code as written', async () => {
      const html = await render(
        '[a](https://x.test/a) [b](//cdn.test/a) [c](#c) [d](mailto:a@b.test) [e](rel) [f](<>)\n\n<a href="/raw">raw</a>\n\n`[g](/code)`',
        '/sub',
      );

      expect(html).toContain('<a href="https://x.test/a">a</a>');
      expect(html).toContain('<a href="//cdn.test/a">b</a>');
      expect(html).toContain('<a href="#c">c</a>');
      expect(html).toContain('<a href="mailto:a@b.test">d</a>');
      expect(html).toContain('<a href="rel">e</a>');
      expect(html).toContain('<a href="/raw">raw</a>');
      expect(html).toContain('<code>[g](/code)</code>');
    });

    it('leaves image URLs to the image rule when a page has image state', async () => {
      const html = await render('[a](/about) ![b](/pic.png)', '/sub', true);

      expect(html).toContain('<a href="/sub/about">a</a>');
      expect(html).toContain('src="/pic.png"');
    });

    it.each([undefined, ''])('changes nothing without a base path (%s)', async (basePath) => {
      const html = await render('[a](/about) ![b](/pic.png)', basePath);

      expect(html).toContain('<a href="/about">a</a>');
      expect(html).toContain('<img src="/pic.png" alt="b">');
    });
  });
});
