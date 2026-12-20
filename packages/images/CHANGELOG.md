# @stati/images

## 1.1.5

### Patch Changes

- 20c0c2d: Update Satori for the fflate security fix and enable its CSS Grid layout support in Open Graph cards.

## 1.1.4

### Patch Changes

- 302c603: bump minimatch, eslint, @typescript-eslint/eslint-plugin and @typescript-eslint/parser

  Bumps [minimatch](https://github.com/isaacs/minimatch) to 11.0.19 and updates ancestor dependencies [minimatch](https://github.com/isaacs/minimatch), [eslint](https://github.com/eslint/eslint), [@typescript-eslint/eslint-plugin](https://github.com/typescript-eslint/typescript-eslint/tree/HEAD/packages/eslint-plugin) and [@typescript-eslint/parser](https://github.com/typescript-eslint/typescript-eslint/tree/HEAD/packages/parser). These dependencies need to be updated together.

## 1.1.3

### Patch Changes

- d7f27f7: bump ws from 8.22.0 to 8.23.2

  Bumps [ws](https://github.com/websockets/ws) from 8.22.0 to 8.23.2.

## 1.1.2

### Patch Changes

- b67b8a0: verify docs against source and trim duplicated content

## 1.1.1

### Patch Changes

- e27f093: update documentation

## 1.1.0

### Minor Changes

- 0f5e34e: add news starter template

## 1.0.4

### Patch Changes

- add context7.json to index Stati docs with Context7

## 1.0.3

### Patch Changes

- move remaining scanner timing checks to the perf suites

## 1.0.2

### Patch Changes

- refresh benchmark baselines and drop the unchecked p95
- cut benchmark headroom to 25ms so 2x slowdowns fail

## 1.0.1

### Patch Changes

- update @stati/cli and @stati/core to version 2.0.0 in package.json and package-lock.json

## 1.0.0

### Major Changes

- 9b7c08d: First release of `@stati/images`, the optional image package for Stati. With `images.responsive`, every Markdown image and `stati.image()` becomes a `<picture>` with AVIF and WebP versions at several widths, encoded once with sharp and reused between builds. With `images.og`, every page gets an Open Graph image, drawn from an `og.eta` template with Satori, or from the built-in card when there is none. Requires `@stati/core` 1.28 or later.
