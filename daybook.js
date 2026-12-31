/* 날짜별 출고·생산 읽기(설계 79). 올라온 장부 엑셀을 읽기만 함. */
(function (root) {
  const R = typeof module === 'object' && module.exports ? require('./bookread.js') : null;
  const sq = v => String(v ?? '').replace(/\s/g, ''), words = v => String(v ?? '').replace(/\s+/g, ' ').trim();
  const col = n => { let s = ''; for (; n; n = (n - 1) / 26 | 0) s = String.fromCharCode(65 + (n - 1) % 26) + s; return s; };
  const iso = (b, v) => typeof v === 'number' && v > 30000 && v < 80000 ? new Date(Math.round((v + (b.y1904 ? 1462 : 0) - 25569) * 864e5)).toISOString().slice(0, 10) : '';
  /** 월 시트 이름 → 'YYYY-MM'. 2026012(=12월)·202609·출고내역(2026년12월). 월 시트가 아니면 null */
  function monthOf(name) {
    const n = sq(name), m = /^(20\d\d)0?(0[1-9]|1[0-2])$/.exec(n) || /^출고내역\((20\d\d)년(\d{1,2})월\)$/.exec(n);
    return m ? `${m[1]}-${String(+m[2]).padStart(2, '0')}` : null;
  }
  function sheetRows(b, sheet) {   // 머리글(월·일)을 못 찾으면 null
    const cells = b.cells(sheet).cells, val = (c, r) => { const x = cells.get(c + r); return x ? x.v : ''; };
    let head = 0; for (let r = 1; r < 20; r++) if (sq(val('A', r)) === '월' && sq(val('B', r)) === '일') { head = r; break; }
    if (!head) return null;
    const H = {}, memo = []; for (let i = 1; i <= 60; i++) { const n = sq(val(col(i), head)); if (!n) continue; if (n === '비고') memo.push(col(i)); else if (!H[n]) H[n] = col(i); }
    const no = H['송장번호'] || memo.shift(), notes = memo.concat(H['특이사항'] || []), ship = H['상차일'] || H['출고일'], arr = H['하차일'] || H['도착일'], from = H['상차지'] || H['출고공장'];
    if (!H['품목'] || !H['수량'] || !ship) return null;
    let max = 0; for (const k of cells.keys()) { const r = +k.replace(/^[A-Z]+/, ''); if (r > max) max = r; }
    const out = [], year = monthOf(sheet).slice(0, 4); let p = null;
    for (let r = head + 1; r <= max; r++) {
      const at = c => c ? val(c, r) : '', item = words(at(H['품목'])), qty = at(H['수량']), unit = words(at(H['단위']));
      if (!item || (typeof qty !== 'number' && !unit)) continue;
      const q = { r, sheet, item, unit, qty: typeof qty === 'number' ? qty : null, place: words(at(H['납품장소'])), no: words(at(no)), ship: iso(b, at(ship)), arr: iso(b, at(arr)), who: words(at(H['받는사람'])), from: words(at(from)), note: notes.map(c => words(at(c))).filter(Boolean).join(' · ') };
      const m = +val('A', r), d = +val('B', r);
      // 둘째 줄부터는 합쳐진 칸이라 비어 있음: 바로 윗줄과 같은 번호(또는 번호·월 없음)일 때만 물려받음
      if (p && r - p.r <= 2 && (q.no ? q.no === p.no : !m)) { for (const k of ['no', 'place', 'who', 'from', 'ship', 'arr']) if (!q[k]) q[k] = p[k]; }
      if (!q.arr && m >= 1 && m <= 12 && d >= 1 && d <= 31) q.arr = `${year}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
      out.push(q); p = q;
    }
    return out;
  }
  /** 출고내역 장부 → {rows, months: [[시트, 'YYYY-MM']] 새 달부터, bad: [머리글을 못 읽은 시트]} */
  function ledger(b) {
    const months = b.names.map(n => [n, monthOf(n)]).filter(x => x[1]).sort((x, y) => y[1].localeCompare(x[1])), rows = [], bad = [];
    for (const [n] of months) { const l = sheetRows(b, n); if (l) rows.push(...l); else bad.push(n); }
    if (!months.length || bad.length === months.length) throw new Error('월별 출고내역 시트를 못 읽었어요');
    return { rows, months, bad };
  }
  /** 생산일보의 '생산' 줄 전부. s = BookRead.stock 의 결과. '입고'는 뺌 */
  function made(b, s, Rd = R || root.BookRead) {
    const sheets = new Map();
    for (const d of s.dry) for (const f of d.fs) if (f.sheet) sheets.set(f.sheet, { name: d.name, f: f.f, u: 'kg' });
    for (const w of s.wet) if (w.sheet) sheets.set(w.sheet, { name: w.name, f: '', u: w.u });
    for (const n of Rd.others(b, s.used)) if (!sheets.has(n)) sheets.set(n, { name: n, f: '', u: '' });
    const out = [];
    for (const [sheet, x] of sheets) { const q = Rd.rows(b, sheet); if (!q || q.put !== '생산') continue; for (const r of q.rows) if (r.day && typeof r.i === 'number' && r.i > 0) out.push({ day: r.day, sheet, item: x.name, factory: x.f, unit: x.u, qty: r.i, stock: typeof r.s === 'number' ? r.s : null }); }
    return out;
  }
  const api = { monthOf, sheetRows, ledger, made };
  if (typeof module === 'object' && module.exports) module.exports = api; else root.DayBook = api;
})(this);
