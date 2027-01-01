/* '실제 원료 재고 장부' 엑셀 읽기(설계 120). 노트북이 만든 엑셀의 총괄·하루 소모 시트를 읽기만 함. 계산은 엑셀이 하고 여기서는 다시 계산하지 않음. 시험은 tests/realraw.test.js */
(function (root) {
  'use strict';
  const sq = v => String(v ?? '').replace(/\s/g, ''), words = v => String(v ?? '').replace(/\s+/g, ' ').trim();
  const col = n => { let s = ''; for (; n; n = (n - 1) / 26 | 0) s = String.fromCharCode(65 + (n - 1) % 26) + s; return s; };
  const iso = (b, v) => typeof v === 'number' && v > 30000 && v < 80000 ? new Date(Math.round((v + (b.y1904 ? 1462 : 0) - 25569) * 864e5)).toISOString().slice(0, 10) : '';
  function sheet(b, name) {
    const n = b.names.find(x => sq(x) === sq(name)); if (!n) throw new Error(`엑셀에 '${name}' 시트가 없어요`); const t = b.cells(n).cells; let last = 0; for (const x of t.values()) if (x.r > last) last = x.r;
    const at = (c, r) => t.get(col(c) + r), val = (c, r) => { const x = at(c, r); return x && x.k ? x.v : ''; }, num = (c, r) => { const x = at(c, r); return x && x.k === 'n' ? x.v : null; };
    const head = (...want) => { for (let r = 1; r < 15; r++) { const o = {}; for (let c = 1; c < 40; c++) { const k = sq(val(c, r)); if (k && !(k in o)) o[k] = c; } if (want.every(w => w in o)) return { r, o }; } throw new Error(`'${name}' 시트의 머리글을 못 찾았어요`); };
    return { last, val, num, head, bad: [...t.values()].filter(x => x.k === 'e').length };
  }
  /** {title, base, mats: [{name, on, start, in, out, now, left, say}], asks: [글], days: [{day, rows: [{plant, co, item, ton, n, use, note}], sum, run}], months: [{month, ton, n, use, ok}], names, bad} */
  function read(b) {
    const s = sheet(b, '총괄'), h = s.head('원료', '재고계산', '지금재고', '상태'), o = h.o, mats = [], asks = []; let r = h.r + 1;
    for (; r <= s.last && words(s.val(1, r)); r++) mats.push({ name: words(s.val(1, r)), on: s.val(o['재고계산'], r) === '예', start: s.num(o['시작재고'], r), in: s.num(o['입고'], r), out: s.num(o['사용'], r), now: s.num(o['지금재고'], r), left: s.num(o['남은날'], r), say: words(s.val(o['상태'], r)) });
    for (; r <= s.last && sq(s.val(1, r)) !== '확인할것'; r++); for (; r <= s.last; r++) { const t = words(s.val(2, r)); if (t && t !== '없음') asks.push(t); }
    const d = sheet(b, '하루 소모'), e = d.head('날짜', '제품', '생산량(톤)', '횟수', '비고'), p = e.o, names = mats.map(m => m.name), at = names.map(n => { if (!(sq(n) in p)) throw new Error(`'하루 소모' 시트에 ${n} 칸이 없어요`); return p[sq(n)]; });
    const line = i => ({ ton: d.num(p['생산량(톤)'], i), n: d.num(p['횟수'], i), use: at.map(c => d.num(c, i)) }), days = [], months = []; let rows = [], day = '';
    for (let i = e.r + 1; i <= d.last; i++) {
      const v = d.val(1, i), t = iso(b, v), w = sq(v);
      if (t) { day = t; rows.push({ plant: words(d.val(p['공장'], i)), co: words(d.val(p['업체'], i)), item: words(d.val(p['제품'], i)), note: words(d.val(p['비고'], i)), ...line(i) }); }
      else if (/하루합계$/.test(w) && rows.length) { days.push({ day, rows, sum: line(i), run: null }); rows = []; }
      else if (/누적$/.test(w) && days.length) days.at(-1).run = line(i);
      else if (/^\d+월합계$/.test(w) && day) { const x = line(i), u = (days.at(-1) || {}).run; months.push({ month: day.slice(0, 7), ...x, ok: !!u && [['ton'], ['n'], ...at.map((_, k) => ['use', k])].every(([a, k]) => { const q = z => (k == null ? z[a] : z[a][k]) || 0; return Math.abs(q(x) - q(u)) < 0.01; }) }); }
    }
    return { title: words(s.val(1, 1)), base: words(s.val(1, 2)), mats, asks, days, months, names, bad: s.bad + d.bad };
  }
  const api = { read };
  if (typeof module === 'object' && module.exports) module.exports = api; else root.StockBook = api;
})(typeof self !== 'undefined' ? self : this);
