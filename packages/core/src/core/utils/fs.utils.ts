import fse from 'fs-extra';
import { readFileSync, statSync, readdirSync, realpathSync } from 'node:fs';
import type { WriteFileOptions, Stats } from 'node:fs';
import { join, relative } from 'node:path';
const {
  readFile: fseReadFile,
  writeFile: fseWriteFile,
  pathExists: fsePathExists,
  ensureDir: fseEnsureDir,
  remove: fseRemove,
  stat: fseStat,
  lstat: fseLstat,
  realpath: fseRealpath,
  readdir: fseReaddir,
  copyFile: fseCopyFile,
  rename: fseRename,
} = fse;

/**
 * Type for Node.js errno exceptions
 */
interface NodeError extends Error {
  code?: string;
}

/**
 * Wraps fs-extra operations with consistent error handling.
 */
async function wrapFsOperation<T>(operation: string, fsCall: Promise<T>, path: string): Promise<T> {
  try {
    return await fsCall;
  } catch (error) {
    const nodeError = error as NodeError;
    throw new Error(`Failed to ${operation} ${path}: ${nodeError.message}`, { cause: error });
  }
}

/**
 * Wraps fs-extra operations that should return null on ENOENT.
 */
async function wrapFsOperationNullable<T>(
  operation: string,
  fsCall: Promise<T>,
  path: string,
): Promise<T | null> {
  try {
    return await fsCall;
  } catch (error) {
    const nodeError = error as NodeError;
    if (nodeError.code === 'ENOENT') {
      return null; // File doesn't exist
    }
    throw new Error(`Failed to ${operation} ${path}: ${nodeError.message}`, { cause: error });
  }
}

/**
 * Safely reads a file with consistent error handling.
 */
export async function readFile(
  filePath: string,
  encoding: 'utf-8' | 'utf8' = 'utf-8',
): Promise<string | null> {
  return wrapFsOperationNullable('read file', fseReadFile(filePath, encoding), filePath);
}

/**
 * Safely writes content to a file with consistent error handling.
 */
export async function writeFile(
  filePath: string,
  content: string,
  options?: WriteFileOptions,
): Promise<void> {
  return wrapFsOperation('write file', fseWriteFile(filePath, content, options), filePath);
}

/**
 * Checks if a path exists with consistent error handling.
 */
export async function pathExists(filePath: string): Promise<boolean> {
  return wrapFsOperation('check path', fsePathExists(filePath), filePath);
}

/**
 * Ensures a directory exists with consistent error handling.
 */
export async function ensureDir(dirPath: string): Promise<void> {
  return wrapFsOperation('create directory', fseEnsureDir(dirPath), dirPath);
}

/**
 * Removes a file or directory with consistent error handling.
 */
export async function remove(path: string): Promise<void> {
  return wrapFsOperation('remove', fseRemove(path), path);
}

/**
 * Gets file stats with consistent error handling.
 */
export async function stat(filePath: string): Promise<fse.Stats> {
  return wrapFsOperation('get stats for', fseStat(filePath), filePath);
}

/**
 * Gets file stats without following a symbolic link at the path, with consistent error handling.
 */
export async function lstat(filePath: string): Promise<fse.Stats> {
  return wrapFsOperation('get stats for', fseLstat(filePath), filePath);
}

/**
 * Resolves a path to its real location, following symbolic links, with consistent error handling.
 */
export async function realpath(filePath: string): Promise<string> {
  return wrapFsOperation('resolve', fseRealpath(filePath), filePath);
}

/** Resolves a real path synchronously; missing paths return null. */
export function realpathSyncOrNull(filePath: string): string | null {
  try {
    return realpathSync.native(filePath);
  } catch (error) {
    const nodeError = error as NodeError;
    if (nodeError.code === 'ENOENT' || nodeError.code === 'ENOTDIR') {
      return null;
    }
    throw new Error(`Failed to resolve ${filePath}: ${nodeError.message}`, { cause: error });
  }
}

/**
 * Reads directory contents with consistent error handling.
 */
export async function readdir<T extends boolean = false>(
  dirPath: string,
  options?: { withFileTypes?: T },
): Promise<T extends true ? fse.Dirent[] : string[]> {
  try {
    if (options?.withFileTypes) {
      return (await fseReaddir(dirPath, { withFileTypes: true })) as T extends true
        ? fse.Dirent[]
        : string[];
    }
    return (await fseReaddir(dirPath)) as T extends true ? fse.Dirent[] : string[];
  } catch (error) {
    const nodeError = error as NodeError;
    throw new Error(`Failed to read directory ${dirPath}: ${nodeError.message}`, {
      cause: error,
    });
  }
}

/**
 * Copies a file with consistent error handling.
 */
export async function copyFile(src: string, dest: string): Promise<void> {
  return wrapFsOperation('copy', fseCopyFile(src, dest), `${src} to ${dest}`);
}

/**
 * Gives the files and folders of a path the letter case the path names them with. A file system
 * that ignores letter case keeps the names a file was created with, so a page renamed from
 * `About.md` to `about.md` would still be written to `About.html`. Each rename goes through a
 * temporary name, which also renames on file systems that see no change in a case-only one.
 *
 * @param root - Folder the path is in; it is not renamed
 * @param relativePath - Path below `root`, with forward slashes
 */
export async function matchLetterCase(root: string, relativePath: string): Promise<void> {
  let folder = root;
  for (const name of relativePath.split('/').filter(Boolean)) {
    const entries = await readdir(folder);
    const path = join(folder, name);
    if (!entries.includes(name)) {
      const current = entries.find((entry) => entry.toLowerCase() === name.toLowerCase());
      if (current === undefined) {
        return;
      }
      const from = join(folder, current);
      const temporary = `${path}.stati-rename`;
      await wrapFsOperation('rename', fseRename(from, temporary), from);
      try {
        await wrapFsOperation('rename', fseRename(temporary, path), path);
      } catch (error) {
        await fseRename(temporary, from);
        throw error;
      }
    }
    folder = path;
  }
}

/**
 * Reads a file as raw bytes. Returns null if the file does not exist.
 */
export async function readFileBuffer(filePath: string): Promise<Buffer | null> {
  return wrapFsOperationNullable('read file', fseReadFile(filePath), filePath);
}

/**
 * Reads a file as raw bytes synchronously. Returns null if the file does not exist.
 * For code that must stay synchronous, such as template helpers.
 */
export function readFileBufferSync(filePath: string): Buffer | null {
  try {
    return readFileSync(filePath);
  } catch (error) {
    const nodeError = error as NodeError;
    if (nodeError.code === 'ENOENT' || nodeError.code === 'ENOTDIR') {
      return null;
    }
    throw new Error(`Failed to read file ${filePath}: ${nodeError.message}`, { cause: error });
  }
}

/**
 * Gets file stats synchronously. Returns null if the path does not exist.
 */
export function statSyncOrNull(filePath: string): Stats | null {
  try {
    return statSync(filePath);
  } catch (error) {
    const nodeError = error as NodeError;
    if (nodeError.code === 'ENOENT' || nodeError.code === 'ENOTDIR') {
      return null;
    }
    throw new Error(`Failed to get stats for ${filePath}: ${nodeError.message}`, { cause: error });
  }
}

/**
 * Lists every file under a directory, recursively.
 *
 * @param dirPath - Directory to list
 * @returns Paths relative to `dirPath` with forward slashes; empty if the directory does not exist
 */
export function listFilesRecursiveSync(dirPath: string): string[] {
  let entries: fse.Dirent[];
  try {
    entries = readdirSync(dirPath, { withFileTypes: true, recursive: true });
  } catch (error) {
    const nodeError = error as NodeError;
    if (nodeError.code === 'ENOENT' || nodeError.code === 'ENOTDIR') {
      return [];
    }
    throw new Error(`Failed to read directory ${dirPath}: ${nodeError.message}`, { cause: error });
  }
  return entries
    .filter((entry) => entry.isFile())
    .map((entry) => relative(dirPath, join(entry.parentPath, entry.name)).replace(/\\/g, '/'));
}
