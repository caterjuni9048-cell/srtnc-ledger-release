/* 공장이 월말에 보내는 원자재 PDF(재고수불현황) 읽기(설계 97). 화면·서버와 상관없는 계산만. 글자와 그 자리로 표를 읽고, 셈이 안 맞으면 까닭을 말하며 멈춤.
   items = [{p 쪽, x, y, w, s}] (pdf.js getTextContent, y 는 위가 큼) → {month, mats, mix, sand, others, total, notes} */
(function (root) {
  'use strict';
  const MATS = [['OPC', '시멘트(OPC)', /^OPC$/], ['5호사', '5호사', /^#?5호사$/], ['6호사', '6호사', /^#?6호사$/], ['CSA', 'CSA', /^CSA\d*$/], ['석고', '석고', /^석고$/], ['515', '515수지', /^N?515N?(수지)?$/], ['SF', '실리카흄(S.F)', /^SF$|^실리카흄$/], ['P100', '파워콘100', /^(PC?|파워콘)100$/], ['FMC', 'FMC21010', /^FMC21010$/], ['PP6', 'PP 6mm', /^PP6MM$/]];
  const COLS = [['before', '전일재고'], ['in', '입고수량'], ['use', '투입수량'], ['stock', '당일재고']];
  const NAMES = Object.fromEntries(MATS.map(([k, n]) => [k, n]));
  const sq = s => String(s).normalize('NFC').replace(/\s/g, ''), key = s => sq(s).toUpperCase().replace(/[.,\-%_]/g, ''), fmt = n => n.toLocaleString('ko-KR');
  const num = s => { const t = sq(s).replace(/,/g, ''); if (/^[-–]?$/.test(t)) return 0; const m = /^(?:\((\d+(?:\.\d+)?)\)|([-–−△▲]?)(\d+(?:\.\d+)?))$/.exec(t); return !m ? null : m[1] ? -m[1] : (m[2] ? -1 : 1) * m[3]; };
  const fail = t => { throw new Error(t); };

  function lines(items) {   // 높이가 비슷한 글자끼리 한 줄로(위에서 아래로)
    const out = []; for (const i of [...items].sort((a, b) => b.y - a.y)) { const l = out.at(-1); if (l && l.y - i.y <= 3.5) l.items.push(i); else out.push({ y: i.y, items: [i] }); }
    for (const l of out) { l.items.sort((a, b) => a.x - b.x); l.t = sq(l.items.map(i => i.s).join('')); } return out;
  }
  function read(all) {
    const items = all.filter(i => String(i.s).trim()); if (items.length < 20) fail('글자가 없는 PDF예요(사진이나 스캔). 엑셀에서 PDF로 저장한 파일을 받아 주세요');
    let page = null; for (const p of new Set(items.map(i => i.p))) { const l = lines(items.filter(i => i.p === p)); if (l.some(x => x.t.includes('재고수불현황'))) { page = l; break; } }
    if (!page) fail("제목 '재고수불현황'을 못 찾았어요. 공장이 월말에 보낸 원자재 PDF가 맞는지 봐 주세요");
    const at = page.findIndex(l => l.t.includes('전일재고') && l.t.includes('투입수량')); if (at < 0) fail("원재료 표의 머리글(전일재고·입고수량·투입수량·당일재고)을 못 찾았어요");
    const yms = [...new Set(page.slice(0, at).flatMap(l => [...l.t.matchAll(/(20\d\d)년(\d{1,2})월/g)].map(m => `${m[1]}-${m[2].padStart(2, '0')}`)))]; if (yms.length !== 1 || !/-(0[1-9]|1[0-2])$/.test(yms[0])) fail(yms.length ? `달이 여러 가지로 적혀 있어요: ${yms.join(', ')}` : "'2026년 12월'처럼 적힌 달을 못 찾았어요");
    const head = page[at].items, mid = t => { const i = head.find(x => sq(x.s).includes(t)); if (!i) fail(`머리글 '${t}' 칸을 못 찾았어요`); return i.x + i.w / 2; }, cx = COLS.map(([, t]) => mid(t)), unit = head.find(i => sq(i.s) === '단위');
    if (!unit || cx.some((x, i) => i && x <= cx[i - 1])) fail('원재료 표의 칸 차례가 달라요');
    const below = page.slice(at + 1).flatMap(l => l.items), right = cx[3] + (cx[3] - cx[2]) / 4, side = below.filter(i => i.x > right && /^\s*</.test(i.s)).map(i => i.x); if (!side.length) fail("오른쪽 '입고내역' 칸의 <배합횟수>를 못 찾았어요");
    const nx = Math.min(...side) - 2, table = lines(below.filter(i => i.x < nx)), notes = lines(below.filter(i => i.x >= nx));
    const mats = {}, others = []; let total = null;
    for (const l of table) {
      const name = sq(l.items.filter(i => i.x + i.w / 2 < unit.x).map(i => i.s).join('')), nums = l.items.filter(i => i.x + i.w / 2 > (unit.x + unit.w + cx[0]) / 2); if (!name) { if (nums.length) fail(`이름 없는 줄이 있어요: '${l.t}'`); continue; }
      if (/^\d\./.test(name)) fail('원재료 표의 합계 줄을 못 찾았어요');
      const row = {}; for (const [c] of COLS) row[c] = '';
      for (const i of nums) { const x = i.x + i.w / 2, c = cx.reduce((b, v, n) => Math.abs(v - x) < Math.abs(cx[b] - x) ? n : b, 0); row[COLS[c][0]] += i.s; }
      for (const [c, t] of COLS) { const v = num(row[c]); if (v == null) fail(`'${name}' 줄의 ${t} 칸을 못 읽었어요: '${sq(row[c])}'`); row[c] = v; }
      if (Math.abs(row.before + row.in - row.use - row.stock) > .5) fail(`'${name}' 줄의 셈이 안 맞아요: ${fmt(row.before)} + ${fmt(row.in)} − ${fmt(row.use)} ≠ ${fmt(row.stock)}`);
      if (name === '합계') { total = row; break; }
      const m = MATS.find(([, , re]) => re.test(key(name))); if (!m) { others.push({ n: name.slice(0, 40), ...row }); continue; }
      if (mats[m[0]]) fail(`'${m[1]}' 줄이 두 번 있어요`); if (row.use < 0 || row.in < 0) fail(`'${name}' 줄의 입고나 투입이 0보다 작아요`); mats[m[0]] = row;
    }
    if (!total) fail('원재료 표의 합계 줄을 못 찾았어요'); const miss = MATS.filter(([k]) => !mats[k]).map(x => x[1]); if (miss.length) fail(`원재료 표에서 못 찾은 원료가 있어요: ${miss.join(', ')}${others.length ? ` (모르는 이름: ${others.map(o => o.n).join(', ')})` : ''}`);
    for (const [c, t] of COLS) { const s = [...Object.values(mats), ...others].reduce((n, r) => n + r[c], 0); if (Math.abs(s - total[c]) > .5) fail(`${t}의 세로 합계가 안 맞아요: 줄을 더하면 ${fmt(s)}, 적힌 합계는 ${fmt(total[c])}`); }
    // 오른쪽 칸: <이름> 아래 줄들
    const part = new Map(); let now = null; for (const l of notes) { const g = /^<([^>]*)>?$/.exec(l.t); if (g) { now = []; part.set(g[1].replace(/^\./, ''), now); } else if (now) now.push(l.t); }
    const say = [], get = re => [...part].find(([k]) => re.test(k)), mixed = get(/배합횟수/); if (!mixed) fail('<배합횟수>를 못 찾았어요');
    const mix = {}; for (const t of mixed[1]) { const g = /^(.+?)용?([\d,]+)회$/.exec(t); if (!g) { if (/회/.test(t)) fail(`배합 횟수를 못 읽었어요: '${t}'`); continue; } const k = g[1].includes('벽체') ? '벽체' : g[1].includes('바닥') ? '바닥' : g[1].slice(0, 20); if (mix[k] != null) fail(`배합 횟수에 '${k}'가 두 번 있어요`); mix[k] = +g[2].replace(/,/g, ''); }
    if (mix.벽체 == null) fail('벽체용 배합 횟수를 못 찾았어요'); if (mix.바닥 == null) { mix.바닥 = 0; say.push('바닥용 배합 횟수가 안 적혀 있어 0회로 봤어요'); }
    let sand = []; const s6 = get(/6호사/), want = mats['6호사'].in, last = new Date(Date.UTC(+yms[0].slice(0, 4), +yms[0].slice(5), 0)).getUTCDate();
    if (s6) { let bad = false; for (const t of s6[1]) { const g = /^(\d{1,2})[-–]([\d,.+]+)$/.exec(t); if (!g || +g[1] < 1 || +g[1] > last) { bad = true; continue; } for (const q of g[2].split('+')) { const v = num(q); if (!(v > 0)) bad = true; else sand.push([+g[1], v]); } } if (bad || Math.abs(sand.reduce((n, x) => n + x[1], 0) - want) > .5) { sand = []; say.push('6호사의 날짜별 입고가 표의 입고수량과 달라 날짜는 안 썼어요'); } }
    return { month: yms[0], mats, mix, sand, others, total, notes: say };
  }
  const api = { read, MATS, NAMES };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.RawPdf = api;
})(typeof window !== 'undefined' ? window : globalThis);
