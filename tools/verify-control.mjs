// index.html から LOGIC ブロックを取り出し、全押し位置×全押し順でスベリ制御を総当たり検証する。
//   node tools/verify-control.mjs
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const here = dirname(fileURLToPath(import.meta.url));
const src = process.argv[2] ? readFileSync(process.argv[2], 'utf8')
  : readFileSync(join(here, '..', 'index.html'), 'utf8');
const m = src.match(/\/\* ==LOGIC== \*\/([\s\S]*?)\/\* ==END LOGIC== \*\//);
if (!m) throw new Error('LOGIC block not found');
const L = new Function(m[1] + '\nreturn {N,STRIPS,MODES,evalWins,isReachMe,decideStop,symAt,theoreticalRate,drawFlag,SETTINGS};')();

const ORDERS = [[0, 1, 2], [0, 2, 1], [1, 0, 2], [1, 2, 0], [2, 0, 1], [2, 1, 0]];
const target = { hz: null, grape: 'grape', replay: 'replay', cherry: 'cherry', cherryMid: 'cherry', pierrot: 'pierrot', bell: 'bell',
  BIG0: 'BIG', BIG1: 'BIG', REG0: 'REG', REG1: 'REG', WAIT0: null, WAIT1: null };

let fail = 0;
console.log('mode       illegal  hit%(全押順)  hit%(順押)  reach%  midCherry%  slide分布(0..4)');
for (const mode of Object.keys(L.MODES)) {
  let games = 0, illegal = 0, hit = 0, hitOrd = 0, gOrd = 0, reach = 0, mid = 0;
  const slides = [0, 0, 0, 0, 0];
  for (const ord of ORDERS) for (let a = 0; a < 21; a++) for (let b = 0; b < 21; b++) for (let c = 0; c < 21; c++) {
    const press = [a, b, c];
    const st = [-1, -1, -1];
    for (const r of ord) { const d = L.decideStop(mode, st, r, press[r]); st[r] = d.pos; slides[d.slide]++; }
    const ws = L.evalWins(st);
    games++;
    const allow = L.MODES[mode].allow;
    if (ws.some(w => !allow.includes(w.type))) illegal++;
    const h = ws.some(w => w.type === target[mode]);
    if (h) hit++;
    if (ord === ORDERS[0]) { gOrd++; if (h) hitOrd++; }
    if (!ws.length && L.isReachMe(st)) reach++;
    if (ws.some(w => w.type === 'cherry') && L.symAt(0, st[0], 1) === 'C') mid++;
  }
  const pct = (x, n = games) => (100 * x / n).toFixed(1).padStart(6);
  console.log(mode.padEnd(10), String(illegal).padStart(7), pct(hit), '     ', pct(hitOrd, gOrd), '   ', pct(reach), '  ', pct(mid), '    ', slides.map(s => (100 * s / (games * 3)).toFixed(0)).join('/'));
  if (illegal) fail++;
  if ((mode === 'grape' || mode === 'replay') && hit !== games) fail++;
  if (mode === 'cherry' && mid) fail++;
  if ((mode === 'hz' || !L.MODES[mode].bonus) && reach) console.log('   ! reach-me appeared in non-bonus mode:', reach);
}

// 左リール BAR 上段〜枠上押し（ハズレ時）の停止形
for (const b of [4, 14]) for (const p of [b + 1, b + 2]) {
  const d = L.decideStop('hz', [-1, -1, -1], 0, p);
  console.log(`hz 左BAR(${b}) 押し位置中段=${p} → slide ${d.slide} 上段=${L.symAt(0, d.pos, 0)}`);
  const g = L.decideStop('BIG1', [-1, -1, -1], 0, p);
  console.log(`   BIG成立中 → slide ${g.slide} 窓=${[0, 1, 2].map(r => L.symAt(0, g.pos, r)).join('')}`);
}

// 目押し検証: 左BAR狙い(上段/枠上)でチェリー取得、7狙いでボーナス入賞
const idx = (r, ch) => L.STRIPS[r].map((x, i) => x === ch ? i : -1).filter(i => i >= 0);
let chOk = 0, chN = 0;
for (const b of idx(0, 'B')) for (const p of [b + 1, b + 2]) for (let c = 0; c < 21; c++) for (let d = 0; d < 21; d++) {
  const st = [-1, -1, -1];
  st[0] = L.decideStop('cherry', st, 0, p % 21).pos; st[1] = L.decideStop('cherry', st, 1, c).pos; st[2] = L.decideStop('cherry', st, 2, d).pos;
  chN++; if (L.evalWins(st).some(w => w.type === 'cherry')) chOk++;
}
console.log(`\nBAR狙い時のチェリー取得率: ${(100 * chOk / chN).toFixed(1)}%`);
if (chOk !== chN) fail++;
for (const [mode, rc] of [['BIG1', '7'], ['REG1', 'B']]) {
  let ok = 0, n = 0;
  for (const a of idx(0, '7')) for (const b of idx(1, '7')) for (const c of idx(2, rc)) for (const off of [1, 2, 3]) {
    const st = [-1, -1, -1];
    st[0] = L.decideStop(mode, st, 0, (a + off) % 21).pos; st[1] = L.decideStop(mode, st, 1, (b + off) % 21).pos; st[2] = L.decideStop(mode, st, 2, (c + off) % 21).pos;
    n++; if (L.evalWins(st).some(w => w.type === mode.slice(0, 3))) ok++;
  }
  console.log(`${mode.slice(0, 3)} 7狙い(右は${rc})での入賞率: ${(100 * ok / n).toFixed(1)}%`);
}

console.log('\n理論機械割');
for (let s = 1; s <= 6; s++) console.log(`設定${s}: ${(L.theoreticalRate(s) * 100).toFixed(1)}%`);
console.log(fail ? `\nFAILED (${fail})` : '\nALL OK');
process.exit(fail ? 1 : 0);
