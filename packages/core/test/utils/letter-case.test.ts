import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { mkdir, mkdtemp, readdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import fse from 'fs-extra';
import type * as FsExtra from 'fs-extra';
import { matchLetterCase } from '../../src/core/utils/fs.utils.js';

// The real rename, which a test can make fail
vi.mock('fs-extra', async (importOriginal) => {
  const actual = await importOriginal<{ default: typeof FsExtra }>();
  return { default: { ...actual.default, rename: vi.fn(actual.default.rename) } };
});

describe('matchLetterCase', () => {
  let root: string;

  const list = async () =>
    (await readdir(root, { recursive: true })).map((path) => path.replace(/\\/g, '/')).sort();

  beforeEach(async () => {
    root = await mkdtemp(join(tmpdir(), 'stati-case-'));
    await mkdir(join(root, 'Blog'));
    await writeFile(join(root, 'Blog', 'Post.html'), 'html');
    vi.mocked(fse.rename).mockClear();
  });

  afterEach(async () => {
    await rm(root, { recursive: true, force: true });
  });

  it('renames the folders and the file to the letter case of the path', async () => {
    await matchLetterCase(root, '/blog/post.html');

    expect(await list()).toEqual(['blog', 'blog/post.html']);
  });

  it('leaves names that already match', async () => {
    await matchLetterCase(root, 'Blog/Post.html');

    expect(fse.rename).not.toHaveBeenCalled();
    expect(await list()).toEqual(['Blog', 'Blog/Post.html']);
  });

  it('does nothing for a path that does not exist', async () => {
    await matchLetterCase(root, 'blog/other.html');

    expect(await list()).toEqual(['blog', 'blog/Post.html']);
  });

  it('keeps the old name when the file cannot take the new one', async () => {
    const real = vi.mocked(fse.rename).getMockImplementation()!;
    vi.mocked(fse.rename)
      .mockImplementationOnce(real)
      .mockImplementationOnce(async () => {
        throw new Error('locked');
      });

    await expect(matchLetterCase(root, 'blog/Post.html')).rejects.toThrow('locked');

    expect(await list()).toEqual(['Blog', 'Blog/Post.html']);
  });
});
