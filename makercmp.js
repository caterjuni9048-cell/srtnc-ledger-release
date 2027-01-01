/* 거래처가 보낸 월별 명세 엑셀 ↔ 우리 입고 견주기(설계 95). 업체 이름과 품목 짝은 서버 설정(ledger.maker_cmp)에만. 화면 코드 없음, 쓰기 없음. 시험은 tests/makercmp.test.js */
(function (root) {
  'use strict';
  const X = typeof module === 'object' && module.exports ? require('./xlread.js') : root.XlRead, D = typeof module === 'object' && module.exports ? require('./daybook.js') : root.DayBook;
  const sq = v => String(v ?? '').normalize('NFC').replace(/\s/g, ''), z2 = n => String(n).padStart(2, '0'), NEAR = 3, FAR = 15;
  const numOf = x => !x ? null : x.k === 'n' ? x.v : x.k === 's' && /^[\d,]+(\.\d+)?$/.test(x.v.trim()) ? +x.v.replace(/,/g, '') : null, txt = x => x && x.k && x.k !== 'e' ? String(x.v).replace(/\s+/g, ' ').trim() : '';
  const serial = n => { const d = new Date(Math.round((n - 25569) * 864e5)); return isNaN(d) ? '' : d.toISOString().slice(0, 10); }, real = (y, m, d) => { const x = new Date(Date.UTC(y, m - 1, d)); return x.getUTCMonth() === m - 1 && x.getUTCDate() === d ? x.toISOString().slice(0, 10) : ''; };
  const gap = (a, b) => Math.abs(Date.parse(a) - Date.parse(b)) / 864e5, same = (a, b) => Math.abs(a - b) < .01, sum = l => l.reduce((a, x) => a + (x.kg || 0), 0);
  const rowsOf = t => { const m = new Map(); for (const x of t.cells.values()) if (x.k) (m.get(x.r) || m.set(x.r, new Map()).get(x.r)).set(x.c, x); return [...m].sort((a, b) => a[0] - b[0]); };
  const rx = s => { try { return s ? new RegExp(s, 'i') : null; } catch (e) { return null; } };

  /** 설정 다듬기. 쓸 수 없으면 null. items = [{n 이름, u 단위, kg 한 단위의 무게, maker 거래처 이름 글, our 우리 이름 글, few 이 수 이하면 포 수로 봄, at [[장부 표시, 시트, 배수]]}] */
  function setup(c) {
    if (!c || !c.find || !Array.isArray(c.items)) return null;
    const items = c.items.map(i => ({ n: String(i.n || ''), u: i.u || 'kg', kg: +i.kg || 1, few: +i.few || 0, maker: rx(i.maker), our: rx(i.our), at: (i.at || []).filter(a => a && a[0] && a[1]).map(a => [a[0], sq(a[1]), +a[2] || 1]) })).filter(i => i.n && i.maker && i.our);
    return items.length ? { find: sq(c.find), short: String(c.short || c.name || ''), name: String(c.name || c.find), skip: rx(c.skip), not: rx(c.not), items } : null;
  }
  const pick = (cfg, k, name) => { const s = sq(name); return cfg.items.find(i => i[k].test(s)) || null; };

  // ---- 거래처 파일 ----
  const ymOf = name => { const s = sq(name), a = /^(\d\d)(\d\d)$/.exec(s) || /^(?:20)?(\d\d)[년.\-_](\d{1,2})월?$/.exec(s); return a && +a[2] >= 1 && +a[2] <= 12 ? `20${a[1]}-${z2(a[2])}` : ''; };
  const dayOf = (x, ym) => { if (!x) return ''; if (x.k === 'n') return x.v > 40000 && x.v < 60000 ? serial(x.v) : ''; const s = sq(x.v), m = /^(?:(?:20)?(\d\d)[년.\-/])?(\d{1,2})[월.\-/](\d{1,2})일?$/.exec(s); return m ? real(m[1] ? 2000 + +m[1] : +ym.slice(0, 4), +m[2], +m[3]) : ''; };
  /** 한 달 시트 → {ym, sheet, lines: [{day, name, spec, kg, price, amt, r, odd}], total 적힌 합계, sum 줄 합, odd: [글]}. 명세 모양이 아니면 null */
  function month(b, sheet, cfg) {
    const ym = ymOf(sheet); if (!ym) return null; const t = b.cells(sheet), rs = rowsOf(t), h = rs.find(([r, m]) => r < 30 && [...m.values()].some(x => /^품목|^품명/.test(sq(x.v))) && [...m.values()].some(x => /^수량/.test(sq(x.v)))); if (!h) return null;
    const col = re => { for (const [c, x] of h[1]) if (re.test(sq(x.v))) return c; return 0; }, C = { day: col(/^월일$|^일자|^날짜/), name: col(/^품목|^품명/), spec: col(/^규격/), kg: col(/^수량/), price: col(/^단가/), ship: col(/^운반비/), amt: col(/^공급가액/) }, o = { ym, sheet, lines: [], total: null, sum: 0, odd: [] }; if (!C.day || !C.kg) return null;
    for (const [r, m] of rs) {
      if (r <= h[0]) continue; const first = sq((m.get(C.day) || {}).v), name = txt(m.get(C.name)); if (/^(합)?계$/.test(first)) { o.total = numOf(m.get(C.amt)); break; } if (!name) { if (numOf(m.get(C.kg)) != null) o.odd.push(`${r}행: 품목 이름이 없어요`); continue; }
      const day = dayOf(m.get(C.day), ym), kg = numOf(m.get(C.kg)), spec = txt(m.get(C.spec)); if (!day) o.odd.push(`${r}행 ${name}: 날짜를 못 읽었어요`); else if (day.slice(0, 7) !== ym) o.odd.push(`${r}행 ${name}: 날짜가 ${ym.slice(5)}월이 아니에요`); if (kg == null) o.odd.push(`${r}행 ${name}: 수량을 못 읽었어요`);
      const pr = numOf(m.get(C.price)), am = numOf(m.get(C.amt)); if (kg != null && pr != null && am != null && Math.abs(kg * pr + (numOf(m.get(C.ship)) || 0) - am) > 1) o.odd.push(`${r}행 ${name}: 수량 × 단가 + 운반비가 공급가액과 달라요`);
      o.lines.push({ day: day || ym + '-01', bad: !day, name, spec, kg, price: numOf(m.get(C.price)), amt: numOf(m.get(C.amt)) || 0, r, skip: !!(cfg.skip && cfg.skip.test(sq(name + spec))), item: pick(cfg, 'maker', name) });
    }
    o.sum = o.lines.reduce((a, x) => a + x.amt, 0); if (o.total != null && Math.abs(o.total - o.sum) > 1) o.odd.push(`줄 합(${Math.round(o.sum).toLocaleString('ko-KR')})과 적힌 합계(${Math.round(o.total).toLocaleString('ko-KR')})가 달라요`); if (o.total == null) o.odd.push("'계' 줄을 못 찾았어요"); return o;
  }
  /** 파일 → 달 순서의 [month]. 하나도 없으면 까닭을 던짐 */
  function read(b, cfg) { const l = b.names.map(n => month(b, n, cfg)).filter(Boolean).sort((x, y) => x.ym < y.ym ? -1 : 1); if (!l.length) throw new Error("월별 명세 시트(이름이 '2612' 같은 것)를 못 찾았어요. 다른 파일이 아닌지 봐 주세요"); const s = new Set(l.map(x => x.ym)); if (s.size !== l.length) throw new Error('같은 달 시트가 둘 이상 있어요. 파일을 확인해 주세요'); return l; }

  // ---- 우리 장부 ----
  /** 일일생산일지 한 시트의 입고 칸 줄. 업체가 맞는 것만 */
  function journalSheet(b, sheet, cfg) {
    const days = D.journalDays(sheet); if (!days.length) return []; const out = []; let C = null;
    for (const [r, m] of rowsOf(b.cells(sheet))) {
      if ([...m.values()].some(x => /^입고현황/.test(sq(x.v)))) { const col = re => { for (const [c, x] of m) if (re.test(sq(x.v))) return c; return 0; }; C = { name: col(/^제품명|^품명/), mk: col(/^업체/), q: col(/^수량/), sp: col(/^규격/), no: col(/^비고/) }; continue; }
      if (!C) continue; const name = txt(m.get(C.name)); if (/^합계/.test(sq(name))) break; if (!name || !sq(txt(m.get(C.mk))).includes(cfg.find)) continue;
      const q = numOf(m.get(C.q)), item = pick(cfg, 'our', name), spec = txt(m.get(C.sp)), kg = q == null ? null : q * (!item ? 1 : item.few && q > item.few ? 1 : item.kg);
      out.push({ day: days[0], days, name, item, q, kg, spec, note: txt(m.get(C.no)), sheet, r, src: 'd0' });
    }
    return out;
  }
  /** 앱에 적은 입고(ledger_ins) → 일지 줄과 같은 꼴 */
  function appIn(l, cfg) { return (l || []).filter(x => !x.gone && sq(x.maker).includes(cfg.find)).map(x => { const item = pick(cfg, 'our', x.item), q = Number(x.qty), u = sq(x.unit).toLowerCase(); return { day: x.day, days: [x.day], name: x.item, item, q, kg: u === 'kg' || u === 'box' ? q : u === '톤' ? q * 1000 : item ? q * item.kg : q, spec: x.unit, note: txt({ k: 's', v: x.memo || '' }), src: 'app' }; }); }
  /** 일지 + 앱 입고. 같은 입고가 둘 다에 있으면 한 번만(한 줄에 한 줄씩 지우므로 같은 수량이 두 번 들어온 것은 남음) */
  function joinIn(jn, app) { const left = jn.filter(x => x.kg != null).slice(); return jn.concat(app.filter(a => { const i = left.findIndex(x => x.item === a.item && (x.item || x.name === a.name) && same(x.kg, a.kg) && Math.min(...x.days.map(d => gap(d, a.day))) <= 1); if (i < 0) return true; left.splice(i, 1); return false; })); }
  /** 날짜·입고 열이 있는 표 한 장 → [{day, kg, note, sheet, r}] */
  function table(b, sheet, mul, item) {
    const t = b.cells(sheet); if (!t) return []; const rs = rowsOf(t); let C = null; const out = [];
    for (const [r, m] of rs) {
      if (!C) { if (r > 8) break; const col = re => { for (const [c, x] of m) if (re.test(sq(x.v))) return c; return 0; }, d = col(/^구분$|^입고일/), q = col(/^입고량|^입고수량|^입고$|^생산$/); if (d && q) C = { d, q, n: col(/^액상명/), no: col(/^비고/) }; continue; }
      const d = m.get(C.d), q = numOf(m.get(C.q)); if (!d || d.k !== 'n' || d.v < 40000 || !(q > 0)) continue; if (C.n && !item.our.test(sq(txt(m.get(C.n))))) continue; out.push({ day: serial(d.v), kg: q * mul, note: txt(m.get(C.no)), sheet, r });
    }
    return out.filter((x, i) => { const n = out.slice(i + 1, i + 4); return n.length < 2 || !n.every(y => y.day < x.day && gap(x.day, y.day) > 200); });   // 뒤에 오는 줄들보다 반년 넘게 늦은 날짜 = 해를 잘못 적은 줄이라 근거로 안 씀
  }
  const LINE = /^[ㆍ·•\-*]?(\d{1,2})\/(\d{1,2})\([^)]*\)(.*)$/;
  /** 일일업무일지 한 시트의 '입고 예정 및 확인' 줄. kg null = 수량이 안 적힘 */
  function workSheet(b, sheet, cfg) {
    const days = D.journalDays(sheet); if (!days.length) return []; const last = days.at(-1), out = [];
    for (const [r, m] of rowsOf(b.cells(sheet))) for (const x of m.values()) {
      if (x.k !== 's' || !/입고/.test(x.v)) continue; const m1 = LINE.exec(x.v.replace(/\s+/g, ' ').trim().replace(/\s*\(/, '(')); if (!m1 || (cfg.not && cfg.not.test(sq(m1[3])))) continue;
      let y = +last.slice(0, 4); if (+m1[1] === 12 && last.slice(5, 7) === '01') y--; if (+m1[1] === 1 && last.slice(5, 7) === '12') y++; const day = real(y, +m1[1], +m1[2]), wait = /예정/.test(m1[3]) && !/확인/.test(m1[3]); if (!day) continue;
      for (const p of m1[3].split(/\s\/\s|\s및\s|,\s/)) { const item = pick(cfg, 'our', p.replace(/입고.*$/, '')); if (!item) continue; const q = /(\d[\d,]*(?:\.\d+)?)\s*(만|천)?\s*(말|톤|포|kg|세트|set|box|박스)/i.exec(p), n = q && +q[1].replace(/,/g, '') * ({ 만: 1e4, 천: 1e3 }[q[2]] || 1), u = q && q[3].toLowerCase(); out.push({ day, item, kg: !q ? null : u === '톤' ? n * 1000 : ['kg', 'box', '박스'].includes(u) ? n : n * item.kg, wait, note: m1[3].trim(), sheet, r, seen: last }); }
    }
    return out;
  }
  /** 업무일지는 같은 줄이 날마다 되풀이됨 → 날짜·품목마다 가장 나중 날의 글만 */
  function workLast(l) { const by = new Map(); for (const x of l) { const k = x.day + '|' + x.item.n, o = by.get(k); if (!o || x.seen > o[0].seen) by.set(k, [x]); else if (x.seen === o[0].seen) o.push(x); } return [...by.values()].flat(); }

  // ---- 견주기 ----
  const best = (l, day, f) => l.filter(x => !x.used && f(x)).map(x => [Math.min(...(x.days || [x.day]).map(d => gap(d, day))), x]).filter(x => x[0] <= NEAR).sort((a, b) => a[0] - b[0])[0];
  const combo = (l, day, kg) => { const c = l.filter(x => !x.used && x.kg > 0 && x.kg < kg && Math.min(...(x.days || [x.day]).map(d => gap(d, day))) <= NEAR).slice(0, 8); for (let i = 0; i < c.length; i++) for (let j = i + 1; j < c.length; j++) { if (same(c[i].kg + c[j].kg, kg)) return [c[i], c[j]]; for (let k = j + 1; k < c.length; k++) if (same(c[i].kg + c[j].kg + c[k].kg, kg)) return [c[i], c[j], c[k]]; } return null; };
  /**
   * 달들 전체를 품목마다 견줌. months = read(), ours = 일지·앱 줄, other = Map(품목 이름 → [{src, rows}]) 다른 장부, lastDay = 일지가 적힌 마지막 날
   * → Map(ym → {ym, cells: [{item, st, maker, our, lines}], amt, odd}). st: 맞음 | 일지 확인 | 수량 다름 | 우리 기록 없음 | 거래처에 없음 | 날짜 확인
   */
  function compare(months, ours, other, lastDay, cfg) {
    const res = new Map(months.map(m => [m.ym, { ym: m.ym, sheet: m.sheet, cells: [], amt: m.total ?? m.sum, odd: m.odd.slice(), skipped: m.lines.filter(x => x.skip), plain: [] }])), yms = [...res.keys()];
    for (const m of months) { const l = new Map(); for (const x of m.lines) if (!x.skip && !x.item) l.set(x.name, (l.get(x.name) || 0) + (x.kg || 0)); res.get(m.ym).plain = [...l].map(([name, kg]) => ({ name, kg })); }
    const loose = ours.filter(x => !x.item && res.has(x.day.slice(0, 7))); for (const x of loose) res.get(x.day.slice(0, 7)).plain.push({ name: x.name, kg: x.kg, ours: true });
    for (const it of cfg.items) {
      const J = months.flatMap(m => m.lines.filter(x => x.item === it && !x.skip).map(x => ({ ...x, ym: m.ym }))), O = ours.filter(x => x.item === it).map(x => ({ ...x, used: false })).sort((a, b) => a.day < b.day ? -1 : 1), A = (other.get(it.n) || []).map(o => ({ src: o.src, rows: o.rows.map(x => ({ ...x, used: false })) })), P = [];
      const aux = (day, kg, take) => A.map(o => { const b = best(o.rows, day, x => !x.wait && x.kg != null && same(x.kg, kg)), c = b ? [b[1]] : combo(o.rows.filter(x => !x.wait), day, kg); if (!c) return null; if (take) c.forEach(x => { x.used = true; }); return { src: o.src, rel: c[0].rel, sheet: c[0].sheet, r: c[0].r, day: c[0].day }; }).filter(Boolean);
      const fits = (a, l) => l.length === 1 && a.kg != null && same(l[0].kg, a.kg);
      for (const a of J) { const b = a.kg != null && best(O, a.day, x => x.kg != null && same(x.kg, a.kg)); if (b) { b[1].used = true; P.push({ j: [a], o: [b[1]] }); a.done = true; } }   // 날짜가 가깝고 수량이 같은 줄
      for (const a of J) if (!a.done && a.kg) { const c = combo(O, a.day, a.kg); if (c) { c.forEach(x => { x.used = true; }); P.push({ j: [a], o: c }); a.done = true; } }   // 한 줄 = 우리 둘·셋
      for (const x of O) if (!x.used && x.kg) { const c = combo(J.map(a => Object.assign(a, { used: a.done })), x.day, x.kg); if (c) { c.forEach(a => { a.done = a.used = true; }); x.used = true; P.push({ j: c, o: [x] }); } }   // 거꾸로
      for (const p of P) { p.ok = true; aux(p.j[0].day, sum(p.j), true); }   // 짝이 맞은 줄이 쓴 다른 장부 줄은 빼 둠
      for (const a of J) if (!a.done) { const b = best(O, a.day, () => true); if (b) b[1].used = true; P.push({ j: [a], o: b ? [b[1]] : [] }); a.done = true; }
      for (const p of P) if (!p.ok && !p.o.length && p.j[0].kg != null && !aux(p.j[0].day, p.j[0].kg).length) { const b = O.filter(x => !x.used && x.kg != null && same(x.kg, p.j[0].kg)).map(x => [gap(x.day, p.j[0].day), x]).filter(x => x[0] <= FAR).sort((x, y) => x[0] - y[0])[0]; if (b) { b[1].used = true; p.o = [b[1]]; p.far = Math.round(b[0]); } }   // 수량은 같은데 날짜가 먼 줄: 맞다고 하지 않고 '날짜 확인'
      for (const x of O) if (!x.used) { x.used = true; P.push({ j: [], o: [x] }); }
      for (const p of P) {
        if (p.ok) continue; const a = p.j[0], x = p.o[0]; p.a = a && a.kg != null ? aux(a.day, a.kg, true) : []; p.b = x && x.kg != null ? aux(x.day, x.kg, true) : []; if (a) p.wait = A.flatMap(o => o.rows.filter(y => y.wait && gap(y.day, a.day) <= NEAR).map(y => ({ src: o.src, rel: y.rel, sheet: y.sheet, r: y.r, day: y.day })))[0]; if (a && !x) p.late = !!lastDay && a.day > lastDay;
        p.st = p.far ? '날짜 확인' : a && p.a.length && p.a.length >= p.b.length ? '일지 확인' : a && x ? '수량 다름' : a ? '우리 기록 없음' : p.b.length ? '거래처에 없음' : '일지 확인';
      }
      for (const ym of yms) {
        const l = P.filter(p => (p.j[0] ? p.j[0].ym : p.o[0].day.slice(0, 7)) === ym).sort((p, q) => ((p.j[0] || p.o[0]).day < (q.j[0] || q.o[0]).day ? -1 : 1)); if (!l.length) continue; const bad = l.filter(p => !p.ok), has = s => bad.some(p => p.st === s);
        const maker = l.reduce((t, p) => t + sum(p.j), 0), wrote = l.reduce((t, p) => t + sum(p.o), 0), our = l.reduce((t, p) => t + (p.ok || p.st !== '일지 확인' ? sum(p.o) : sum(p.j)), 0), price = bad.filter(p => ['수량 다름'].includes(p.st) && p.j[0].price).map(p => (sum(p.j) - sum(p.o)) * p.j[0].price);
        res.get(ym).cells.push({ item: it, name: (l.find(p => p.j[0]) || { j: [{}] }).j[0].name || '', st: !bad.length ? '맞음' : ['수량 다름', '우리 기록 없음', '거래처에 없음', '일지 확인', '날짜 확인'].find(has), maker, our, wrote, won: price.length ? price.reduce((t, x) => t + x, 0) : 0, lines: l });
      }
    }
    return res;
  }
  const BAD = ['수량 다름', '우리 기록 없음', '거래처에 없음'], isBad = c => BAD.includes(c.st);
  const api = { setup, read, month, journalSheet, appIn, joinIn, table, workSheet, workLast, compare, isBad, sq, ymOf };
  if (typeof module === 'object' && module.exports) module.exports = api; else root.MakerCmp = api;
})(typeof self !== 'undefined' ? self : this);
