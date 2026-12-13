import test from 'node:test';
import assert from 'node:assert/strict';
import { PARTS, PART_TYPES, getPart, itemOpts } from '../public/js/parts/index.js';
import { TYPES } from '../public/js/planner.js';
import { Net } from '../public/js/parts/kit.js';
import { houseNets, pyramidNet, crossSlot } from '../public/js/parts/nets.js';
import { checkMarkup } from './helpers.js';

test('PART_TYPES khớp TYPES của planner và đều có trong thư viện', () => {
  assert.deepEqual([...PART_TYPES].sort(), [...TYPES].sort());
  for (const t of TYPES) assert.ok(PARTS[t], t);
});

const variants = { person: ['adult', 'child'], animal: ['cat', 'dog', 'bird', 'fish', 'chicken'] };

for (const type of PART_TYPES) {
  for (const variant of variants[type] || [undefined]) {
    for (const outline of [false, true]) {
      test(`part ${type}${variant ? ':' + variant : ''}${outline ? ' (nét)' : ''}: flat/net/preview hợp lệ`, () => {
        const part = getPart(type);
        const o = itemOpts({ label: 'Thử', variant }, { outline, s: 1, title: 'Mô hình thử', hard: true });
        const flat = part.flat(o);
        const nets = part.net(o);
        const pv = part.preview(o);
        assert.ok(nets.length >= 1);
        for (const p of [flat, ...nets, pv]) {
          assert.ok(p.w > 5 && p.h > 5, 'kích thước');
          assert.ok(Number.isFinite(p.w) && Number.isFinite(p.h));
          assert.ok(p.w <= 190 && p.h <= 250, `quá lớn ${p.w}x${p.h}`);
          checkMarkup(p.svg);
        }
        assert.ok(part.cost.flatMin > 0 && part.cost.netMin > 0);
        assert.equal(typeof part.how.flat('x'), 'string');
        assert.equal(typeof part.how.net('x'), 'string');
        const scaled = part.flat({ ...o, s: 0.5 });
        if (type !== 'sign') assert.ok(Math.abs(scaled.w - flat.w / 2) < 0.1);
      });
    }
  }
}

test('Net: cạnh chung -> nét đứt, cạnh ngoài -> nét liền, tab -> nét đứt', () => {
  const n = new Net();
  n.face([[0, 0], [10, 0], [10, 10], [0, 10]], '#fff');
  n.face([[10, 0], [20, 0], [20, 10], [10, 10]], '#fff');
  n.tab([0, 0], [0, 10], 4);
  const { svg } = n.build();
  assert.equal((svg.match(/stroke-dasharray/g) || []).length, 2, 'fold giữa 2 mặt + fold tab');
  assert.equal((svg.match(/<line [^>]*stroke="#222" stroke-width=".4"/g) || []).length, 5, '5 cạnh cắt');
});

test('hình học nhà: chiều dài mái và tổng chiều rộng dải tường', () => {
  const W = 50, D = 38, H = 36, G = 20;
  const [body, roof] = houseNets({}, { W, D, H, G, wallColor: '#fc0', roofColor: '#e55' });
  assert.ok(Math.abs(body.w - (8 + 2 * W + 2 * D)) < 1, 'dải tường = tab + 2W + 2D, có ' + body.w);
  assert.ok(Math.abs(body.h - (G + H + 8)) < 1.2, 'cao = G + H + tab, có ' + body.h);
  const S = Math.hypot(D / 2 + 3, G);
  assert.ok(Math.abs(roof.w - (W + 6)) < 1);
  assert.ok(Math.abs(roof.h - (2 * S + 14)) < 1.2, `mái cao ${roof.h} vs ${2 * S + 14}`);
  // gable: mỗi tường hồi là ngũ giác => tổng đỉnh 4 + 5 + 4 + 5 mặt
  assert.equal((body.svg.match(/<polygon points="[^"]+" fill="#fc0"/g) || []).length, 4);
});

test('hình học kim tự tháp: kích thước = B + 2*chiều cao mặt bên', () => {
  const B = 48, Hp = 36;
  const s = Math.hypot(B / 2, Hp);
  const p = pyramidNet({}, { B, Hp, color: '#8c9' });
  assert.ok(Math.abs(p.w - (B + 2 * s)) < 1.5, `rộng ${p.w} vs ${B + 2 * s}`);
  assert.ok(Math.abs(p.h - (B + 2 * s)) < 1.5);
});

test('cài rãnh chữ thập: 2 mảnh, rãnh = nửa chiều cao, ngược chiều nhau', () => {
  const art = { w: 38, h: 52, svg: '' };
  const [a, b] = crossSlot(art, {}, 'Cây');
  const ya = /<rect x="[\d.]+" y="([\d.]+)" width="1.6" height="([\d.]+)"/.exec(a.svg);
  const yb = /<rect x="[\d.]+" y="([\d.]+)" width="1.6" height="([\d.]+)"/.exec(b.svg);
  assert.equal(+ya[1], 0);
  assert.equal(+ya[2], 26);
  assert.equal(+yb[1], 26);
  assert.equal(+yb[2], 26);
});
