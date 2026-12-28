import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Readable } from 'node:stream';
import { runInNewContext } from 'node:vm';
import plugin from './index.js';

test('registers native sidebar, header and workspace actions', () => {
  const menus = new Map();
  let client;
  const window = { __ModuleLoader__: { load: mod => { client = mod.factory(); } } };
  const document = { body: {}, head: { appendChild() {} }, createElement: () => ({ setAttribute() {} }) };
  runInNewContext(readFileSync(new URL('./client.js', import.meta.url), 'utf8'), { window, document });
  client.apply({
    effect: fn => fn(),
    locale: { getLocale: () => 'zh' },
    contextMenus: { register: menu => menus.set(menu.target, menu) },
  });
  for (const target of ['session', 'sessionHeader']) {
    const menu = menus.get(target);
    assert.equal(menu.resolve({}).length, 0);
    const [action] = menu.resolve({ sessionId: 'example' });
    assert.equal(action.label, '删除会话');
    assert.equal(action.danger, true);
  }
  assert.equal(menus.get('workspace').resolve({ workspaceId: 'project' })[0].label, '删除全部会话');
});

function setup() {
  const routes = new Map();
  const deleted = [];
  const listeners = new Map();
  const events = [];
  plugin.apply({
    on: (event, handler) => listeners.set(event, handler),
    emit: (...args) => events.push(args),
    effect: fn => fn(),
    webServer: { register: route => routes.set(route.path, route.handler) },
    sessions: { get: id => id === 'open' ? {} : undefined },
    workspaceRegistry: {
      get: () => ({ sessionIds: ['open', 'closed'] }),
      async deleteSession(id) {
        if (id === 'locked') throw Object.assign(new Error(), { name: 'SessionAlreadyOwnedError' });
        deleted.push(id);
      },
    },
  });
  async function post(body, path = 'delete', site = 'same-origin', options = {}) {
    const req = Readable.from([Buffer.from(JSON.stringify(body))]);
    req.method = 'POST';
    req.headers = { 'content-type': 'application/json', 'x-dsh-session-delete': '1', ...options.headers };
    if (site !== null) req.headers['sec-fetch-site'] = site;
    req.socket = { remoteAddress: options.address ?? '127.0.0.1' };
    const res = { writeHead(status) { this.status = status; }, end(data) { this.body = JSON.parse(data); } };
    await routes.get('/dsh-session-delete/' + path)(req, res, { principal: { kind: options.kind ?? 'owner' } });
    return res;
  }
  return { deleted, post, listeners, events };
}

test('broadcasts only IDs the workspace confirms deleted, including cold sessions', () => {
  const { listeners, events } = setup();
  listeners.get('workspace/session-deleted')({ sessionIds: ['cold', 'child'] });
  assert.deepEqual(events, [['api-session/removed', 'cold'], ['api-session/removed', 'child']]);
});

test('rejects malformed, cross-site and locked requests', async () => {
  const { deleted, post } = setup();
  assert.equal((await post({})).status, 400);
  assert.equal((await post({ sessionId: 'example' }, 'delete', 'cross-site')).status, 403);
  assert.equal((await post({ sessionId: 'locked' })).status, 409);
  assert.deepEqual(deleted, []);
});

test('desktop forwarding requires authenticated owner, loopback and plugin header', async () => {
  const { deleted, post } = setup();
  const desktop = options => post({ sessionId: 'desktop' }, 'delete', null, options);
  for (const options of [
    { address: '192.0.2.1' },
    { kind: 'viewer' },
    { headers: { origin: 'https://example.org' } },
    { headers: { 'x-dsh-session-delete': undefined } },
  ]) assert.equal((await desktop(options)).status, 403);
  assert.deepEqual(deleted, []);
  assert.equal((await desktop({})).status, 200);
  assert.deepEqual(deleted, ['desktop']);
});

test('uses native deletion for one session, skips open roots in bulk', async () => {
  const { deleted, post } = setup();
  assert.equal((await post({ sessionId: 'example' })).body.ok, true);
  assert.equal((await post({ workspaceId: 'project' }, 'delete-all')).body.live, 1);
  assert.deepEqual(deleted, ['example', 'closed']);
});
