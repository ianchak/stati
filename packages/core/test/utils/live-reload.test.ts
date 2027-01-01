import { runInNewContext } from 'node:vm';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import type { WebSocketServer } from 'ws';
import {
  createReloadBroadcaster,
  injectLiveReloadScript,
} from '../../src/core/utils/live-reload.utils.js';

/** A WebSocket server with an open, a connecting and a closed connection */
function createServer() {
  const open = { readyState: 1, send: vi.fn() };
  const connecting = { readyState: 0, send: vi.fn() };
  const closed = { readyState: 3, send: vi.fn() };
  const server = { clients: new Set([open, connecting, closed]) } as unknown as WebSocketServer;
  return { server, open, connecting, closed };
}

describe('createReloadBroadcaster', () => {
  it('tells every open connection to reload, and no other', () => {
    const { server, open, connecting, closed } = createServer();

    createReloadBroadcaster(() => server)();

    expect(open.send).toHaveBeenCalledExactlyOnceWith(JSON.stringify({ type: 'reload' }));
    expect(connecting.send).not.toHaveBeenCalled();
    expect(closed.send).not.toHaveBeenCalled();
  });

  it('sends nothing when disabled', () => {
    const { server, open } = createServer();

    createReloadBroadcaster(() => server, { disabled: true })();

    expect(open.send).not.toHaveBeenCalled();
  });

  it('reads the server on each reload, doing nothing while there is none', () => {
    const { server, open } = createServer();
    let current: WebSocketServer | null = null;
    const reload = createReloadBroadcaster(() => current);

    reload();
    current = server;
    reload();

    expect(open.send).toHaveBeenCalledTimes(1);
  });
});

describe('injectLiveReloadScript', () => {
  it('adds the script before </body>', () => {
    const html = injectLiveReloadScript('<html><body><h1>Hi</h1></body></html>');

    expect(html).toMatch(/<h1>Hi<\/h1>\s*<script>[\s\S]*<\/script>\n<\/body><\/html>$/);
  });

  it('adds the script before the last </body> that is markup, in any case', () => {
    const page = '<html><body><script>var s = "</body>";</script></BODY><!-- </body> --></html>';
    const html = injectLiveReloadScript(page);

    expect(html.startsWith('<html><body><script>var s = "</body>";</script>\n<script>')).toBe(true);
    expect(html.endsWith('</script>\n</BODY><!-- </body> --></html>')).toBe(true);
  });

  it('adds the script at the end of a page without </body>', () => {
    const html = injectLiveReloadScript('<p>Fragment</p>');

    expect(html.startsWith('<p>Fragment</p>')).toBe(true);
    expect(html.endsWith('</script>')).toBe(true);
  });
});

/** A browser WebSocket whose events the test fires */
class FakeSocket {
  onopen?: () => void;
  onmessage?: (event: { data: string }) => void;
  onclose?: () => void;
  constructor(readonly url: string) {}
}

/** Runs the injected script as a page loaded from the given address would */
function runScript(protocol: string, host: string) {
  const sockets: FakeSocket[] = [];
  const reload = vi.fn();
  // The page is empty, so the injected script is all there is between its tags
  const script = injectLiveReloadScript('').split('<script>')[1]!.split('</script>')[0]!;
  runInNewContext(script, {
    window: { location: { protocol, host, reload } },
    WebSocket: class extends FakeSocket {
      constructor(url: string) {
        super(url);
        sockets.push(this);
      }
    },
    console: { log: vi.fn() },
    setTimeout: globalThis.setTimeout,
  });
  return { sockets, reload, last: () => sockets.at(-1)! };
}

describe('live reload script', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it.each([
    ['http:', '192.168.1.20:3000', 'ws://192.168.1.20:3000/__ws'],
    ['http:', '[::1]:3000', 'ws://[::1]:3000/__ws'],
    ['https:', 'dev.example.test', 'wss://dev.example.test/__ws'],
  ])('connects to the host a %s page was loaded from (%s)', (protocol, host, url) => {
    expect(runScript(protocol, host).last().url).toBe(url);
  });

  it('reloads the page when told to, and on no other message', () => {
    const { last, reload } = runScript('http:', 'localhost:3000');

    last().onmessage!({ data: JSON.stringify({ type: 'other' }) });
    expect(reload).not.toHaveBeenCalled();

    last().onmessage!({ data: JSON.stringify({ type: 'reload' }) });
    expect(reload).toHaveBeenCalledTimes(1);
  });

  it('never reloads while the socket cannot open, and backs off up to 8 seconds', () => {
    const { sockets, last, reload } = runScript('http:', 'localhost:3000');

    for (const delay of [1000, 2000, 4000, 8000, 8000]) {
      const before = sockets.length;
      last().onclose!();
      vi.advanceTimersByTime(delay - 1);
      expect(sockets).toHaveLength(before);
      vi.advanceTimersByTime(1);
      expect(sockets).toHaveLength(before + 1);
    }

    expect(reload).not.toHaveBeenCalled();
  });

  it('reloads once the server answers again after the connection closed', () => {
    const { last, reload } = runScript('http:', 'localhost:3000');

    last().onopen!();
    last().onclose!();
    expect(reload).not.toHaveBeenCalled();

    vi.advanceTimersByTime(1000);
    last().onopen!();
    expect(reload).toHaveBeenCalledTimes(1);
  });

  it('does not reload when the first connection opens only after a retry', () => {
    const { last, reload } = runScript('http:', 'localhost:3000');

    last().onclose!();
    vi.advanceTimersByTime(1000);
    last().onopen!();

    expect(reload).not.toHaveBeenCalled();
  });
});
