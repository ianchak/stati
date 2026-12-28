import { existsSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import type { StatiConfig } from '../types/index.js';
import { validateISGConfig, ISGConfigurationError } from '../core/isg/validation.js';
import { validateImagesConfig } from '../images/config.js';
import { validateSEOConfig } from '../seo/defaults.js';
import { validateSitemapConfig } from '../seo/news-sitemap.js';
import { validateCSSConfig } from '../css/config.js';
import { validateSearchConfig } from '../search/config.js';
import { validateReadingTimeConfig } from '../core/reading-time.js';
import { validateConfigBlocks } from './blocks.js';
import { validateDirectoryLayout } from './directories.js';
import { ConfigValidationError } from './errors.js';
import { getEnv } from '../env.js';
import {
  compileStatiConfig,
  cleanupCompiledConfig,
  findSimilarNames,
} from '../core/utils/index.js';
import {
  DEFAULT_SRC_DIR,
  DEFAULT_OUT_DIR,
  DEFAULT_STATIC_DIR,
  DEFAULT_SITE_TITLE,
  DEFAULT_DEV_BASE_URL,
  DEFAULT_TTL_SECONDS,
  DEFAULT_MAX_AGE_CAP_DAYS,
  CONFIG_FILE_PATTERNS,
} from '../constants.js';

/**
 * Cached config entry with modification time for staleness detection, and the
 * environment it was evaluated in, since a config can branch on getEnv()
 */
interface CachedConfig {
  config: StatiConfig;
  configPath: string;
  mtime: number;
  env: ReturnType<typeof getEnv>;
}

/**
 * Config cache to prevent repeated dynamic imports during dev server rebuilds.
 * Key is the resolved config file path.
 */
const configCache = new Map<string, CachedConfig>();

/**
 * Clear the config cache. Useful when config file changes are detected.
 */
export function clearConfigCache(): void {
  configCache.clear();
}

/**
 * Default configuration values for Stati.
 * Used as fallback when no configuration file is found.
 */
const DEFAULT_CONFIG: StatiConfig = {
  srcDir: DEFAULT_SRC_DIR,
  outDir: DEFAULT_OUT_DIR,
  staticDir: DEFAULT_STATIC_DIR,
  site: {
    title: DEFAULT_SITE_TITLE,
    baseUrl: DEFAULT_DEV_BASE_URL,
  },
  isg: {
    enabled: true,
    ttlSeconds: DEFAULT_TTL_SECONDS,
    maxAgeCapDays: DEFAULT_MAX_AGE_CAP_DAYS,
  },
};

/**
 * Every top-level `StatiConfig` option. Typed as a Record so a new option fails to compile
 * until it is added.
 */
const CONFIG_KEYS: Record<keyof StatiConfig, true> = {
  srcDir: true,
  outDir: true,
  staticDir: true,
  site: true,
  markdown: true,
  helpers: true,
  isg: true,
  collections: true,
  readingTime: true,
  seo: true,
  sitemap: true,
  robots: true,
  rss: true,
  search: true,
  typescript: true,
  css: true,
  images: true,
  dev: true,
  preview: true,
  hooks: true,
};

function describeConfigValue(value: unknown): string {
  if (value === null || value === undefined) return String(value);
  if (Array.isArray(value)) return 'an array';
  if (typeof value === 'object') return 'an object';
  return typeof value === 'string' ? `string '${value}'` : `${typeof value} ${String(value)}`;
}

/**
 * Checks the top-level options: each must be one Stati knows, and `helpers` must map names to
 * functions.
 *
 * @param userConfig - The configuration as the config file exports it
 * @throws {ConfigValidationError} For an unknown option, naming similar ones, or `helpers` that
 *   are not an object of functions
 */
export function validateConfigOptions(userConfig: Record<string, unknown>): void {
  const known = Object.keys(CONFIG_KEYS);
  for (const key of Object.keys(userConfig)) {
    if (!Object.hasOwn(CONFIG_KEYS, key)) {
      const similar = findSimilarNames(key, known);
      throw new ConfigValidationError(
        similar.length > 0
          ? `Unknown option ${key}. Did you mean ${similar.join(' or ')}?`
          : `Unknown option ${key}. Allowed options: ${known.join(', ')}.`,
      );
    }
  }

  const helpers = userConfig.helpers;
  if (helpers === undefined) {
    return;
  }
  if (typeof helpers !== 'object' || helpers === null || Array.isArray(helpers)) {
    throw new ConfigValidationError(
      `helpers must be an object of functions, such as helpers: { formatDate: (date) => ... } (got ${describeConfigValue(helpers)}).`,
    );
  }
  for (const [name, helper] of Object.entries(helpers)) {
    if (typeof helper !== 'function') {
      throw new ConfigValidationError(
        `helpers.${name} must be a function that templates call as stati.helpers.${name}() (got ${describeConfigValue(helper)}).`,
      );
    }
  }
}

/**
 * Builds config file paths for a given directory.
 * @param cwd - Directory to search for config files
 * @returns Array of absolute paths to potential config files
 */
export function getConfigFilePaths(cwd: string): string[] {
  return CONFIG_FILE_PATTERNS.map((pattern) => join(cwd, pattern));
}

/**
 * Loads and validates Stati configuration from the project directory.
 * Searches for configuration files in order: stati.config.ts, stati.config.js, stati.config.mjs
 * The config is evaluated again when the file changes or when the environment (`getEnv()`)
 * differs from the one it was last evaluated in, since a config can branch on it.
 *
 * @param cwd - Current working directory to search for config files
 * @returns Promise resolving to the merged configuration object
 *
 * @example
 * ```typescript
 * import { loadConfig } from 'stati';
 *
 * // Load config from current directory
 * const config = await loadConfig();
 *
 * // Load config from specific directory
 * const config = await loadConfig('/path/to/project');
 * ```
 *
 * @throws {Error} When configuration file exists but contains invalid JavaScript/TypeScript
 */
export async function loadConfig(cwd: string = process.cwd()): Promise<StatiConfig> {
  const configPaths = getConfigFilePaths(cwd);

  let configPath: string | null = null;
  for (const path of configPaths) {
    if (existsSync(path)) {
      configPath = path;
      break;
    }
  }

  if (!configPath) {
    return DEFAULT_CONFIG;
  }

  const resolvedConfigPath = resolve(configPath);
  const env = getEnv();

  // Check if we have a cached config and if it's still valid
  const cached = configCache.get(resolvedConfigPath);
  if (cached) {
    try {
      const currentMtime = statSync(resolvedConfigPath).mtimeMs;
      if (currentMtime === cached.mtime && env === cached.env) {
        // Config file hasn't changed, return cached version
        return cached.config;
      }
      // Config or environment changed, clear this cache entry
      configCache.delete(resolvedConfigPath);
    } catch {
      // If we can't stat the file, clear cache and reload
      configCache.delete(resolvedConfigPath);
    }
  }

  try {
    let configModule;
    let compiledPath: string | undefined;
    // Get current mtime for cache-busting
    const currentMtime = statSync(resolvedConfigPath).mtimeMs;
    // Node.js evaluates a module once per URL, so the environment is part of it too
    const cacheBust = `t=${currentMtime}&env=${env}`;

    // If it's a .ts file, compile it first
    if (configPath.endsWith('.ts')) {
      try {
        compiledPath = await compileStatiConfig(resolvedConfigPath);
        // Add cache-busting query parameter to force Node.js to re-evaluate the module
        const configUrl = `${pathToFileURL(compiledPath).href}?${cacheBust}`;
        configModule = await import(configUrl);
      } finally {
        // Clean up compiled file
        if (compiledPath) {
          await cleanupCompiledConfig(compiledPath);
        }
      }
    } else {
      // Existing logic for .js/.mjs
      // Add cache-busting query parameter to force Node.js to re-evaluate the module
      const configUrl = `${pathToFileURL(resolvedConfigPath).href}?${cacheBust}`;
      configModule = await import(configUrl);
    }

    const userConfig = configModule.default || configModule;

    // A function would merge as an empty config, silently building with the defaults
    if (typeof userConfig === 'function') {
      throw new ConfigValidationError(
        `Invalid configuration in ${configPath}:\nThe config exports a function. Export the config object itself, such as export default defineConfig({ ... }); use a top-level await for values that need one.`,
      );
    }

    const mergedConfig: StatiConfig = {
      ...DEFAULT_CONFIG,
      ...userConfig,
      site: { ...DEFAULT_CONFIG.site, ...userConfig.site },
      isg: { ...DEFAULT_CONFIG.isg, ...userConfig.isg },
    };

    // `baseUrl: process.env.SITE_URL` with the variable unset counts as no base URL
    if (mergedConfig.site.baseUrl === undefined || mergedConfig.site.baseUrl === null) {
      mergedConfig.site = { ...mergedConfig.site, baseUrl: DEFAULT_DEV_BASE_URL };
    }

    // Validate ISG configuration
    try {
      if (mergedConfig.isg) {
        validateISGConfig(mergedConfig.isg);
      }
    } catch (error) {
      if (error instanceof ISGConfigurationError) {
        throw new Error(
          `Invalid ISG configuration in ${configPath}:\n` +
            `${error.code}: ${error.message}\n` +
            `Field: ${error.field}, Value: ${JSON.stringify(error.value)}\n\n` +
            `Please check your stati.config.ts file and correct the ISG configuration.`,
          { cause: error },
        );
      }
      throw error; // Re-throw non-ISG errors
    }

    // Validate image configuration
    try {
      validateImagesConfig(mergedConfig.images);
    } catch (error) {
      if (error instanceof ConfigValidationError) {
        throw new ConfigValidationError(
          `Invalid images configuration in ${configPath}:\n${error.message}`,
          { cause: error },
        );
      }
      throw error;
    }

    // The reading speed
    try {
      validateReadingTimeConfig(mergedConfig.readingTime);
    } catch (error) {
      if (error instanceof ConfigValidationError) {
        throw new ConfigValidationError(
          `Invalid readingTime configuration in ${configPath}:\n${error.message}`,
          { cause: error },
        );
      }
      throw error;
    }

    // Validate the SEO defaults
    try {
      validateSEOConfig(mergedConfig.seo);
    } catch (error) {
      if (error instanceof ConfigValidationError) {
        throw new ConfigValidationError(
          `Invalid seo configuration in ${configPath}:\n${error.message}`,
          { cause: error },
        );
      }
      throw error;
    }

    // The front matter fields in the search index; validateSearchConfig throws only
    // ConfigValidationError
    try {
      validateSearchConfig(mergedConfig.search);
    } catch (error) {
      throw new ConfigValidationError(
        `Invalid search configuration in ${configPath}:\n${(error as Error).message}`,
        { cause: error },
      );
    }

    // The Google News sitemap; validateSitemapConfig throws only ConfigValidationError
    try {
      validateSitemapConfig(mergedConfig.sitemap);
    } catch (error) {
      throw new ConfigValidationError(
        `Invalid sitemap configuration in ${configPath}:\n${(error as Error).message}`,
        { cause: error },
      );
    }

    // The stylesheet settings
    try {
      validateCSSConfig(mergedConfig.css);
    } catch (error) {
      if (error instanceof ConfigValidationError) {
        throw new ConfigValidationError(
          `Invalid css configuration in ${configPath}:\n${error.message}`,
          { cause: error },
        );
      }
      throw error;
    }

    // The options and types of the folder settings and nested blocks
    try {
      validateConfigBlocks(userConfig);
    } catch (error) {
      throw new ConfigValidationError(
        `Invalid configuration in ${configPath}:\n${(error as Error).message}`,
        { cause: error },
      );
    }

    // The output folder must not be, hold or sit inside the site's own folders
    try {
      validateDirectoryLayout(mergedConfig);
    } catch (error) {
      if (error instanceof ConfigValidationError) {
        throw new ConfigValidationError(
          `Invalid configuration in ${configPath}:\n${error.message}`,
          { cause: error },
        );
      }
      throw error;
    }

    // Unknown options and helpers
    try {
      validateConfigOptions(userConfig);
    } catch (error) {
      if (error instanceof ConfigValidationError) {
        throw new ConfigValidationError(
          `Invalid configuration in ${configPath}:\n${error.message}`,
          {
            cause: error,
          },
        );
      }
      throw error;
    }

    // Cache the loaded config with its modification time
    try {
      const mtime = statSync(resolvedConfigPath).mtimeMs;
      configCache.set(resolvedConfigPath, {
        config: mergedConfig,
        configPath: resolvedConfigPath,
        mtime,
        env,
      });
    } catch {
      // If we can't stat, still return the config but don't cache
    }

    return mergedConfig;
  } catch (error) {
    if (
      error instanceof ConfigValidationError ||
      (error instanceof Error && error.message.includes('Invalid ISG configuration'))
    ) {
      // Validation errors bubble up with context: the build cannot proceed with an invalid config
      throw error;
    }

    console.error(`Error loading config from ${configPath}:`, error);
    console.error('Falling back to default configuration.');
    return DEFAULT_CONFIG;
  }
}
