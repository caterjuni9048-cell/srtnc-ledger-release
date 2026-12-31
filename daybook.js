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
  // ---- 운반비 장부(설계 81): 시트 다섯 개. 읽기만 함 ----
  // 시트 열쇠: 총 · 업체 시트 둘(c1·c2) · 물류 시트 · 택배. 업체 이름은 코드에 적지 않고 시트 이름에서 읽음
  const FR_KEYS = ['all', 'c1', 'c2', 'jj', 'pk'], frLabel = n => words(n).replace(/_\s*\d{1,2}월$/, '');
  const FR_WHAT = { all: '총운반비', c1: '첫 업체', c2: '둘째 업체', jj: '물류', pk: '택배 및 기타' };
  const FR_HEAD = { 업체명: 'co', 상차일: 'ship', 도착일: 'arr', 제품명: 'item', 송장번호: 'no', 상차지: 'from', 하차지: 'to', 운송구간: 'route', '톤수(t)': 'tons', 차량번호: 'car', 공급가액: 'fare', 물류업체: 'by', 비고: 'memo' };
  function freightSheet(b, sheet) {   // 머리글 '구분' 줄부터 '합계' 줄 앞까지. 못 찾으면 null
    const cells = b.cells(sheet).cells, val = (c, r) => { const x = cells.get(c + r); return x ? x.v : ''; };
    let head = 0; for (let r = 1; r < 12; r++) if (sq(val('A', r)) === '구분') { head = r; break; }
    if (!head) return null;
    const H = {}; for (let i = 2; i <= 30; i++) { const k = FR_HEAD[sq(val(col(i), head))]; if (k && !H[k]) H[k] = col(i); }
    if (!H.ship || !H.item || !H.car || !H.fare) return null;
    let max = head; for (const k of cells.keys()) { const r = +k.replace(/^[A-Z]+/, ''); if (r > max) max = r; }
    const rows = []; let end = 0;
    for (let r = head + 1; r <= max; r++) {
      if (sq(val('A', r)) === '합계') { end = r; break; }
      const at = k => H[k] ? val(H[k], r) : '', t = k => words(at(k));
      if (!t('item') && !t('ship') && !t('no')) continue;
      const fare = at('fare');
      rows.push({ r, co: t('co'), ship: iso(b, at('ship')), arr: iso(b, at('arr')), item: t('item'), no: t('no'), route: t('route') || [t('from'), t('to')].filter(Boolean).join(' → '), tons: t('tons'), car: t('car'), fare: typeof fare === 'number' ? fare : null, fareText: typeof fare === 'number' ? '' : words(fare), by: t('by'), memo: t('memo') });
    }
    if (!end) return null;
    let total = null, net = null, vat = null;   // '총액' 줄: 첫 숫자 = 총액, '(공급가액)'·'(부가세)' 오른쪽 첫 숫자
    for (let r = end + 1; r <= end + 3 && total === null; r++) {
      if (sq(val('A', r)) !== '총액') continue; let want = 'total';
      for (let i = 2; i <= 20; i++) { const v = val(col(i), r); if (typeof v === 'number') { if (want === 'total') total = v; else if (want === 'net') net = v; else if (want === 'vat') vat = v; want = ''; } else if (sq(v) === '(공급가액)') want = 'net'; else if (sq(v) === '(부가세)') want = 'vat'; }
    }
    return { sheet, rows, total, net, vat, sum: rows.reduce((a, q) => a + (q.fare || 0), 0) };
  }
  /** 운반비 장부 → {sheets: {all|c1|c2|jj|pk: {sheet, label, rows, total, net, vat, sum}}, bad: [못 읽은 시트]} */
  function freight(b) {
    const sheets = {}, bad = [], names = b.names, only = l => l.length === 1 ? l[0] : null;
    const all = only(names.filter(n => /^총운반비/.test(sq(n)))), pk = only(names.filter(n => /^택배/.test(sq(n))));
    const co = names.filter(n => n !== all && /_\d{1,2}월$/.test(sq(n))), rest = names.filter(n => n !== all && n !== pk && !co.includes(n) && /물류/.test(sq(n)));
    const pick = { all, c1: co.length === 2 ? co[0] : null, c2: co.length === 2 ? co[1] : null, jj: only(rest), pk };
    for (const k of FR_KEYS) { const n = pick[k], one = n ? freightSheet(b, n) : null; if (one) sheets[k] = { ...one, label: k === 'all' || k === 'pk' ? FR_WHAT[k] : frLabel(n) }; else bad.push(n ? words(n) : `${FR_WHAT[k]} 시트`); }
    if (!sheets.all) throw new Error('총 운반비 시트를 못 읽었어요');
    return { sheets, bad };
  }
  /** 건수 규칙: 총 = 업체 시트 둘 = 물류 + 택배. 한쪽에만 있는 줄을 돌려줌 → [{q, in: 있는 쪽, out: 없는 쪽}] */
  function freightDiff(f) {
    const S = f.sheets, key = q => [q.ship, q.no, q.car, q.item].map(sq).join('|'), out = [];
    for (const [a, b, what] of [['c1', 'c2', '업체 시트'], ['jj', 'pk', '물류 시트']]) {
      if (!S[a] || !S[b]) continue; const name = `${what}(${S[a].label}·${S[b].label})`; const left = new Map(); for (const q of [...S[a].rows, ...S[b].rows]) (left.get(key(q)) || left.set(key(q), []).get(key(q))).push(q);
      for (const q of S.all.rows) { const l = left.get(key(q)); if (l && l.length) l.shift(); else out.push({ q, has: '총운반비', no: name }); }
      for (const l of left.values()) for (const q of l) out.push({ q, has: name, no: '총운반비' });
    }
    return out;
  }
  /** 일지 시트 이름 → 그 시트의 날짜들 ['YYYY-MM-DD']. '26년12월25일(금)_26일(토)' · '26년5월22~25일(…)' · '26년08월15일(토)-18일(화)'. 날짜 시트가 아니거나 없는 날짜면 [] */
  function journalDays(name) {
    const n = sq(name).replace(/\([^)]*\)*/g, ''), m = /^(\d\d)년(\d{1,2})월/.exec(n); if (!m) return [];
    let yr = 2000 + +m[1]; const out = [], day = (mo, d) => { const x = new Date(Date.UTC(yr, mo - 1, d)); return x.getUTCMonth() === mo - 1 && x.getUTCDate() === d ? x.toISOString().slice(0, 10) : ''; };
    let mo = +m[2], sep = '', rest = n.slice(m[0].length), p;
    while (rest) {
      if (!(p = /^([_,~-])?(?:(\d{1,2})월)?(\d{1,2})일?/.exec(rest))) return [];
      if (out.length && !p[1]) return []; if (p[2]) { if (mo === 12 && +p[2] === 1) yr++; mo = +p[2]; } sep = p[1]; const d = day(mo, +p[3]); if (!d || (out.length && d <= out.at(-1))) return [];
      if (sep === '~' || sep === '-') for (let x = Date.parse(out.at(-1)) + 864e5, i = 0; x < Date.parse(d); x += 864e5) { if (++i > 10) return []; out.push(new Date(x).toISOString().slice(0, 10)); }
      out.push(d); rest = rest.slice(p[0].length);
    }
    return out;
  }
  const api = { monthOf, journalDays, sheetRows, ledger, made, FR_KEYS, FR_WHAT, freight, freightDiff };
  if (typeof module === 'object' && module.exports) module.exports = api; else root.DayBook = api;
})(this);
