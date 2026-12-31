/* 남을 재고(설계 78): 생산일보의 재고에서 아직 안 적힌 출고를 뺌. 화면 코드 없음, 쓰기 없음. 시험은 tests/stockleft.test.js */
(function (root) {
  'use strict';
  const sq = v => String(v ?? '').replace(/\s/g, ''), KG = 20;   // 첫 회사 액상 한 말·한 세트
  /** 표기 차이만 없앤 이름: 띄어쓰기·-·괄호·몰탈/모르타르·벽체용/벽·코팅제/코팅재 */
  const key = t => sq(String(t ?? '').normalize('NFKC')).toUpperCase().replace(/[-_]/g, '').replace(/몰탈/g, '모르타르').replace(/벽체용?/g, '벽').replace(/바닥용/g, '바닥').replace(/[(<]바[)>]/g, '바닥')
    .replace(/(코팅|방청)[재제]/g, (_, a) => a + (a === '코팅' ? '재' : '제')).replace(/무라벨/g, '무지').replace(/모르타르/g, '').replace(/[()<>[\],.]/g, '');
  const LIQ = ['말', '세트'], DRY = ['톤', '포', 'kg'], near = (a, b) => Math.abs(a - b) < 1e-6 * Math.max(1, Math.abs(a), Math.abs(b)), r3 = n => Math.round(n * 1000) / 1000;
  const addDay = (d, n) => new Date(Date.parse(d + 'T00:00:00Z') + n * 864e5).toISOString().slice(0, 10), isDay = d => /^\d{4}-\d\d-\d\d$/.test(d || '');

  /** 정식명 찾기. names: ledger_names, aliases: ledger_aliases → (종류, 글) → [정식명] 확정된 것만. 준이 이은 별칭이 있으면 그것만 */
  function book(names, aliases) {
    const ok = new Map((names || []).filter(n => n.status === '확정').map(n => [n.id, n])), by = new Map(), al = new Map(), put = (m, k, v) => { if (!m.has(k)) m.set(k, new Set()); m.get(k).add(v); }, low = t => sq(t).toLowerCase();
    ok.forEach(n => { put(by, n.kind + '|' + low(n.name), n); put(al, n.id, n.name); });
    const mine = new Map(); (aliases || []).forEach(a => { const n = ok.get(a.name_id); if (!n) return; put(a.approved_by === '준' ? mine : by, n.kind + '|' + low(a.alias), n); put(al, n.id, a.alias); });
    return { find: (kind, t) => [...(mine.get(kind + '|' + low(t)) || by.get(kind + '|' + low(t)) || [])], all: n => [...al.get(n.id)] };
  }

  /** 재고표 줄마다 찾을 열쇠. s = BookRead.stock 결과 */
  function index(s, find) {
    const own = new Map(), dry = s.dry.map((d, i) => ({ ...d, i, k: key(d.name) }));
    dry.forEach(d => { d.sheets = new Set(d.fs.filter(f => f.sheet).map(f => key(sq(f.sheet).replace(new RegExp('^' + f.f + '[-_]'), '')))); d.sheets.forEach(k => own.set(k, (own.get(k) || new Set()).add(d.i))); });
    dry.forEach(d => { d.sheets = new Set([...d.sheets].filter(k => own.get(k).size === 1)); });   // 여러 줄이 함께 쓰는 시트 이름은 못 씀
    return { dry, wet: s.wet.map((w, i) => ({ ...w, i, k: key(w.name) })) };
  }
  // 노트북 프로그램과 같은 갈래. [적힌 이름, 재고표 이름]
  const LIQUID = [[/유성/, /유성/], [/방청|-S($|\()/i, /방청/], [/구체강화제/, /구체강화제/], [/프라이머|하도|-PM?($|\()/i, /프라이머/]], POWDER = [[/바탕조정재|퍼티|PUTTY/i, /바탕조정재/], [/^(폴리머|흰|백색무지|무지|모르타르\(?무지|몰탈\(?무지)/, /무지/]];
  const EXTRA = /샘플|빈말통|라벨지(?!X)/i;   // 재고로 안 세는 부자재
  const kin = (rows, map, n) => { const r = map.find(([a]) => a.test(sq(n))); return r ? rows.filter(w => r[1].test(sq(w.name))) : null; };
  function liquid(rows, texts) {   // #번호(색 이름이 붙은 프라이머는 프라이머) → 유성 → 방청제 → 구체강화제 → 프라이머
    for (const t of texts) {
      const n = String(t).normalize('NFKC'), m = /#\s*(\d+|[가-힣]+)/.exec(n); let l = null;
      if (m && !(/프라이머/.test(n) && !/^\d/.test(m[1]))) l = rows.filter(w => /^\d/.test(m[1]) ? new RegExp('#' + m[1] + '(?!\\d)').test(sq(w.name)) : sq(w.name).includes(m[1])); else l = kin(rows, LIQUID, n);
      if (l && l.length) return l;
    }
    return [];
  }
  const stem = k => (/^([A-Z]+\d+)(벽|바닥)?$/.exec(k) || [])[1];   // 'AB-100(벽체)' → 'AB100'
  const seatOk = r => { const m = /^([가-힣]{2})[-_]/.exec(r.sheet || ''); return !!r.sheet && (!m || m[1] === r.f); };   // 다른 공장 이름이 붙은 시트를 가리키는 칸은 안 씀
  /** 품목 → {row} 또는 {no: 까닭} */
  function match(X, B, it) {
    const wet = LIQ.includes(it.unit), rows = wet ? X.wet : X.dry, t = it.product || '', k = key(t), of = B.find('제품', t), texts = [t, ...of.map(n => n.name)], one = l => l.length === 1 ? { row: l[0] } : { no: `${l.map(x => `'${x.name}'`).join(', ')} 가운데 어느 것인지 몰라요` };
    if (!sq(t)) return { no: '제품 이름이 비었어요' }; if (EXTRA.test(sq(t))) return { no: '재고로 세지 않는 부자재예요' };
    let l = rows.filter(x => x.k === k); if (l.length) return one(l);
    const ks = new Set(of.flatMap(n => B.all(n)).map(key)); l = rows.filter(x => ks.has(x.k)); if (l.length) return one(l);
    if (wet) l = liquid(rows, texts); else {
      const w = new Set(texts.map(key)); l = rows.filter(x => [...x.sheets].some(s => w.has(s)));
      if (!l.length) l = rows.filter(x => [...w].some(k => x.k === k + '벽' || x.k === k + '바닥'));   // 벽·바닥을 안 적은 이름: 재고표에 하나뿐일 때만
      for (const n of texts) if (!l.length) l = kin(rows, POWDER, n) || [];
      if (!l.length) { const st = new Set([...w].map(stem).filter(Boolean)); if (st.size) l = rows.filter(x => { const m = /^([A-Z]+\d+)([가-힣]+)$/.exec(x.k); return m && st.has(m[1]) && !/^(벽|바닥)$/.test(m[2]); }); }   // 재고표에는 벽·바닥 대신 거래처가 적힌 줄
    }
    return l.length ? one(l) : { no: '재고표에서 같은 이름을 못 찾았어요' };
  }

  /** books: {a: {s, rows: 시트 → BookRead.rows 결과}|null, b: …}. b가 null 이면 그 장부를 못 읽은 것.
      jobs: [{id, company, factory, load_date, arrive_date, items: [{product, unit, qty}], put: 장부에 들어감}] · cos: {a: [회사 이름], b: 묶음 이름} · bagKg(제품) → 포당 kg 또는 null */
  function calc({ books, jobs, names, aliases, cos, today, bagKg }) {
    const B = book(names, aliases), X = {}, out = {}, lists = { late: [], ask: [], lost: [] }, used = new Set(), cache = {}, todo = [];
    for (const c of ['a', 'b']) if (books[c]) {
      X[c] = index(books[c].s); out[c] = [];
      X[c].dry.forEach(d => d.fs.forEach(f => out[c].push({ id: `${c}d${d.i}|${f.f}`, k: 'd:' + d.name, name: d.name, f: f.f, sheet: f.sheet, u: '톤', per: 1000, now: f.v / 1000 })));
      X[c].wet.forEach(w => { if (!w.src) out[c].push({ id: `${c}w${w.i}`, k: 'w:' + w.name, name: w.name, f: '', sheet: w.sheet, u: w.u, per: w.kg ? KG : w.kg === false ? 1 : null, now: w.v }); });
      out[c].forEach(r => Object.assign(r, { go: 0, late: 0, ask: 0 }));
    }
    const co = n => { const l = [n, ...B.find('업체', n).map(x => x.name)].map(sq); return cos.b && l.some(x => x.startsWith(sq(cos.b))) ? 'b' : (cos.a || []).some(y => l.some(x => x.startsWith(sq(y)))) ? 'a' : ''; };
    const lines = (c, s) => cache[c + s] = cache[c + s] || ((books[c].rows(s) || { rows: [] }).rows.filter(x => x.o).map(x => ({ ...x, id: `${c}!${s}!${x.r}` })));
    const seat = (c, s) => {   // 날짜 없는 줄의 자리 = 위 줄 날짜와 아래 줄 날짜 사이
      const k = 'seat' + c + s; if (cache[k]) return cache[k]; const all = (books[c].rows(s) || { rows: [] }).rows, m = new Map(); let up = ''; all.forEach(x => { if (x.day) up = x.day; else m.set(x.r, [up, '9999-12-31']); });
      let dn = '9999-12-31'; all.slice().reverse().forEach(x => { if (x.day) dn = x.day; else m.get(x.r)[1] = dn; }); return cache[k] = m;
    };
    const year = c => +(/(20\d\d)년/.exec(books[c].s.title) || [])[1] || 0;
    for (const j of jobs) {
      const c = co(j.company || ''), items = j.items || [];
      for (const it of items.length ? items : [{}]) {
        const e = { j: j.id, it, t: items.length ? `${it.product || '제품 없음'} ${it.qty ?? ''}${it.unit || ''}` : '품목 없음', load: j.load_date || '', day: j.arrive_date || '' }, lost = w => lists.lost.push({ ...e, w }), ask = (w, r, n) => { lists.ask.push({ ...e, w, row: r && r.id }); if (r && n > 0) r.ask = r3(r.ask + n); };
        if (/입고/.test(j.company || '')) { ask('입고로 보여요'); continue; }
        if (!c) { lost(j.company ? `'${j.company}'이 어느 생산일보인지 몰라요` : '회사가 비었어요'); continue; }
        if (!books[c]) continue;   // 화면에 '생산일보를 못 읽음'이 이미 보임
        const q = Number(it.qty), wet = LIQ.includes(it.unit); if (!(q > 0) || !it.unit) { ask('수량이 비었어요'); continue; }
        if (!wet && !DRY.includes(it.unit)) { ask(`단위 '${it.unit}'를 몰라요`); continue; }
        const m = match(X[c], B, it); if (m.no) { lost(m.no); continue; }
        let r, d = c; if (wet && m.row.src) {   // 다른 회사 장부에서 끌어온 칸
          d = c === 'a' ? 'b' : 'a'; if (!books[d] || !m.row.src.name) { ask('이어진 다른 회사 장부를 못 읽었어요'); continue; }
          r = out[d].find(x => x.k === 'w:' + m.row.src.name); if (!r) { lost('이어진 재고 줄을 못 찾았어요'); continue; }
        } else if (wet) r = out[c].find(x => x.id === `${c}w${m.row.i}`);
        else { if (!j.factory) { ask('공장이 비었어요'); continue; } r = out[c].find(x => x.id === `${c}d${m.row.i}|${j.factory}`); if (!r || !seatOk(r)) { lost(`재고표 '${m.row.name}'에 ${j.factory} 칸이 없어요`); continue; } }
        if (wet && r.u !== it.unit) { ask(`재고표는 ${r.u}, 여기는 ${it.unit}이에요`, r); continue; }
        if (!r.sheet || r.per == null) { ask('재고표에서 단위를 못 정했어요', r); continue; }
        const bag = it.unit === '포' ? Number(bagKg(it.product, B.find('제품', it.product).map(n => n.name))) : 0; if (it.unit === '포' && !(bag > 0)) { ask('한 포가 몇 kg인지 몰라요', r); continue; }
        const kg = wet ? q * r.per : it.unit === '톤' ? q * 1000 : it.unit === '포' ? q * bag : q, n = r3(kg / r.per);
        if (!isDay(j.arrive_date) || !isDay(j.load_date)) { ask(isDay(j.arrive_date) ? '상차일이 비었어요' : '도착일이 비었어요', r, n); continue; }
        if (year(d) && +j.arrive_date.slice(0, 4) < year(d)) { ask(`${year(d)}년 장부보다 앞 해의 출고예요`, r, n); continue; }
        todo.push({ e, r, d, kg, n, ask, put: !!j.put, row: m.row, wet });
      }
    }
    todo.sort((a, b) => b.put - a.put || a.e.load.localeCompare(b.e.load));
    const free = (c, s) => lines(c, s).filter(x => !used.has(x.id)), same = (x, t) => x.day === t.e.day && near(x.o, t.kg);
    const left = todo.filter(t => { const x = free(t.d, t.r.sheet).find(x => same(x, t)); if (x) used.add(x.id); return !x; });
    for (const t of left) {
      const oth = t.wet ? null : t.row.fs.filter(f => f.sheet && f.f !== t.r.f).map(f => [f.f, free(t.d, f.sheet).find(x => same(x, t))]).find(x => x[1]);
      if (oth) { t.ask(`${oth[0]} 시트 ${oth[1].r}줄에 같은 날짜·수량이 있어요`, t.r, t.n); continue; }
      const lo = addDay(t.e.day, -2), hi = addDay(t.e.day, 2), x = free(t.d, t.r.sheet).find(x => { if (x.day) return x.day >= lo && x.day <= hi; const p = seat(t.d, t.r.sheet).get(x.r); return p[0] <= hi && p[1] >= lo; });
      if (x) { t.ask(`${t.r.sheet} 시트 ${x.r}줄(${x.day ? +x.day.slice(5, 7) + '/' + +x.day.slice(8) : '날짜 없음'}, ${r3(x.o / t.r.per)}${t.r.u})이 이 출고일 수 있어요`, t.r, t.n); continue; }
      const k = t.e.load >= today ? 'go' : 'late'; t.r[k] = r3(t.r[k] + t.n); if (k === 'late') lists.late.push({ ...t.e, w: `${t.r.sheet} 시트에 없어요`, row: t.r.id });
    }
    for (const c of Object.keys(out)) out[c].forEach(r => { r.left = r3(r.now - r.go - r.late); r.short = r.left < 0; r.now = r3(r.now); });
    return { rows: out, ...lists };
  }
  const api = { calc, key, book, index, match, seatOk };
  if (typeof module === 'object' && module.exports) module.exports = api; else root.StockLeft = api;
})(typeof self !== 'undefined' ? self : this);
