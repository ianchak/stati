# Scaffolding, commands, deployment, and troubleshooting

## Start a site

Check installed requirements rather than blindly upgrading runtimes. The checked
monorepo requires Node 22.20+ or 24+ and npm 11.5.1+ (the npm constraint supports publishing
OIDC). Stati packages themselves need Node 22.20+ or 24+.
Consumer projects should also honor the installed package's engines and
lockfile.

### Scaffold without prompts

Agents usually can't answer prompts, and `create-stati` exits with an error and
creates nothing when it can't ask. Pass the name, `--template`, `--styling`,
`--no-git` and `--no-install`; leaving out any of them brings back a prompt:

```sh
npx --yes create-stati my-site --template blank --styling css --no-git --no-install
```

There is no `--git`, `--install` or `--yes` scaffolder flag, and unknown flags are
ignored without a warning. In this mode the project uses TypeScript and gets no
image tools and no agent skill unless a flag says otherwise.

Then do what the two `--no-` flags skipped, in the new folder:

1. Install with the user's package manager, for example `npm install`.
2. Unless the folder is already inside a Git repository, run `git init`. `--no-git`
   also skips `.gitignore`, so write one before the first commit, with at least
   `node_modules/`, `dist/`, `.stati/` and `.env*`, plus `public/styles.css` for
   Sass (it is compiled from `src/styles.scss`).
3. Run `npm run build`, and `npm run typecheck` in a TypeScript project, before
   changing anything, so you know the scaffold works.
4. Set `site.title` and `site.baseUrl` in the config and replace the sample content.
   `https://example.com` is a placeholder that ends up in canonical URLs, feeds and
   the sitemap.
5. Start `npm run dev` as a background process; it does not exit.

### Choose the setup

Take the template closest to the request instead of building its features on blank:

| The user wants                                            | Flags                                     |
| --------------------------------------------------------- | ----------------------------------------- |
| A landing page, portfolio, small site or own design       | `--template blank`                        |
| A blog: posts, tags, archive, RSS                         | `--template blog`                         |
| Documentation or a manual: sidebar, search, TOC           | `--template docs`                         |
| A news site or magazine: sections, authors, feeds, search | `--template news`                         |
| No styling preference                                     | `--styling css`                           |
| Sass or Tailwind CSS                                      | `--styling sass` or `--styling tailwind`  |
| JavaScript instead of TypeScript                          | `--no-typescript`                         |
| Responsive images and link preview cards                  | `--images`                                |
| The Stati skill kept with the site's repository           | `--agent-skill` or `--agent-skill=agents` |

Every template works with every styling option. For example, a Tailwind blog with
image tools that carries the skill for Claude Code:

```sh
npx --yes create-stati my-blog --template blog --styling tailwind --images --agent-skill --no-git --no-install
```

### Choose the folder

The scaffolder creates a new folder and refuses one that exists, `.` included, even
when it is empty.

- **Empty current folder that should be the site itself:** scaffold into a temporary
  name inside it, move everything up, hidden files included, remove the empty
  folder, and set `name` in `package.json`. Do this before installing. Leave out
  `--agent-skill` when the skill is already in the current folder.
- **Existing repository:** scaffold into a subfolder and do not run `git init` there.
- **Existing Stati site:** do not scaffold. Work with its config and scripts, and
  never replace its package manifest.

### Scaffolder flags

| Flag                                     | Meaning                                                                   |
| ---------------------------------------- | ------------------------------------------------------------------------- |
| `--template blank\|blog\|docs\|news`     | Starter template                                                          |
| `--styling css\|sass\|tailwind`          | Styling installer choice                                                  |
| `--typescript`, `--ts`                   | TS config, client bundle and typecheck script (default)                   |
| `--no-typescript`, `--no-ts`             | JavaScript scaffold                                                       |
| `--images`, `--no-images`                | `@stati/images` with `images.responsive` and `images.og` on (default off) |
| `--agent-skill [claude\|agents]`         | Skill in `.claude/skills/` (default) or `.agents/skills/`; needs network  |
| `--no-agent-skill`                       | Skip the skill prompt                                                     |
| `--no-git`                               | Skip `git init` and `.gitignore`                                          |
| `--no-install`                           | Skip dependency installation                                              |
| `--package-manager npm\|yarn\|pnpm\|bun` | Installer to use, when the scaffolder installs                            |
| `--help`, `-h`                           | Show the installed version's options                                      |

Values work as `--flag=value` or `--flag value`. `npm create stati` needs npm's `--`
before the flags. Template names and flags vary by version: check `--help` before
using one with an older scaffolder.

Typical site:

```text
package.json
stati.config.js or stati.config.ts
site/
  index.md
  layout.eta
  partials/
public/
  styles.css
  images/
src/                    optional browser TypeScript or styling inputs
dist/                   generated output
.stati/                 generated cache, locks, inventory, metrics
```

Generated plain-CSS scripts usually call `stati dev`, `stati build`, and
`stati preview`. Sass scripts add steps around the Stati commands; Tailwind scripts
pass `--tailwind-input`/`--tailwind-output` to `stati dev` and `stati build`.
Preserve them. Reproducible installed projects use the lockfile and CI's chosen install
command; add dependencies only when needed, not to repair unrelated tooling.

## CLI reference

Use `npm run <script> -- <flags>` when forwarding flags to a site script.

| Command                    | Options                                                                                                                                                         |
| -------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `stati build`              | `--force`, `--clean`, `--include-drafts`, `--metrics`, `--metrics-file <path>`, `--metrics-detailed`, `--metrics-html`, `--tailwind-input`, `--tailwind-output` |
| `stati dev`                | `--port`, `--host`, `--open`, `--tailwind-input`, `--tailwind-output`, `--tailwind-verbose`                                                                     |
| `stati preview`            | `--port`, `--host`, `--open`                                                                                                                                    |
| `stati invalidate [query]` | Tag/path/glob/recent-render age invalidation; see features                                                                                                      |

Default dev address: `http://localhost:3000`; preview: `http://localhost:4000`.
Check config and CLI precedence for an existing site; use explicit flags for a
required bind address/port. Binding `0.0.0.0` exposes the server beyond loopback:
do it only intentionally.

- `build` and `preview` select production mode and `dev` development mode
  before the config loads, so `getEnv()` in the config matches the command.
- `dev` builds, watches, and injects live reload/error overlay. Verify that a
  launched server is listening/responding; do not claim it is running based only
  on a process launch.
- `preview` serves **already built output**, with no rebuild/watch/live reload.
- `--force` rebuilds pages without deleting output, and can override a build
  lock. Do not override another active build casually.
- `--clean` deletes the **configured output directory and Stati cache directory**,
  then rebuilds. Confirm these resolve to disposable generated paths before use.
  Never point output to a source, workspace root, home, or shared unrelated tree.
- `--include-drafts` can produce publishable draft HTML: keep preview artifacts
  out of production deployments.

## Programmatic surface

For sites needing an explicit build script:

```js
import { build, setEnv } from '@stati/core';

setEnv('production');
await build({ force: true });
```

`build(options?)` returns build statistics, optionally metrics, **not rendered
HTML**. Options include `force`, `clean`, `configPath`, `includeDrafts`, `logger`,
`cliVersion`, `coreVersion`, `metrics`, and internal optimization flags
`skipCacheUpdate`, `skipManifestSave`, `skipAssetCopy`.
Do not use skip flags for normal published builds.

Public APIs also include `loadConfig`, `clearConfigCache`, `defineConfig`,
`createDevServer`, `createPreviewServer`, `invalidate`, and environment helpers.
Server lifecycle objects must be stopped when an owning script finishes.
Inspect installed signatures before custom orchestration.

## Validation gate

1. Run the site's smallest relevant tests/typecheck if present.
2. Build production output using its real styling/bundle scripts.
3. Inspect requested output files and contents: expected title/body/components,
   correct URLs, no fallback/error overlays/comments.
4. Check assets and client behavior in the production preview.
5. Verify applicable SEO, search JSON, sitemap, robots, and feed output.
6. Test missing/empty data, draft filtering, duplicate headings, and list sorting
   where those behaviors matter.
7. For incremental-sensitive changes, verify an actual change/rebuild path and
   compare it to a forced build. External data/config changes may need force.

The bundle's smoke test validates its starter and key contracts against the
installed core in an isolated temporary project. It complements, not replaces,
tests for the user's own site.

## Deploy static output

Publish the complete configured output directory, normally `dist`, including
copied assets, bundles, JSON/XML, and generated feed files. Do not publish
`site`, `.stati`, or source configuration as the site.

Set a real base URL. The checked version emits many routes as `about.html` and
`blog/post.html`, not universally as `about/index.html`.
Confirm the target host supports extensionless requests and intended trailing
slashes; configuring Stati preview is not configuring the production host.
For a subfolder (GitHub Pages project site, `example.com/docs/`), put the path in
`site.baseUrl` (core 2.5+), link with `stati.url()`, deploy `dist` as the folder's
content and fix every `href`/`src` the build warns about. Check the built pages and
`stati preview`, which serves under the base path. Configure redirects/404
behavior at the host or via authored files; do not assume SPA fallback is correct
for a content SSG.

Use a repeatable production build/deployment for TTL-driven updates. A static host
will not execute Stati to refresh expired cache entries on visitor requests.

## Troubleshooting by symptom

| Symptom                               | Investigate                                                                                   |
| ------------------------------------- | --------------------------------------------------------------------------------------------- |
| Wrong title/domain or output location | Config import errors/fallback, recognized filename, working directory                         |
| Missing component                     | Template path (no `.eta`), lookup from the page's folder, `./` vs plain names, `.has()`       |
| Wrong component in one section        | A section template at the same path overrides the root one for that section's pages           |
| `stati.partials` or `stati.myHelper`  | Core 2.0+: `stati.include(path)` and `stati.helpers.myHelper`                                 |
| Escaped tags displayed as text        | Use raw output for rendered Markdown, include results and `stati.body` only                   |
| Template syntax failure               | JavaScript only; no `as string`, JSX, type declarations, or undeclared locals                 |
| `post.title` missing                  | Collection entries require `post.frontMatter.title`                                           |
| Missing post sidebar collection       | Core < 1.29 parent URL caveat; 1.29+: no index page above the post, or wrong `collection`     |
| Date sort not applied                 | Check for an invalid-date warning; use a valid `publishedAt`, `published`, `date`, etc.       |
| Missing Tailwind variant              | Inventory/build order, literal class map, branches actually rendered                          |
| New markup unstyled after a deploy    | CSS written to `dist/` after `stati build`; Tailwind via the build flags, Sass into `public/` |
| Bundle on wrong page                  | URL patterns (`/docs/guide`, no `.html`; `/docs/**` skips `/docs`), unique names              |
| Missing feed/sitemap/robots in dev    | Production-only generators; run production build                                              |
| Stale rendered content                | Cache hit, hook timing, data via helpers (untracked), `summaryFields`, force vs invalidation  |
| Missing search file                   | Search enablement, actual hash/meta URL, excluded pages, generation logs                      |
| Old route still present               | Core 1.29+ build removes it if the manifest knows it; else clean output after rename/delete   |
| Unexpected `/page/2` or tag pages     | `paginate` or a `[name].md` file; virtual pages also reach hooks and the sitemap              |
| Preview differs from dev              | Fresh production artifacts, host pretty-URL behavior, stale CSS/bundles                       |
| Successful build but broken page      | Read warnings/errors and inspect fallback HTML/error comments                                 |

## Working in the Stati monorepo

Only if modifying/testing the generator itself: root npm workspaces build in
`core -> cli -> create-stati` order. Run `npm run build` before examples or
scaffolder checks that depend on dist. Tests are Vitest under
`packages/*/test/`, not `src/`. Docs local scripts are `build:local`, `dev:local`,
`preview:local` run from `docs-site`.
Do not copy monorepo relative package paths into independent generated sites.
