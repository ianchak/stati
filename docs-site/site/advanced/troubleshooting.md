---
title: 'Troubleshooting'
description: 'Common errors and solutions when using Stati.'
order: 5
---

# Troubleshooting

## Site uses the default title or `localhost` URLs

**Cause:**
Stati did not use your configuration. Without a `stati.config.ts`, `stati.config.js` or `stati.config.mjs` in the current directory, Stati silently uses its defaults (site title "My Stati Site", base URL `http://localhost:3000`). If the file exists but fails to load, the build prints the error followed by "Falling back to default configuration." and continues with the defaults. Validation errors are different: an unknown top-level option (such as Stati 1's `eta`), `helpers` that are not functions, an `outDir` that overlaps the site's folders and invalid values in the settings Stati checks stop the build with an error that names the setting. [Configuration errors](/api/error-handling#configuration-errors) lists them.

**Solution:**

1. Run commands from the project root, where the config file is
2. Read the start of the build output for "Error loading config" and fix the reported error
3. A `.js` config that uses `import` loads anyway, but Node prints a warning unless `package.json` has `"type": "module"`, and the config fails to load if it says `"type": "commonjs"`. Add `"type": "module"` or rename the file to `.mjs`

---

## Page renders with the wrong layout or no styling

**Cause:**
A `layout` named in front matter that names no template logs a warning with similar names, and Stati falls back to the nearest `layout.eta` (or `index.eta` on index pages). If no layout exists at all, Stati logs "No layout template found, using fallback" and writes a bare HTML page.

**Solution:**

1. Check the `layout` field in your page's front matter
2. Ensure the layout file exists in `site/` (e.g., `site/layout.eta`)
3. Name it the way [template names](/core-concepts/templates#template-resolution-order) work: `layout: post` uses the nearest `post.eta` from the page's folder up to `site/`, and `layout: /layouts/blog` uses `site/layouts/blog.eta` only

---

## Template syntax errors

**Cause:**
Eta can't compile a template: the error reads `Bad template syntax`, `unclosed tag` or `unclosed string` and names the template.

**Solution:**

1. Check for unclosed tags: `<%` must have matching `%>`
2. Use `<%~` for unescaped output (HTML), `<%=` for escaped output
3. Write JavaScript only inside `<% %>`: TypeScript annotations and `as` casts are syntax errors in templates
4. Read the data from `stati`, not Eta's default `it`
5. Don't use `await` in a template that `stati.include()` renders: includes render synchronously, so move the awaited work into a build hook or into data a helper prepares

---

## Build is slow

**Cause:**
Pages render again on every build instead of coming from the ISG cache, or one step of the build takes most of the time.

**Solution:**

1. Run `stati build --metrics --metrics-html` and read the phase breakdown and the [cache hit rate](/advanced/metrics#cache-hit-rate)
2. ISG is on by default; check that `isg.enabled` is not `false`
3. Use `stati dev` during development for incremental rebuilds and live reload

---

## SEO tags not appearing

**Cause:**
Auto-injection disabled or manual generation not called.

**Solution:**

1. Check `seo.autoInject` is not set to `false`
2. If using manual mode, add `<%~ stati.generateSEO() %>` to your layout's `<head>`
3. Ensure `site.baseUrl` is set for canonical URLs
4. Make sure the layout or shell has a `<head>` element: auto-injection writes the tags before `</head>`, and the build warns `No </head> tag found in <url>, so no SEO tags were added to it` for a page without one. A `</head>` in a comment or a script doesn't count
5. One `og:` or `twitter:` tag written in your layout turns off that whole group of generated tags (see [Tag groups](/advanced/seo-usage-scenarios#tag-groups))

---

## Images look stretched or squashed

**Cause:**
Stati adds `width` and `height` to Markdown images. A stylesheet that sets `max-width: 100%` without `height: auto` narrows the image but keeps its full height.

**Solution:**

1. Add `height: auto` next to `max-width` in your image styles
2. Or turn the built-in image handling off with `images: false`

---

## Build stops with an image error

**Cause:**
`images.responsive` or `images.og` is on without `@stati/images` installed, the package doesn't match your `@stati/core` version, or `images.og` has no public `site.baseUrl`.

**Solution:**

See [Images troubleshooting](/configuration/images#troubleshooting) for each message and its fix.

---

## Cache hiccups or stale content

**Cause:**
ISG cache is outdated or corrupted, or a page shows data that Stati doesn't track. Stati rebuilds a page when its own files change and when data it read changes: its [collection](/core-concepts/collections) or the navigation. Data that a helper collects in a `beforeAll` hook isn't tracked, and neither is a change to a helper itself.

**Solution:**

1. Read listings from `stati.collection`, or, in the `beforeAll` hook, write what a page shows into its front matter so it becomes part of the page's hash
2. When a listing shows front matter beyond `title`, `description`, `tags` and `draft`, add the fields to `collections.summaryFields`
3. Run `stati build --clean` to clear `dist/` and `.stati/` and rebuild everything
4. Check your ISG TTL settings in `stati.config.ts`

Pages that no longer exist are removed by every `stati build`, so stale HTML from a deleted or renamed page doesn't need `--clean`.

---

## Templates not refreshing during development

**Cause:**
The development server may not be detecting file changes correctly.

**Solution:**

1. Ensure you're running `stati dev` from your project root
2. Check that your editor is saving files (some editors have auto-save delays)
3. Try restarting the development server

---

## Markdown content not rendering

**Cause:**
The front matter may not start on the file's first line, or the Markdown may have syntax issues.

**Solution:**

1. Start the file with the opening `---` line. With a blank line or other text before it, the front matter is read as Markdown and shows up in the page. (Front matter that is not valid YAML stops the build with the file and the line.)
2. Check for unclosed code blocks or invalid Markdown syntax
3. Verify the file has a `.md` extension

---

## Assets not loading

**Cause:**
Static assets may not be copied or paths may be incorrect.

**Solution:**

1. Ensure assets are in the `public/` directory
2. Use paths from the site root (`/images/logo.png`), and in templates write them as `stati.url('/images/logo.png')` so they also work when the site is served from a subfolder (see [Deploying to a subfolder](/advanced/deploying-to-a-subfolder))
3. Run `stati build` to copy static assets to `dist/`
4. Check browser console for 404 errors

---

## RSS feed not generating

**Cause:**
RSS feeds are only generated during production builds, not in development mode.

**Solution:**

1. Run `stati build` (not `stati dev`) to generate the RSS feed
2. Ensure `rss.enabled: true` is set in your `stati.config.ts`
3. Verify `site.baseUrl` is configured (used for RSS URLs)
4. Check the build output for "RSS configuration validation failed": any validation error stops all feeds
5. Check the build output for "Failed to generate RSS feed": a feed whose `filter` or `sortFn` throws is skipped, and the other feeds are still written
6. Check the `dist/` directory for your configured feed file(s) (filename is set in `rss.feeds[].filename`)

---

## RSS feed is empty

**Cause:**
`contentPatterns` and `excludePatterns` are matched against each page's source file path from the source directory, such as `blog/post.md`. A URL such as `'/blog/**'`, or a path that starts with the source directory such as `'site/blog/**'`, matches nothing.

**Solution:**

1. Write folder patterns from the source directory: `contentPatterns: ['blog/**']`
2. Check that `excludePatterns` and `filter` do not remove every page
3. Check the build output for warnings that name a page ("link mapping failed for page"): an item whose `link` function throws is skipped

---

## Sitemap not generating

**Cause:**
Sitemaps are only generated during production builds.

**Solution:**

1. Run `stati build` (not `stati dev`) to generate the sitemap
2. Enable sitemap in config: `sitemap: { enabled: true }`
3. Ensure `site.baseUrl` is set (required for absolute URLs)
4. Check `dist/sitemap.xml` exists after building

---

## TypeScript bundles not appearing

**Cause:**
TypeScript bundles may not be compiling or bundle patterns may not match your pages.

**Solution:**

1. Ensure `typescript.enabled: true` in your config
2. Verify your entry point exists at `src/main.ts` (or configured `srcDir`)
3. Check the dev server console for TypeScript compilation errors
4. If using `include`/`exclude` patterns in bundles, verify they match your page URLs
5. Check that `typescript.autoInject` is not `false`; with it off, add the script tags from `stati.assets.bundlePaths` yourself

---

## Navigation not showing pages

**Cause:**
The page is left out of the navigation, or sits elsewhere in the tree than you expect.

**Solution:**

1. Check that pages don't have `draft: true` (unless using `--include-drafts`)
2. Folders starting with `_` are excluded from pages and navigation (individual files starting with `_` are not)
3. Generated pages and the 404 page appear only with `nav: true` in front matter, and the later pages of a paginated listing never do
4. Every folder of pages is a top-level node in `stati.nav.tree`; nested folders are not inside their parent's `children` (see [Navigation](/api/navigation#tree-shape))
5. Give pages a `title` in front matter; without one, the node is labeled with the last part of its URL

---

## A page is missing from the site

**Cause:**
Another file writes the same output file, such as `blog.md` next to `blog/index.md`, or two pages with one `permalink`. The build warns and names both files.

**Solution:**
Rename one of the files, or change its `permalink` (see [One page per file](/core-concepts/routing#one-page-per-file)).

---

## Invalid characters in URLs

**Cause:**
Stati preserves filenames exactly (no automatic slug transformation). Spaces, underscores, or special characters in filenames become URL characters.

**Solution:**

1. Name files with lowercase letters, digits and hyphens: `my-post.md`, not `my post.md` or `my_post.md`
2. Or keep the file name and set the URL with `permalink` in front matter (see [Front matter URL override](/core-concepts/routing#front-matter-url-override))

---

## Build hooks failing

**Cause:**
Custom hook functions (`beforeAll`, `afterAll`, `beforeRender`, `afterRender`) are throwing errors.

**Solution:**

1. Read the error in the build output. Stati doesn't catch hook errors: a hook that throws stops the build, and `stati dev` shows the error in the error overlay
2. To add context, catch the error, log what the hook was doing and throw it again, so the build still stops:

```javascript
hooks: {
  beforeRender: async (ctx) => {
    try {
      await yourLogic();
    } catch (error) {
      console.error(`beforeRender failed for ${ctx.page.url}:`, error);
      throw error;
    }
  },
}
```

---

## Tailwind CSS not compiling in development

**Cause:**
Tailwind watcher may not be started, may have stopped, or is misconfigured.

**Solution:**

1. Ensure the Tailwind command is installed locally. Tailwind CSS 4, the version the scaffolder installs, ships it in `@tailwindcss/cli`: `npm install -D tailwindcss @tailwindcss/cli`. With Tailwind CSS 3, `npm install -D tailwindcss@3` includes it
2. Use both flags: `stati dev --tailwind-input src/styles.css --tailwind-output dist/styles.css`
3. Check where Tailwind looks for classes: the `@source` rules in your stylesheet with Tailwind CSS 4, or the `content` paths in `tailwind.config.js` with Tailwind CSS 3
4. Add `--tailwind-verbose` to see Tailwind output for debugging
5. Check that the input file path is correct
6. If the dev server reported that the Tailwind CSS watcher stopped or exited, restart `stati dev`. Tailwind CSS 4 exits when the stylesheet has an error at startup, so fix the error first

---

## Dynamic Tailwind classes missing from the CSS

**Cause:**
Tailwind finds class names by scanning your files, so a class assembled at render time, such as `class="bg-<%= color %>-500"`, is never seen.

**Solution:**

1. Build the classes with `stati.propValue()`, which records every class it returns in `.stati/tailwind-classes.html` when Tailwind is detected:

   ```eta
   class="<%= stati.propValue('base-class', `bg-${color}-500`, isActive && 'active') %>"
   ```

2. Make sure Tailwind scans `.stati/tailwind-classes.html` (projects scaffolded with Tailwind already do). With Tailwind CSS 4, add `@source '../.stati/tailwind-classes.html';` to `src/styles.css`: Tailwind skips gitignored folders such as `.stati/` unless an `@source` rule names them. With Tailwind CSS 3, add `./.stati/tailwind-classes.html` to the `content` array in `tailwind.config.js`
3. See [Tailwind CSS integration](/core-concepts/static-assets#tailwind-css-integration) and [Dynamic attribute values](/core-concepts/templates#dynamic-attribute-values) for details

---

## New sections unstyled after a deploy

**Cause:**
The stylesheet has the same URL in every deploy, such as `/styles.css`, and browsers that visited before still use their cached copy. Some hosts and CDNs cache CSS files for hours whatever the page's own headers say, so new markup arrives with the old CSS.

**Solution:**

Production builds name stylesheets after their content, `/_assets/styles-[hash].css`, so each gets a new URL whenever it changes. A stylesheet still under a fixed name is one the build doesn't see or can't hash:

1. A stylesheet that a script writes to `dist/` after `stati build`, such as a `build:css` script. Build Tailwind with `stati build --tailwind-input src/styles.css --tailwind-output dist/styles.css`, and compile Sass into `public/` before `stati build`. See [Moving from a `build:css` script](/configuration/css#moving-from-a-build-css-script)
2. `css.hash` set to `false` in `stati.config`
3. A stylesheet loaded some other way than a page's `<link>`, such as an `@import` in another stylesheet, or a path with characters other than letters, digits, `-`, `_`, `.` and `/`. Link it from the page, or rename it. See [How pages link the hashed name](/configuration/css#how-pages-link-the-hashed-name)

---

## `README.md` appearing as a page

**Cause:**
Stati routes all `.md` files inside the `site/` directory, including `README.md` files placed there.

**Solution:**

1. Move the README outside the `site/` directory (e.g., to project root)
