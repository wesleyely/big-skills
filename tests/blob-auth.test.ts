import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { tryBlobInstall } from '../src/blob.ts';

interface FetchCall {
  url: string;
  init: RequestInit | undefined;
}

describe('tryBlobInstall — token forwarding', () => {
  let calls: FetchCall[];
  let originalFetch: typeof globalThis.fetch;

  const SKILL_MD = `---
name: probe-skill
description: a probe
---
body
`;

  const TREE_RESPONSE = {
    sha: 'tree-sha-1',
    tree: [{ path: 'SKILL.md', type: 'blob', sha: 'blob-sha-1' }],
  };

  const DOWNLOAD_RESPONSE = {
    files: [{ path: 'SKILL.md', contents: SKILL_MD }],
    hash: 'snapshot-hash-1',
  };

  beforeEach(() => {
    calls = [];
    originalFetch = globalThis.fetch;
    globalThis.fetch = vi.fn(async (input: string | URL | Request, init?: RequestInit) => {
      const url = typeof input === 'string' ? input : input.toString();
      calls.push({ url, init });
      if (url.includes('api.github.com/repos/')) {
        return new Response(JSON.stringify(TREE_RESPONSE), { status: 200 });
      }
      if (url.includes('raw.githubusercontent.com/')) {
        return new Response(SKILL_MD, { status: 200 });
      }
      if (url.includes('/api/download/')) {
        return new Response(JSON.stringify(DOWNLOAD_RESPONSE), { status: 200 });
      }
      return new Response('not found', { status: 404 });
    }) as unknown as typeof globalThis.fetch;
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
    vi.restoreAllMocks();
  });

  it('forwards the token as a Bearer header on raw.githubusercontent.com fetches', async () => {
    const result = await tryBlobInstall('owner/repo', { token: 'ghp_testtoken' });
    expect(result).not.toBeNull();

    const rawCall = calls.find((c) => c.url.includes('raw.githubusercontent.com'));
    expect(rawCall).toBeDefined();
    const headers = (rawCall!.init?.headers ?? {}) as Record<string, string>;
    expect(headers.Authorization).toBe('Bearer ghp_testtoken');
  });

  it('does not set Authorization on raw.githubusercontent.com when no token provided', async () => {
    const result = await tryBlobInstall('owner/repo', {});
    expect(result).not.toBeNull();

    const rawCall = calls.find((c) => c.url.includes('raw.githubusercontent.com'));
    expect(rawCall).toBeDefined();
    const headers = (rawCall!.init?.headers ?? {}) as Record<string, string>;
    expect(headers.Authorization).toBeUndefined();
  });
});
