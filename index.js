const MODULE = '[dsh-session-delete]';

function log(...args) {
  console.error(MODULE, ...args);
}

function textOf(v) {
  if (v === null || v === undefined) return '';
  if (typeof v === 'string') return v;
  if (typeof v.text === 'string') return v.text;
  try {
    return String(v);
  } catch {
    return '';
  }
}

/** 收集并解析 JSON 请求体；空体返回 {}，非法 JSON 返回 null。 */
async function readJsonBody(req) {
  const chunks = [];
  let bytes = 0;
  for await (const c of req) {
    bytes += c.length;
    if (bytes > 16384) return null;
    chunks.push(c);
  }
  if (chunks.length === 0) return {};
  try {
    return JSON.parse(Buffer.concat(chunks).toString('utf8'));
  } catch {
    return null;
  }
}

function sendJson(res, status, value) {
  const body = JSON.stringify(value);
  res.writeHead(status, {
    'content-type': 'application/json',
    'content-length': Buffer.byteLength(body),
  });
  res.end(body);
}


async function deleteOne(deps, id, report, bulk = false) {
  if (bulk && deps.sessions.get(id) !== undefined) {
    report.live.push(id);
    return;
  }
  try {
    await deps.registry.deleteSession(id);
    report.deleted.push(id);
  } catch (error) {
    if (error.name === 'WorkspaceUnknownSessionError') report.missing.push(id);
    else if (error.name === 'SessionAlreadyOwnedError') report.live.push(id);
    else report.failed.push({ id, code: 'run-error', detail: textOf(error.message) });
  }
}

export default {
  name: 'dsh-session-delete',
  inject: ['webServer', 'workspaceRegistry', 'sessions'],
  apply(ctx) {
    // Cold sessions never emit session/disposed. Notify every connected list
    // only for IDs the registry has confirmed gone, including partial deletions.
    ctx.on('workspace/session-deleted', ({ sessionIds }) => {
      for (const id of sessionIds) ctx.emit('api-session/removed', id);
    });

    const deps = {
      registry: ctx.workspaceRegistry,
      sessions: ctx.sessions,
    };

    const routes = [
      {
        path: '/dsh-session-delete/delete',
        handler: async (req, res) => {
          const body = await readJsonBody(req);
          if (body === null || typeof body.sessionId !== 'string' || body.sessionId === '') {
            sendJson(res, 400, { ok: false, code: 'bad-args' });
            return;
          }
          const report = { deleted: [], live: [], missing: [], failed: [] };
          await deleteOne(deps, body.sessionId, report);
          if (report.deleted.length > 0) sendJson(res, 200, { ok: true });
          else if (report.live.length > 0) sendJson(res, 409, { ok: false, code: 'live' });
          else if (report.missing.length > 0) sendJson(res, 404, { ok: false, code: 'missing' });
          else {
            const f = report.failed[0];
            sendJson(res, 500, { ok: false, code: f === undefined ? 'unknown' : f.code, detail: f === undefined ? '' : f.detail });
          }
        },
      },
      {
        path: '/dsh-session-delete/delete-all',
        handler: async (req, res) => {
          const body = await readJsonBody(req);
          if (body === null || typeof body.workspaceId !== 'string' || body.workspaceId === '') {
            sendJson(res, 400, { ok: false, code: 'bad-args' });
            return;
          }
          const w = deps.registry.get(body.workspaceId);
          if (w === undefined) {
            sendJson(res, 404, { ok: false, code: 'unknown-workspace' });
            return;
          }
          const report = { deleted: [], live: [], missing: [], failed: [] };
          for (const id of [...w.sessionIds]) await deleteOne(deps, id, report, true);
          sendJson(res, 200, {
            ok: true,
            deleted: report.deleted.length,
            live: report.live.length,
            missing: report.missing.length,
            failed: report.failed,
          });
        },
      },
      {
        path: '/dsh-session-delete/archive-all',
        handler: async (req, res) => {
          const body = await readJsonBody(req);
          if (body === null || typeof body.workspaceId !== 'string' || body.workspaceId === '') {
            sendJson(res, 400, { ok: false, code: 'bad-args' });
            return;
          }
          const w = deps.registry.get(body.workspaceId);
          if (w === undefined) {
            sendJson(res, 404, { ok: false, code: 'unknown-workspace' });
            return;
          }
          const archivedSet = new Set(deps.registry.archivedSessionIds);
          let count = 0;
          const failed = [];
          for (const id of [...w.sessionIds]) {
            if (archivedSet.has(id)) continue;
            try {
              await deps.registry.archiveSession(id);
              count += 1;
            } catch {
              failed.push(id);
            }
          }
          sendJson(res, 200, { ok: true, archived: count, failed });
        },
      },
    ];

    for (const r of routes) {
      ctx.effect(() => ctx.webServer.register({ kind: 'exact', path: r.path, auth: 'required', handler: async (req, res, peer) => {
        const site = req.headers['sec-fetch-site'];
        // Desktop validates dsh-app://app, then strips Origin and Sec-Fetch-Site
        // before forwarding to its authenticated IPv4 loopback Host.
        const desktop = site === undefined && req.headers.origin === undefined
          && req.socket?.remoteAddress === '127.0.0.1';
        if (peer?.principal?.kind !== 'owner' || req.method !== 'POST'
          || req.headers['content-type']?.split(';')[0] !== 'application/json'
          || req.headers['x-dsh-session-delete'] !== '1'
          || (site !== 'same-origin' && !desktop)) {
          return sendJson(res, 403, { ok: false, code: 'forbidden' });
        }
        return r.handler(req, res);
      } }));
    }
    log('host ready: POST /dsh-session-delete/{delete,delete-all,archive-all}');
  },
};
