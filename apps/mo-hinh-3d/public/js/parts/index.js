// Thư viện chi tiết: mỗi part có flat(opts) -> {w,h,svg}, net(opts) -> [{w,h,svg}], preview(opts) -> {w,h,svg}.
import { ART, houseHard, mountainHard } from './art.js';
import { standee, prismFoot, crossSlot, houseNets, pyramidNet, boxNet, cardWithTab, flatGround, signCard, basePiece, backdropPiece } from './nets.js';
import { scalePiece, paint, rect, circ, text, wrapText } from './kit.js';

export const PART_TYPES = [
  'house', 'school', 'tree', 'flower', 'person', 'animal', 'mountain', 'river', 'lake', 'cloud', 'sun', 'moon',
  'raindrop', 'rain', 'arrow', 'sign', 'car', 'bus', 'boat', 'traffic_light', 'road', 'fence', 'bush', 'planet',
  'star', 'coral', 'seaweed', 'custom',
];

const NAMES = {
  house: 'Ngôi nhà', school: 'Ngôi trường', tree: 'Cây xanh', flower: 'Bông hoa', person: 'Bạn nhỏ', animal: 'Con vật',
  mountain: 'Ngọn núi', river: 'Dòng sông', lake: 'Cái hồ', cloud: 'Đám mây', sun: 'Mặt trời', moon: 'Mặt trăng',
  raindrop: 'Giọt mưa', rain: 'Cơn mưa', arrow: 'Mũi tên', sign: 'Biển tên', car: 'Xe ô tô', bus: 'Xe buýt', boat: 'Chiếc thuyền',
  traffic_light: 'Đèn giao thông', road: 'Con đường', fence: 'Hàng rào', bush: 'Bụi cây', planet: 'Hành tinh', star: 'Ngôi sao',
  coral: 'San hô', seaweed: 'Rong biển', custom: 'Chi tiết tự vẽ',
};
const ANIMAL_NAMES = { cat: 'Chú mèo', dog: 'Chú chó', bird: 'Chú chim', fish: 'Chú cá', chicken: 'Chú gà' };

const ROW = {
  back: ['mountain', 'cloud', 'sun', 'moon', 'star', 'planet', 'rain', 'raindrop'],
  mid: ['house', 'school', 'tree', 'bush', 'fence', 'car', 'bus', 'boat', 'traffic_light', 'river', 'lake', 'road', 'coral', 'seaweed'],
};

function nm(type, o) {
  if (o.label) return o.label;
  if (type === 'animal') return ANIMAL_NAMES[o.variant] || NAMES.animal;
  return NAMES[type];
}

const REG = {};

function def(id, d) {
  const row = ROW.back.includes(id) ? 'back' : ROW.mid.includes(id) ? 'mid' : 'front';
  REG[id] = { id, name: NAMES[id], row, cost: { flatMin: 5, netMin: 9 }, needs: [], ground: false, ...d };
}

// Các loại có sticker AI (nhân vật/cảnh vật dễ thương); nhà, núi, xe... vẫn là hình code vẽ.
const STICKER_TYPES = new Set(['person', 'animal', 'flower', 'tree', 'bush', 'sun', 'moon', 'cloud', 'star', 'boat', 'coral', 'seaweed']);
const stk = (id, o) => (STICKER_TYPES.has(id) && !o.noSticker ? { type: id, label: o.label, variant: o.variant } : null);

/** Thẻ đứng + (mẫu Khó) thẻ có tab + chân đế lăng trụ. */
function standeeDef(id, extra = {}) {
  const art = ART[id];
  def(id, {
    flat: (o) => scalePiece({ ...standee(art(o), o, { sticker: stk(id, o) }), title: nm(id, o) }, o.s),
    net: (o) => {
      const a = art(o);
      const card = standee(a, o, { tabText: 'Dán keo', glue: true, sticker: stk(id, o) });
      return [
        scalePiece({ ...card, title: nm(id, o) }, o.s),
        scalePiece(prismFoot(a.w, 'Chân đế ' + nm(id, o).toLowerCase()), o.s),
      ];
    },
    preview: (o) => art({ ...o, outline: false }),
    needs: ['clay'],
    cost: { flatMin: 5, netMin: 8 },
    how: {
      flat: (n) => `Cắt ${n} theo nét liền, gấp tab "Gấp đế" ra sau, dán lên đế hoặc đặt đất nặn cho đứng vững.`,
      net: (n) => `Cắt ${n} và chân đế, gấp chân đế thành ống tam giác rồi dán sau lưng ${n} cho đứng thẳng.`,
    },
    ...extra,
  });
}

['flower', 'person', 'animal', 'sun', 'moon', 'raindrop', 'rain', 'arrow', 'boat', 'fence', 'coral', 'seaweed', 'star', 'custom'].forEach((id) => standeeDef(id));
standeeDef('fence', { cost: { flatMin: 5, netMin: 8 } });

// Cây / bụi / hành tinh: hai mảnh cài rãnh chữ thập
for (const id of ['tree', 'bush', 'planet']) {
  const art = ART[id];
  def(id, {
    flat: (o) => scalePiece({ ...standee(art(o), o, { sticker: stk(id, o) }), title: nm(id, o) }, o.s),
    net: (o) => crossSlot(art(o), o, nm(id, o)).map((p) => scalePiece(p, o.s)),
    preview: (o) => art({ ...o, outline: false }),
    needs: ['clay'],
    cost: { flatMin: 5, netMin: 10 },
    how: {
      flat: (n) => `Cắt ${n}, gấp tab "Gấp đế" ra sau để ${n} đứng được.`,
      net: (n) => `Cắt 2 mảnh ${n}, cắt rãnh theo nét liền, rồi cài hai mảnh vuông góc vào nhau cho ${n} đứng 3D.`,
    },
  });
}

// Mây: thẻ + bông gòn
{
  const art = ART.cloud;
  def('cloud', {
    flat: (o) => scalePiece({ ...standee(art(o), o, { sticker: stk('cloud', o) }), title: nm('cloud', o) }, o.s),
    net: (o) => [scalePiece({ ...cardWithTab(art(o), o, 'Dán que kem'), title: nm('cloud', o) }, o.s)],
    preview: (o) => art({ ...o, outline: false }),
    needs: ['cotton', 'sticks'],
    cost: { flatMin: 5, netMin: 10 },
    how: {
      flat: (n) => `Cắt ${n}, gấp tab "Gấp đế" ra sau cho đứng.`,
      net: (n) => `Cắt ${n}, dán bông gòn lên cho xốp như mây thật, rồi dán tab vào que kem làm cán.`,
    },
  });
}

// Nhà / trường
for (const id of ['house', 'school']) {
  const sch = id === 'school';
  const dims = sch ? { W: 54, D: 34, H: 32, G: 16 } : { W: 50, D: 38, H: 36, G: 20 };
  def(id, {
    flat: (o) => scalePiece({ ...standee(ART[id](o), o), title: nm(id, o) }, o.s),
    net: (o) =>
      houseNets(o, { ...dims, school: sch, wallColor: o.color || (sch ? '#ffcf70' : '#f9d949'), roofColor: '#e8574f' }).map((p) => scalePiece(p, o.s)),
    preview: (o) => (o.hard && !sch ? houseHard({ ...o }) : ART[id]({ ...o, outline: false })),
    needs: ['ruler'],
    cost: { flatMin: 6, netMin: 15 },
    how: {
      flat: (n) => `Cắt ${n}, gấp tab "Gấp đế" ra sau cho ${n} đứng vững.`,
      net: (n) => `Cắt thân ${n}, gấp theo nét đứt (dùng thước), bôi keo vào các tab rồi dán thành hộp. Làm mái, gấp đôi và dán lên trên.`,
    },
  });
}

// Núi
def('mountain', {
  flat: (o) => scalePiece({ ...standee(ART.mountain(o), o), title: nm('mountain', o) }, o.s),
  net: (o) => [scalePiece(pyramidNet(o, { B: 48, Hp: 36, color: o.color || '#8fc79a' }), o.s)],
  preview: (o) => (o.hard ? mountainHard(o) : ART.mountain({ ...o, outline: false })),
  needs: ['ruler'],
  cost: { flatMin: 5, netMin: 12 },
  how: {
    flat: (n) => `Cắt ${n}, gấp tab "Gấp đế" ra sau cho đứng.`,
    net: (n) => `Cắt ${n} hình chóp, gấp 4 mặt tam giác lên, bôi keo vào tab và dán các cạnh lại thành đỉnh núi.`,
  },
});

// Hộp: xe, xe buýt, đèn giao thông
{
  const winRow = (n, gap) => (x, y, W, H) => {
    let s = '';
    const ww = (W - gap * (n + 1)) / n;
    for (let i = 0; i < n; i++) s += rect(x + gap + i * (ww + gap), y + H * 0.2, ww, H * 0.35, '#cfeeff', 0.8);
    return s;
  };
  const wheels = (x, y, W, H) => circ(x + W * 0.22, y + H, 3.2, '#555') + circ(x + W * 0.78, y + H, 3.2, '#555');
  const boxDef = (id, d, deco, extraSide) =>
    def(id, {
      flat: (o) => scalePiece({ ...standee(ART[id](o), o), title: nm(id, o) }, o.s),
      net: (o) => [
        scalePiece({
          ...boxNet(o, { ...d, color: o.color || d.color, decoFront: deco, decoSide: extraSide }),
          title: nm(id, o),
        }, o.s),
      ],
      preview: (o) => ART[id]({ ...o, outline: false }),
      needs: ['ruler'],
      cost: { flatMin: 5, netMin: 12 },
      how: {
        flat: (n) => `Cắt ${n}, gấp tab "Gấp đế" ra sau cho đứng.`,
        net: (n) => `Cắt ${n}, gấp thành hình hộp, bôi keo vào các tab rồi dán lại. Tô thêm bánh xe và cửa nhé!`,
      },
    });
  boxDef('car', { W: 44, D: 22, H: 14, color: '#ef6c6c' }, (x, y, W, H) => winRow(3, 3)(x, y, W, H) + wheels(x, y, W, H));
  boxDef('bus', { W: 62, D: 24, H: 22, color: '#ffcf3f' }, (x, y, W, H) => winRow(5, 3)(x, y, W, H) + wheels(x, y, W, H));
  boxDef('traffic_light', { W: 14, D: 14, H: 44, color: '#555' }, (x, y, W, H) =>
    circ(x + W / 2, y + H * 0.2, 3.6, '#ff5a5a') + circ(x + W / 2, y + H * 0.5, 3.6, '#ffd84d') + circ(x + W / 2, y + H * 0.8, 3.6, '#5fd068'));
}

// Chi tiết nằm phẳng trên đế
for (const id of ['river', 'lake', 'road']) {
  def(id, {
    flat: (o) => scalePiece({ ...flatGround(ART[id](o), o), title: nm(id, o) }, o.s),
    net: (o) => [scalePiece({ ...flatGround(ART[id](o), o, 'Cắt rồi dán phẳng lên đế'), title: nm(id, o) }, o.s)],
    preview: (o) => ART[id]({ ...o, outline: false }),
    ground: true,
    needs: [],
    cost: { flatMin: 4, netMin: 5 },
    how: {
      flat: (n) => `Cắt ${n} theo nét liền và dán phẳng lên đế.`,
      net: (n) => `Cắt ${n} theo đường cong, bôi keo mặt sau và dán phẳng lên đế.`,
    },
  });
}

// Biển tên
def('sign', {
  flat: (o) => signCard(o.title || o.label || 'Mô hình của em', o),
  net: (o) => [signCard(o.title || o.label || 'Mô hình của em', o)],
  preview: (o) => {
    const lines = wrapText(String(o.title || 'Mô hình').toUpperCase(), 13, 2);
    return {
      w: 40,
      h: 20,
      svg: `<rect x="1" y="1" width="38" height="16" rx="1.5" fill="#fff" stroke="#4a4a4a" stroke-width=".5"/>` +
        lines.map((l, i) => text(20, (lines.length === 1 ? 9.5 : 6.6) + i * 4.2, l, { size: 3.6, fill: i ? '#d62f2f' : '#1f4e9c', weight: 800 })).join('') +
        text(32, 15, 'Lớp ...', { size: 2.2, fill: '#d62f2f' }),
    };
  },
  needs: ['sticks'],
  cost: { flatMin: 5, netMin: 6 },
  how: {
    flat: () => 'Cắt biển tên, gấp tab "Gấp đế dán" xuống và dán lên đế. Ghi tên lớp của con vào chỗ trống.',
    net: () => 'Cắt biển tên, ghi tên lớp, dán tab xuống đế (hoặc dán biển vào que kem rồi cắm đất nặn).',
  },
});

export const PARTS = REG;
export { basePiece, backdropPiece, nm as partName };

export function getPart(type) {
  return REG[type] || REG.custom;
}

/** Chuẩn bị options cho 1 item của plan. */
export function itemOpts(item, extra = {}) {
  return { label: item.label, color: item.color, variant: item.variant, ...extra };
}
export { paint };
