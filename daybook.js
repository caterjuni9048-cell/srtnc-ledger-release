/* 날짜별 출고·생산 읽기(설계 79). 올라온 장부 엑셀을 읽기만 함. */
(function (root) {
  const R = typeof module === 'object' && module.exports ? require('./bookread.js') : null;
  const sq = v => String(v ?? '').replace(/\s/g, ''), words = v => String(v ?? '').replace(/\s+/g, ' ').trim();
  const col = n => { let s = ''; for (; n; n = (n - 1) / 26 | 0) s = String.fromCharCode(65 + (n - 1) % 26) + s; return s; };
  const XC = a => [...a].reduce((n, c) => n * 26 + c.charCodeAt(0) - 64, 0);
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
    const no = H['송장번호'] || memo.shift(), notes = memo.concat(H['특이사항'] || []), ship = H['상차일'] || H['출고일'], arr = H['하차일'] || H['도착일']; let from = H['상차지'] || H['출고공장'];
    if (H['송장번호'] && H['연락처']) {   // 상차지와 그 옆 비고는 머리글이 비어 있는 시트가 많음(노트북 edit_core.Ship 과 같은 규칙)
      const i = XC(H['연락처']) + 1, blank = k => !sq(val(col(k), head)); if (!from && blank(i)) from = col(i); if (from === col(i) && notes.length < 2 && blank(i + 1)) notes.push(col(i + 1));
    }
    const C = { no, note1: memo[0] || '', note2: notes.find(c => c !== memo[0]) || '', place: H['납품장소'] || '', site: H['현장명'] || '', who: H['받는사람'] || '', phone: H['연락처'] || '', from: from || '' }, top = { head, cols: C, name: k => C[k] ? words(val(C[k], head)).replace(/(.) (?=.$)/, '$1') : '' };
    if (!H['품목'] || !H['수량'] || !ship) return null;
    let max = 0; for (const k of cells.keys()) { const r = +k.replace(/^[A-Z]+/, ''); if (r > max) max = r; }
    const box = {}; for (const g of b.cells(sheet).merges || []) if (g.a.r > head && g.b.r - g.a.r < 100) for (let c = g.a.c; c <= g.b.c; c++) for (let r = g.a.r; r <= g.b.r; r++) box[col(c) + r] = col(g.a.c) + g.a.r;
    const up = (c, r) => { if (!c) return ''; const k = box[c + r]; return k ? val(/^[A-Z]+/.exec(k)[0], k.replace(/^[A-Z]+/, '')) : val(c, r); };   // 합친 칸은 왼쪽 위 값
    const out = [], year = monthOf(sheet).slice(0, 4); let p = null;
    for (let r = head + 1; r <= max; r++) {
      const at = c => c ? val(c, r) : '', item = words(at(H['품목'])), qty = at(H['수량']), unit = words(at(H['단위']));
      if (!item || (typeof qty !== 'number' && !unit)) continue;
      const q = { r, sheet, item, unit, qty: typeof qty === 'number' ? qty : null, place: words(at(H['납품장소'])), no: words(at(no)), ship: iso(b, at(ship)), arr: iso(b, at(arr)), who: words(at(H['받는사람'])), from: words(at(from)), n1: words(at(C.note1)), n2: words(at(C.note2)), site: words(at(C.site)), phone: words(at(C.phone)), top, note: notes.map(c => words(at(c))).filter(Boolean).join(' · ') };
      const m = +up('A', r), d = +up('B', r);
      if (!q.no) q.no = words(up(no, r));   // 합친 칸의 아래쪽 줄: 윗줄과 같은 번호면 한 건
      // 둘째 줄부터는 합쳐진 칸이라 비어 있음: 바로 윗줄과 같은 번호(또는 번호·월 없음)일 때만 물려받음
      if (p && r - p.r <= 2 && (q.no ? q.no === p.no : !val('A', r))) { for (const k of ['no', 'place', 'who', 'from', 'ship', 'arr']) if (!q[k]) q[k] = p[k]; q.one = p.one || p.r; }
      else {   // 앞 건과 칸을 함께 쓰는 줄(합친 날짜·비고)도 그 칸의 글을 읽음
        if (!q.ship) q.ship = iso(b, up(ship, r)); if (!q.arr) q.arr = iso(b, up(arr, r));
        for (const [k, c] of [['place', C.place], ['who', C.who], ['phone', C.phone], ['from', C.from], ['site', C.site], ['n1', C.note1], ['n2', C.note2]]) if (!q[k]) q[k] = words(up(c, r));
        if (!q.note) q.note = [q.n1, q.n2].filter(Boolean).join(' · ');
      }
      q.m = m || (q.one ? p.m : 0); q.d = d || (q.one ? p.d : 0);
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
    for (const [sheet, x] of sheets) { const q = Rd.rows(b, sheet); if (!q || q.put !== '생산') continue; for (const r of q.rows) if (r.day && typeof r.i === 'number' && r.i > 0) out.push({ day: r.day, sheet, r: r.r, item: x.name, factory: x.f, unit: x.u, qty: r.i, stock: typeof r.s === 'number' ? r.s : null }); }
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
    const rows = [], top = { head, cols: { no: H.no || '', memo: H.memo || '', car: H.car, tons: H.tons || '', fare: H.fare }, by: H.by || '' }; let end = 0;
    for (let r = head + 1; r <= max; r++) {
      if (sq(val('A', r)) === '합계') { end = r; break; }
      const at = k => H[k] ? val(H[k], r) : '', t = k => words(at(k));
      if (!t('item') && !t('ship') && !t('no')) continue;
      const fare = at('fare');
      rows.push({ r, sheet, top, co: t('co'), ship: iso(b, at('ship')), arr: iso(b, at('arr')), item: t('item'), no: t('no'), route: t('route') || [t('from'), t('to')].filter(Boolean).join(' → '), tons: t('tons'), car: t('car'), fare: typeof fare === 'number' ? fare : null, fareText: typeof fare === 'number' ? '' : words(fare), by: t('by'), memo: t('memo') });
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
  // ---- 앱에서 줄 고치기(설계 90). 장부 파일의 줄에 앱에서 고친 것을 덧입힘. 화면 코드 없음 ----
  const ED_KIND = {
    out: { kind: '출고', on: { no: 'no', note1: 'n1', note2: 'n2', place: 'place', site: 'site', who: 'who', phone: 'phone', from: 'from' }, same: ['sheet', 'm', 'd', 'qty', 'no', 'item', 'place'] },
    fr: { kind: '운반비', on: { no: 'no', memo: 'memo', car: 'car', tons: 'tons', fare: 'fare' }, same: ['ship', 'arr', 'item', 'no', 'car'] } };
  const ED_WAIT = ['대기', '교체중', '확인 필요', '실패', '사본만'], edT = v => sq(v), edFare = v => { const t = String(v ?? '').replace(/[,\s]/g, '').replace(/원$/, ''); return /^(0|[1-9]\d{0,11})(\.\d{1,4})?$/.test(t) ? +t : null; };
  const edGet = (k, q, f) => k === 'fr' && f === 'fare' ? (q.fare != null ? String(q.fare) : q.fareText || '') : String(q[ED_KIND[k].on[f]] ?? '');
  function edSet(k, q, f, v) { if (k === 'fr' && f === 'fare') { q.fare = edFare(v); q.fareText = q.fare == null ? words(v) : ''; } else q[ED_KIND[k].on[f]] = words(v); if (k === 'out') q.note = [q.n1, q.n2].filter(Boolean).join(' · '); }
  /** 서버에 보낼 그 줄의 열쇠 */
  const edKey = (k, rel, q) => k === 'out' ? { rel, sheet: q.sheet, r: q.r, m: q.m, d: q.d, qty: q.qty, no: q.no, item: q.item, place: q.place, ship: q.ship, arr: q.arr, from: q.from }
    : { rel, sheet: q.sheet, r: q.r, ship: q.ship, arr: q.arr, item: q.item, no: q.no, car: q.car, memo: q.memo, tons: q.tons, fare: edGet(k, q, 'fare') };
  /** 장부 줄 + 앱의 고침 → 새 줄들. 파일보다 나중에 들어간 고침은 덧입히고(q.last), 안 끝난 것은 q.ed 로 달아 둠(값은 장부 그대로) */
  function edited(k, rel, rows, list, fileAt) {
    const K = ED_KIND[k], out = rows.map(q => ({ ...q })), is = (q, e, no) => e.key.rel === rel && K.same.every(f => edT(f === 'no' ? q.no : q[f]) === edT(f === 'no' ? no : e.key[f]));
    const hit = (e, no) => { const l = out.filter(q => !q.one && is(q, e, no)); return k === 'out' ? (l.length > 1 ? l.filter(q => q.r === e.key.r) : l) : l.length > 1 && new Set(l.map(q => q.sheet)).size < l.length ? l.filter(q => q.sheet === e.key.sheet && q.r === e.key.r) : l; };
    for (const e of (list || []).slice().sort((a, b) => String(a.at).localeCompare(String(b.at)))) {
      const now = 'no' in e.sets ? e.sets.no : e.key.no, done = e.status === '들어감', fresh = done && !(Date.parse(fileAt) >= Date.parse(e.done_at));
      if (e.kind === K.kind) {
        if (ED_WAIT.includes(e.status)) { for (const q of hit(e, e.key.no)) q.ed = e; continue; }
        if (!done) continue;
        let l = fresh ? hit(e, e.key.no) : []; if (!l.length) l = hit(e, now);
        for (const q of l) {
          q.last = e; if (!fresh) continue;
          for (const [f, v] of Object.entries(e.sets)) if (edT(edGet(k, q, f)) === edT(e.was[f]) || (f === 'fare' && edFare(edGet(k, q, f)) === edFare(e.was[f]))) { const old = q.no; edSet(k, q, f, v); if (k === 'out' && f === 'no') for (const p of out) if (p.one === q.r && p.sheet === q.sheet && p.no === old) p.no = q.no; }
        }
      } else if (k === 'fr' && fresh && 'no' in e.sets && ((e.result || {}).done || []).some(x => x.role === 'fr')) for (const q of out) if (q.ship === e.key.ship && q.arr === e.key.arr && edT(q.no) === edT(e.key.no)) q.no = words(e.sets.no);
    }
    return out;
  }
  // ---- 운반비에서 고칠 칸·확인할 칸(설계 118). 띠의 수와 표의 칠이 모두 이 결과를 씀 ----
  const FR_ASK = { by: '물류업체', car: '차량번호', tons: '톤수', no: '송장번호' };
  /** f = 운반비 시트들, o = { fare 금액을 볼 달인지, diff freightDiff 결과 } → Map(줄 → { fix, ask, wait }). fix: 'fare'|'diff', wait: 걸어 둔 고침이 채울 칸. 걸린 것이 없는 줄은 안 나옴 */
  function freightSpots(f, o = {}) {
    const S = f.sheets, key = q => [q.ship, q.no, q.car, q.item].map(sq).join('|'), out = new Map(), at = q => q.sheet + '|' + q.r, off = new Set((o.diff || []).map(d => at(d.q)));
    const pk = S.pk && new Set(S.pk.rows.map(key)), parcel = q => pk ? (S.pk.sheet === q.sheet || pk.has(key(q))) : /택배|화물/.test(q.by);
    for (const s of Object.values(S)) for (const q of s.rows) {
      const e = q.ed, run = e && ['대기', '교체중'].includes(e.status), to = k => run && k in e.sets ? e.sets[k] : null, x = { fix: [], ask: [], wait: [] };
      if (o.fare && q.fare == null) (edFare(to('fare')) != null ? x.wait : x.fix).push('fare');
      if (off.has(at(q))) x.fix.push('diff');
      for (const k of Object.keys(FR_ASK)) if (q.top && (k === 'by' ? q.top.by : q.top.cols[k]) && !sq(q[k]) && (k === 'by' || !parcel(q))) (sq(to(k)) ? x.wait : x.ask).push(k);
      if (x.fix.length || x.ask.length || x.wait.length) out.set(q, x);
    }
    return out;
  }
  // ---- 비고 글씨색(설계 110). 노트북 ledger_core.hot 과 같은 규칙(tests/memo_hot.json 으로 함께 시험) ----
  const NUM_ = String.raw`[^/,]*[^\s/,\d-]\s*-\s?\d+(?:\s*,\s*-\d+)*(?![\d.])(?:\s*<[^<>/\s]+>)?`, AMT_ = String.raw`[\d,.]+\s*(?:톤|말|포|세트|set|kg|장|통|box)`;
  const USUAL = new RegExp(String.raw`^(?:${NUM_}|약?\s*${AMT_}(?:\s*생산\s*완료)?|입고\s*(?:\(\s*${AMT_}\s*\)|${AMT_}|확인)?|\S+\s입고|\S*물류|\S*(?:화물|택배)(?:\(\S+?\))?(?:\s\S+\d+)?)$`, 'i'), SELF = new Set();   // 회사 이름은 코드에 안 적음(공개 저장소): 공장·물류회사 이름은 usual 로 받음
  const NEWS = /송장|라벨|반품|회수|회차|오류|확인|변경|취소|추가|잔량|마무리|주의|누락|파손|대체|대신|재고|없음|없이/;
  /** 비고 글을 빨갛게 보일지. memo = 글이 있으면 늘, mix = 늘 적히는 글(번호·실은 양·물류회사)만 있으면 아님, desc = 챙길 말이 있을 때만 */
  function hot(text, mode = 'mix') {
    const s = typeof text === 'string' ? text.trim() : ''; if (!s.replace(/[\s`']/g, '') || /^=/.test(s)) return false;
    if (mode === 'memo') return true; if (mode === 'desc') return NEWS.test(s);
    return s.split(/\s*\/\s*/).some(t => { const m = /^(.*-\s?\d+)\s*\(([^()\d]+)\)$/.exec(t); if (m && !NEWS.test(m[2])) t = m[1]; return !!t && !SELF.has(t) && (!USUAL.test(t) || (NEWS.test(t) && !/^입고\s*확인$/.test(t))); });
  }
  /** 늘 적히는 공장·물류회사 이름(서버 설정과 장부에서 읽은 것) */
  function usual(names) { for (const n of names || []) if (typeof n === 'string' && n.trim()) SELF.add(n.trim()); }
  // ---- 한 출고가 다른 장부에도 있는지(설계 132): 총출고·업체별·공장 장부의 줄을 파일에서 읽어 견줌. 읽기만 함 ----
  const LIQ = /프라이머|코트|코팅|방청|강화제|라벨|지대|말통/, noKey = v => String(v ?? '').normalize('NFKC').replace(/\s/g, '').replace(/[‐-―−ー~]/g, '-').toUpperCase(), itKey = v => noKey(v).replace(/몰탈/g, '모르타르').replace(/제(?=\(|<|$)/g, '재');
  /** 그 시트의 출고 줄 → {head, years: [적힌 해], rows: [{sheet, r, item, qty, unit, no, m, d, arr, year}]}. 출고내역 모양이 아니면 null */
  function traceSheet(b, sheet) {
    const S = b.cells(sheet); if (!S) return null; const cells = S.cells, val = (c, r) => { const x = cells.get(c + r); return x ? x.v : ''; };
    let head = 0; for (let r = 1; r < 20; r++) if (sq(val('A', r)) === '월' && sq(val('B', r)) === '일') { head = r; break; } if (!head) return null;
    const H = {}; for (let i = 1; i <= 60; i++) { const n = sq(val(col(i), head)); if (n && !H[n]) H[n] = col(i); } if (!H['품목'] || !H['수량'] || !H['납품장소']) return null;
    const no = H['송장번호'] || H['비고'], arr = H['하차일'] || H['도착일'], box = {}; let max = 0; for (const k of cells.keys()) { const r = +k.replace(/^[A-Z]+/, ''); if (r > max) max = r; }
    for (const g of S.merges || []) if (g.a.r > head && g.b.r - g.a.r < 100) for (let c = g.a.c; c <= g.b.c; c++) for (let r = g.a.r; r <= g.b.r; r++) box[col(c) + r] = [col(g.a.c), g.a.r];
    const up = (c, r) => !c ? '' : box[c + r] ? val(...box[c + r]) : val(c, r), rows = [], years = []; let year = 0, p = null;
    for (let r = head + 1; r <= max; r++) {
      const y = /^(20\d\d)년$/.exec(sq(val('A', r)) || sq(val(H['품목'], r))); if (y) { year = +y[1]; years.push(year); p = null; continue; }
      const item = words(val(H['품목'], r)), qty = val(H['수량'], r); if (!item || typeof qty !== 'number') continue;
      const q = { sheet, r, item, qty, unit: words(val(H['단위'] || 'D', r)), no: words(up(no, r)), m: +up('A', r) || 0, d: +up('B', r) || 0, arr: iso(b, up(arr, r)), year };
      if (p && r - p.r <= 2 && !val('A', r) && (!q.no || q.no === p.no)) for (const k of ['no', 'm', 'd', 'arr']) if (!q[k]) q[k] = p[k];
      rows.push(q); p = q;
    }
    return { head, years, rows };
  }
  /** 장부 한 권에서 견줄 시트들. only = 시트 이름 고르는 함수 */
  function traces(b, only) {
    const sheets = new Map(); for (const n of b.names) if (!only || only(sq(n))) { const t = traceSheet(b, n); if (t) sheets.set(n, t); }
    if (!sheets.size) throw new Error('출고내역 시트를 못 읽었어요'); return sheets;
  }
  /** 월별 줄들의 짝 → Map(줄 → {s: '있음'|'다름'|'없음', t 짝 줄, why}). 한 줄은 한 번만 짝이 됨. q.was = 앱에서 번호를 고친 줄의 옛 번호 */
  function mates(rows, sheets) {
    const out = new Map(), used = new Set(), all = [...sheets.values()].flatMap(s => s.rows.map(t => ({ t, k: noKey(t.no), i: itKey(t.item), ys: s.years }))), md = s => s ? `${+s.slice(5, 7)}/${+s.slice(8, 10)}` : '';
    const yearOf = q => +(q.arr || q.ship).slice(0, 4), yr = (x, q) => x.t.arr ? +x.t.arr.slice(0, 4) === yearOf(q) : !x.t.year || x.t.year === yearOf(q) || (!x.ys.includes(yearOf(q)) && x.t.year < yearOf(q));
    const day = (x, q) => x.t.arr && x.t.arr === q.arr || `${x.t.m}/${x.t.d}` === md(q.arr) || !!q.m && x.t.m === q.m && x.t.d === q.d, nos = q => [q.no, q.was].filter(Boolean).map(noKey), same = (x, q) => x.t.qty === q.qty && day(x, q) && yr(x, q);
    for (const tight of [true, false]) for (const q of rows) {
      if (out.has(q)) continue; const ns = nos(q), i = itKey(q.item);
      const l = all.filter(x => !used.has(x) && (ns.length ? ns.includes(x.k) : !x.k && tight) && (!tight || x.i === i) && same(x, q)); if (!l.length) continue;
      const x = l.sort((a, b) => b.t.year - a.t.year || a.t.r - b.t.r)[0]; used.add(x); out.set(q, { s: '있음', t: x.t });
    }
    for (const q of rows) {
      if (out.has(q)) continue; const ns = nos(q), i = itKey(q.item), at = Date.parse(q.arr), when = x => x.t.arr || `${yearOf(q)}-${String(x.t.m).padStart(2, '0')}-${String(x.t.d).padStart(2, '0')}`, far = x => Math.abs(Date.parse(when(x)) - at) / 864e5;
      const l = all.filter(x => !used.has(x) && ns.includes(x.k) && yr(x, q) && far(x) <= 15 && x.i === i).sort((a, b) => far(a) - far(b) || (a.t.qty !== q.qty) - (b.t.qty !== q.qty)), x = l[0]; if (!x) { out.set(q, { s: '없음' }); continue; }
      used.add(x); const why = []; if (!day(x, q)) why.push(`도착 ${x.t.m}/${x.t.d}`); if (x.t.qty !== q.qty) why.push(`${x.t.qty.toLocaleString('ko-KR')} ${x.t.unit}`.trim()); out.set(q, { s: '다름', t: x.t, why: why.join(' · ') });
    }
    return out;
  }
  /** 공장 장부에 원래 안 적는 것(액상·부자재)으로 보이는지 */
  const wetLine = q => /말|세트|set|통|ea|장/i.test(q.unit || '') || LIQ.test(sq(q.item));
  const api = { traces, traceSheet, mates, wetLine, noKey, hot, usual, FR_ASK, freightSpots, ED_KIND, edGet, edKey, edited, edFare, monthOf, journalDays, sheetRows, ledger, made, FR_KEYS, FR_WHAT, freight, freightDiff };
  if (typeof module === 'object' && module.exports) module.exports = api; else root.DayBook = api;
})(this);
