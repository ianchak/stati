/**
 * Core utilities index
 * @module core/utils
 */

// File system utilities
export {
  readFile,
  writeFile,
  pathExists,
  ensureDir,
  remove,
  copyFile,
  matchLetterCase,
  readdir,
  stat,
  lstat,
  realpath,
  realpathSyncOrNull,
  readFileBuffer,
  readFileBufferSync,
  statSyncOrNull,
  listFilesRecursiveSync,
} from './fs.utils.js';

// Path resolution utilities
export {
  resolveSrcDir,
  resolveOutDir,
  resolveStaticDir,
  resolveCacheDir,
  resolveDevPaths,
  normalizeTemplatePath,
  resolveSrcPath,
  resolveOutPath,
  resolveStaticPath,
  normalizePathForComparison,
  isPathWithinDirectory,
  getPageOutputFile,
  isPageUrlInsideOutput,
} from './paths.utils.js';

// Page list utilities (collection index pages, virtual pages, the not-found page, drafts)
export {
  isCollectionIndexPage,
  isVirtualPage,
  isNotFoundPage,
  isNotFoundUrl,
  isDraftPage,
  getFirstPaginationPage,
  getCollectionPathForPage,
} from './template-discovery.utils.js';

// Template utilities
export { propValue } from './template.utils.js';

// Base path utilities (sites served from a subfolder)
export {
  getBasePath,
  addBasePath,
  withBasePath,
  stripBasePath,
  decodeBasePath,
} from './base-path.utils.js';

// Slugify utilities
export { slugify } from './slugify.utils.js';

// Tailwind inventory utilities
export {
  trackTailwindClass,
  enableInventoryTracking,
  disableInventoryTracking,
  clearInventory,
  getInventory,
  getInventorySize,
  isTrackingEnabled,
  writeTailwindClassInventory,
  isTailwindUsed,
  resetTailwindDetection,
  loadPreviousInventory,
} from './tailwind-inventory.utils.js';

// Front matter parsing
export { parseFrontMatter, FrontMatterError } from './front-matter.utils.js';
export type { ParsedFrontMatter } from './front-matter.utils.js';

// Template context validation utilities
export {
  createValidatingContextProxy,
  isPassthroughProperty,
  parseUnknownPropertyMessage,
  UnknownTemplatePropertyError,
} from './context-validation.utils.js';

// String similarity utilities
export { editDistance, findSimilarNames } from './similarity.utils.js';

// Template error utilities
export {
  TemplateError,
  TemplateUsageError,
  parseEtaError,
  createTemplateError,
} from './template-errors.utils.js';

// Navigation helper utilities
export { createNavigationHelpers } from './navigation-helpers.utils.js';

// Server utilities
export {
  getMimeType,
  parseRequestPath,
  resolveNotFoundPage,
  resolveRequestFile,
  resolvePrettyUrl,
  mergeServerOptions,
  assertPortAvailable,
  toPortUnavailableError,
  PortUnavailableError,
  resolveBasePathRequest,
  respondToBasePathRequest,
  listenOnPort,
  isPageRequest,
  createStaticFileServer,
  openInBrowser,
} from './server.utils.js';
export type {
  PrettyUrlResult,
  MergedServerOptions,
  MergeServerOptionsParams,
  PortUnavailableCode,
  BasePathRequest,
  StaticFileResponse,
  StaticFileServerOptions,
  StaticFileServer,
} from './server.utils.js';

// Error overlay utilities
export { createErrorOverlay, parseErrorDetails } from './error-overlay.utils.js';
export type { ErrorDetails } from './error-overlay.utils.js';

// Version utilities
export { getStatiVersion } from './version.utils.js';

// Glob pattern utilities
export { globToRegex, matchesGlob, compileUrlPatterns } from './glob-patterns.utils.js';
export type { UrlPatternOptions, UrlPatternMatcher } from './glob-patterns.utils.js';

// Bundle matching utilities
export {
  matchBundlesForPage,
  getBundlesForPage,
  getBundlePathsForPage,
  reportInvalidBundlePatterns,
  validateUniqueBundleNames,
  DuplicateBundleNameError,
} from './bundle-matching.utils.js';
export type { CompiledBundleInfo } from './bundle-matching.utils.js';

// Logger utilities
export { createFallbackLogger } from './logger.utils.js';

// TypeScript compilation utilities
export {
  compileTypeScript,
  createTypeScriptWatcher,
  compileStatiConfig,
  cleanupCompiledConfig,
  autoInjectBundles,
  formatBytes,
  detectExistingBundles,
  removeStaleBundleFiles,
} from './typescript.utils.js';
export type {
  CompileOptions,
  WatchOptions,
  TypeScriptRebuild,
  RemoveStaleBundlesOptions,
} from './typescript.utils.js';

// HTML manipulation utilities
export {
  escapeHtml,
  removeInvalidXmlChars,
  findHeadClosePosition,
  findBodyClosePosition,
  injectBeforeHeadClose,
  findHtmlTags,
  getAttribute,
} from './html.utils.js';
export type { HtmlTag, TagAttribute, FindHtmlTagsOptions } from './html.utils.js';

// URL utilities
export {
  normalizeUrlPath,
  stripTrailingSlash,
  resolveAbsoluteUrl,
  percentEncodeUrl,
  isValidUrl,
} from './url.utils.js';

// Date utilities
export {
  describeDateValue,
  getFrontMatterDate,
  getPageModifiedDate,
  getPagePublishedDate,
  isExistingDateTime,
  PUBLISHED_DATE_FIELDS,
  parseDateValue,
} from './date.utils.js';

// Environment utilities
export { isEnabledEnvFlag } from './env.utils.js';

// Dev-server live reload utilities
export {
  LIVE_RELOAD_PATH,
  createReloadBroadcaster,
  injectLiveReloadScript,
} from './live-reload.utils.js';
export type { ReloadBroadcasterOptions } from './live-reload.utils.js';

// Dev-server CSS watcher utilities
export { discoverOutputCssFiles, refreshCssOutputWatcher } from './dev-css-watcher.utils.js';
export type { RefreshCssOutputWatcherParams } from './dev-css-watcher.utils.js';
