import test from 'node:test';
import assert from 'node:assert/strict';
import worker from '../src/worker.js';
import { verInfo } from '../src/version.js';

const env = (m) => ({ CF_VERSION: m, ASSETS: { fetch: () => new Response('asset') } });

test('verInfo: số phiên bản theo giờ VN từ thời gian deploy', () => {
  assert.deepEqual(verInfo(env({ id: 'abc', timestamp: '2026-12-24T17:40:05Z' })), { v: '2026.12.25-0040', id: 'abc', at: '2026-12-24T17:40:05Z' });
  assert.deepEqual(verInfo({}), { v: 'dev', id: 'dev', at: '' });
});

test('/__version trả JSON không cache', async () => {
  const r = await worker.fetch(new Request('https://x/__version'), env({ id: 'v1', timestamp: '2026-12-24T01:00:00Z' }));
  assert.equal(r.status, 200);
  assert.equal(r.headers.get('cache-control'), 'no-store');
  assert.deepEqual(await r.json(), { v: '2026.12.24-0800', id: 'v1', at: '2026-12-24T01:00:00Z' });
});

test('/__v.js là JS hợp lệ, gắn đúng id và không cho chèn thẻ', async () => {
  const r = await worker.fetch(new Request('https://x/__v.js'), env({ id: '</script><b>', timestamp: '2026-12-24T01:00:00Z' }));
  const js = await r.text();
  assert.match(r.headers.get('content-type'), /javascript/);
  assert.ok(!js.includes('</script>'));
  assert.ok(js.includes('"2026.12.24-0800"'));
  assert.doesNotThrow(() => new Function(js));
});

test('POST /__version không vào nhánh phiên bản', async () => {
  const r = await worker.fetch(new Request('https://x/__version', { method: 'POST' }), env({ id: 'v1' }));
  assert.equal(await r.text(), 'asset');
});
