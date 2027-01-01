# @stati/cli

## 2.4.7

### Patch Changes

- 4a2ad42: Require `@stati/core` ^2.11.22.

## 2.4.6

### Patch Changes

- 302c603: bump minimatch, eslint, @typescript-eslint/eslint-plugin and @typescript-eslint/parser

  Bumps [minimatch](https://github.com/isaacs/minimatch) to 11.0.19 and updates ancestor dependencies [minimatch](https://github.com/isaacs/minimatch), [eslint](https://github.com/eslint/eslint), [@typescript-eslint/eslint-plugin](https://github.com/typescript-eslint/typescript-eslint/tree/HEAD/packages/eslint-plugin) and [@typescript-eslint/parser](https://github.com/typescript-eslint/typescript-eslint/tree/HEAD/packages/parser). These dependencies need to be updated together.

- Updated dependencies [302c603]
  - @stati/core@2.11.17

## 2.4.5

### Patch Changes

- d7f27f7: bump ws from 8.22.0 to 8.23.2

  Bumps [ws](https://github.com/websockets/ws) from 8.22.0 to 8.23.2.

- Updated dependencies [d7f27f7]
  - @stati/core@2.11.13

## 2.4.4

### Patch Changes

- b67b8a0: verify docs against source and trim duplicated content
- Updated dependencies [b67b8a0]
  - @stati/core@2.11.12

## 2.4.3

### Patch Changes

- df5872d: say that `stati invalidate` invalidates entries instead of clearing the cache
- Updated dependencies [a8ccaad]
  - @stati/core@2.10.1

## 2.4.2

### Patch Changes

- bc89084: Require `@stati/core` ^2.10.0.

## 2.4.1

### Patch Changes

- e27f093: update documentation
- Updated dependencies [e27f093]
  - @stati/core@2.8.1

## 2.4.0

### Minor Changes

- 0f5e34e: add news starter template

### Patch Changes

- Updated dependencies [0f5e34e]
  - @stati/core@2.6.0

## 2.3.0

### Minor Changes

- c34cb74: serve a site from a subfolder taken from site.baseUrl

### Patch Changes

- Updated dependencies [c34cb74]
  - @stati/core@2.5.0

## 2.2.2

### Patch Changes

- add context7.json to index Stati docs with Context7
- Updated dependencies
  - @stati/core@2.4.5

## 2.2.1

### Patch Changes

- refresh benchmark baselines and drop the unchecked p95
- cut benchmark headroom to 25ms so 2x slowdowns fail
- Updated dependencies
- Updated dependencies
  - @stati/core@2.4.1

## 2.2.0

### Minor Changes

- 66371c4: `stati build`, `stati dev` and `stati preview` no longer take `--config`. Every command loads `stati.config.*` from the current directory, so run Stati from the project root.

### Patch Changes

- Updated dependencies [66371c4]
  - @stati/core@2.4.0

## 2.1.0

### Minor Changes

- 7c360d2: `stati build` takes `--tailwind-input` and `--tailwind-output` and writes a content-hashed stylesheet, replacing a separate `build:css` step.

### Patch Changes

- Updated dependencies [7c360d2]
  - @stati/core@2.3.0

## 2.0.1

### Patch Changes

- update @stati/cli and @stati/core to version 2.0.0 in package.json and package-lock.json
- Updated dependencies
  - @stati/core@2.0.1

## 2.0.0

### Major Changes

- 8ba675f: The CLI runs `@stati/core` 2, in which templates compose with `stati.include()` and `stati.layout()` and the config's `eta.filters` becomes `helpers`. Upgrade `@stati/core` and `@stati/cli` together, as the [upgrade guide](https://stati.build/getting-started/upgrading-to-2) describes. Commands and flags are unchanged.

### Minor Changes

- 903fefa: A mistyped command, such as `stati biuld`, fails with exit code 1 and suggests the command it was probably meant to be, instead of exiting quietly with 0.
- 612af54: `stati dev --tailwind-input` runs Tailwind CSS 4 as well as 3. The `tailwindcss` peer range is now `^3.0.0 || ^4.0.0`, so npm no longer refuses to install Tailwind CSS 4 next to the CLI, and `@tailwindcss/cli`, which provides the `tailwindcss` command in version 4, is an optional peer. Tailwind CSS 4's errors are shown in the dev server output: they arrived together with the "Done in" line and were hidden unless `--tailwind-verbose` was set. When the command is missing, the message names `@tailwindcss/cli`.

### Patch Changes

- fb62f32: The Tailwind watcher that `stati dev --tailwind-input` starts keeps running when the dev server has no open stdin, for example in a background or CI shell. Tailwind ends its watcher when its stdin closes, and it shared the dev server's, so it stopped at once and `dist/styles.css` went stale. It now reads a pipe that stays open while the dev server runs, so it still stops with the dev server, even when that process is killed. A watcher that exits on its own, such as Tailwind CSS 4 after an error in the stylesheet at startup, is reported with a hint to restart `stati dev`.
- Updated dependencies [75f6f8b]
- Updated dependencies [30ed01f]
- Updated dependencies [704277f]
- Updated dependencies [8ba675f]
- Updated dependencies [3835b0a]
- Updated dependencies [ff631ed]
  - @stati/core@2.0.0

## 1.15.5

### Patch Changes

- c26ed9f: `@stati/cli` requires `@stati/core` `^1.29.0`. New sites depend on `@stati/core` `^1.29.0` and `@stati/cli` `^1.15.4`.

## 1.15.4

### Patch Changes

- c09477d: New projects and the CLI now require @stati/core 1.28.0, the release that adds image sizes, responsive images and Open Graph cards.

## 1.15.3

### Patch Changes

- d2ef0c0: In the dev server, reading an unknown `stati.*` property in an Eta template now fails with the template file, line, and a "Did you mean" suggestion in the error overlay. The bundled agent skill documents the check.
- Updated dependencies [d2ef0c0]
  - @stati/core@1.27.0

## 1.15.2

### Patch Changes

- 77d3f5e: Upgrade yargs to 18 in `@stati/cli` and require Node.js `^22.12.0 || >=24`. The published packages now declare this in `engines`, and new projects from `create-stati` declare it too. Node 22.0–22.11 is no longer supported because yargs 18 requires 22.12 or later.
- Updated dependencies [77d3f5e]
  - @stati/core@1.26.2

## 1.15.1

### Patch Changes

- 20aed75: upgrade ESLint 9 to 10

  Errors that wrap a lower-level failure (file system operations, cache manifest saves, build and dev server locks, ISG config validation, Tailwind executable lookup, and create-stati styling and package.json setup) now keep the original error as `cause`. Messages are unchanged.

- Updated dependencies [20aed75]
  - @stati/core@1.26.1

## 1.15.0

### Minor Changes

- enforce single-line commit messages with trailers

### Patch Changes

- Updated dependencies
  - @stati/core@1.26.0

## 1.14.3

### Patch Changes

- 4b0bd14: Let `dev.port`/`dev.host` and `preview.port`/`preview.host` from the Stati config apply when `--port`/`--host` are not given

  The `--port` and `--host` options of `stati dev` and `stati preview` had built-in defaults, so they always overrode the port and host set in `stati.config`. They are now only applied when passed explicitly. Precedence is: CLI flag, then config, then the built-in default (3000 for dev, 4000 for preview, `localhost`). The startup info box now shows the host and port the server actually uses.

- 4b0bd14: Align the CLI and scaffolded starter dependencies with the latest Stati package versions (`@stati/core` 1.24.5, `@stati/cli` 1.14.2).
- Updated dependencies [4b0bd14]
  - @stati/core@1.25.0

## 1.14.2

### Patch Changes

- 169720b: Align the CLI and scaffolded starter dependencies with the latest Stati package versions (`@stati/core` 1.24.4, `@stati/cli` 1.14.1).

## 1.14.1

### Patch Changes

- 05bd4ee: Align the CLI and scaffolded starter dependencies with the latest Stati package versions.

## 1.14.0

### Minor Changes

- a785e03: add CSS watcher diagnostics and slowdown check script
  - Introduced a new script to check for dev server rebuild slowdown.

### Patch Changes

- Updated dependencies [a785e03]
  - @stati/core@1.24.0

## 1.13.3

### Patch Changes

- 38374fd: address memory leak during development sessions

  Added a dedicated test for memory leaks in the dev server by

- Updated dependencies [38374fd]
  - @stati/core@1.23.4

## 1.13.2

### Patch Changes

- 1f37feb: update esbuild to version 0.28.1 in package.json

  Updated the esbuild dependency from version 0.27.0 to 0.28.1 to

- Updated dependencies [1f37feb]
  - @stati/core@1.23.3

## 1.13.1

### Patch Changes

- 7ba43f5: standardize punctuation in documentation for consistency
- Updated dependencies [7ba43f5]
  - @stati/core@1.23.1

## 1.13.0

### Minor Changes

- 480ba92: Add Ice Blue color palette, Unicode/ASCII glyphs, and progress bar + summary system for builds

### Patch Changes

- Updated dependencies [480ba92]
  - @stati/core@1.21.0

## 1.12.0

### Minor Changes

- 5012b1a: ### New decorative startup banner
  - Added a new colorful startup banner with gradient effects for CLI commands (build, dev, preview)
  - Startup banner now displays both CLI and Core versions separately for better debugging and transparency
  - Added `startupBanner` function to the log utilities with support for "Build", "Development Server", and "Preview Server" modes

  ### Metrics output changes
  - Removed console metrics summary output; metrics are now only written to the JSON file in `.stati/metrics/`
  - Updated to use new `cliVersion` and `coreVersion` options from `@stati/core`

### Patch Changes

- Updated dependencies [5012b1a]
  - @stati/core@1.19.0

## 1.11.0

### Minor Changes

- 05e1648: # Add CLI flags to collect and write build metrics

  Adds `--metrics`, `--metrics-detailed`, and `--metrics-file` to `stati build`.

### Patch Changes

- Updated dependencies [05e1648]
  - @stati/core@1.17.0

## 1.10.0

### Minor Changes

- 897459e: update open option handling for server configuration

### Patch Changes

- 897459e: add tests for open flag behavior in dev and preview commands
- Updated dependencies [897459e]
  - @stati/core@1.16.2

## 1.9.3

### Patch Changes

- update @stati/core to version 1.16.0 across all packages
- Updated dependencies
  - @stati/core@1.16.1

## 1.9.2

### Patch Changes

- exclude docs-site from compilation
- Releasing 3 package(s)

  Releases:

- Updated dependencies
- Updated dependencies
  - @stati/core@1.15.2

## 1.9.1

### Patch Changes

- a0c63fa: restructure to support multiple bundles
- a0c63fa: update dependencies to latest versions
- Updated dependencies [a0c63fa]
- Updated dependencies [a0c63fa]
  - @stati/core@1.15.1

## 1.9.0

### Minor Changes

- a178a68: add browser globals for TypeScript files in eslint config

### Patch Changes

- Updated dependencies [a178a68]
- Updated dependencies [a178a68]
  - @stati/core@1.14.0

## 1.8.0

### Minor Changes

- 38da83e: add TypeScript support types and esbuild dependency

### Patch Changes

- Updated dependencies [38da83e]
- Updated dependencies [38da83e]
- Updated dependencies [38da83e]
- Updated dependencies [38da83e]
- Updated dependencies [38da83e]
- Updated dependencies [38da83e]
- Updated dependencies [38da83e]
- Updated dependencies [38da83e]
  - @stati/core@1.13.0

## 1.7.3

### Patch Changes

- resolve #74 cleanup script error
- Updated dependencies
  - @stati/core@1.12.5

## 1.7.2

### Patch Changes

- 832b5de: update documentation links to point to new site URL
- Updated dependencies [832b5de]
  - @stati/core@1.12.4

## 1.7.1

### Patch Changes

- update @stati/cli and @stati/core to latest versions
- Updated dependencies
  - @stati/core@1.12.3

## 1.7.0

### Minor Changes

- ccca616: add Tailwind CSS build and watch commands to CLI

### Patch Changes

- Updated dependencies [ccca616]
  - @stati/core@1.12.2

## 1.6.10

### Patch Changes

- remove npm install step from getting started guide
- Updated dependencies
  - @stati/core@1.12.1

## 1.6.9

### Patch Changes

- c4f6a32: update documentation for SEO, templates, and routing
- Updated dependencies [c4f6a32]
  - @stati/core@1.11.5

## 1.6.8

### Patch Changes

- update @stati/cli and @stati/core versions
- Updated dependencies
  - @stati/core@1.11.4

## 1.6.7

### Patch Changes

- update package.json metadata fields
- Updated dependencies
  - @stati/core@1.11.3

## 1.6.6

### Patch Changes

- correct coverage range and configuration settings
- Updated dependencies
  - @stati/core@1.11.2

## 1.6.5

### Patch Changes

- add coverage range configuration to codecov.yml
- Updated dependencies
  - @stati/core@1.11.1

## 1.6.4

### Patch Changes

- 33c2d31: update links in RSS documentation for consistency
- 2eaf13b: add build step to pre-commit hook
- Updated dependencies [33c2d31]
- Updated dependencies [2eaf13b]
- Updated dependencies [33c2d31]
- Updated dependencies [2eaf13b]
- Updated dependencies [2eaf13b]
- Updated dependencies [2eaf13b]
- Updated dependencies [2eaf13b]
- Updated dependencies [33c2d31]
- Updated dependencies [33c2d31]
- Updated dependencies [2eaf13b]
- Updated dependencies [2eaf13b]
- Updated dependencies [2eaf13b]
- Updated dependencies [33c2d31]
- Updated dependencies [33c2d31]
- Updated dependencies [2eaf13b]
- Updated dependencies [2eaf13b]
- Updated dependencies [2eaf13b]
  - @stati/core@1.11.0

## 1.6.3

### Patch Changes

- add repository field to package metadata
- enhance CI workflows and add changeset bot for automation
- Releasing 3 package(s)

  Releases:

- Updated dependencies
- Updated dependencies
- Updated dependencies
  - @stati/core@1.10.3

## 1.6.2

### Patch Changes

- add repository field to package metadata
- enhance CI workflows and add changeset bot for automation
- Updated dependencies
- Updated dependencies
  - @stati/core@1.10.2

## 1.6.1

### Patch Changes

- update @stati/cli and @stati/core versions

  Commit: 7077cfe

- update @stati/cli and @stati/core versions

  Commit: 6eb730a

- Updated dependencies
- Updated dependencies
  - @stati/core@1.10.1

## 1.6.0

### Minor Changes

- enhance navigation with dynamic section rendering and styles

  Commit: 4ab7152

### Patch Changes

- update links to configuration and documentation resources

  Commit: 34c58f8

- remove outdated examples and configuration references

  Commit: 43ab1d1

- add order field to documentation index files

  Commit: afae959

- Updated dependencies
- Updated dependencies
- Updated dependencies
- Updated dependencies
- Updated dependencies
- Updated dependencies
- Updated dependencies
- Updated dependencies
- Updated dependencies
- Updated dependencies
- Updated dependencies
- Updated dependencies
  - @stati/core@1.10.0

## 1.5.0

### Minor Changes

- add initial codecov configuration for coverage reporting

  Commit: 5fcfbd9

- add comprehensive logger and colors tests

  Commit: 889f96f

- add sitemap configuration with priority rules

  Commit: b9d2a3c

- add robots configuration to enable sitemap

  Commit: 4d33078

### Patch Changes

- update Codecov configuration to disable require_changes option

  Commit: 9c9fc69

- refactor console logging spies for clarity

  Commit: 06421dc

- correct link reference for robots.txt configuration

  Commit: 2d13853

- Updated dependencies
- Updated dependencies
- Updated dependencies
- Updated dependencies
- Updated dependencies
- Updated dependencies
- Updated dependencies
- Updated dependencies
- Updated dependencies
- Updated dependencies
- Updated dependencies
  - @stati/core@1.8.0

## 1.4.1

### Patch Changes

- update coverage configuration to include additional patterns

  Commit: 1bf51dd

- update CI workflow to include coverage reporting

  Commit: c6b9c9f

- update README to fix Docs badge link and remove Bundle Size badge

  Commit: 924821e

- add coverage configuration for testing

  Commit: 623178c

- update README with badges for build, coverage, npm version, and more

  Commit: 3d96d09

- enhance documentation for Stati CLI, Core, and Create Stati

  Commit: adc2c63

- fix indentation in CI workflow for Codecov action

  Commit: 283ad35

- Updated dependencies
- Updated dependencies
- Updated dependencies
- Updated dependencies
- Updated dependencies
- Updated dependencies
- Updated dependencies
- Updated dependencies
  - @stati/core@1.7.1

## 1.4.0

### Minor Changes

- enhance scroll position handling and styling for active links

  Commit: 787715d

### Patch Changes

- refactor SEO documentation

  Commit: 20b8920

- clarify age-based invalidation logic and arithmetic

  Commit: 31c83ea

- remove unused sanitizeStructuredData function and documentation

  Commit: ba8819f

- remove unused directories field from package.json

  Commit: fc486f5

- update introduction and features for clarity and conciseness

  Commit: d667848

- add comprehensive tests for core utilities and error handling

  Commit: 6bb64e9

- add author information to package.json

  Commit: 3ead32d

- enhance heading styles with drop shadow and tighter spacing

  Commit: c3fc1f4

- improve active link highlighting with section-specific classes

  Commit: 280a641

- Releasing 2 package(s)

  Releases:

  Commit: 5eef806

- update partials section to reflect correct paths

  Commit: 6131168

- add hero image

  Commit: 67f944f

- add comprehensive SEO API reference and configuration guide

  Commit: 7f91a5c

- remove unnecessary animation classes from sections

  Commit: 5f7eb29

- update recipe collection for clarity and structure

  Commit: 6198390

- enhance SEO section with detailed features and configuration

  Commit: 5fc33d2

- update license information to include author details

  Commit: a557204

- Updated dependencies
- Updated dependencies
- Updated dependencies
- Updated dependencies
- Updated dependencies
- Updated dependencies
- Updated dependencies
- Updated dependencies
- Updated dependencies
- Updated dependencies
- Updated dependencies
- Updated dependencies
- Updated dependencies
- Updated dependencies
- Updated dependencies
- Updated dependencies
- Updated dependencies
- Updated dependencies
- Updated dependencies
- Updated dependencies
- Updated dependencies
- Updated dependencies
- Updated dependencies
- Updated dependencies
- Updated dependencies
- Updated dependencies
- Updated dependencies
- Updated dependencies
- Updated dependencies
- Updated dependencies
- Updated dependencies
- Updated dependencies
- Updated dependencies
- Updated dependencies
- Updated dependencies
- Updated dependencies
- Updated dependencies
  - @stati/core@1.7.0

## 1.3.5

### Patch Changes

- clarify age-based invalidation logic and arithmetic

  Commit: 31c83ea

- Updated dependencies
- Updated dependencies
- Updated dependencies
- Updated dependencies
  - @stati/core@1.6.4

## 1.3.4

### Patch Changes

- update devDependencies for @stati/cli and @stati/core

  Commit: 3e876dd

- Updated dependencies
  - @stati/core@1.6.3

## 1.3.3

### Patch Changes

- update commands for Stati CLI and add preview instructions

  Commit: a60531a

- update project creation instructions and testing details

  Commit: a8459e5

- update @stati/cli and @stati/core versions

  Commit: 470c81d

- update @stati/cli and @stati/core versions

  Commit: 19103db

- clarify additional template examples and update commands

  Commit: 19f0118

- add note for pathspec warnings during versioning

  Commit: 0ce6bc1

- Updated dependencies
- Updated dependencies
- Updated dependencies
- Updated dependencies
- Updated dependencies
- Updated dependencies
- Updated dependencies
  - @stati/core@1.6.2

## 1.3.2

### Patch Changes

- add generator version information to templates

  Commit: 27a9334

- update @stati/cli and @stati/core to latest versions

  Commit: 45f097c

- remove default version fallback in footer display

  Commit: 022f01d

- Updated dependencies
- Updated dependencies
- Updated dependencies
- Updated dependencies
- Updated dependencies
  - @stati/core@1.6.1

## 1.3.1

### Patch Changes

- Implement code changes to enhance functionality and improve performance

  Commit: d8e8af1

- update @stati/cli and @stati/core versions

  Commit: e2a9edb

- Updated dependencies
- Updated dependencies
- Updated dependencies
  - @stati/core@1.6.0

## 1.3.0

### Minor Changes

- update documentation scripts for improved functionality

  Commit: 4fb8130

- replace logo SVG with image for improved branding

  Commit: 6c86005

- add link to recipes in the sidebar navigation

  Commit: 27d65ad

- enhance scaffolder documentation and add new options

  Commit: 3f4855b

- replace Nord theme with custom Stati theme for syntax highlighting

  Commit: 6474322

- add error overlay utility for development mode

  Commit: a55f32b

- add stati engine and version information

  Commit: 2a73368

- enhance button styles and add hover effects for better UX

  Commit: 40eaa78

- enhance layout and styling for better UX

  Commit: 4b89abf

- enhance feature icons and descriptions for clarity

  Commit: 862c513

- add CSS validation settings and Tailwind IntelliSense config

  Commit: 382faa8

- enhance documentation site layout and styling

  Commit: 524769c

- implement theme management and toggle functionality

  Commit: 7650528

### Patch Changes

- update build and clean scripts for docs-site

  Commit: 34665fe

- add new API documentation for Hooks and Error Handling; update sidebar links

  Commit: ecd36e3

- update invalidate command examples for clarity and accuracy

  Commit: e6c8c5f

- update scaffolder documentation for clarity and completeness

  Commit: f38d807

- update features subtitle for clarity and impact

  Commit: 60f08e4

- enhance feature item styling with dynamic colors

  Commit: e5cf34c

- sidebar and header components for improved usability and aesthetics

  Commit: 8a02946

- remove border from logo images for cleaner look

  Commit: 60715b7

- update template context and configuration details for clarity

  Commit: b2a6267

- remove toc.js and integrate TOC functionality in toc.eta

  Commit: 9fec840

- add detailed usage and options for stati preview command

  Commit: 4306e1b

- streamline API documentation and improve examples

  Commit: be7c90e

- untrack generated css

  Commit: b97a6af

- documentation and remove Plugin API section

  Commit: 4fd21fd

- replace logo image with SVG icon for consistency

  Commit: 3209b85

- remove dark mode toggle and theme management script

  Commit: 0c50735

- update and restructure AI coding agent instructions

  Commit: 1aa3be5

- update background decoration comments for clarity

  Commit: 013a3e9

- restructure site metadata and recipes documentation for clarity

  Commit: 37d8213

- update sidebar and documentation for clarity and completeness

  Commit: 854bd3b

- remove outdated documentation files: error handling, feature documentation

  Commit: f26cb4e

- Remove outdated documentation example and update examples index with improved descriptions and structure

  Commit: fa75826

- adjust layout for improved responsiveness and clarity

  Commit: d54b83b

- update @stati/cli and @stati/core dependencies to latest versions

  Commit: 524e911

- update development server instructions and CLI command details

  Commit: b90bc60

- improve button class structure for better readability

  Commit: dd26c4d

- remove outdated plugin examples and notes from documentation

  Commit: 40c177b

- Updated dependencies
- Updated dependencies
- Updated dependencies
- Updated dependencies
- Updated dependencies
- Updated dependencies
- Updated dependencies
- Updated dependencies
- Updated dependencies
- Updated dependencies
- Updated dependencies
- Updated dependencies
- Updated dependencies
- Updated dependencies
- Updated dependencies
- Updated dependencies
- Updated dependencies
- Updated dependencies
- Updated dependencies
- Updated dependencies
- Updated dependencies
- Updated dependencies
- Updated dependencies
- Updated dependencies
- Updated dependencies
- Updated dependencies
- Updated dependencies
- Updated dependencies
- Updated dependencies
- Updated dependencies
- Updated dependencies
- Updated dependencies
- Updated dependencies
- Updated dependencies
- Updated dependencies
- Updated dependencies
- Updated dependencies
- Updated dependencies
- Updated dependencies
- Updated dependencies
- Updated dependencies
- Updated dependencies
- Updated dependencies
- Updated dependencies
- Updated dependencies
- Updated dependencies
- Updated dependencies
- Updated dependencies
- Updated dependencies
  - @stati/core@1.5.0

## 1.2.1

### Patch Changes

- add newline at end of LICENSE file for consistency

  Commit: 73685cf

- update development commands for clarity and consistency

  Commit: 2f922c0

- enhance CLI tests with additional mocks and assertions

  Commit: 9cd85eb

- remove unnecessary console spacing in build logs

  Commit: 918e9e6

- improve commit parsing for clarity

  Commit: bba9ed6

- improve console logging consistency
  - Replace direct console.log() with structured logger in CLI

  Commit: f89d759

- centralize logger creation and enhance logging methods

  Commit: b1f19cc

- remove outdated refactoring log file

  Commit: 16dabf9

- update license from ISC to MIT and add LICENSE file

  Commit: ddbbed5

- update test:ci script to include build step

  Commit: 2c33fda

- Updated dependencies
- Updated dependencies
- Updated dependencies
- Updated dependencies
- Updated dependencies
- Updated dependencies
- Updated dependencies
- Updated dependencies
- Updated dependencies
- Updated dependencies
- Updated dependencies
- Updated dependencies
- Updated dependencies
- Updated dependencies
- Updated dependencies
- Updated dependencies
- Updated dependencies
- Updated dependencies
- Updated dependencies
- Updated dependencies
- Updated dependencies
- Updated dependencies
- Updated dependencies
- Updated dependencies
- Updated dependencies
- Updated dependencies
- Updated dependencies
- Updated dependencies
- Updated dependencies
- Updated dependencies
- Updated dependencies
- Updated dependencies
- Updated dependencies
  - @stati/core@1.3.2

## 1.2.0

### Minor Changes

- add additional test scripts for blank example project

  Commit: 5e938fc

- implement automated changeset generation script

  Commit: ed82f65

- implement Incremental Static Generation (ISG) caching mechanism

  Commit: d412ce2

- implement rendering tree for build process visualization

  Commit: 0366479

- ce73559: Implemented milestone 5 with other improvements

### Patch Changes

- remove unused changeset generation script

  Commit: 12c8c8b

- remove blog template example as there are other plans in the future

  Commit: 56c0749

- update quick start guide and enhance project creation section

  Commit: 26c4364

- replace chalk with custom ANSI colors for CLI output

  Commit: dae7d28

- remove spinner utilities and update dependencies

  Commit: daaa85d

- update README and CONTRIBUTING for consistency and clarity

  Commit: 7e11b82

- format log messages for better readability

  Commit: 3130f88

- add .stati to ignore list and remove cache manifest

  Commit: d8aa7bf

- Implemented milestone 5 with other improvements

  Commit: ce73559

- update CLI commands and ISG features

  Commit: c82964b

- update ISG ttlSeconds to 6 hours for better caching

  Commit: b591c81

- remove cli-table3 dependency and update logging format

  Commit: d32c709

- update cache invalidation documentation to include patterns and age

  Commit: e27f6a2

- Updated dependencies
- Updated dependencies
- Updated dependencies
- Updated dependencies
- Updated dependencies
- Updated dependencies
- Updated dependencies
- Updated dependencies
- Updated dependencies
- Updated dependencies
- Updated dependencies
- Updated dependencies
- Updated dependencies
- Updated dependencies
- Updated dependencies
- Updated dependencies
- Updated dependencies
- Updated dependencies
- Updated dependencies
- Updated dependencies
- Updated dependencies
- Updated dependencies
- Updated dependencies
- Updated dependencies
- Updated dependencies
- Updated dependencies
- Updated dependencies [ce73559]
  - @stati/core@1.2.0

## 1.1.0

### Minor Changes

- implement automated changeset generation from commits

  Commit: 66c0c80

- implement development server with live reload functionality

  Commit: e361676

- enhance logging and add new dependencies for better output

  Commit: 78ee0dd

- implement development server with live reload functionality

  Commit: e361676

- add version option to build process and update logging

  Commit: 483aed1

- implement automated changeset generation from commits

  Commit: 66c0c80

- add version option to build process and update logging

  Commit: 483aed1

- add logging and color utilities for improved CLI output

  Commit: 89c1bab

- enhance logging and add new dependencies for better output

  Commit: 78ee0dd

- add logging and color utilities for improved CLI output

  Commit: 89c1bab

### Patch Changes

- rename build job to test in CI workflow

  Commit: b4c0ec7

- update build:ci script to install latest @stati/cli

  Commit: e5f43d5

- update build:ci script to specify package for npm exec

  Commit: c03d034

- fix build command in CI workflow

  Commit: 5bb2f90

- update CI scripts for linting and type checking in examples

  Commit: a37fdb0

- add comprehensive README for Stati CLI, Core, and Create-Stati

  Commit: a63fc18

- use npx for script commands in package.json

  Commit: 4981171

- remove gold-ants-hug changeset file

  Commit: bf685d3

- update build:ci script to use npm exec for execution

  Commit: 8fc3625

- remove gold-ants-hug changeset file

  Commit: bf685d3

- add comprehensive README for Stati CLI, Core, and Create-Stati

  Commit: a63fc18

- update CI build command to include examples/blog

  Commit: 2e8c039

- update CONTRIBUTING and README for clarity and completeness

  Commit: e781bbe

- update build:ci command to ensure proper execution in examples

  Commit: f03ed50

- update build:ci script to install dependencies without global flag

  Commit: fc92a95

- update build:ci command to ensure proper execution in examples

  Commit: f03ed50

- update build:ci script to specify package for npm exec

  Commit: c03d034

- update build:ci script to install dependencies without global flag

  Commit: fc92a95

- streamline CI workflow by consolidating test commands

  Commit: de1a30b

- rename build job to test in CI workflow

  Commit: b4c0ec7

- update build:ci script to use npm exec for execution

  Commit: 8fc3625

- use npx for script commands in package.json

  Commit: 4981171

- streamline CI workflow by consolidating test commands

  Commit: de1a30b

- update build:ci script to install @stati/cli globally

  Commit: ea82827

- update CI scripts for linting and type checking in examples

  Commit: a37fdb0

- update CONTRIBUTING and README for clarity and completeness

  Commit: e781bbe

- update build:ci script to install @stati/cli globally

  Commit: ea82827

- update build:ci script to install latest @stati/cli

  Commit: e5f43d5

- update CI build command to include examples/blog

  Commit: 2e8c039

- remove duplicate build step in CI workflow

  Commit: 764c978

- fix build command in CI workflow

  Commit: 5bb2f90

- remove duplicate build step in CI workflow

  Commit: 764c978

- Updated dependencies
- Updated dependencies
- Updated dependencies
- Updated dependencies
- Updated dependencies
- Updated dependencies
- Updated dependencies
- Updated dependencies
- Updated dependencies
- Updated dependencies
- Updated dependencies
- Updated dependencies
- Updated dependencies
- Updated dependencies
- Updated dependencies
- Updated dependencies
- Updated dependencies
- Updated dependencies
- Updated dependencies
- Updated dependencies
- Updated dependencies
- Updated dependencies
- Updated dependencies
- Updated dependencies
- Updated dependencies
- Updated dependencies
- Updated dependencies
- Updated dependencies
- Updated dependencies
- Updated dependencies
- Updated dependencies
- Updated dependencies
- Updated dependencies
- Updated dependencies
- Updated dependencies
- Updated dependencies
- Updated dependencies
- Updated dependencies
- Updated dependencies
- Updated dependencies
- Updated dependencies
- Updated dependencies
- Updated dependencies
- Updated dependencies
- Updated dependencies
- Updated dependencies
- Updated dependencies
- Updated dependencies
- Updated dependencies
- Updated dependencies
  - @stati/core@1.1.0

## 1.0.0

### Major Changes

- ed11dc0: Initial release of @stati/cli - the command line interface for Stati static site generator

  This is the first public release of @stati/cli, featuring:
  - **CLI tool**: Easy-to-use command line interface for building sites
  - **Build commands**: Support for build, dev, and preview commands
  - **Integration**: Works seamlessly with @stati/core engine
