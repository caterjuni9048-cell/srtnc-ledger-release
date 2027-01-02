/* 장부 비서(설계 136): 글 다루기만. 화면·서버 코드 없음. 시험은 tests/helper.test.js */
(function (root) {
  'use strict';
  const L = typeof module === 'object' && module.exports ? require('./stockleft.js') : root.StockLeft, sq = v => String(v ?? '').replace(/\s/g, '');
  // ---- 가리기: AI에 보내는 글에서만. 화면의 표에는 그대로 보임 ----
  const KO = '가나다라마거너더러머버서어저고노도로모보소오조구누두루무부수우주아바사자배하허호';
  const mask = t => String(t ?? '').replace(/(?<![\d-])(?:\+?82[- .]?)?0?1[016789][- .]?\d{3,4}[- .]?\d{4}(?!\d)/g, '●전화').replace(/(?<![\d-])0(?:2|[3-6]\d|70|50\d?)[- .)]?\d{3,4}[- .]\d{4}(?!\d)/g, '●전화').replace(/(?<![\d-])1[568]\d\d-\d{4}(?!\d)/g, '●전화')
    .replace(/(?<![\d-])\d{3}-\d{2}-\d{5}(?!\d)/g, '●번호').replace(/(?<![\d-])(?!20\d\d-\d\d-\d\d)\d{2,6}-\d{2,6}-\d{2,7}(?:-\d{1,3})?(?![\d-])/g, '●번호')
    .replace(new RegExp(`(?<!\\d)(?:[가-힣]{2}\\s?)?\\d{2,3}\\s?[${KO}]\\s?\\d{4}(?!\\d)`, 'g'), '●차번호');
  // ---- 숫자 지키기: 답에 있는 숫자가 자료나 준의 말에 있는지 ----
  const DAY = /(?:20\d\d|\d\d)?\s*[-./년]?\s*\d{1,2}\s*[-./월]\s*\d{1,2}\s*일?|\d{4}년|\d{1,2}월/g, NUM = /\d[\d,]*(?:\.\d+)?/g, norm = s => { const n = Number(String(s).replace(/,/g, '')); return isFinite(n) ? String(n) : ''; };
  const KIND = /^\s*(톤|kg|㎏|킬로|말|세트|포대|포|장|건|줄|곳|개|대|원|만원|PLT|행)/i;
  function pool(list) {   // all = 모든 숫자, val = 날짜를 뺀 숫자(수량·건수)
    const all = new Set(), val = new Set(), add = (s, t) => { for (const m of t.match(NUM) || []) { const n = norm(m); s.add(n); } };
    for (const t of list) { const x = String(t ?? '').replace(/#[a-z]\d+/g, ' '); for (const m of x.matchAll(/(\d[\d,]*(?:\.\d+)?)\s*(만|천)/g)) for (const s of [all, val]) s.add(String(Math.round(Number(m[1].replace(/,/g, '')) * (m[2] === '만' ? 1e4 : 1e3)))); add(all, x); add(val, x.replace(/20\d\d-\d\d-\d\d/g, ' ').replace(/(?<!\d)\d{1,2}\/\d{1,2}(?![\d/])/g, ' ').replace(/\d{4}년|\d{1,2}월(?:\s*\d{1,2}일)?/g, ' ')); }
    for (const s of [all, val]) for (const n of [...s]) { s.add(String(+(n * 1000).toPrecision(12))); s.add(String(+(n / 1000).toPrecision(12))); }   // 톤 ↔ kg
    return { all, val };
  }
  /** 자료에 없는 숫자들. text 의 표식(#a3)·번호 매김(1. 2.)은 안 봄 */
  function strange(text, list) {
    const P = pool(list), out = [], t = String(text || '').replace(/#[a-z]\d+/g, m => ' '.repeat(m.length)).replace(/(^|\n)\s*\d{1,2}[.)]\s/g, m => ' '.repeat(m.length));
    for (const m of t.matchAll(NUM)) { const n = norm(m[0].replace(/,+$/, '')), unit = KIND.exec(t.slice(m.index + m[0].length)); if (!n || (unit ? P.val : P.all).has(n)) continue; if (/만원/.test((unit || [])[1] || '') && P.val.has(String(n * 1e4))) continue; out.push(m[0]); }
    return [...new Set(out)];
  }
  // ---- 준의 짧은 말 ----
  const bare = t => String(t || '').trim().replace(/[\s.!~?,…]+$/g, '').replace(/^(응|네|예|어|그래|좋아|맞아|오케이|ok)[\s,.!]+/i, '');
  /** 카드가 하나 떠 있을 때 "고쳐라"로 보는 말(대답 전체일 때만) */
  const isGo = t => /^(그대로|그렇게|이대로)?\s*(고쳐|고쳐라|고쳐\s?줘|고쳐\s?주세요|고치라|반영|반영해|반영하라|반영해라|반영해\s?줘|반영해\s?주세요)$/.test(bare(t));
  const isStop = t => /^(고치지\s?마|고치지\s?마라|하지\s?마|하지\s?마라|그만|그만둬|멈춰|멈춰라|취소|취소해|취소하라|아니|아니야|아니다)$/.test(bare(t));
  const MONEY = /금액|운임|공급가|부가세|비용|요금|얼마|단가|돈\b|돈이|돈은|원이|만\s?원/, money = t => MONEY.test(String(t || ''));
  const askFix = t => /고쳐|고치|바꿔|바꾸|수정|넣어|적어|지워|취소|빼\s?(줘|라|$)|정정|되돌|반영/.test(String(t || '')), did = t => /(고쳤|바꿨|바꾸었|수정했|정정했|넣었|반영했|적었|지웠|취소했|되돌렸|뺐)(어요|습니다|음|다|네요)|(고쳐|넣어|바꿔|적어)\s?(뒀|두었|놨)/.test(String(t || ''));
  /** AI 없이 바로 답하는 정해진 말 → [{name, from, to, t}] 또는 null. add(오늘, n) = 날짜 더하기 */
  function quick(text, today, add) {
    const t = sq(bare(text)).replace(/(좀)?(알려줘|알려라|알려달라|알려주세요|알려|보여줘|보여라|보여주세요|말해줘|말해라|말하라|보고하라|보고해|뭐야|뭐지|뭐있어|뭐있나|있어|있나|어때|줘)$/, '').replace(/(을|를|은|는|이|가|내용|현황|목록)+$/, ''), D = { 그제: -2, 어제: -1, 오늘: 0, 금일: 0, 내일: 1, 모레: 2 };
    let m = /^(그제|어제|오늘|금일|내일|모레)?(의)?(생산|출고)(량|건)?((이랑|하고|과|와|,|·|및|이나|랑)?(생산|출고)(량|건)?)?$/.exec(t);
    if (m) { const k = m[1] || '오늘', d = add(today, D[k]), w = [m[3], m[7]].filter((x, i, l) => x && l.indexOf(x) === i), nm = k === '금일' ? '오늘' : k; if (D[k] > 0 && w.includes('생산')) return null; return w.map(x => ({ name: x === '생산' ? 'makes' : 'ships', from: d, to: d, t: nm })); }
    if (/^(앞으로)?(남은|앞으로의?|앞으로남은)?(일정|일정들|할일)(들)?$/.test(t) && t !== '') return [{ name: 'plan' }];
    if (/^(지금|현재|오늘)?재고(표|량)?$/.test(t)) return [{ name: 'stock' }];
    if (/^(장부에)?(아직)?(안들어간|안들어갔|못들어간|멈춘|빠진)(것|거|건|게|출고)?(들)?$/.test(t)) return [{ name: 'stuck' }];
    return null;
  }
  // ---- 찾기 ----
  const keyOf = t => L.key(t), digit = c => c >= '0' && c <= '9';
  function has(field, tok) {   // 마곡-5 가 마곡-54 에 걸리지 않게 숫자 끝을 봄
    for (let i = field.indexOf(tok); i >= 0; i = field.indexOf(tok, i + 1)) { const a = field[i - 1] || '', b = field[i + tok.length] || ''; if (!(digit(tok[0]) && digit(a)) && !(digit(tok[tok.length - 1]) && digit(b))) return true; } return false;
  }
  /** fields 가 q 의 낱말을 모두 담고 있는지. alias(낱말) → 같은 뜻의 이름들 */
  function match(fields, q, alias) {
    const F = fields.map(keyOf).filter(Boolean), raw = fields.map(x => sq(x).toUpperCase()); const whole = keyOf(q); if (!whole) return true;
    const one = w => [w, ...(alias ? alias(w) : [])].map(keyOf).filter(Boolean).some(k => F.some(f => has(f, k))) || raw.some(f => has(f, sq(w).toUpperCase())), toks = String(q).split(/[\s,]+/).filter(x => keyOf(x));
    return one(q) || (toks.length > 0 && toks.every(one));
  }
  // ---- 자료 → AI 가 읽을 글. 60줄·9천 자까지. 자른 만큼 알려 줌 ----
  function pack(id, x, max = 9000) {
    const one = v => mask(String(v ?? '')).replace(/\s*[\r\n]+\s*/g, ' / ').replace(/\|/g, '/'), head = [`[${id}] ${one(x.title)} · 모두 ${x.rows.length}${x.unit || '줄'}`]; for (const s of x.sum || []) head.push(`합계 ${one(s)}`); for (const s of x.note || []) head.push(`알림: ${one(s)}`);
    let t = head.join('\n') + `\n표식 | ${x.cols.join(' | ')}`, n = 0; for (const r of x.rows.slice(0, 60)) { const l = `\n${r.ref || '-'} | ${(r.say || r.c).map(one).join(' | ')}`; if (t.length + l.length > max) break; t += l; n++; }
    return t + (n < x.rows.length ? `\n(앞의 ${n}줄만 보냄. 나머지 ${x.rows.length - n}줄은 안 보임. 합계와 모두는 전체 기준)` : '');
  }
  /** [[이름, 단위, 수량]] → ['제품 24톤', …] 같은 이름끼리 더함 */
  function total(list) { const m = new Map(); for (const [n, u, q] of list) { if (q == null || !isFinite(q)) continue; const k = keyOf(n) + '|' + u, x = m.get(k) || [n, u, 0]; x[2] = +(x[2] + Number(q)).toFixed(6); m.set(k, x); } return [...m.values()]; }
  /** 고를 단추를 말로 고른 것: '두 번째 비고에', 'T열', 단추 글 그대로. 아니면 -1 */
  function picked(t, l) {
    t = sq(t); if (t.length > 24 || /말고|아니라|빼고|둘다|모두|전부/.test(t)) return -1; const one = f => { const m = l.map((x, i) => f(sq(x)) ? i : -1).filter(i => i >= 0); return m.length === 1 ? m[0] : -1; }, e = one(x => x === t); if (e >= 0) return e;
    const c = /(?:^|[^A-Za-z])([A-Za-z]{1,2})열/.exec(t); if (c) return one(x => new RegExp('(^|[^A-Z])' + c[1].toUpperCase() + '열').test(x));
    const n = /(첫|두|세|네|[1-4])번째|^([1-4])번(?:이요|으로|에|요)?$/.exec(t); if (!n) return -1; const i = n[2] ? +n[2] - 1 : { 첫: 0, 두: 1, 세: 2, 네: 3 }[n[1]] ?? +n[1] - 1; return i < l.length ? i : -1;
  }
  /** AI가 날짜 옆에 적은 요일을 달력대로 바로잡음. 해는 오늘과 가장 가까운 것 */
  function week(t, today) {
    const Y = +today.slice(0, 4), T = Date.parse(today), of = (m, d) => { const l = [Y - 1, Y, Y + 1].map(y => new Date(Date.UTC(y, m - 1, d))).filter(x => x.getUTCMonth() === m - 1).sort((a, b) => Math.abs(a - T) - Math.abs(b - T)); return l.length ? '일월화수목금토'[l[0].getUTCDay()] : ''; };
    return t.replace(/(?<![\d년/.-]\s?)(\d{1,2})(\/|월\s?)(\d{1,2})(일?\s?\(|일?\s)([월화수목금토일])(?=요일|\))/g, (x, m, a, d, b, w) => (of(+m, +d) ? m + a + d + b + of(+m, +d) : x)).replace(/([월화수목금토일])(요일\s?\()(\d{1,2})(\/|월\s?)(\d{1,2})(?=일?\))/g, (x, w, a, m, b, d) => (of(+m, +d) ? of(+m, +d) + a + m + b + d : x));
  }
  const api = { week, picked, mask, strange, isGo, isStop, money, askFix, did, quick, match, pack, total, keyOf };
  if (typeof module === 'object' && module.exports) module.exports = api; else root.Helper = api;
})(typeof window !== 'undefined' ? window : globalThis);
