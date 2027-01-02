/* 원료 업체가 달마다 보내는 거래명세서 PDF 읽기 + 공장 월말 자재 PDF와 날짜별로 견주기(설계 127). 업체 이름은 서버 설정(ledger.maker_pdf)에만. 화면 코드 없음, 쓰기 없음. 시험은 tests/makerpdf.test.js
   items = [{p 쪽, x, y, w, s}] (pdf.js getTextContent, y 는 위가 큼) */
(function (root) {
  'use strict';
  const sq = s => String(s).normalize('NFC').replace(/\s/g, ''), fmt = n => n.toLocaleString('ko-KR'), sum = l => l.reduce((n, x) => n + x, 0), fail = t => { throw new Error(t); };
  const num = s => { const m = /^([-–−△▲]?)(\d+(?:\.\d+)?)$|^\((\d+(?:\.\d+)?)\)$/.exec(sq(s).replace(/,/g, '')); return !m ? null : m[3] ? -m[3] : (m[1] ? -1 : 1) * m[2]; };
  const COLS = [['day', '일자'], ['item', '품목명'], ['unit', '단위'], ['kg', '수량'], ['price', '단가'], ['won', '공급가액'], ['vat', '부가세'], ['memo', '적요']];

  function setup(c) {   // 설정이 온전할 때만
    if (!c || typeof c !== 'object' || !/^[a-z0-9_]{1,20}$/.test(c.key || '')) return null; const o = { key: c.key }; for (const k of ['short', 'label', 'find', 'item', 'mat']) { if (typeof c[k] !== 'string' || !sq(c[k])) return null; o[k] = c[k].trim().slice(0, 30); } return o;
  }
  function lines(items) {   // 높이가 비슷한 글자끼리 한 줄로(위에서 아래로)
    const out = []; for (const i of [...items].sort((a, b) => b.y - a.y)) { const l = out.at(-1); if (l && l.y - i.y <= 3.5) l.items.push(i); else out.push({ y: i.y, items: [i] }); }
    for (const l of out) { l.items.sort((a, b) => a.x - b.x); l.t = sq(l.items.map(i => i.s).join('')); } return out;
  }
  function heads(l) {   // 머리글 줄이면 칸마다 가운데 자리. 머리글은 한 글자씩 떨어져 있을 수 있음
    const ch = []; for (const i of l.items) { const s = [...String(i.s).normalize('NFC')]; s.forEach((c, n) => { if (c.trim()) ch.push([c, i.x + i.w * (n + .5) / s.length]); }); }
    const t = ch.map(c => c[0]).join(''), at = {}; for (const [k, n] of COLS) { const p = t.indexOf(n); if (p < 0) { if (k === 'memo') continue; return null; } at[k] = (ch[p][1] + ch[p + n.length - 1][1]) / 2; } return at;
  }
  function read(all, cfg) {
    const items = all.filter(i => String(i.s).trim()); if (items.length < 20) fail('글자가 없는 PDF예요(사진이나 스캔). 글자로 된 명세서 PDF를 받아 주세요');
    const pages = [...new Set(items.map(i => i.p))].sort((a, b) => a - b).map(p => lines(items.filter(i => i.p === p))), txt = pages.map(p => p.map(l => l.t).join('\n'));
    if (!txt.some(t => t.includes('거래명세서'))) fail("제목 '거래명세서'를 못 찾았어요"); if (!txt.join('').includes(sq(cfg.find))) fail(`${cfg.short} 이름이 없어요. 다른 업체 파일이 아닌지 봐 주세요`);
    const out = [], foot = [], tops = []; let ser = null;
    for (const [n, pg] of pages.entries()) {
      const s = /일련번호(20\d\d)[/.-](\d{1,2})[/.-]\d{1,2}/.exec(txt[n]); if (s) ser = [+s[1], +s[2]]; const h = pg.findIndex(heads); if (h < 0) { if (pg.some(l => /^\d{1,2}\/\d{1,2}/.test(l.t))) fail(`${n + 1}쪽에서 표의 머리글(일자·품목명·수량·단가·공급가액)을 못 찾았어요`); continue; }
      if (!ser || ser[1] < 1 || ser[1] > 12) fail("'일련번호' 옆의 날짜를 못 찾아 어느 해인지 몰라요"); const at = heads(pg[h]), ks = Object.keys(at), top = pg.slice(0, h).map(l => /합계금액.*?[￦₩\\]([\d,]+)/.exec(l.t)).find(Boolean); if (top) tops.push(num(top[1]));
      for (const l of pg.slice(h + 1)) {
        const f = /수량([-–−△▲\d,.()]+)공급가액([-–−△▲\d,.()]+)(?:VAT|부가세|세액)([-–−△▲\d,.()]+)합계([-–−△▲\d,.()]+)/i.exec(l.t); if (f) { const v = f.slice(1, 5).map(num); if (v.some(x => x == null)) fail(`맨 아래 합계를 못 읽었어요: '${l.t.slice(0, 60)}'`); foot.push(v); break; }
        const r = {}; for (const i of l.items) { const x = i.x + i.w / 2, k = ks.reduce((b, c) => Math.abs(at[c] - x) < Math.abs(at[b] - x) ? c : b); r[k] = (r[k] || '') + i.s; }
        const d = /^(\d{1,2})\/(\d{1,2})$/.exec(sq(r.day || '')); if (!d) { if (['kg', 'won', 'vat'].some(k => /\d/.test(r[k] || '')) || /\d/.test(r.day || '')) fail(`못 읽은 줄이 있어요: '${l.t.slice(0, 60)}'`); continue; }
        const name = `${+d[1]}/${+d[2]} 줄`, m = +d[1], y = m > ser[1] ? ser[0] - 1 : ser[0]; if (m < 1 || m > 12 || +d[2] < 1 || +d[2] > new Date(Date.UTC(y, m, 0)).getUTCDate()) fail(`없는 날짜가 있어요: ${d[0]}`);
        if (!sq(r.item || '').includes(sq(cfg.item))) fail(`${name}의 품목이 달라요: '${sq(r.item || '')}'(${cfg.item}만 견줘요)`); if (!/^kg$/i.test(sq(r.unit || ''))) fail(`${name}의 단위가 kg이 아니에요: '${sq(r.unit || '')}'`);
        const v = ['kg', 'price', 'won', 'vat'].map(k => num(r[k] || '')); if (v.some(x => x == null) || !v[0]) fail(`${name}의 수량이나 금액을 못 읽었어요`); out.push({ ym: `${y}-${String(m).padStart(2, '0')}`, day: +d[2], kg: v[0], price: v[1], won: v[2], vat: v[3] });
      }
    }
    if (!out.length) fail('명세 줄이 하나도 없어요'); if (!foot.length) fail('맨 아래 합계 줄(수량·공급가액·VAT·합계)을 못 찾았어요'); const yms = [...new Set(out.map(x => x.ym))]; if (yms.length > 1) fail(`두 달이 섞여 있어요: ${yms.join(', ')}. 달마다 나눈 명세서를 받아 주세요`);
    const S = [sum(out.map(x => x.kg)), sum(out.map(x => x.won)), sum(out.map(x => x.vat))], ok = t => Math.abs(S[0] - t[0]) <= .5 && Math.abs(S[1] - t[1]) <= 1 && Math.abs(S[2] - t[2]) <= out.length, all4 = foot[0].map((_, i) => sum(foot.map(f => f[i]))), T = ok(foot.at(-1)) ? foot.at(-1) : ok(all4) ? all4 : null;
    if (!T) { const f = foot.at(-1); fail(`줄을 더한 것과 적힌 합계가 달라요: 수량 ${fmt(S[0])} ↔ ${fmt(f[0])}, 공급가액 ${fmt(S[1])} ↔ ${fmt(f[1])}, 부가세 ${fmt(S[2])} ↔ ${fmt(f[2])}`); }
    if (Math.abs(T[1] + T[2] - T[3]) > 1) fail(`공급가액 + 부가세가 합계와 달라요: ${fmt(T[1] + T[2])} ↔ ${fmt(T[3])}`); if (tops.length && !tops.some(t => Math.abs(t - T[3]) <= 1) && Math.abs(sum(tops) - T[3]) > 1) fail(`위의 합계금액과 아래 합계가 달라요: ${fmt(tops[0])} ↔ ${fmt(T[3])}`);
    const say = out.filter(x => Math.abs(x.kg * x.price - x.won) > 1).map(x => `${+x.ym.slice(5)}/${x.day} 줄: ${fmt(x.kg)}kg × ${fmt(x.price)}원 = ${fmt(Math.round(x.kg * x.price))}원인데 ${fmt(x.won)}원으로 적힘`);
    out.sort((a, b) => a.day - b.day); return { month: yms[0], lines: out.map(x => [x.day, x.kg, x.price, x.won]), total: { kg: T[0], won: T[1], vat: T[2], sum: T[3] }, say };
  }

  const BAD = ['수량 다름', '공장에 없음', '명세서에 없음'], isBad = s => BAD.includes(s), same = (a, b) => Math.abs(a - b) <= .5;
  // a = 명세서 [[일, kg, 단가, 원]…] 또는 null, b = 공장 {sand: [[일, kg]…], total} 또는 null, ym = '2026-12'
  function compare(a, b, ym) {
    const last = new Date(Date.UTC(+ym.slice(0, 4), +ym.slice(5), 0)).getUTCDate(), A = (a || []).map(([day, kg, price]) => ({ day, kg, price })), B = ((b && b.sand) || []).map(([day, kg]) => ({ day, kg })), rows = [], byDay = !!a && !!b && B.length > 0;
    const take = (st, x, y) => { for (const i of [...x, ...y]) i.used = true; rows.push({ st, a: x, b: y, day: (x[0] || y[0]).day, far: x[0] && y[0] ? Math.abs(x[0].day - y[0].day) : 0 }); }, left = l => l.filter(x => !x.used);
    for (const x of A) if (x.kg < 0) take('반품·정정', [x], []);
    if (!a || !b || !B.length) { const st = !a ? '명세서 대기' : !b ? '공장 자료 대기' : b.total > 0 ? '날짜 없음' : '공장에 없음'; for (const x of left(A)) take(st, [x], []); for (const y of B) take(st, [], [y]); }
    else {
      for (const x of left(A)) { const y = left(B).find(y => y.day === x.day && same(y.kg, x.kg)); if (y) take('맞음', [x], [y]); }
      const parts = (one, l) => { for (let i = 0; i < l.length; i++) for (let j = i + 1; j < l.length; j++) { if (same(l[i].kg + l[j].kg, one.kg)) return [l[i], l[j]]; for (let k = j + 1; k < l.length; k++) if (same(l[i].kg + l[j].kg + l[k].kg, one.kg)) return [l[i], l[j], l[k]]; } return null; };
      for (const x of left(A)) { const p = parts(x, left(B).filter(y => y.day === x.day)); if (p) take('맞음', [x], p); } for (const y of left(B)) { const p = parts(y, left(A).filter(x => x.day === y.day)); if (p) take('맞음', p, [y]); }
      const pairs = (f, w) => left(A).flatMap(x => left(B).filter(y => f(x, y)).map(y => [x, y, w(x, y)])).sort((p, q) => p[2] - q[2] || p[0].day - q[0].day);
      for (const [x, y] of pairs((x, y) => same(x.kg, y.kg) && Math.abs(x.day - y.day) <= 3, (x, y) => Math.abs(x.day - y.day))) if (!x.used && !y.used) take('날짜 확인', [x], [y]);
      for (const [x, y] of pairs((x, y) => x.day === y.day, (x, y) => Math.abs(x.kg - y.kg))) if (!x.used && !y.used) take('수량 다름', [x], [y]);
      for (const x of left(A)) take('공장에 없음', [x], []); for (const y of left(B)) take('명세서에 없음', [], [y]);
    }
    const k = [...A, ...B].map(x => x.kg).filter(x => x > 0).sort((x, y) => x - y), mid = k.length < 3 ? 0 : k.length % 2 ? k[k.length >> 1] : (k[k.length / 2 - 1] + k[k.length / 2]) / 2, off = v => Math.abs(v - mid) > mid * .05;
    for (const r of rows) { const qa = sum(r.a.map(x => x.kg)), qb = sum(r.b.map(x => x.kg)); r.qa = r.a.length ? qa : null; r.qb = r.b.length ? qb : null; r.diff = r.a.length && r.b.length ? qa - qb : null; const many = r.a.length >= r.b.length ? r.a : r.b, whole = r.a.length === r.b.length ? [...r.a, ...r.b] : many; r.odd = mid > 0 && r.st !== '반품·정정' && whole.some(x => off(x.kg)) && !(whole.length > 1 && r.a.length !== r.b.length && !off(sum(whole.map(x => x.kg)))); r.edge = ['공장에 없음', '명세서에 없음'].includes(r.st) && byDay && (r.day <= 3 || r.day > last - 3); }
    rows.sort((x, y) => x.day - y.day || (y.qa || 0) - (x.qa || 0)); const ka = a ? sum(A.map(x => x.kg)) : null, kb = b ? b.total ?? sum(B.map(x => x.kg)) : null, pr = [...new Set(A.map(x => x.price))], n = s => rows.filter(r => s.includes(r.st)).length;
    return { rows, byDay, mid, ka, kb, na: A.length, nb: B.length, diff: a && b ? ka - kb : null, price: pr.length === 1 ? pr[0] : null, good: n(['맞음']), bad: n(BAD), look: n(['날짜 확인', '반품·정정']), odd: rows.filter(r => r.odd).length, wait: !a ? '명세서' : !b ? '공장' : '' };
  }
  const api = { setup, read, compare, isBad };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.MakerPdf = api;
})(typeof window !== 'undefined' ? window : globalThis);
