import test from 'node:test';
import assert from 'node:assert/strict';
import { wrapText, layoutMindmap, mindmapSvg, PALETTE } from '../public/js/mindmap.js';

const MM = {
  root: 'Vòng tuần hoàn của nước',
  children: [
    { text: 'Bay hơi', emoji: '☀️', children: [{ text: 'Mặt Trời đun nóng' }, { text: 'Nước thành hơi bay lên cao' }] },
    { text: 'Ngưng tụ', emoji: '☁️', children: [{ text: 'Gặp lạnh thành mây' }] },
    { text: 'Mưa', emoji: '🌧', children: [{ text: 'Mưa rơi xuống đất' }, { text: 'Chảy ra sông hồ biển' }] },
  ],
};

test('ngắt dòng theo từ, giới hạn số dòng', () => {
  assert.deepEqual(wrapText('Nước thành hơi bay lên cao', 15), ['Nước thành hơi', 'bay lên cao']);
  const l = wrapText('một hai ba bốn năm sáu bảy tám chín mười mười một mười hai', 8, 2);
  assert.equal(l.length, 2);
  assert.ok(l[1].endsWith('…'));
  assert.deepEqual(wrapText(''), ['']);
});

test('bố cục: gốc ở giữa, nhánh chia hai bên, mỗi nhánh một màu, nhánh con cùng màu', () => {
  const lay = layoutMindmap(MM);
  assert.equal(lay.nodes.length, 9);
  const by = Object.fromEntries(lay.nodes.map((n) => [n.id, n]));
  assert.equal(by.r.x, 0);
  assert.ok(by['0'].x > 0 && by['1'].x > 0 && by['2'].x < 0, 'nhánh chia hai bên');
  assert.equal(by['0'].color, PALETTE[0]);
  assert.equal(by['0.1'].color, by['0'].color);
  assert.notEqual(by['0'].color, by['1'].color);
  // không ô nào đè lên ô khác cùng cột
  for (const a of lay.nodes) for (const b of lay.nodes) {
    if (a === b || a.x !== b.x) continue;
    assert.ok(Math.abs(a.y - b.y) >= (a.h + b.h) / 2, `ô ${a.id} đè ${b.id}`);
  }
  assert.equal(lay.edges.length, 8);
});

test('thu gọn nhánh thì ẩn nhánh con', () => {
  const lay = layoutMindmap(MM, new Set(['0']));
  assert.equal(lay.nodes.length, 7);
  assert.ok(lay.nodes.find((n) => n.id === '0').collapsed);
  assert.ok(!lay.nodes.some((n) => n.id.startsWith('0.')));
});

test('SVG escape chữ và chế độ Đố nhớ che chữ trừ gốc', () => {
  const evil = { root: '<b>Gốc</b>', children: [{ text: '<img src=x onerror=alert(1)>', children: [] }] };
  const svg = mindmapSvg(layoutMindmap(evil));
  assert.ok(!svg.includes('<img'));
  assert.ok(svg.includes('&lt;b&gt;Gốc&lt;/b&gt;'));
  const q = mindmapSvg(layoutMindmap(MM), { quiz: true, revealed: new Set(['1']) });
  assert.ok(q.includes('Vòng tuần hoàn'), 'gốc vẫn hiện');
  assert.ok(!q.includes('Bay hơi') && q.includes('Ngưng tụ'), 'chỉ ô đã hé mới hiện chữ');
});

test('nhánh không có chữ bị bỏ qua, sơ đồ rỗng vẫn vẽ được gốc', () => {
  const lay = layoutMindmap({ root: 'Bài', children: [{ text: '' }, null, { text: 'Ý 1' }] });
  assert.equal(lay.nodes.length, 2);
  assert.ok(mindmapSvg(layoutMindmap({ root: 'Bài', children: [] })).includes('Bài'));
});
