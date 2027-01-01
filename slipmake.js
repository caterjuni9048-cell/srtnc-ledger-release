/* 앱 안에서 출고증 만들기(설계 16). 양식 묶음(엑셀·값 뺀 바탕 PDF/그림·자리표) + 건 내용 → 엑셀·PDF·미리보기.
   값 규칙은 notebook/slip_core.py 와 같아야 함: tests/slip_rules.json 으로 양쪽을 같이 시험. */
(function (root) {
  'use strict';
  const DOW = ['일', '월', '화', '수', '목', '금', '토'];
  const DONG = /\((?![가나다라마바사아자차카타파하]동\)|(?:관리|본관|별관|신관|구관|연구|생산|사무|공장|창고|상가|기숙사?|주차|경비|복지|후생)동\))[가-힣]+\d*동\)/;
  const METRO = '서울|부산|대구|인천|광주|대전|울산|세종';
  const PROV = /^(경기|강원|충북|충남|충청북|충청남|전북|전남|전라북|전라남|경북|경남|경상북|경상남|제주)(특별자치도|도)?\s*/;
  const SEOUL_GU = '종로|용산|성동|광진|동대문|중랑|성북|강북|도봉|노원|은평|서대문|마포|양천|구로|금천|영등포|동작|관악|서초|강남|송파|강동';
  const GANGSEO_DONG = '염창|등촌|화곡|가양|마곡|내발산|외발산|공항|방화|개화|과해|오곡|오쇠';
  const NOTE = '(상세주소 연락요망)';
  const ZIPCODE = /^\s*[\[(]?\d{5}[\])]?\s*/;
  const METRO_RE = new RegExp(`^(${METRO})(특별자치시|특별시|광역시|시)?(?=\\s|[가-힣]+[구군](?:\\s|$))\\s*`);
  const str = v => String(v == null ? '' : v);
  class SlipStop extends Error { constructor(m) { super(m); this.name = 'SlipStop'; } }

  // ---- 값 규칙(slip_core.py 와 같음) ----
  const hasSido = addr => { const a = str(addr).replace(ZIPCODE, '').trim(); return PROV.test(a) || METRO_RE.test(a); };
  function fillSido(addr, raw) {
    const a = str(addr).trim();
    if (!a || hasSido(a)) return a;
    if (new RegExp(`^(${SEOUL_GU})구(?=\\s|$)`).test(a) ||
        (/^강서구(?=\s|$)/.test(a) && new RegExp(`(?<![가-힣])(${GANGSEO_DONG})\\d*동(?![가-힣])`).test(str(raw || a)))) return '서울 ' + a;
    return a;
  }
  /** 현장명과 같은 괄호 묶음·쉼표 조각을 뺀 주소 */
  function stripSite(addr, site) {
    const key = x => str(x).replace(/[\s()]/g, ''), want = key(site); let out = str(addr);
    if (want) {
      out = out.replace(/\s*\(([^()]*)\)/g, (m, g) => key(g) === want ? '' : m);
      const b = out.split(',');
      out = [b[0]].concat(b.slice(1).filter(x => key(x) !== want)).join(',');
    }
    return out;
  }
  function cleanAddr(addr, site) {
    const src = str(addr); let out = stripSite(src, site);
    out = out.replace(new RegExp('\\s*' + DONG.source, 'g'), '').trim();
    return fillSido(out || src, src);
  }
  // ---- 덜 적힌 하차지(설계 48). 알리기만 하고 만드는 값은 안 바꿈 ----
  const SPAN = '(?![\\d-]|\\s*(?:간|가|번?길|로|~|∼|주변|일대|외\\s*\\d))';   // '○○로40간'·'○○로 15~'는 공사 구간이지 번지가 아님
  const ROAD = new RegExp(`(?<![~∼]\\s*|[가-힣A-Za-z0-9.·])([가-힣A-Za-z0-9.·]*[가-힣]\\d*(?:길|로)|[가-힣A-Za-z0-9.·]*[가-힣](?<![시군구읍면동])\\s+\\d+(?:번)?길)\\s*(?:지하\\s*)?(\\d+(?:-\\d+)?)${SPAN}`), LOT = new RegExp(`(?<![가-힣0-9])([가-힣]+\\d*(?:동|리|가)|[가-힣]+\\d가)\\s*(산\\s*)?(\\d+(?:-\\d+)?)${SPAN}(?!\\s*(?:층|호|동|차|단지|주민))`);
  /** 주소에서 '도로명+번호'(없으면 '동+번지')만. 괄호 밖만 봄. 없으면 '' */
  function addrSpot(addr, site) {
    const a = stripSite(addr, site).replace(/\([^()]*\)?/g, ' '), m = ROAD.exec(a), l = m ? null : LOT.exec(a);
    return m ? m[1].replace(/\s/g, '') + m[2] : l ? l[1] + (l[2] ? '산' : '') + l[3] : '';
  }
  /** 출고증에 찍을 하차지에서 빠진 것: ['시·도', '도로명 주소나 번지'] 가운데 */
  function thinAddr(addr, site) {
    if (!str(addr).trim()) return [];
    if ([...stripSite(addr, site).matchAll(/\(([^()]*)\)/g)].some(m => hasSido(m[1]) && addrSpot(m[1], ''))) return [];   // '○○화물 영업소(시·도 … 번지)'처럼 괄호 안에 온전한 주소(설계 68)
    return [...(hasSido(cleanAddr(addr, site)) ? [] : ['시·도']), ...(addrSpot(addr, site) ? [] : ['도로명 주소나 번지'])];
  }
  /** 덜 적힌 건에 권할 지난 주소(최근 것부터 3개까지). 회사·전화가 같고 구가 다르지 않은 온전한 주소만. 저절로 바꾸지 않음 */
  function pastAddrs(job, jobs) {
    const co = x => str(x).replace(/\s/g, ''), tel = x => str(x).replace(/\D/g, ''), gu = x => regionName(fillSido(x, x)), t = tel(job.phone), g = gu(job.dest_addr), out = [], seen = new Set();
    if (t.length < 9 || !co(job.company)) return [];
    for (const x of [...jobs].sort((a, b) => str(b.arrive_date).localeCompare(str(a.arrive_date)))) {
      if (String(x.id) === String(job.id) || co(x.company) !== co(job.company) || tel(x.phone) !== t || !str(x.dest_addr).trim() || thinAddr(x.dest_addr, x.site_name).length) continue;
      const h = gu(x.dest_addr), k = h + '|' + addrSpot(x.dest_addr, x.site_name); if ((g && h && g !== h) || seen.has(k)) continue;
      seen.add(k); out.push({ id: x.id, addr: fillSido(stripSite(x.dest_addr, x.site_name).trim(), x.dest_addr), site: str(x.site_name).trim(), date: str(x.arrive_date) }); if (out.length === 3) break;
    }
    return out;
  }
  function regionName(addr) {
    const a = str(addr).replace(ZIPCODE, '').trim(), m = METRO_RE.exec(a);
    let name;
    if (m) { const g = /^([가-힣]+?[구군])(?=\s|$)/.exec(a.slice(m[0].length)); name = g ? g[1] : m[1]; }
    else { const g = /^([가-힣]+?[시군구])(?=\s|$|[가-힣]+구\s)/.exec(a.replace(PROV, '')); if (!g) return ''; name = g[1]; }
    return name.length >= 3 && /[시군구]$/.test(name) ? name.slice(0, -1) : name;
  }
  const sheetName = (site, number, addr) => regionName(addr) || str(site + '-' + number).replace(/[\\/?*[\]:]/g, '').slice(0, 31);
  const estWidth = (t, size) => size * [...t].reduce((s, c) => s + (c.codePointAt(0) > 0x2E7F ? 1 : c === ' ' ? 0.35 : 0.58), 0);
  function breakAddr(t, width, size) {
    if (!width || !size || t.includes('\n') || estWidth(t, size) <= width * 0.95) return t;
    const cut = i => [t.slice(0, i).trim(), t.slice(i).trim()], n = (s, c) => s.split(c).length - 1;
    const pick = re => [...t.matchAll(re)].map(m => m.index);
    const paren = pick(/\(/g).filter(i => t.slice(0, i).trim()).map(cut);
    const space = pick(/ +(?!\d)/g).filter(i => n(t.slice(0, i), '(') === n(t.slice(0, i), ')')).map(cut);
    for (const g of [paren, space]) {
      const ok = g.filter(p => p[0] && p[1] && Math.max(estWidth(p[0], size), estWidth(p[1], size)) <= width * 0.95);
      if (ok.length) return ok.reduce((a, b) => Math.abs(estWidth(b[0], size) - estWidth(b[1], size)) < Math.abs(estWidth(a[0], size) - estWidth(a[1], size)) ? b : a).join('\n');
    }
    return t;
  }
  /** 긴 주소를 칸 높이 안에서 여러 줄로(설계 21). 띄어쓴 곳에서만, 괄호 안은 안 끊음. 못 넣으면 그대로(place 가 멈춤) */
  function wrapAddr(t, f, notes, loose) {
    const room = f.w - 3.7, pt = f.sz * 0.996, fit = x => emW(x) * pt <= room, one = t.replace(/\s*\n\s*/g, ' ').replace(/ {2,}/g, ' ').trim();
    if (!f.h || !f.wrap || t.split('\n').every(fit)) return t;
    const max = Math.floor((f.h + 0.5) / (f.sz * 1.2533)) - notes, out = [];
    for (const w of one.match(/\([^()]*\)|[^\s()]+(?:\([^()]*\)[^\s()]*)?/g) || []) { const l = out[out.length - 1]; if (l !== undefined && fit(l + ' ' + w)) out[out.length - 1] = l + ' ' + w; else out.push(w); }
    if (out.length <= max && out.every(fit) && out.join('').replace(/\s/g, '') === one.replace(/\s/g, '')) return out.join('\n');
    return loose || !/[^\s(]\(/.test(one) ? t : (r => r.includes('\n') ? r : t)(wrapAddr(one.replace(/([^\s(])\(/g, '$1 ('), f, notes, true));   // 글자에 붙은 괄호 때문에 안 들어가면 괄호 앞에서도 나눔(설계 68)
  }
  /** 현장명이 한 줄로는 6pt보다 작아지면 두 줄(가장 고르게 나뉘는 빈칸·물결 뒤)로. 엑셀이 한없이 줄이면 4pt대라 못 읽음(설계 25) */
  const SITE = { min: 6, max: 6.5 };
  function siteText(t, f) {
    if (!f || f.wrap || !f.shrink || emW(t) * SITE.min <= f.w - 3.7) return { v: t, t }; const room = f.w - 3.7;
    let best = null;
    [...t.matchAll(/ +|~/g)].forEach(m => { const e = m.index + m[0].length, a = t.slice(0, m[0] === '~' ? e : m.index), b = t.slice(e), w = Math.max(emW(a), emW(b)); if (a && b && (!best || w < best.w)) best = { w, t: a + '\n' + b }; });
    const pt = best && Math.min(SITE.max, Math.floor(room / best.w * 2) / 2);
    return pt >= 5 ? { v: best.t, t: best.t, two: pt } : { v: t, t };
  }
  const ymd = s => { const m = /^(\d{4})-(\d\d)-(\d\d)$/.exec(str(s)); if (!m) throw new SlipStop('도착 날짜가 없습니다'); return new Date(Date.UTC(+m[1], m[2] - 1, +m[3])); };
  const longDate = s => { const d = ymd(s); return `${d.getUTCMonth() + 1}월 ${d.getUTCDate()}일 ${DOW[d.getUTCDay()]}요일`; };
  const shortDate = s => { const d = ymd(s); return `${d.getUTCMonth() + 1}월 ${d.getUTCDate()}일`; };
  const comma = n => str(n).replace(/\B(?=(\d{3})+(?!\d))/g, ',');

  // ---- 한 장에 여러 품목 + 송장 수량(설계 20) ----
  /** 톤이 아닌 품목 한 줄. 무게를 아는 것만(지난 출고증 기준) */
  const PACK = { 말: ['20kg/pail', () => true], 세트: ['20kg/set', p => /방청제/.test(p)], 포: ['20kg/지대', p => /바탕\s*조정재/.test(p)] };
  /** 종이에 찍는 이름(설계 28): 준이 정식명에 연결해 둔 말통 이름만 바꿈(건의 글자는 그대로). 표는 앱이 정식명 목록에서 넣어 줌 */
  let PRINT = new Map();
  const setPrintNames = m => { PRINT = new Map(m); };
  const AS_TYPED = 'as_typed', asTyped = it => (it.user_edited || []).includes(AS_TYPED);   // 준이 수정 창에서 고친 품명: 적은 글자 그대로 찍음(설계 105)
  const printName = it => { const p = str(it.product).trim(); return it.unit === '톤' || asTyped(it) ? p : PRINT.get(p) || p; };
  function extraRow(it) {
    const p = str(it.product).trim(), k = Object.prototype.hasOwnProperty.call(PACK, it.unit) && PACK[it.unit], n = Number(it.qty);
    if (!p) throw new SlipStop('이름 없는 품목이 있습니다');
    if (!k || !k[1](p)) throw new SlipStop(`${p} ${str(it.qty)}${str(it.unit)}: 한 ${str(it.unit) || '개'}의 무게를 몰라 한 장에 못 담습니다`);
    if (!(n > 0) || !Number.isInteger(n)) throw new SlipStop(`${p}: 수량이 정수가 아닙니다`);
    return { name: printName(it), spec: k[0], kg: n * 20, rem: n + it.unit + (str(it.lid_color).trim() ? ` (${str(it.lid_color).trim()}캡)` : '') };
  }
  // ---- 송장에만 있고 안 나간 품목(설계 69, 준 12/30 "송장대로"): 종이에는 찍고 건의 품목(=장부)에는 안 넣음 ----
  const NOTE_ITEM = /^(.*?\S)\s*:?\s*(\d+(?:\.\d+)?)\s*(톤|말|세트|포)(?:\s*\(\s*(백색|황색|청색|녹색|회색|적색)\s*(?:캡|뚜껑)?\s*\))?$/;
  /** 송장 표기 칸이 품목 목록이면 [{ product, qty, unit, lid_color }], 한 조각이라도 못 읽으면 null */
  function noteItems(job) {
    const t = str(job.invoice_note).replace(/\s+/g, ' ').trim().replace(/^송장\s*(?:표기|각)?\s*:?\s*/, ''), ps = t ? t.split(/\s*[,+/]\s*|\s+및\s+/).map(x => NOTE_ITEM.exec(x)) : [];
    return ps.length && ps.every(m => m && /[가-힣A-Za-z]/.test(m[1]) && +m[2] > 0) ? ps.map(m => ({ product: m[1], qty: +m[2], unit: m[3], lid_color: m[4] || null })) : null;
  }
  const nameKey = s => str(s).replace(/\s+/g, '').toLowerCase().replace(/몰탈|몰타르/g, '모르타르').replace(/코팅제/g, '코팅재').replace(/방청재/g, '방청제').replace(/철근방청제/g, '방청제');
  /** 같은 제품 이름인가: 앞의 공법 한 낱말은 한쪽에만 있어도 같은 것 */
  function sameName(a, b) { const r = s => nameKey(str(s).trim().split(/\s+/).slice(1).join(' ')), x = nameKey(a), y = nameKey(b); return !!x && !!y && (x === y || r(a) === y || x === r(b)); }
  const samePart = (x, n) => x.unit === n.unit && (sameName(x.product, n.product) || sameName(printName(x), n.product));
  /** { items: 종이에 더 찍을 품목, why: 송장에만 있는데 안 찍는 까닭, left: 송장에만 있는 것 모두, pairs: [[실제, 송장]] } */
  function invoiceOnly(job) {
    const list = noteItems(job), its = job.items || [], used = new Set(), pairs = [];
    if (!list) return { items: [], why: '', left: [], pairs };
    const left = list.filter(n => { const i = its.findIndex((x, k) => !used.has(k) && samePart(x, n)); if (i < 0) return true; used.add(i); pairs.push([its[i], n]); return false; }), miss = its.filter((x, k) => !used.has(k));
    let why = '';
    if (left.some(n => n.unit === '톤')) why = '톤 제품이 실제와 달라요.';
    else if (left.length && its.filter(x => x.unit === '톤').length > 1) why = '차가 여러 대라 어느 장에 찍을지 몰라요.';
    else { const n = left.find(a => miss.some(b => b.unit === a.unit)); if (n) why = `실제 품목 '${str(miss.find(b => b.unit === n.unit).product).trim()}'과(와) 같은 것인지 몰라요. 송장 표기에 송장의 품목을 모두, 실제 품목과 같은 이름으로 적어 주세요.`; }
    if (!why) for (const n of left) { try { extraRow(n); } catch (e) { why = `${e.message}.`; break; } }
    return { items: why ? [] : left, why, left, pairs };
  }
  const partText = x => `${str(x.product).trim()} ${Number(x.qty)}${x.unit}`;
  /** 건의 '송장 표기' 칸 → 톤 수. 비었으면 null, 못 읽으면 멈춤 */
  function invoiceTon(job, item) {
    const t = str(job.invoice_note).trim(); if (!t) return null;
    if (item && noteItems(job)) { const p = invoiceOnly(job).pairs.find(x => x[0] === item); return p ? p[1].qty : null; }   // 품목 목록으로 적힌 것(설계 69)
    const m = /^(?:송장\s*(?:표기|각)?\s*)?(\d+(?:\.\d+)?)\s*톤\s*(?:씩|표기|기준)?$/.exec(t);
    if (!m || !(+m[1] > 0)) throw new SlipStop(`송장 표기를 못 읽었습니다: ${t} — [내용 수정]에서 '27톤'처럼 적어 주세요`);
    return +m[1];
  }
  /** 참조 글에만 있는 송장 수량(칸이 비었을 때 물어보려고) */
  function noteTon(job) {
    if (str(job.invoice_note).trim()) return null;
    const m = /송장[^\d,/]{0,8}(\d+(?:\.\d+)?)\s*톤/.exec(str(job.note)); return m && +m[1] > 0 ? +m[1] : null;
  }
  const invFor = (job, item) => { const n = invoiceTon(job, item); return n === null || n === Number(item.qty) ? null : n; };
  const cellAt = a => { const m = /^([A-Z]+)(\d+)$/.exec(a); return [m[1], +m[2]]; };
  /** 품목 줄 자리: 첫 줄 수량 칸에서 잰 거리(양식 4종의 실제 PDF에서 같음) */
  function rowGrid(lay) {
    if (lay.grid) return lay.grid;   // 새 양식 묶음(설계 21): 양식마다 실제 PDF에서 잰 자리
    return [0, 1].map(h => {
      const g = k => lay.fields.find(x => x.key === k && x.half === h), q = g('qty'), b = g('bags'), t = g('total');
      const d = q && q.w - 51.24, unit = q && b && b.cx - q.cx > 140;
      if (!q || !b || !t || !(d > -0.1 && d < 0.7) || cellAt(q.cell)[0] !== 'L' || cellAt(b.cell)[0] !== 'P') throw new SlipStop('이 양식은 품목 줄 자리를 몰라 여러 품목을 못 담습니다');
      return { row: cellAt(q.cell)[1], rows: cellAt(t.cell)[1] - cellAt(q.cell)[1], y: q.y[0], pitch: 19.09, unit,
        cols: { A: ['no', q.cx - 299.17 - d, 54], C: ['name', q.cx - 217.46 - d, 108.9], G: ['spec', q.cx - 122.09 - d, 81.8], L: ['kg', q.cx, q.w], ...(unit ? { N: ['unit', q.cx + 39.74, 30] } : {}), P: ['rem', b.cx, b.w] } };
    });
  }

  // ---- 출고번호(설계 27): 건에 적힌 것만 찍음. 업무비서의 '미기재' 같은 글은 번호가 아님 ----
  /** 차가 여러 대(톤 품목 2줄 이상)면 차례대로 -01, -02 (준 12/25 "나누는 것으로 하라"). 서버 017 ship_truck_no 와 같은 규칙 */
  const shipNo = (job, item) => {
    const t = flat(job.ship_no); if (!t || /^(미기재|없음|미정|해당\s*없음|0|[-–—]+)$/.test(t)) return '';
    const tons = (job.items || []).filter(x => x.unit === '톤'), i = item ? tons.indexOf(item) : -1; if (tons.length < 2 || i < 0) return t;
    const m = /^(.*-)(\d{1,3})$/.exec(t); return m ? m[1] + str(+m[2] + i).padStart(m[2].length, '0') : `${t}-${str(i + 1).padStart(2, '0')}`;
  };
  /** 번호 칸 두 곳(위·아래 벌): 현장명 칸보다 4줄 위의 P열. 높이는 거래일자 글자에서 잰 거리(양식 9종 9.6~9.9pt) */
  const noFields = lay => [0, 1].map(h => {
    const site = lay.fields.find(x => x.key === 'site' && x.half === h), date = lay.fields.find(x => x.key === 'date' && x.half === h), g = rowGrid(lay)[h];
    if (!site || !date || !g) throw new SlipStop('이 양식은 출고번호 칸 자리를 몰라요');
    return { key: 'no', half: h, cell: 'P' + (cellAt(site.cell)[1] - 4), cx: g.cols.P[1], w: g.cols.P[2], y: [date.y[0] + 6.55], pt: 9, sz: 9, shrink: true, valign: 'center' };
  });

  // ---- 출고증만 고쳐 쓰기(설계 104): 품목 줄을 준이 적은 대로 찍음. 건의 품목(=업무·장부)은 안 바꿈 ----
  /** 고쳐 쓸 때 본 품목. 그 뒤 건의 품목이 바뀌면 고쳐 쓴 것을 안 씀 */
  const printBase = items => JSON.stringify(items.map(x => [flat(x.product), Number(x.qty) || 0, str(x.unit), flat(x.lid_color), ...(asTyped(x) ? [1] : [])]));   // 찍는 이름을 다시 고른 것도 바뀐 것으로 봄
  /** { rows } = 지금 쓸 것, { stale: true } = 품목이 바뀌어 안 쓰는 것, null = 없음 */
  function printEdit(job, key, items) {
    const e = job.slip_print && typeof job.slip_print === 'object' && Object.prototype.hasOwnProperty.call(job.slip_print, key) ? job.slip_print[key] : null;
    return !e || !Array.isArray(e.rows) || !e.rows.length ? null : e.base === printBase(items) ? { rows: e.rows } : { stale: true, rows: e.rows };
  }
  /** 장부 비고에 적을 출고증 표기(설계 115): 고치기 전 줄과 제품명·수량·줄 수가 다를 때만 [{n, q}] */
  function printSay(rows, was) {
    if (rows.length === was.length && rows.every((r, i) => flat(r.name) === flat(was[i].name) && Number(r.kg) === Number(was[i].kg))) return null;
    return rows.map(r => { const m = /^(\d[\d.,]*)\s*(말|통|세트|SET)/i.exec(flat(r.rem)), kg = Number(r.kg); return { n: flat(r.name), q: m ? m[1] + m[2] : kg >= 1000 && kg % 10 === 0 ? kg / 1000 + '톤' : comma(kg) + 'kg' }; });
  }
  const printLine = r => [r.name, r.spec, `${comma(r.kg)}kg`, r.rem].map(flat).filter(Boolean).join(' · ');
  /** 적은 줄 검사: 틀린 것 [몇째 줄, 칸, 까닭]. 없으면 null */
  function printBad(rows, max) {
    if (!rows.length) return [0, '', '한 줄은 있어야 해요'];
    if (rows.length > max) return [max, 'name', `이 양식은 한 장에 ${max}줄까지예요`];
    for (const [i, r] of rows.entries()) {
      if (!flat(r.name)) return [i, 'name', '제품명을 적어 주세요']; if (flat(r.name).length > 40) return [i, 'name', '제품명은 40자까지예요'];
      if (flat(r.unit).length > 20) return [i, 'unit', '단위는 20자까지예요'];
      if (flat(r.spec).length > 30) return [i, 'spec', '규격은 30자까지예요'];
      if (!/^\d{1,7}$/.test(str(r.kg)) || !(+r.kg > 0)) return [i, 'kg', /^\d+\.\d+$/.test(str(r.kg)) ? '수량은 1kg 단위로 적어 주세요(양식 칸이 소수점을 안 보여요)' : '수량은 kg 숫자로 적어 주세요. 예: 24000'];
      if (flat(r.rem).length > 40) return [i, 'rem', '비고는 40자까지예요'];
    }
    return null;
  }
  const printMax = lay => lay.kind === 'refine' ? lay.rows : Math.min(...rowGrid(lay).map(g => g.rows));
  /** 고치기 전의 줄. 무게나 포장을 모르는 품목은 빈칸으로 두어 준이 적게 함. per = 한 포·한 통 무게(비고를 맞춰 줄 때) */
  function printRows(job, items, lay, own) {
    const refine = lay.kind === 'refine';
    const ton = (x, o) => { const kg = Math.round(Number(x.qty) * 1000) || '', per = o.kg, n = kg ? kg / per : 0, inv = refine ? null : (() => { try { return invFor(job, x); } catch (e) { return null; } })();
      return { name: o.name, spec: o.spec, kg, rem: Number.isInteger(n) && n ? `${refine ? comma(n) + ' ' : n}포${inv ? `(송장${inv}톤기준)` : ''}` : '', per, ...(refine ? { unit: o.unit } : {}) }; };
    const first = k => str((lay.fields.find(y => y.key === k && y.half === 0) || {}).sample);
    const more = refine ? [] : invoiceOnly(job).items;
    return items.concat(more).map(x => {
      if (refine) { const n = jobRow(lay, x.product); return ton(x, n ? { ...n, name: asTyped(x) && !n.own ? flat(x.product) : n.name } : { name: flat(x.product), spec: '', unit: '', kg: 25 }); }
      if (x.unit === '톤') return ton(x, own && x === items[0] ? own : { name: !asTyped(x) && first('name') || flat(x.product), spec: first('spec'), kg: 25 });
      try { const r = extraRow(x); return { name: r.name, spec: r.spec, kg: r.kg, rem: r.rem, per: 20 }; } catch (e) { return { name: printName(x), spec: '', kg: '', rem: `${Number(x.qty) || ''}${str(x.unit)}`, per: 0 }; }
    });
  }

  /** 건 내용 → 칸 이름별 값(엑셀에 쓸 값 v, 보이는 글 t). extra: 같은 장에 담을 톤 아닌 품목들 */
  function values(job, item, lay, extra = [], opt = {}) {
    const miss = [['현장명', job.site_name], ['하차지', job.dest_addr], ['인수자', job.receiver], ['도착 날짜', job.arrive_date]].filter(x => !str(x[1]).trim()).map(x => x[0]);
    if (miss.length) throw new SlipStop('빈 칸: ' + miss.join(', '));
    const ed = opt.edit || null, r0 = ed && ed[0], wet = item.unit !== '톤', w = wet && !ed ? extraRow(item) : null;   // 톤 제품 없이 말통만 나가는 건(설계 21): 첫 줄부터 말통
    const own = !wet && opt.own || null;   // 직접 적은 제품: 빌린 양식에 품명·규격·포 무게를 바꿔 찍음
    const typed = !ed && !wet && !own && asTyped(item);
    if ((wet || own || ed || typed) && !(lay.grid && lay.fields.some(x => x.key === 'name'))) { const e = new SlipStop(`${ed ? '고쳐 쓰는' : own ? '직접 적은 제품의' : typed ? '제품명을 적은 그대로 찍는' : '말통만 나가는'} 출고증은 새 양식 파일이 있어야 해요. 받은 양식 파일을 한 번 넣어 주세요`); e.code = 'newform'; throw e; }
    if (!ed && !wet && !(Number(item.qty) > 0)) throw new SlipStop('수량이 없습니다');
    const kg = ed ? Number(r0.kg) : wet ? w.kg : Math.round(Number(item.qty) * 1000), per = own ? own.kg : 25, bags = wet || ed ? 0 : bagCount(kg, per);
    const f = lay.fields.find(x => x.key === 'addr' && x.half === 0), sep = lay.fields.some(x => x.key === 'note');
    let addr = cleanAddr(job.dest_addr, job.site_name);
    addr = breakAddr(addr, f.wrap_pt, f.sz);
    const asks = /연락요망/.test(addr.replace(/\s/g, '')), depot = wet && /(화물|택배)(?!\s*터미널)/.test(str(job.dest_addr));   // 화물 영업소로 보내는 말통
    const line2 = !sep && !asks && !depot;
    addr = wrapAddr(addr, f, line2 ? 1 : 0);
    if (line2) addr += '\n' + NOTE;
    const T = t => ({ v: t, t }), inv = wet || ed ? null : invFor(job, item), more = ed ? ed.slice(1).map(r => ({ name: flat(r.name), spec: flat(r.spec) || ' ', kg: Number(r.kg), rem: flat(r.rem) || ' ' })) : extra.concat(invoiceOnly(job).items).map(extraRow), sum = more.reduce((s, x) => s + x.kg, kg);
    if (more.length) { const n = Math.min(...rowGrid(lay).map(g => g.rows)); if (more.length + 1 > n) throw new SlipStop(`한 장에 ${n}줄까지만 됩니다(지금 ${more.length + 1}줄)`); }
    const first = k => { const x = lay.fields.find(y => y.key === k && y.half === 0); return x ? { t: x.sample, keep: true } : undefined; };   // 톤 제품은 양식에 적힌 품명·규격 그대로
    const warn = depot ? ["주소에 화물·택배가 있어 '(상세주소 연락요망)'은 뺐어요"] : hasSido(addr) ? [] : ['주소에 시·도 없음 — 확인 필요'];
    if (!ed) warn.push(...invWarn(job, wet));
    if (own) warn.push(borrowed(lay.product));
    const tail = inv ? `포(송장${inv}톤기준)` : '포', fit = t => ({ v: t, t, shrink: true });   // 수량·합계는 늘 실제 수량. 송장 수량은 비고에 같이 보임(준 12/24)
    return {
      date: T(longDate(job.arrive_date)), site: siteText(str(job.site_name).trim(), lay.fields.find(x => x.key === 'site')), addr: T(addr), note: T(depot ? '' : NOTE), sdate: T(shortDate(job.arrive_date)),
      time: T(job.ship_type === '당착' ? '당일' : timeText(job.arrive_time)), receiver: T(whoText(job.receiver)), phone: T(str(job.phone)),
      name: ed ? fit(flat(r0.name)) : wet || own ? fit((w || own).name) : typed ? fit(str(item.product).trim()) : first('name'), spec: ed ? fit(flat(r0.spec)) : wet ? T(w.spec) : own ? fit(own.spec) : first('spec'),
      qty: { v: kg, t: comma(kg) }, bags: ed ? { v: flat(r0.rem), t: flat(r0.rem), lit: true, shrink: true } : wet ? { v: w.rem, t: w.rem, tail: w.rem.replace(/^\d+/, ''), per: 20, shrink: true } : inv || own ? { v: bags + tail, t: bags + tail, tail, ...(own ? { per } : {}), shrink: true } : { v: bags, t: bags + '포' }, total: { v: sum, t: comma(sum) + ' kg' }, _rows: more,
      _no: shipNo(job, item), _sheet: sheetName(job.site_name, 1, job.dest_addr), _warn: warn,
    };
  }

  // ---- 좌우 2벌 가로형(설계 18): 건 하나가 한 장, 품목 최대 4줄. 이름표(names)는 양식 묶음 안 ----
  const TITLE = /(이사|소장|과장|차장|부장|대리|팀장|반장|실장|사장|대표|주임|기사|전무|상무|회장)$/;
  /** 한강식 출고증의 인수자: 뒤에 '님'(노트북 slip_core.who_text 와 같음) */
  function whoText(s) {
    const t = str(s).trim();
    if (!t || t.endsWith('님') || /^(미정|없음|미기재|미확인|현장|상동|본인|확인중|추후)$/.test(t)) return t;
    return TITLE.test(t) ? t + '님' : /^[가-힣]{2,4}$/.test(t) ? t + ' 님' : t;
  }
  /** 우리가 붙이는 관리 번호 모양인가: 관악-8, 관악(바닥)-1. 출고증을 막는 데는 안 씀(설계 74) */
  const siteNoOk = s => /^[가-힣A-Za-z0-9 ]*[가-힣](?:\s?\([^()]+\))?-\d{1,4}$/.test(str(s).trim());
  const siteLine = s => str(s).replace(/\s+/g, ' ').trim();
  /** 엑셀 탭 이름으로 못 쓰는 글자를 뺌. 다 빠지면 지역 이름 */
  const tabName = (s, addr) => str(s).replace(/[\\/?*[\]:\u0000-\u001f]/g, '').trim().slice(0, 31).replace(/^'+|'+$/g, '').trim() || regionName(addr) || '출고증';
  /** 가로형 현장명(설계 74): 칸보다 길면 엑셀·PDF 글자를 같은 비율로 줄임. sz=엑셀 글자 크기, pt=PDF 글자 크기 */
  function siteFit(t, f) {
    const w = f && f.w ? emW(t, f.font) * f.pt : 0; if (!w || w <= f.w) return { v: t, t };
    const base = Math.round(f.pt / 0.9525), sz = Math.floor(base * f.w / w * 2) / 2;   // 엑셀 16pt 가 PDF 15.24pt
    if (sz < 6) throw new SlipStop('현장명이 너무 길어서 칸에 안 들어가요. 조금 줄여 주세요');
    return { v: t, t, sz, pt: f.pt * sz / base };
  }
  /** 도착 시간 글 한 모양(설계 59, 서버 ship_parse_time 과 같은 규칙): '07:30' → '오전 7시 30분'. 뜻이 확실하지 않으면 적힌 그대로 */
  function timeText(t) {
    const s = str(t).trim(), m = /^(오전|오후)?\s*(\d{1,2})(?::(\d{2})(?::\d{2})?|\s*시(?:\s*(\d{1,2})\s*분|\s*(반))?)$/.exec(s); if (!m) return s;
    const h = +m[2], n = +(m[3] || m[4] || (m[5] ? 30 : 0)), sure = m[2].length === 2 && h < 5 || h >= 5 && h < 12 || h > 12 && h < 24 || m[3] && h === 12;   // 오전·오후 없이도 확실한 것(3시·12시는 모름)
    if (n > 59 || (m[1] ? !(h >= 1 && h <= 12 || m[1] === '오후' && h > 12 && h < 24) : !sure)) return s;
    return `${m[1] || (h < 12 ? '오전' : '오후')} ${(h + 11) % 12 + 1}시${n ? ` ${n}분` : ''}`;
  }
  /** '오전 6시 30분' → 칸 두 개. 12시간 표기만 */
  function splitTime(t) {
    const m = /^(오전|오후)\s*(\d{1,2})\s*시(?:\s*(\d{1,2})\s*분)?$/.exec(timeText(t));
    if (!m || +m[2] < 1 || +m[2] > 12 || +(m[3] || 0) > 59) return null;
    return { ampm: m[1], v: +m[3] ? `${+m[2]}시${m[3]}분` : +m[2], t: +m[3] ? `${+m[2]}시${m[3]}분` : `${+m[2]} 시` };
  }
  /** 이름표에서 품목 줄 찾기(설계 53): 그대로 → 띄어쓰기·모르타르/몰탈만 다름 → 준이 이은 정식명이 같음. 걸린 줄의 내용이 서로 다르면 모르는 이름 */
  let SAME = new Map();
  const setSameNames = m => { SAME = new Map(m); };   // 별칭·정식명 → 정식명 id. 앱이 정식명 목록에서 넣어 줌
  const looseName = t => str(t).replace(/\s+/g, '').replace(/모르타르/g, '몰탈').replace(/몰탈(?=\()/g, '');
  function nameRow(names, product) {
    const p = str(product).trim(); if (!p || !names) return undefined;
    if (Object.prototype.hasOwnProperty.call(names, p)) return names[p];
    const one = ks => { const v = ks.map(k => names[k]), a = v[0]; return a && v.every(x => ['name', 'spec', 'unit', 'pack', 'kg', 'short'].every(k => x[k] === a[k])) ? a : undefined; };
    const ks = Object.keys(names), l = ks.filter(k => looseName(k) === looseName(p)); if (l.length) return one(l);
    const id = SAME.get(p); return id === undefined ? undefined : one(ks.filter(k => SAME.get(k) === id));
  }
  // ---- 준이 직접 적은 제품(설계 65): { 제품명: { name 찍을 이름, spec 규격, kg 한 포 무게, form 빌려 쓰는 양식 } }. 진짜 양식·이름표에 없을 때만 씀 ----
  let OWN = new Map();
  /** 적은 값 검사: 틀린 것 한 줄('' = 괜찮음) */
  function ownBad(o) {
    const n = str(o.name).trim(), s = str(o.spec).trim(), k = str(o.kg).trim();
    if (!n) return '제품명을 적어 주세요'; if (n.length > 40 || /[\r\n]/.test(n)) return '제품명은 한 줄, 40자까지예요';
    if (!s) return '규격을 적어 주세요. 예: 25KG'; if (s.length > 30 || /[\r\n]/.test(s)) return '규격은 한 줄, 30자까지예요';
    if (!/^\d{1,4}(\.\d)?$/.test(k) || !(+k > 0) || +k > 2000) return '한 포 무게는 숫자로 적어 주세요(2000kg까지). 예: 25';
    return str(o.form).trim() ? '' : '어느 양식으로 만들지 골라 주세요';
  }
  const setOwnItems = o => { OWN = new Map(Object.entries(o && typeof o === 'object' ? o : {}).filter(([k, v]) => str(k).trim() && v && typeof v === 'object' && !ownBad(v)).map(([k, v]) => [looseName(k), { name: str(v.name).trim(), spec: str(v.spec).trim(), kg: +v.kg, form: str(v.form).trim() }])); };
  const ownKey = looseName;   // 저장할 때 쓰는 열쇠: 'A 모르타르'와 'A몰탈'이 두 벌 생기지 않게
  const ownItem = p => str(p).trim() ? OWN.get(looseName(p)) : undefined;
  /** 가로형 양식의 품목 줄: 이름표 → 준이 이 양식으로 적어 둔 것 */
  function jobRow(lay, product) {
    const o = nameRow(lay.names, product) ? null : ownItem(product);
    return !o ? nameRow(lay.names, product) : o.form === lay.product ? { name: o.name, spec: o.spec, unit: `${o.kg} KG,포`, pack: '포', kg: o.kg, short: o.name, own: true } : undefined;
  }
  /** 포 수. 나누어 떨어지지 않으면 멈춤 */
  function bagCount(kg, per) { const g = Math.round(kg * 1000), p = Math.round(per * 1000), n = g / p; if (g % p) throw new SlipStop(`${per}kg 포로 나누어 떨어지지 않습니다`); return n; }
  const borrowed = form => `공급자 이름·도장은 ${form} 양식의 것으로 찍혀요. 이 건에 맞는지 확인해 주세요`;
  function refineValues(job, lay, edit) {
    const its = job.items || [], miss0 = edit ? [] : its.filter(x => !jobRow(lay, x.product)), unknown = miss0.map(x => str(x.product).trim() || '이름 없음');
    if (!its.length) throw new SlipStop('품목이 없습니다');
    if (unknown.length) {
      const e = new SlipStop(`양식에 없는 제품: ${unknown.join(', ')}`);
      if (miss0.every(x => str(x.product).trim() && x.unit === '톤')) { e.code = 'own'; e.items = [...new Set(unknown)]; e.form = lay.product; } else e.message += ' — [내용 수정]에서 정확한 이름으로 바꿔 주세요';
      throw e;
    }
    if ((edit || its).length > lay.rows) throw new SlipStop(`한 장에 ${lay.rows}줄까지만 됩니다`);
    const miss = [['하차지', job.dest_addr], ['인수자', job.receiver], ['도착 날짜', job.arrive_date], ['도착 시간', job.arrive_time]].filter(x => !str(x[1]).trim()).map(x => x[0]);
    if (miss.length) throw new SlipStop('빈 칸: ' + miss.join(', '));
    const tm = splitTime(job.arrive_time); if (!tm) throw new SlipStop(`도착 시간을 못 읽었습니다: ${str(job.arrive_time)} — '오전 6시 30분'처럼 적어 주세요`);
    const T = t => ({ v: t, t }), out = {}; let sum = 0;
    for (let i = 0; i < lay.rows; i++) {
      const it = (edit || its)[i], E = T('');
      if (!it) { for (const k of ['name', 'spec', 'unit', 'kg', 'per', 'bags', 'pack']) out[k + i] = E; continue; }
      if (edit) {   // 비고가 '480 포'면 숫자와 글을 나눠 두 칸에. 아니면 적은 글 그대로
        const m = /^([\d,]+)\s*(\D.*)?$/.exec(flat(it.rem)), b = m ? Number(m[1].replace(/,/g, '')) : '', kg = Number(it.kg), free = !!flat(it.rem) && !(m && flat(m[2]).length < 2); sum += kg;   // free: '숫자 포' 모양이 아니면 두 칸을 합쳐 씀
        const L = t => ({ v: t, t, lit: true, shrink: true });   // 적은 글 그대로: 제품명으로 찾아오는 수식을 지움(없는 이름이면 #N/A가 찍힘)
        Object.assign(out, { ['name' + i]: L(flat(it.name)), ['spec' + i]: L(flat(it.spec)), ['unit' + i]: L(flat(it.unit)), ['kg' + i]: { v: kg, t: comma(kg) }, ['per' + i]: it.per > 0 ? { v: +it.per, t: str(it.per), lit: true } : L(''), ...(free ? { ['bags' + i]: { v: flat(it.rem), t: '', lit: true, wide: true }, ['pack' + i]: { v: '', t: flat(it.rem), lit: true, shrink: true, wide: true } } : { ['bags' + i]: { v: b, t: m ? comma(b) : '', lit: true }, ['pack' + i]: L(m ? flat(m[2]) : '') }) }); continue;
      }
      const n = jobRow(lay, it.product);
      if (it.unit !== '톤' || !(Number(it.qty) > 0)) throw new SlipStop('앱에서는 톤 제품만 만들 수 있습니다');
      const kg = Math.round(Number(it.qty) * 1000), bags = bagCount(kg, n.kg);
      sum += kg;
      Object.assign(out, { ['name' + i]: { ...T(asTyped(it) && !n.own ? str(it.product).trim() : n.name), ...(asTyped(it) || n.own ? { free: true } : {}) }, ['spec' + i]: T(n.spec), ['unit' + i]: T(n.unit), ['kg' + i]: { v: kg, t: comma(kg) }, ['per' + i]: { v: n.kg, t: str(n.kg) }, ['bags' + i]: { v: bags, t: comma(bags) }, ['pack' + i]: T(n.pack) });
    }
    const site = siteLine(job.site_name); if (!site) { const e = new SlipStop('현장명을 적어 주세요'); e.code = 'no'; throw e; }
    const f = lay.fields.find(x => x.key === 'addr'), addr = breakAddr(cleanAddr(job.dest_addr, job.site_name), f.w, f.pt), d = ymd(job.arrive_date), who = str(job.receiver).trim();
    return Object.assign(out, {
      site: siteFit(site, lay.fields.find(x => x.key === 'site')), total: { v: sum, t: comma(sum) }, addr: T(addr), date: T(`${d.getUTCMonth() + 1}월 ${d.getUTCDate()}일 (${DOW[d.getUTCDay()]})`),
      ampm: T(tm.ampm), hour: { v: tm.v, t: tm.t }, who: T(TITLE.test(who) ? who + '님' : who), tel: T(str(job.phone).trim()),
      _sheet: tabName(site, job.dest_addr), _warn: [...(hasSido(addr) ? [] : ['주소에 시·도 없음 — 확인 필요']), ...(str(job.phone).trim() ? [] : ['연락처가 비어 있어요']), ...(!lay.product || its.some(x => (jobRow(lay, x.product) || { name: '' }).name.startsWith(lay.product)) ? [] : [borrowed(lay.product)]), ...(edit ? [] : noteWarn(job))],
    });
  }
  /** 송장 표기 수량이 따로 있는 건: 실제 수량으로 만들었다고 알림 */
  const noteWarn = job => { const t = str(job.invoice_note).trim() || (/송장\s*(표기|각)/.test(str(job.note)) ? str(job.note) : ''); return t ? [`송장 표기 수량이 따로 있어요(${t}). 이 출고증에는 실제 수량만 들어갔어요.`] : []; };
  /** 한 장짜리 양식의 송장 알림(설계 69) */
  function invWarn(job, wet) {
    const o = invoiceOnly(job), dif = o.pairs.filter(([x, n]) => Number(x.qty) !== n.qty && (wet || x.unit !== '톤'));
    if (!o.left.length) return wet ? noteWarn(job) : dif.length ? [`송장 표기(${str(job.invoice_note).trim()})와 수량이 다른 품목은 실제 수량으로 찍었어요.`] : [];
    return [o.items.length ? `송장에만 있는 ${o.items.map(partText).join(', ')}도 찍었어요. 장부에는 실제 나간 것만 들어가요.` : `송장에만 있는 ${o.left.map(partText).join(', ')}은(는) 안 찍었어요. ${o.why}`,
      ...(dif.length ? [`송장과 수량이 다른 ${dif.map(([x]) => partText(x)).join(', ')}은(는) 실제 수량으로 찍었어요.`] : [])];
  }
  function refineFileName(lay, job) {
    const its = job.items, d = ymd(job.arrive_date), tail = job.ship_type === '당착' ? '당착' : DOW[d.getUTCDay()] + '도착';
    return [lay.maker, jobRow(lay, its[0].product).short, `${Number(its[0].qty)}톤${its.length > 1 ? `외${its.length - 1}건` : ''}`, siteLine(job.site_name), str(job.arrive_date).replace(/-/g, ''), tail].join('_').replace(/[\\/:*?"<>|\r\n\t]/g, '');
  }
  /** 다음 번호 제안: 같은 지역 '지역-번호' 가운데 가장 큰 것 + 1. 없으면 '지역-'까지만 */
  function nextNo(addr, names) {
    const r = regionName(addr); if (!r) return '';
    const ns = names.map(x => new RegExp(`^${r}-(\\d{1,4})$`).exec(str(x).trim())).filter(Boolean).map(m => +m[1]);
    return ns.length ? `${r}-${Math.max(...ns) + 1}` : `${r}-`;
  }

  /** 파일 이름(노트북 프로그램과 같은 순서, 번호만 뺌) */
  function fileName(maker, short, item, job, extra = [], alias = []) {   // alias: 액상 품명에 쓰는 다른 이름도 앞에서 뺌
    const d = ymd(job.arrive_date), tail = job.ship_type === '당착' ? '당착' : DOW[d.getUTCDay()] + '도착', wet = item.unit !== '톤', inv = wet ? null : invFor(job, item);
    const one = x => { const p = printName(x); const a = [short, ...alias].find(y => p.startsWith(y) && p.slice(y.length).trim()); return (a ? p.slice(a.length).trim() : p) + Number(x.qty) + x.unit; };
    const only = invoiceOnly(job).items.map(x => '송장표기' + one(x));
    const make = (ex, on = only) => [...(maker && maker !== short ? [maker] : []), short, ...(wet ? [one(item), ...ex] : [Number(item.qty) + item.unit]), str(job.site_name), str(job.arrive_date).replace(/-/g, ''), tail, ...(inv ? [`송장${inv}톤기준`] : []), ...(wet ? [] : ex), ...on].join('_').replace(/[\\/:*?"<>|\r\n\t]/g, '');
    const full = make(extra.map(one));   // 폰은 파일 이름이 255바이트까지(한글 3바이트): 길면 품목 이름을 줄임
    return (extra.length || only.length) && new TextEncoder().encode(full).length > 230 ? make(extra.length ? [`외${extra.length}품목`] : [], only.length ? [`송장표기${only.length}품목`] : []) : full;
  }

  /** 고쳐 쓴 출고증의 파일 이름: 찍힌 첫 줄의 제품과 수량으로(노트북은 '…톤'이 든 조각으로 앞 파일을 찾음) */
  function printFileName(maker, short, job, rows, was) {
    const d = ymd(job.arrive_date), r = rows[0], n = flat(r.name), name = was && n === flat(was.name) ? short : n, q = was && !/포/.test(was.rem || '포') ? flat(r.rem) || `${r.kg}kg` : `${Number(r.kg) / 1000}톤`;
    return [...(maker && maker !== name ? [maker] : []), name, q + (rows.length > 1 ? `외${rows.length - 1}건` : ''), siteLine(job.site_name), str(job.arrive_date).replace(/-/g, ''), job.ship_type === '당착' ? '당착' : DOW[d.getUTCDay()] + '도착'].join('_').replace(/[\\/:*?"<>|\r\n\t]/g, '');
  }

  /** 폴더 별칭이 없을 때 '이름 모르타르/몰탈' → '이름'(설계 25). 노트북 slip_core.guess_short 와 같은 규칙: 말통·괄호 이름은 추측 안 함, DH 는 대호·해브 두 제품이라 '(해브)'만 */
  const FIXED_SHORT = { 'DH모르타르(해브)': 'DH', 'DH몰탈(해브)': 'DH', 'DH(해브)모르타르': 'DH', 'DH(해브)몰탈': 'DH' }, SPELL = { RHEA: '레아', SHUV: '슈브' };
  function guessShort(product) {
    const k = str(product).replace(/\s+/g, ''), u = k.toUpperCase(), own = (o, x) => Object.prototype.hasOwnProperty.call(o, x);
    if (own(FIXED_SHORT, u)) return FIXED_SHORT[u];
    const b = k.includes('(') || !/(모르타르|몰탈)$/.test(k) ? '' : k.replace(/(모르타르|몰탈)$/, ''), B = b.toUpperCase();
    return !b || B === 'DH' ? '' : own(SPELL, B) ? SPELL[B] : b;
  }

  // ---- 내보낸 출고증과 지금 내용 비교(설계 22): 종이에 찍히는 값만 ----
  const flat = v => str(v).replace(/\s+/g, ' ').trim();
  function paperContent(job, items, keyOf, whole, ownOf = () => '', key = null) {   // whole: 현장명이 곧 번호인 양식(출고번호 칸을 따로 안 씀)
    const ed = key ? printEdit(job, key, items) : null;   // items 는 늘 실제 품목(서버가 장부에 넣어도 되는지 이것으로 봄). 고쳐 찍은 글은 print 에 따로
    return { ...(ed && !ed.stale ? { print: ed.rows.map(printLine) } : {}), site: flat(job.site_name), addr: flat(job.dest_addr), date: str(job.arrive_date), time: flat(timeText(job.arrive_time)), dang: job.ship_type === '당착', who: flat(job.receiver), tel: flat(job.phone), inv: flat(job.invoice_note), no: whole ? '' : shipNo(job, items[0]),
      items: items.map(x => ({ k: str(keyOf(x)), name: flat(printName(x)), qty: Number(x.qty) || 0, unit: str(x.unit), lid: flat(x.lid_color), ...(ownOf(x) ? { own: ownOf(x) } : {}), ...(x.unit === '톤' && asTyped(x) ? { lit: 1 } : {}) })) };
  }
  const PAPER = [['site', '현장명'], ['addr', '주소'], ['date', '도착'], ['time', '시간'], ['who', '인수자'], ['tel', '전화'], ['inv', '송장 표기'], ['no', '출고번호']];
  /** 달라진 것 목록(없으면 빈 목록). a=내보낸 것, b=지금 */
  function diffPaper(a, b) {
    a = { ...a, time: timeText(a.time) }; b = { ...b, time: timeText(b.time) };   // '07:30'으로 내보낸 것도 같은 시각이면 바뀐 것이 아님
    const out = [], day = v => { const m = /^\d{4}-(\d\d)-(\d\d)$/.exec(str(v)); return m ? `${+m[1]}/${+m[2]}` : str(v); }, show = (k, v) => k === 'date' ? day(v) : str(v);
    for (const [k, t] of PAPER) if (str(a[k]) !== str(b[k])) out.push(`${t} ${show(k, a[k]) || '없음'} → ${show(k, b[k]) || '없음'}`);
    if (!!a.dang !== !!b.dang) out.push(b.dang ? '당착으로 바뀜' : '당착 아님으로 바뀜');
    const q = x => `${x.qty}${x.unit}${x.lid ? ` ${x.lid}` : ''}`, A = a.items || [], B = [...(b.items || [])];
    for (const x of A) {
      let i = B.findIndex(y => y.k === x.k); if (i < 0) i = B.findIndex(y => y.name === x.name && !A.some(z => z.k === y.k));
      if (i < 0) { out.push(`${x.name} ${q(x)} 빠짐`); continue; }
      const y = B.splice(i, 1)[0];
      if (x.name !== y.name) out.push(`품목 ${x.name} → ${y.name}`);
      else if (!x.lit !== !y.lit) out.push(`${y.name} 찍는 이름 바뀜(${y.lit ? '적은 그대로' : '양식 이름'})`);
      if (q(x) !== q(y)) out.push(`${y.name} ${q(x)} → ${q(y)}`);
      if (x.own && y.own && x.own !== y.own) out.push(`${y.name} 직접 적은 값 ${x.own} → ${y.own}`);
    }
    for (const y of B) out.push(`${y.name} ${q(y)} 더해짐`);
    const pa = (a.print || []).join(' / '), pb = (b.print || []).join(' / ');
    if (pa !== pb) out.push(pb ? `출고증에 찍는 품목 ${pa ? pa + ' → ' : ''}${pb}` : '출고증만 고쳐 쓴 것을 되돌림');
    return out;
  }
  /** 파일 이름 끝: 1차 없음, 2차 _변경, 3차 _변경2 (노트북 프로그램과 같음) */
  const revTail = r => r >= 2 ? '_변경' + (r > 2 ? r - 1 : '') : '';

  // ---- 자리 잡기: PDF와 그림이 같이 씀 ----
  // 돋움 글자 폭(엑셀 PDF에서 잰 값). 칸에 맞춰 줄이는 크기를 엑셀과 같게
  const DOTUM = { W: .893, L: .541, ' ': .334, ',': .375, '(': .375, ')': .375, k: .51, g: .598, C: .721, S: .639, K: .656, V: .602, '-': .584, '~': .583, R: .668, E: .629, F: .6, I: .258, N: .697, M: .809, O: .75, T: .583, A: .667, G: .75, D: .725, H: .723, '/': .421, p: .602, a: .579, i: .229, l: .23, s: .516, e: .559, t: .313 };
  const BOLD = 0.025;   // 굵은 글자 테두리(글자 크기 대비)
  const GULIM = { ' ': .333, ',': .334, ':': .334, '(': .375, ')': .375, '-': .625, k: .5, g: .605, M: .813, G: .77, R: .666, E: .625, F: .596, I: .27, N: .699, S: .633, Y: .625, T: .582 };
  const emW = (t, font) => [...t].reduce((s, c) => s + (c.codePointAt(0) > 0x2E7F ? 1 : (font === 'g' ? GULIM[c] || .574 : DOTUM[c] || .583)), 0);
  /** 한 줄을 글자마다 나눠 돋움 간격으로: draw(글자, x, 가로 배율). wide(글자)=쓰는 글꼴의 폭(1pt) */
  function eachGlyph(i, wide, draw) {
    const w = emW(i.t, i.font) * i.pt; let x = i.al === 'l' ? i.cx : i.al === 'r' ? i.cx - w : i.cx - w / 2;   // cx = 가운데(기본)·왼쪽 끝·오른쪽 끝
    for (const c0 of i.t) {
      const c = c0 === '~' ? '\u223C' : c0;   // 쓰는 글꼴의 물결은 '-'처럼 생겨 '82~647'이 '82-647'로 읽힘 → 같은 글꼴의 물결 기호로 그림
      const adv = emW(c0, i.font) * i.pt, own = wide(c) * i.pt, sx = c.codePointAt(0) > 0x2E7F || !own ? 1 : Math.min(1.13, adv / own);
      draw(c, x + (adv - own * sx) / 2, sx); x += adv;
    }
  }
  // ---- 인수주소 + '(상세주소 연락요망)' 세로 가운데(설계 73, 준 12/31) ----
  /** 그 벌의 [주소 칸, 문구 칸]. 주소 칸이 한 줄짜리(문구 칸과 점선으로 나뉜 양식)거나 문구 칸이 따로 없으면 문구는 undefined */
  const addrPair = (lay, h) => { const get = k => lay.fields.find(f => f.key === k && f.half === h), a = get('addr'), n = get('note'); return [a, a && a.wrap ? n : undefined]; };
  /** 주소 영역(현장명 줄과 인수일자 줄 사이)의 가운데에 주소+문구를 한 묶음으로 놓을 첫 줄 기준선. 두 줄의 높이가 같아 그 중간이 영역 가운데 */
  function addrTop(lay, h, n, pt) {
    const get = k => lay.fields.find(f => f.key === k && f.half === h), site = get('site'), date = get('sdate'), a = get('addr');
    if (!site || !date || !a || !a.wrap) return null;
    return (site.y[0] + date.y[0]) / 2 + 0.35 * (site.sz - pt) + (n - 1) / 2 * a.sz * 1.2533;   // 0.35: 기준선에서 글자 가운데까지
  }
  /** 그릴 글자 목록 [{t, cx, y, pt, bold}] — 좌표는 PDF 포인트(왼쪽 아래가 0) */
  function place(vals, lay) {
    const out = [];
    if (lay.kind === 'refine') {
      for (const f0 of lay.fields) {
        const f = { ...f0 };
        const lines = vals[f.key].t.split('\n').filter(x => x !== ''); if (!lines.length) continue;
        if (vals[f.key].shrink) f.shrink = true; if (vals[f.key].wide) { f.x = lay.fields.find(y => y.half === f.half && y.key === f.key.replace('pack', 'bags')).x + 8; f.w = 76; f.al = 'c'; }
        const w = Math.max(...lines.map(t => emW(t, f.font))); let pt = vals[f.key].pt || f.pt;
        if (w * pt > f.w + 0.01) { if (f.shrink) pt = Math.floor(f.w / w / 0.12 + 1e-6) * 0.12; if (!f.shrink || pt < 5) throw new SlipStop(`칸보다 깁니다: ${lines.join(' ')} — 글을 줄여 주세요`); }
        const y = lines.length === 1 ? f.y : lines.length === 2 && f.y2; if (!y) throw new SlipStop(`줄이 너무 많습니다: ${lines.join(' ')}`);
        lines.forEach((t, i) => out.push({ t, cx: f.x, al: f.al, y: y[i] + (f.pt - pt) * 0.43, pt, bold: f.bold, font: f.font, red: f.red, key: f.key }));
      }
      return out;
    }
    const more = vals._rows && vals._rows.length ? rowGrid(lay).flatMap(g => vals._rows.flatMap((r, i) => Object.values(g.cols).map(([k, cx, w]) =>
      ({ key: k + (i + 1), cx, w, y: [g.y - g.pitch * (i + 1)], pt: 9.96, sz: 10, shrink: k === 'name' || k === 'rem' || k === 'spec', valign: 'center', t: { no: str(i + 2), kg: comma(r.kg), unit: 'kg' }[k] || r[k] })))) : [];
    const nos = vals._no ? noFields(lay).map(f => ({ ...f, t: vals._no })) : [];
    for (const f0 of lay.fields.concat(more, nos)) {
      const f = vals[f0.key] && vals[f0.key].shrink ? { ...f0, shrink: true } : f0;
      const lines = (f.t === undefined ? vals[f.key].t : f.t).split('\n').filter(x => x !== ''), n = lines.length;
      if (!n) continue;
      const room = f.w - 3.7, two = vals[f.key] && vals[f.key].two;
      if (two && f0.t === undefined) {   // 두 줄로 나눈 현장명: 한 줄 자리의 가운데를 기준으로 위아래
        const y = f.y[0] + (f.pt - two) * 0.43, gap = two * 1.2533;
        lines.forEach((t, i) => out.push({ t, cx: f.cx, y: y + (0.5 - i) * gap, pt: two, bold: f.bold, key: f.key })); continue;
      }
      let pt = f.sz >= 10 || f.sz < 9 ? Math.round(f.sz * 0.996 * 100) / 100 : f.sz;
      const w = Math.max(...lines.map(emW));
      if (w * pt > room) {
        if (!f.shrink) throw new SlipStop(`칸보다 깁니다: ${lines.join(' ')} — 글을 줄여 주세요`);
        pt = Math.floor(room / w / 0.12 + 1e-6) * 0.12;   // 엑셀이 줄이는 크기 단위(실제 PDF에서 잼)
        if (pt < 5) throw new SlipStop(`글자가 너무 작아집니다: ${lines.join(' ')}`);
      }
      const k = f.y.length, pitch = f.sz * 1.2533, mid = f.y.reduce((a, b) => a + b, 0) / k;   // 9pt 줄 간격 11.28
      if (n > 1 && !f.wrap) throw new SlipStop('한 줄 칸에 두 줄은 못 넣습니다');
      const low = f.valign === 'bottom' ? f.y[k - 1] : f.valign === 'top' ? f.y[0] - (n - 1) * pitch : mid - (n - 1) / 2 * pitch;
      const lift = f.shrink && f.pt !== f.sz ? (f.pt - pt) * 0.43 : 0;   // 줄인 글자는 가운데 높이를 맞춤
      if (f.key === 'addr' || f.key === 'note') {
        const [ad, nt] = addrPair(lay, f.half), all = [ad, nt].flatMap(x => x ? vals[x.key].t.split('\n').filter(s => s !== '') : []);
        const top = addrTop(lay, f.half, all.length, pt);
        if (top !== null && (f.key === 'addr' || nt)) {
          const skip = f.key === 'note' ? all.length - n : 0;
          lines.forEach((t, i) => out.push({ t, cx: f.cx, y: top - (skip + i) * ad.sz * 1.2533, pt, bold: f.bold, key: f.key })); continue;
        }
      }
      const num = /^(qty|kg\d)$/.test(f.key);   // 수량은 엑셀 숫자 모양 때문에 오른쪽 맞춤. 자리표의 가운데는 다섯 자리 수(24,000)에서 잰 것
      lines.forEach((t, i) => out.push({ t, cx: num ? f.cx + emW('00,000') * 9.96 / 2 : f.cx, ...(num ? { al: 'r' } : {}), y: low + (n - 1 - i) * pitch + lift, pt, bold: f.bold, key: f.key }));
    }
    return out;
  }

  // ---- 압축 파일(xlsx) 읽고 쓰기 ----
  const pump = async (bytes, stream) => new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(stream)).arrayBuffer());
  const CRC = (() => { const t = new Uint32Array(256); for (let i = 0; i < 256; i++) { let c = i; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[i] = c >>> 0; } return t; })();
  const crc32 = b => { let c = ~0; for (let i = 0; i < b.length; i++) c = CRC[(c ^ b[i]) & 255] ^ (c >>> 8); return ~c >>> 0; };
  async function unzip(buf) {
    const b = new Uint8Array(buf), d = new DataView(b.buffer, b.byteOffset, b.byteLength);
    let e = b.length - 22; while (e >= 0 && d.getUint32(e, true) !== 0x06054b50) e--;
    if (e < 0) throw new SlipStop('양식 엑셀을 읽지 못했습니다');
    const files = []; let p = d.getUint32(e + 16, true);
    for (let i = 0, n = d.getUint16(e + 10, true); i < n; i++) {
      const m = d.getUint16(p + 10, true), cs = d.getUint32(p + 20, true), nl = d.getUint16(p + 28, true), o = d.getUint32(p + 42, true);
      const name = new TextDecoder().decode(b.subarray(p + 46, p + 46 + nl));
      const s = o + 30 + d.getUint16(o + 26, true) + d.getUint16(o + 28, true), raw = b.slice(s, s + cs);
      files.push({ name, data: m === 8 ? await pump(raw, new DecompressionStream('deflate-raw')) : raw });
      p += 46 + nl + d.getUint16(p + 30, true) + d.getUint16(p + 32, true);
    }
    return files;
  }
  async function zip(files) {
    const parts = [], cen = []; let off = 0;
    for (const f of files) {
      const name = new TextEncoder().encode(f.name), z = await pump(f.data, new CompressionStream('deflate-raw')), crc = crc32(f.data);
      const common = v => { v.setUint16(0, 20, true); v.setUint16(2, 0x800, true); v.setUint16(4, 8, true); v.setUint16(6, 0, true); v.setUint16(8, 0x5c21, true); v.setUint32(10, crc, true); v.setUint32(14, z.length, true); v.setUint32(18, f.data.length, true); v.setUint16(22, name.length, true); };
      const h = new Uint8Array(30); new DataView(h.buffer).setUint32(0, 0x04034b50, true); common(new DataView(h.buffer, 4));
      const c = new Uint8Array(46), cv = new DataView(c.buffer); cv.setUint32(0, 0x02014b50, true); cv.setUint16(4, 20, true); common(new DataView(c.buffer, 6)); cv.setUint32(42, off, true);
      parts.push(h, name, z); cen.push(c, name); off += 30 + name.length + z.length;
    }
    const size = cen.reduce((s, x) => s + x.length, 0), e = new Uint8Array(22), v = new DataView(e.buffer);
    v.setUint32(0, 0x06054b50, true); v.setUint16(8, files.length, true); v.setUint16(10, files.length, true); v.setUint32(12, size, true); v.setUint32(16, off, true);
    return new Uint8Array(await new Blob([...parts, ...cen, e]).arrayBuffer());
  }

  const esc = s => str(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c])).replace(/[\x00-\x08\x0b\x0c\x0e-\x1f]/g, '');
  /** 한 칸의 값만 바꿈. 서식 번호와 수식은 그대로, 수식 칸은 계산된 값도 같이 씀. fx: 수식을 새로 씀, ''이면 수식을 뺌 */
  function setCell(xml, ref, v, fx) {
    const re = new RegExp(`<c r="${ref}"([^>]*?)(?:/>|>([\\s\\S]*?)</c>)`), m = re.exec(xml);
    if (!m) throw new SlipStop('양식에 칸이 없습니다: ' + ref);
    const attr = m[1].replace(/\s+t="[^"]*"/, ''), f = fx ? [`<f>${esc(fx)}</f>`] : fx === '' ? null : /<f[\s\S]*?(?:<\/f>|\/>)/.exec(m[2] || ''), num = typeof v === 'number';
    const body = f ? `<c r="${ref}"${attr}${num ? '' : ' t="str"'}>${f[0]}<v>${esc(v)}</v></c>`
      : num ? `<c r="${ref}"${attr}><v>${v}</v></c>` : v === '' ? `<c r="${ref}"${attr}/>` : `<c r="${ref}"${attr} t="inlineStr"><is><t xml:space="preserve">${esc(v)}</t></is></c>`;
    return xml.slice(0, m.index) + body + xml.slice(m.index + m[0].length);
  }
  const styleOf = (xml, ref) => { const m = new RegExp(`<c r="${ref}"([^>]*?)/?>`).exec(xml); if (!m) throw new SlipStop('양식에 칸이 없습니다: ' + ref); return +((/\ss="(\d+)"/.exec(m[1]) || [])[1] || 0); };
  /** 칸 서식을 복사해 새 서식을 만듦: 글꼴은 from 칸과 같게, 가운데·셀에 맞춤. 테두리·숫자 모양은 그대로 */
  function restyle(xml, ref, from, sty, two) {   // two: 두 줄 칸의 글자 크기(줄 바꿈 켬)
    const m = /<cellXfs([^>]*)>([\s\S]*?)<\/cellXfs>/.exec(sty.xml), xs = m[2].match(/<xf\b[^>]*\/>|<xf\b[^>]*>[\s\S]*?<\/xf>/g);
    let font = /\sfontId="\d+"/.exec(xs[styleOf(xml, from)])[0]; const prot = /<protection[^>]*\/>/.exec(xs[styleOf(xml, ref)]);
    const head = /^<xf\b([^>]*?)\/?>/.exec(xs[styleOf(xml, ref)])[1].replace(/\s(fontId|applyFont|applyAlignment)="[^"]*"/g, '');
    if (two) {
      const fm = /<fonts([^>]*)>([\s\S]*?)<\/fonts>/.exec(sty.xml), fs = fm[2].match(/<font\s*\/>|<font\b[^>]*>[\s\S]*?<\/font>/g), one = fs[+/\d+/.exec(font)[0]].replace(/<sz val="[^"]*"\/>/, `<sz val="${two}"/>`);
      if (!one.includes(`<sz val="${two}"/>`)) throw new SlipStop('양식의 글꼴 크기를 못 읽었습니다');
      let n = fs.indexOf(one); if (n < 0) { n = fs.length; fs.push(one); }
      sty.xml = sty.xml.replace(fm[0], () => `<fonts${fm[1].replace(/count="\d+"/, `count="${fs.length}"`)}>${fs.join('')}</fonts>`); font = ` fontId="${n}"`;
    }
    const xf = `<xf${head}${font} applyFont="1" applyAlignment="1"><alignment horizontal="center" vertical="center" ${two ? 'wrapText' : 'shrinkToFit'}="1"/>${prot ? prot[0] : ''}</xf>`;
    let i = xs.indexOf(xf); if (i < 0) { i = xs.length; xs.push(xf); }
    sty.xml = sty.xml.replace(m[0], () => `<cellXfs${m[1].replace(/count="\d+"/, `count="${xs.length}"`)}>${xs.join('')}</cellXfs>`);
    return xml.replace(new RegExp(`(<c r="${ref}")([^>]*?)(/?>)`), (a, b, c, d) => b + c.replace(/\ss="\d+"/, '') + ` s="${i}"` + d);
  }
  /** 그 칸의 글자 크기만 바꾼 새 서식(다른 서식은 그대로) */
  function resize(xml, ref, sty, sz) {
    const m = /<cellXfs([^>]*)>([\s\S]*?)<\/cellXfs>/.exec(sty.xml), xs = m[2].match(/<xf\b[^>]*\/>|<xf\b[^>]*>[\s\S]*?<\/xf>/g), was = xs[styleOf(xml, ref)];
    const fm = /<fonts([^>]*)>([\s\S]*?)<\/fonts>/.exec(sty.xml), fs = fm[2].match(/<font\s*\/>|<font\b[^>]*>[\s\S]*?<\/font>/g), one = fs[+/\sfontId="(\d+)"/.exec(was)[1]].replace(/<sz val="[^"]*"\/>/, `<sz val="${sz}"/>`);
    if (!one.includes(`<sz val="${sz}"/>`)) throw new SlipStop('양식의 글꼴 크기를 못 읽었습니다');
    let n = fs.indexOf(one); if (n < 0) { n = fs.length; fs.push(one); }
    const xf = was.replace(/\sapplyFont="[^"]*"/, '').replace(/\sfontId="\d+"/, ` fontId="${n}" applyFont="1"`); let i = xs.indexOf(xf); if (i < 0) { i = xs.length; xs.push(xf); }
    sty.xml = sty.xml.replace(m[0], () => `<cellXfs${m[1].replace(/count="\d+"/, `count="${xs.length}"`)}>${xs.join('')}</cellXfs>`).replace(fm[0], () => `<fonts${fm[1].replace(/count="\d+"/, `count="${fs.length}"`)}>${fs.join('')}</fonts>`);
    return xml.replace(new RegExp(`(<c r="${ref}")([^>]*?)(/?>)`), (a, b, c, d) => b + c.replace(/\ss="\d+"/, '') + ` s="${i}"` + d);
  }
  /** 둘째 줄부터: 위 벌은 값, 아래 벌은 위 칸을 보는 수식. 칸 합치기는 첫 줄과 같게 */
  function writeRows(xml, [up, dn], rows, sty) {
    let x = xml; const has = ref => { const m = new RegExp(`<c r="${ref}"[^>]*?(?:/>|>([\\s\\S]*?)</c>)`).exec(x); return !!(m && /<v>|<f|<is>/.test(m[1] || '')); };
    for (const g of [up, dn]) if (has('N' + g.row) !== g.unit) throw new SlipStop('양식의 단위 칸이 예상과 다릅니다');
    const [tc, sum] = [`L${up.row + up.rows}`, `SUM(L${up.row}:M${up.row + up.rows - 1})`];
    if (!new RegExp(`<c r="${tc}"[^>]*><f>${sum.replace(/[()]/g, '\\$&')}</f>`).test(x)) throw new SlipStop('양식의 합계 수식이 품목 줄을 다 더하지 않습니다');
    const merges = [...x.matchAll(/<mergeCell ref="([A-Z]+)(\d+):([A-Z]+)(\d+)"\/>/g)], add = [];
    rows.forEach((r, i) => [up, dn].forEach(g => {
      const n = g.row + i + 1, src = up.row + i + 1, val = { no: i + 2, name: r.name, spec: r.spec, kg: r.kg, unit: 'kg', rem: r.rem };
      for (const [c, [k]] of Object.entries(g.cols)) {
        if (has(c + n)) throw new SlipStop('양식의 품목 줄이 비어 있지 않습니다: ' + c + n);
        x = setCell(x, c + n, val[k], g === dn ? c + src : k === 'no' ? `IF(C${n}="","",COUNTA($C$${g.row}:C${n}))` : undefined);
        x = restyle(x, c + n, c + g.row, sty);
      }
      for (const m of merges) if (+m[2] === g.row && +m[4] === g.row && !merges.some(y => +y[2] <= n && +y[4] >= n && y[1] === m[1])) add.push(`<mergeCell ref="${m[1]}${n}:${m[3]}${n}"/>`);
    }));
    return add.length ? x.replace(/<mergeCells[^>]*>/, `<mergeCells count="${merges.length + add.length}">`).replace('</mergeCells>', () => add.join('') + '</mergeCells>') : x;
  }
  /** 엑셀도 같은 모양으로(설계 73): 주소 칸과 문구 칸을 하나로 합쳐 두 글을 함께 적고 가운데 맞춤. 테두리는 칸마다 그대로 남음 */
  function joinNote(xml, addr, note, vals, sty) {
    const of = ref => new RegExp(`<mergeCell ref="${ref}:([A-Z]+)(\\d+)"/>`).exec(xml), a = of(addr.cell), n = of(note.cell);
    if (!a || !n || a[1] !== n[1] || +cellAt(note.cell)[1] !== +a[2] + 1) throw new SlipStop('양식의 인수주소 칸이 예상과 다릅니다');
    const text = [vals.addr.t, vals.note.t].filter(Boolean).join('\n');
    let x = xml.replace(n[0], '').replace(a[0], () => `<mergeCell ref="${addr.cell}:${n[1]}${n[2]}"/>`).replace(/(<mergeCells[^>]*count=")(\d+)"/, (m, p, c) => p + (c - 1) + '"');
    x = setCell(x, note.cell, '', '');
    x = setCell(x, addr.cell, text);   // 아래 벌의 '위 칸을 보는 수식'은 그대로 두고 값만
    return restyle(x, addr.cell, addr.cell, sty, addr.sz);
  }
  /** 품목 줄 수식이 찾아보는 표(자재명)의 첫 열 이름들(XML 글 그대로). 못 읽으면 빈 목록 → 모두 글자로 씀 */
  function lookNames(get, dec, x) {
    const txt = s => (s.match(/<t(?:\s[^>]*)?>[^<]*/g) || []).map(y => y.replace(/^<t[^>]*>/, '')).join(''), m = /VLOOKUP\([^,]+,\s*'?([^'!,]+)'?!\$?([A-Z]+)\$?(\d+):\$?[A-Z]+\$?(\d+)/.exec(x), wb = m && [...dec(get('xl/workbook.xml')).matchAll(/<sheet\b[^>]*>/g)].map(y => y[0]).find(y => y.includes(` name="${m[1]}"`));
    const id = wb && /\sr:id="([^"]+)"/.exec(wb), rf = get('xl/_rels/workbook.xml.rels'), rel = id && rf && (dec(rf).match(/<Relationship\b[^>]*>/g) || []).find(y => y.includes(` Id="${id[1]}"`)), to = rel && /\sTarget="([^"]+)"/.exec(rel), sh = to && get(to[1].startsWith('/') ? to[1].slice(1) : 'xl/' + to[1]);
    if (!sh) return new Set();
    const ss = get('xl/sharedStrings.xml'), L = ss ? (dec(ss).match(/<si>[\s\S]*?<\/si>/g) || []).map(txt) : [], out = new Set();
    for (const c of dec(sh).matchAll(/<c r="([A-Z]+)(\d+)"([^>]*?)>([\s\S]*?)<\/c>/g)) if (c[1] === m[2] && +c[2] >= +m[3] && +c[2] <= +m[4]) { const v = /<v>([^<]*)<\/v>/.exec(c[4]); out.add(/t="s"/.test(c[3]) ? v && L[+v[1]] : /t="inlineStr"/.test(c[3]) ? txt(c[4]) : v && v[1]); }
    return out;
  }
  async function makeXlsx(tpl, lay, vals, mark) {
    const files = await unzip(tpl), get = n => files.find(f => f.name === n), dec = f => new TextDecoder().decode(f.data), put = (f, s) => { f.data = new TextEncoder().encode(s); };
    const sh = get(lay.part || 'xl/worksheets/sheet1.xml'), wb = get('xl/workbook.xml');
    let x = dec(sh);
    if (lay.kind === 'refine') {
      const known = lookNames(get, dec, x);
      vals = { ...vals };   // 양식의 자재명 표에 없는 이름(적은 그대로·직접 적은 제품·이름표에만 더한 이름): 표에서 찾아오는 수식이 #N/A가 되므로 글자로 씀(설계 105)
      for (let i = 0; i < lay.rows; i++) { const n = vals['name' + i]; if (n && n.v !== '' && !n.lit && (n.free || !known.has(esc(n.v)))) for (const k of ['name', 'spec', 'unit', 'per', 'pack']) if (vals[k + i]) vals[k + i] = { ...vals[k + i], lit: true }; }
      for (const [ref, key, src] of lay.cells) x = setCell(x, ref, vals[key].v, vals[key].lit && !src ? '' : src && (vals[key].v === '' ? '' : src));   // 오른쪽 품목 줄은 쓰는 줄만 수식(안 쓰는 줄에 0이 안 찍히게)
      if (lay.cells.some(([, k]) => vals[k].lit)) {   // 고쳐 쓴 글: 칸에 맞춰 줄이고, 비고가 글이면 두 칸을 합침
        const st = get('xl/styles.xml'), sty = { xml: dec(st) };
        for (const [ref, key] of lay.cells) {
          const w = vals[key], [c, n] = cellAt(ref), next = String.fromCharCode(c.charCodeAt(0) + 1) + n;
          if (/^(name|spec|unit)/.test(key) && w.lit && w.v !== '') x = restyle(x, ref, ref, sty);
          if (/^bags/.test(key) && w.wide) { x = restyle(x, ref, next, sty); x = x.replace(/<mergeCells([^>]*?)count="(\d+)"([^>]*)>/, (a, p, k, q) => `<mergeCells${p}count="${+k + 1}"${q}>`).replace('</mergeCells>', `<mergeCell ref="${ref}:${next}"/></mergeCells>`); }
        }
        put(st, sty.xml);
      }
      if (vals.site.sz) { const st = get('xl/styles.xml'), sty = { xml: dec(st) }; for (const [ref, key] of lay.cells) if (key === 'site') x = resize(x, ref, sty, vals.site.sz); put(st, sty.xml); }
    } else {
      for (const f of lay.fields) {
        const v = vals[f.key]; if (v.keep) continue;
        const fx = v.lit && f.half === 0 ? '' : v.tail && f.half === 0 ? `L${cellAt(f.cell)[1]}/${v.per || 25}&"${v.tail.replace(/"/g, '""')}"` : v.v === '' && f.half && f.formula ? `${lay.fields.find(y => y.key === f.key && !y.half).cell}&""` : undefined;   // 빈 칸을 보는 아래 벌 수식이 0으로 보이지 않게
        x = setCell(x, f.cell, v.v, fx);
      }
      const joins = [0, 1].map(h => addrPair(lay, h)).filter(([, n]) => n), small = lay.fields.some(f => vals[f.key].shrink);
      if (joins.length || small || vals.site.two || vals._no || (vals._rows || []).length) {
        const st = get('xl/styles.xml'), sty = { xml: dec(st) };
        if (vals.site.two) for (const f of lay.fields) if (f.key === 'site') x = restyle(x, f.cell, f.cell, sty, vals.site.two);
        if (small) for (const f of lay.fields) if (vals[f.key].shrink) x = restyle(x, f.cell, f.cell, sty);
        if (vals._no) for (const f of noFields(lay)) {
          const [c, n] = cellAt(f.cell), up = noFields(lay)[0].cell;
          if (!x.includes(`<mergeCell ref="${c}${n}:Q${n + 2}"/>`)) throw new SlipStop('양식의 출고번호 칸이 예상과 다릅니다');
          x = setCell(x, f.cell, vals._no, f.half ? `IF(${up}="","",${up})` : ''); x = restyle(x, f.cell, up, sty);
        }
        if ((vals._rows || []).length) x = writeRows(x, rowGrid(lay), vals._rows, sty);
        for (const [a, n] of joins) x = joinNote(x, a, n, vals, sty);
        put(st, sty.xml);
      }
    }
    put(sh, x);
    let w = dec(wb);
    const old = esc(lay.sheet), tabs = [...w.matchAll(/<sheet\b[^>]*?\sname="([^"]*)"/g)].map(m => m[1].toLowerCase()).filter(x => x !== old.toLowerCase()), q = s => s.replace(/'/g, "''");
    let tab = vals._sheet; for (let i = 2; tabs.includes(esc(tab).toLowerCase()); i++) tab = `${vals._sheet.slice(0, 26)} (${i})`;   // 숨은 시트와 이름이 겹치면 엑셀이 안 열림
    const now = esc(tab);
    if (!w.includes(`name="${old}"`)) throw new SlipStop('양식의 탭 이름이 자리표와 다릅니다');
    w = w.replace(`name="${old}"`, () => `name="${now}"`).split(`'${q(old)}'!`).join(`'${q(now)}'!`).split(`>${old}!`).join(`>'${q(now)}'!`);
    w = /<calcPr[^>]*>/.test(w) ? w.replace(/<calcPr([^>]*?)(\/?)>/, (m, a, s) => `<calcPr${a.replace(/\s+fullCalcOnLoad="[^"]*"/, '')} fullCalcOnLoad="1"${s}>`) : w.replace('</workbook>', '<calcPr fullCalcOnLoad="1"/></workbook>');
    put(wb, w);
    const app = get('docProps/app.xml'); if (app) put(app, dec(app).split(old).join(now));
    const cu = get('docProps/custom.xml'); if (cu && mark) put(cu, dec(cu).replace(/(<vt:lpwstr>)[^<]*(<\/vt:lpwstr>)/, (m, a, b) => a + esc(mark) + b));
    return zip(files);
  }

  // ---- PDF(pdf-lib + fontkit 이 있을 때) ----
  /** fontBytes: 돋움 하나, 또는 { d: 돋움, g: 굴림 }. 굴림에 없는 글자는 돋움으로, 둘 다 없으면 만들지 않음 */
  async function makePdf(base, fontBytes, items, lib, fontkit) {
    const doc = await lib.PDFDocument.load(base); doc.registerFontkit(fontkit);
    const src = fontBytes.d ? fontBytes : { d: fontBytes }, fonts = {}, page = doc.getPages()[0], has = {};
    for (const k of Object.keys(src)) if (src[k] && (k === 'd' || items.some(i => i.font === k))) { fonts[k] = await doc.embedFont(src[k], { subset: true }); has[k] = new Set(fonts[k].getCharacterSet()); }
    const pick = (i, c) => { const u = c.codePointAt(0), k = i.font === 'g' && fonts.g && has.g.has(u) ? 'g' : 'd'; if (!has[k].has(u)) throw new SlipStop(`글꼴에 없는 글자: ${c}`); return fonts[k]; };
    for (const i of items) {
      page.pushOperators(lib.pushGraphicsState());
      if (i.bold) page.pushOperators(lib.setTextRenderingMode(lib.TextRenderingMode.FillAndOutline), lib.setLineWidth(i.pt * BOLD), lib.setStrokingRgbColor(i.red ? 1 : 0, 0, 0));
      eachGlyph(i, c => pick(i, c).widthOfTextAtSize(c, 1000) / 1000, (c, x, sx) => {
        page.pushOperators(lib.setCharacterSqueeze(sx * 100)); page.drawText(c, { x, y: i.y, size: i.pt, font: pick(i, c), ...(i.red ? { color: lib.rgb(1, 0, 0) } : {}) });
      });
      page.pushOperators(lib.popGraphicsState());
    }
    doc.setTitle('출고증'); doc.setProducer(''); doc.setCreator('');
    return doc.save();
  }
  /** 미리보기: 바탕 그림 위에 같은 자리로. family: 돋움 이름, 또는 { d, g } */
  function drawPreview(ctx, img, items, lay, family) {
    const fam = family.d ? family : { d: family };
    const z = lay.dpi / 72; ctx.drawImage(img, 0, 0); ctx.fillStyle = ctx.strokeStyle = '#000'; ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic'; ctx.lineJoin = 'round';
    for (const i of items) {
      ctx.font = `${i.pt * z}px ${i.font === 'g' && fam.g ? `"${fam.g}", ` : ''}"${fam.d}"`; ctx.fillStyle = ctx.strokeStyle = i.red ? '#f00' : '#000';
      ctx.lineWidth = i.pt * z * BOLD;
      eachGlyph(i, c => ctx.measureText(c).width / (i.pt * z), (c, x, sx) => {
        ctx.save(); ctx.translate(x * z, (lay.page[1] - i.y) * z); ctx.scale(sx, 1); ctx.fillText(c, 0, 0); if (i.bold) ctx.strokeText(c, 0, 0); ctx.restore();
      });
    }
  }

  const api = { noteItems, invoiceOnly, sameName, SlipStop, hasSido, fillSido, cleanAddr, stripSite, addrSpot, thinAddr, pastAddrs, ROAD, LOT, ymd, regionName, sheetName, breakAddr, longDate, shortDate, values, refineValues, refineFileName, splitTime, timeText, whoText, siteNoOk, tabName, nextNo, fileName, guessShort, setPrintNames, AS_TYPED, asTyped, setSameNames, nameRow, setOwnItems, ownItem, ownKey, ownBad, jobRow, printName, shipNo, paperContent, diffPaper, printBase, printEdit, printLine, printSay, printBad, printMax, printRows, printFileName, revTail, extraRow, invoiceTon, noteTon, rowGrid, place, unzip, zip, setCell, makeXlsx, makePdf, drawPreview, NOTE };
  if (typeof module === 'object' && module.exports) module.exports = api; else root.SlipMake = api;
})(typeof window !== 'undefined' ? window : globalThis);
