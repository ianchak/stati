import type { WebSocketServer } from 'ws';
import { findBodyClosePosition } from './html.utils.js';

/** The path of the dev server's live reload socket, outside any base path */
export const LIVE_RELOAD_PATH = '/__ws';

/** The message that tells the open pages to reload */
const RELOAD_MESSAGE = JSON.stringify({ type: 'reload' });

/** `WebSocket.OPEN`: the connection can send */
const OPEN = 1;

export interface ReloadBroadcasterOptions {
  /** Sends nothing, for the `STATI_DEV_DISABLE_WS_RELOAD` diagnostic */
  disabled?: boolean;
}

/**
 * Creates the function that reloads every page open in a browser, through the dev server's
 * live reload socket. The rebuild queue, the TypeScript watcher and the CSS watcher all reload
 * through it.
 *
 * @param getServer - Returns the WebSocket server, or null while there is none. It is read on
 *   each reload, as the server starts after the TypeScript watcher.
 * @param options - Whether reloading is disabled
 */
export function createReloadBroadcaster(
  getServer: () => WebSocketServer | null,
  options: ReloadBroadcasterOptions = {},
): () => void {
  return () => {
    const server = getServer();
    if (!server || options.disabled) {
      return;
    }
    server.clients.forEach((client: unknown) => {
      const ws = client as { readyState: number; send: (data: string) => void };
      if (ws.readyState === OPEN) {
        ws.send(RELOAD_MESSAGE);
      }
    });
  };
}

/**
 * The live reload script. It connects to the host the page was loaded from, as the address the
 * server listens on (such as `0.0.0.0`) need not be one a browser can connect to. It reloads the
 * page when told to. When an open connection closes, it retries with a growing delay and reloads
 * once the server answers again; a socket that never opened does not reload the page.
 */
const LIVE_RELOAD_SCRIPT = `
<script>
(function() {
  var protocol = window.location.protocol === 'https:' ? 'wss://' : 'ws://';
  var url = protocol + window.location.host + '${LIVE_RELOAD_PATH}';
  var connectedBefore = false;
  var retryDelay = 1000;

  function connect() {
    var ws = new WebSocket(url);
    ws.onopen = function() {
      // The server restarted while we were away; load the fresh build
      if (connectedBefore) {
        window.location.reload();
        return;
      }
      connectedBefore = true;
    };
    ws.onmessage = function(event) {
      var data = JSON.parse(event.data);
      if (data.type === 'reload') {
        console.log('▸ Reloading page due to file changes...');
        window.location.reload();
      }
    };
    ws.onclose = function() {
      setTimeout(connect, retryDelay);
      retryDelay = Math.min(retryDelay * 2, 8000);
    };
  }

  connect();
})();
</script>`;

/**
 * Adds the live reload script to a page.
 *
 * @param html - The page
 * @returns The page with the script before `</body>`, or at the end when it has none
 */
export function injectLiveReloadScript(html: string): string {
  // Insert before the last </body> that is markup, or at the end if there is none
  const bodyClose = findBodyClosePosition(html);
  if (bodyClose === -1) {
    return html + LIVE_RELOAD_SCRIPT;
  }
  return `${html.slice(0, bodyClose)}${LIVE_RELOAD_SCRIPT}\n${html.slice(bodyClose)}`;
}
