// Run: npm test  (node:test via tsx). No network: JWKS is served by a stubbed fetch.
import test from 'node:test';
import assert from 'node:assert/strict';
import { generateKeyPairSync, sign, randomUUID } from 'node:crypto';
import { defineManifest } from '../src/orrery/manifest';
import { createMcpHandler } from '../src/orrery/mcp';
import { verifyOrreryToken } from '../src/orrery/token';
import { azoneTools, manifest, searchProducts } from '../src/orrery/azone';

const ORRERY = 'https://dev-chat-beta.vercel.app';
const { publicKey, privateKey } = generateKeyPairSync('ec', { namedCurve: 'P-256' });
const jwk = { ...publicKey.export({ format: 'jwk' }), kid: 'k1', alg: 'ES256', use: 'sig' };
const realFetch = globalThis.fetch;
globalThis.fetch = (async (u: unknown) => {
  assert.equal(String(u), `${ORRERY}/.well-known/jwks.json`);
  return Response.json({ keys: [jwk] });
}) as typeof fetch;
test.after(() => { globalThis.fetch = realFetch; });

const b64 = (o: unknown) => Buffer.from(JSON.stringify(o)).toString('base64url');
function token(over: Record<string, unknown> = {}, kid = 'k1') {
  const now = Math.floor(Date.now() / 1000);
  const body = { iss: ORRERY, aud: 'azone', sub: 'me@example.com', iat: now, exp: now + 60, jti: randomUUID(), ...over };
  const data = `${b64({ alg: 'ES256', kid })}.${b64(body)}`;
  return `${data}.${sign('sha256', Buffer.from(data), { key: privateKey, dsaEncoding: 'ieee-p1363' }).toString('base64url')}`;
}

const DB = [
  { id: 1, name: 'Philips Toothbrush', category: 'Health', price: '999', description: 'electric' },
  { id: 2, name: 'Apple MacBook Air', category: 'Electronics', price: '1999', description: 'laptop' },
  { id: 3, name: 'USB-C Cable', category: 'Electronics', price: '20', description: 'charging' },
];
const tools = azoneTools(async () => DB, async (id) => DB.find((p) => String(p.id) === id) ?? null);
const handler = createMcpHandler({
  name: 'azone', version: '1', tools,
  authenticate: (req) => verifyOrreryToken(req.headers.get('authorization'), { jwks: true, appId: 'azone' }),
});
const rpc = (method: string, params?: unknown, auth: string | null = `Bearer ${token()}`) =>
  handler(new Request('http://x/mcp', {
    method: 'POST',
    headers: { 'content-type': 'application/json', ...(auth ? { authorization: auth } : {}) },
    body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }),
  }));
const call = async (name: string, args: unknown) => (await (await rpc('tools/call', { name, arguments: args })).json()).result;

test('manifest passes the kit validator and uses jwks auth', () => {
  const m = defineManifest(manifest());
  assert.equal(m.auth, 'orrery-jwks');
  assert.equal(m.mcp.url, `${m.baseUrl}/mcp`);
  assert.equal(m.permission, 'read');
});

test('MCP refuses missing, wrong-aud, expired, unknown-kid and forged tokens', async () => {
  assert.equal((await rpc('tools/list', undefined, null)).status, 401);
  for (const t of [token({ aud: 'other' }), token({ exp: 1, iat: 0 }), token({}, 'nope'), token({ iss: 'https://evil.example' })])
    assert.equal((await rpc('tools/list', undefined, `Bearer ${t}`)).status, 401);
  const [h, b, sig] = token().split('.');
  const forged = `${h}.${b}.${(sig[0] === 'A' ? 'B' : 'A') + sig.slice(1)}`; // flip a full-entropy char
  assert.equal((await rpc('tools/list', undefined, `Bearer ${forged}`)).status, 401);
});

test('tools/list exposes two read-only tools', async () => {
  const { result } = await (await rpc('tools/list')).json();
  assert.deepEqual(result.tools.map((t: any) => [t.name, t.annotations.readOnlyHint]), [['search_products', true], ['get_product', true]]);
});

test('search filters by words, category, price and caps the limit', async () => {
  assert.deepEqual(searchProducts(DB, { query: 'macbook' }).map((p) => p.id), [2]);
  assert.deepEqual(searchProducts(DB, { category: 'electronics', max_price: 100 }).map((p) => p.id), [3]);
  assert.equal(searchProducts(DB, { limit: 1 }).length, 1);
  const r = await call('search_products', { query: 'cable' });
  assert.equal(r.structuredContent.rows[0][0], 3);
});

test('inputs are validated and capped', async () => {
  for (const args of [{ limit: 26 }, { limit: 0 }, { limit: 1.5 }, { query: 'x'.repeat(101) }, { query: 5 }, { min_price: -1 }, { max_price: 'a' }]) {
    const r = await call('search_products', args);
    assert.equal(r.isError, true, JSON.stringify(args));
  }
  for (const id of [0, -1, 1.5, '1', null, 1e12]) assert.equal((await call('get_product', { id })).isError, true, String(id));
});

test('get_product returns only public fields; unknown id is an error', async () => {
  const r = await call('get_product', { id: 1 });
  assert.deepEqual(r.structuredContent.columns, ['field', 'value']);
  assert.ok(r.structuredContent.rows.some((x: unknown[]) => x[0] === 'name' && x[1] === 'Philips Toothbrush'));
  assert.equal((await call('get_product', { id: 99 })).isError, true);
});
