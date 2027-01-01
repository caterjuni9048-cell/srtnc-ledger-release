/* 생산일보 읽기(설계 72): xlread.js 가 읽은 장부에서 재고 총괄표의 제품 순서와 제품 시트의 줄을 꺼냄. 화면 코드 없음, 쓰기 없음. 시험은 tests/bookread.test.js */
(function (root) {
  'use strict';
  const X = typeof module === 'object' && module.exports ? require('./xlread.js') : root.XlRead;
  const STOCK = '재고총괄', MID = [STOCK, '총괄'], sq = v => String(v ?? '').replace(/\s/g, ''), ref = (c, r) => X.colName(c) + r;
  const split = a => { const m = /^\$?([A-Z]+)\$?(\d+)$/.exec(a); return m ? { c: X.colNo(m[1]), r: +m[2] } : null; };
  const byName = (b, n) => b.names.find(x => sq(x) === n), val = x => x && x.k ? x.v : null, numOf = x => x && x.k === 'n' ? x.v : null, words = x => String(val(x) ?? '').replace(/\s+/g, ' ').trim();
  const near = (a, b) => Math.abs(a - b) < 1e-6 * Math.max(1, Math.abs(a), Math.abs(b));

  /** 칸의 식. 묶음 식의 뒤쪽 칸이면 앞 칸 식을 옮긴 만큼 밀어서 */
  function formula(t, at) {
    const x = t.cells.get(at); if (!x || !x.f) return ''; if (x.f !== '?') return x.f; if (x.si == null) return '';
    t.heads = t.heads || new Map([...t.cells].filter(([, y]) => y.si != null && y.f !== '?').map(([k, y]) => [y.si, k])); const h = t.heads.get(x.si); if (!h) return '';
    const p = split(h), dc = x.c - p.c, dr = x.r - p.r;
    return t.cells.get(h).f.split(/("[^"]*"|'(?:[^']|'')*'!?)/).map((s, i) => i % 2 ? s : s.replace(/(^|[^A-Za-z0-9_.가-힣])(\$?)([A-Z]{1,3})(\$?)(\d+)(?![\w(!])/g, (_, q, a, c, d, r) => q + a + (a ? c : X.colName(X.colNo(c) + dc)) + d + (d ? r : +r + dr))).join('');
  }
  const ONE = /^\+?(?:(?:'((?:[^']|'')+)'|([^'!\[\]()+*\/,:]+))!)?(\$?[A-Z]+\$?\d+)(?:\/\d+)?$/, OUT = /^\+?'?\[(\d+)\]([^'!]+)'?!(\$?[A-Z]+\$?\d+)$/;
  /** 총괄표의 칸이 결국 어느 제품 시트를 보는지. {sheet, at} · 다른 장부면 {file, sheet, at} · 모르면 null */
  function goal(b, sheet, at) {
    const seen = new Set();
    for (let i = 0; i < 5; i++) {
      const k = sheet + '!' + at; if (seen.has(k)) return null; seen.add(k); const t = b.cells(sheet), f = t ? formula(t, at).trim() : ''; let m = OUT.exec(f);
      if (m) return b.links[+m[1] - 1] ? { file: b.links[+m[1] - 1], sheet: m[2], at: m[3].replace(/\$/g, '') } : null;
      m = ONE.exec(f); if (!m) return null; const s = m[1] ? m[1].replace(/''/g, "'") : m[2] || sheet; if (!b.names.includes(s)) return null;
      at = m[3].replace(/\$/g, ''); if (!MID.includes(sq(s))) return { sheet: s, at }; sheet = s;
    }
    return null;
  }

  /** 액상 칸의 값이 다른 장부에서 온 것인지. 제품 시트 안의 칸도 따라감(설계 78). {file, sheet, at} 또는 null */
  function source(b, sheet, at) {
    for (let i = 0; i < 5; i++) {
      const t = b.cells(sheet), f = t ? formula(t, at).trim() : ''; let m = OUT.exec(f); if (m) return b.links[+m[1] - 1] ? { file: b.links[+m[1] - 1], sheet: m[2], at: m[3].replace(/\$/g, '') } : null;
      m = ONE.exec(f); if (!m) return null; const s = m[1] ? m[1].replace(/''/g, "'") : m[2] || sheet; if (!b.names.includes(s)) return null; sheet = s; at = m[3].replace(/\$/g, '');
    }
    return null;
  }

  /** 재고 총괄표 → {title, day, total, dry:[{name, v, odd, fs:[{f, v, sheet}]}], wet:[{name, v, u, kg, sheet|link}], bag: Map(시트 → 장), used: Set}. 모양이 다르면 까닭을 던짐 */
  function stock(b) {
    const name = byName(b, STOCK); if (!name) throw new Error(`생산일보에서 '${STOCK}' 시트를 못 찾았어요`);
    const t = b.cells(name), cs = [...t.cells.values()].filter(x => x.k).sort((x, y) => x.r - y.r || x.c - y.c), at = (c, r) => t.cells.get(ref(c, r)), bad = w => new Error(`재고 총괄표의 모양이 달라요: ${w}`);
    const heads = cs.filter(x => sq(x.v) === '제품명' && x.r <= 15); if (!heads.length) throw bad("'제품명' 칸이 없어요");
    const used = new Set(), bag = new Map(), dry = [], wet = [];
    const table = h => {   // 머리글 → {fac: [[이름, 열]], sum: 합계 열, rows: [줄]}
      const fac = []; let c = h.c + 1, sum = 0; for (; c < h.c + 12; c++) { const w = sq(val(at(c, h.r))); if (w === '합계') { sum = c; break; } if (!w) break; fac.push([w, c]); }
      const rows = []; for (let r = h.r + 1; r < h.r + 200; r++) { const n = words(at(h.c, r)); if (!n) break; if (sq(n) !== '구분') rows.push(r); } return { fac, sum, rows };
    };
    const D = table(heads[0]); if (!D.sum || !D.fac.length || !D.rows.length) throw bad("'합 계' 칸이나 제품 줄이 없어요");
    for (const r of D.rows) {
      const fs = D.fac.map(([f, c]) => { const x = at(c, r), g = x && goal(b, name, ref(c, r)); if (g && !g.file) used.add(g.sheet); return { f, v: numOf(x) || 0, sheet: g && !g.file ? g.sheet : null, set: !!(x && x.k) }; }).filter(x => x.set), v = numOf(at(D.sum, r)) || 0;
      dry.push({ name: words(at(heads[0].c, r)), v, fs: fs.map(({ f, v, sheet }) => ({ f, v, sheet })), odd: !near(fs.reduce((a, x) => a + x.v, 0), v) });
    }
    const tot = cs.filter(x => x.r < heads[0].r && x.c <= D.sum && sq(x.v) === '총합계').map(x => numOf(at(x.c + 1, x.r)))[0] ?? null;
    for (const h of heads.slice(1)) { const T = table(h); for (const r of T.rows) for (const [, c] of T.fac) { const g = goal(b, name, ref(c, r)); if (g && !g.file && !bag.has(g.sheet)) bag.set(g.sheet, numOf(at(c, r)) || 0); } }   // 3. 지대
    const now = cs.find(x => sq(x.v) === '현재고' && sq(val(at(x.c + 1, x.r))) === '개수' && sq(val(at(x.c - 1, x.r))) === '구분'); if (!now) throw bad("액상의 '현재고 · 개수' 칸이 없어요");
    for (let r = now.r + 1; r < now.r + 60; r++) {
      const n = words(at(now.c - 1, r)); if (!n) { if (wet.length) break; if (r > now.r + 2) break; continue; }
      const raw = numOf(at(now.c, r)) || 0, v = numOf(at(now.c + 1, r)) ?? raw, f = sq(formula(t, ref(now.c + 1, r))), g = goal(b, name, ref(now.c, r)), d = /\/(\d+)$/.exec(f), u = /방청|유성|set/i.test(n) ? '세트' : '말'; if (g && !g.file) used.add(g.sheet);
      wet.push({ name: n, v, u, kg: d ? +d[1] === 20 : f ? false : raw !== v && near(raw, v * 20) ? true : raw ? false : null, sheet: g && !g.file ? g.sheet : null, link: g && g.file ? { ...g, cell: ref(now.c, r) } : null, src: source(b, name, ref(now.c, r)) });
    }
    if (!wet.length) throw bad('액상 제품 줄이 없어요');
    return { title: words(cs.find(x => /재고총괄표/.test(sq(x.v)))), total: tot, facs: D.fac.map(x => x[0]), dry, wet, bag, used, linked: [...new Set(wet.filter(x => x.link).map(x => x.link.file))] };
  }
  /** 다른 장부를 보는 줄을 그 장부의 지금 값으로. find(파일) → 장부 또는 null. 못 읽은 줄은 lost = true, 저장된 값 그대로 */
  async function join(s, find) {
    for (const w of s.wet) if (w.link) {
      let o = null; try { o = await find(w.link.file); } catch (e) {} const t = o && o.cells(w.link.sheet), v = t && numOf(t.cells.get(w.link.at)); w.lost = v == null; if (v == null) continue; w.v = v;
      try { const p = split(w.link.at), q = stock(o), row = q.wet.find(x => sq(x.name) === sq(val(t.cells.get(ref(p.c - 1, p.r)))) || sq(x.name) === sq(val(t.cells.get(ref(p.c - 2, p.r))))); w.link.name = row ? row.name : null; } catch (e) { w.link.name = null; }
    }
    for (const w of s.wet) if (w.src) {   // 끌어온 칸이 그 장부 총괄표의 어느 줄인지(설계 78)
      w.src.name = null; try { const o = await find(w.src.file), t = o && o.cells(w.src.sheet), p = split(w.src.at), q = t && stock(o), n = [1, 2].map(i => sq(val(t.cells.get(ref(p.c - i, p.r))))), y = q && q.wet.find(x => n.includes(sq(x.name))); w.src.name = y ? y.name : null; } catch (e) {}
    }
    return s;
  }

  // ---- 제품 시트 ----
  const HEAD = 2, IN = ['생산', '입고'], day = v => { const d = new Date(Math.round((v - 25569) * 864e5)); return isNaN(d) ? '' : d.toISOString().slice(0, 10); };
  function shape(t) {   // 둘째 줄 머리글. 제품 시트가 아니면 null
    const h = c => sq(val(t.cells.get(ref(c, HEAD)))); if (h(1) !== '구분' || !IN.includes(h(2)) || h(3) !== '출고' || h(4) !== '재고') return null;
    const more = []; for (let c = 7; c <= 14; c++) { const w = h(c); if (w && w !== '구분') more.push([c, w]); }
    const bagAt = more.find(([c, w]) => c === 8 && ['입고수량', '생산'].includes(w)) && h(10) === '재고';
    return { put: h(2), bag: !!bagAt, more: bagAt ? [[8, '지대 입고'], [9, '사용'], [10, '지대 재고']] : more.filter(([, w]) => ['제품명', '수량', '개수'].includes(w)) };
  }
  /** 제품 시트 → {title, put: '생산'|'입고', bag, more: [머리글], rows: [{r, day, label, i, o, s, a, b, more}], now 합계 줄의 재고, last 마지막 줄의 재고, bagNow, hidden}. 제품 시트가 아니면 null */
  function rows(b, sheet) {
    const t = b.cells(sheet), h = t && shape(t); if (!h) return null; const at = (c, r) => t.cells.get(ref(c, r)), end = Math.max(0, ...[...t.cells.values()].map(x => x.r)), out = []; let now = null, bagNow = null, hidden = 0, sum = 0, last = null;
    for (let r = HEAD + 1; r <= end; r++) {
      const a = at(1, r), w = sq(val(a)); if (w === '합계') { sum = r; now = numOf(at(4, r)); if (h.bag) bagNow = numOf(at(10, r)); break; }
      const i = numOf(at(2, r)), o = numOf(at(3, r)), s = numOf(at(4, r)), n1 = words(at(5, r)), n2 = words(at(6, r)), more = h.more.map(([c]) => { const x = at(c, r); return x && x.k === 'n' ? x.v : words(x); });
      if (!w && !i && !o && !n1 && !n2 && !more.some((x, k) => x !== '' && x !== 0 && !(h.bag && k > 0))) continue;   // 식만 채워 둔 빈 줄
      const isDay = a && a.k === 'n' && a.v > 20000 && a.v < 80000, hide = t.hideR.has(r); if (s != null) last = s; if (hide) hidden++;
      out.push({ r, day: isDay ? day(a.v + (b.y1904 ? 1462 : 0)) : '', label: isDay ? '' : words(a), i, o, s, a: n1, b: n2, more, hide });
    }
    return { title: words(at(1, 1)), put: h.put, bag: h.bag, more: h.more.map(x => x[1]), rows: out, sum, now, last, bagNow, hidden };
  }
  /** 이번 달(ym = '2026-12') 합 {i, o, loose 날짜 없는 줄에 수량이 있는지} */
  const month = (q, ym) => q.rows.reduce((a, x) => { if (x.day.slice(0, 7) === ym) { a.i += x.i || 0; a.o += x.o || 0; } else if (!x.day && (x.i || x.o)) a.loose = true; return a; }, { i: 0, o: 0, loose: false });
  /** 총괄표가 안 가리키는 제품 시트들 */
  const others = (b, used) => b.names.filter(n => { if (used.has(n) || MID.includes(sq(n))) return false; const t = b.cells(n); return !!t && !!shape(t) && rows(b, n).rows.length > 0; });   // 줄이 없는 칸막이 시트는 뺌
  // ---- 적은 생산이 엑셀의 어느 줄인지(설계 99) ----
  const YR = /^20\d\d년$/, hasNo = (t, no) => { const a = sq(t), i = a.indexOf(no); return i >= 0 && !/\d/.test(a[i + no.length] || '') && !/[\d가-힣A-Za-z]/.test(a[i - 1] || ''); };
  /** 같은 내용의 줄들, 기록된 행에 가까운 것부터. q = rows() 결과, x = {day, k:'i' 생산|'o' 출고, v 수량(null = 안 봄), no 출고번호, r 기록된 행} */
  function seek(q, x) {
    let d = ''; const no = x.k === 'o' ? sq(x.no) : '', hit = q.rows.filter(y => { d = y.day || d; return d === x.day && y[x.k] != null && y[x.k] !== 0 && (x.v == null ? !!no : near(y[x.k], x.v)) && (!no || hasNo(y.a, no)); });
    return x.r ? hit.slice().sort((a, b) => Math.abs(a.r - x.r) - Math.abs(b.r - x.r)) : hit;
  }
  /** 새 생산 줄이 끼워질 자리. 노트북(day_core·bukuk_day 의 spot)과 같은 규칙: 날짜 차례, 같은 날은 맨 뒤, 그 해 구분 줄 아래. {at 행, prev 바로 위 자료 줄, year 구분 줄도 새로 들어가는지}. 모르면 null */
  function spot(q, day) {
    let d = ''; const data = q.rows.filter(y => y.day || y.i || y.o).map(y => ({ y, d: d = y.day || d })); if (!data.length) return null;
    let n = data.length; while (n && data[n - 1].d > day) n--; if (!n) return null;
    const prev = data[n - 1].y, end = n < data.length ? data[n].y.r : q.sum || Infinity, marks = q.rows.filter(y => YR.test(sq(y.label))), y4 = day.slice(0, 4); let at = prev.r + 1;
    for (const m of marks) if (m.r >= at && m.r < end && sq(m.label).slice(0, 4) <= y4) at = m.r + 1;
    return { at, prev, year: marks.some(m => m.r < at) && !marks.some(m => sq(m.label) === y4 + '년') && !data.some(x => x.d.slice(0, 4) === y4) && data[n - 1].d.slice(0, 4) < y4 };
  }
  const api = { seek, spot, stock, join, source, rows, month, others, formula, goal, sq };
  if (typeof module === 'object' && module.exports) module.exports = api; else root.BookRead = api;
})(typeof self !== 'undefined' ? self : this);
