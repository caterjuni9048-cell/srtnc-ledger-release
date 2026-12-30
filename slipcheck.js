/* 출고증 확인(설계 57). 종이에 찍힐 값을 ① 빠진 것 ② 발주 원문(카톡·문자)과 다른 것으로 나눠 봄. AI도 인터넷도 안 씀.
   값을 바꾸지 않고 알리기만 함. 브라우저와 node 시험에서 같이 씀. */
(function (root) {
  'use strict';
  const M = typeof module === 'object' && module.exports ? require('./slipmake.js') : root.SlipMake;
  const { ROAD, LOT, ymd, stripSite, cleanAddr, fillSido, addrSpot, thinAddr, siteNoOk, longDate, shortDate } = M;
  const str = v => String(v == null ? '' : v);

  // ---- ① 빠진 것·이상한 것 ----
  const WORK = /(?<!도로|주택|도시|개발|수자원|가스|전력|철도|교통|관광|농어촌|시설|환경|안전|항만|공항|석유|광물)공사|보수|신축|증축|정비(?!소|공장|단|업|센터)|개량|철거|리모델링|[~∼～]|외\s*\d+\s*개소/;
  const siteKey = s => str(s).normalize('NFKC').replace(/[\s()·,.]/g, '').replace(/∼/g, '~');
  /** 하차지에 섞인 공사 이름을 떼어 { addr, site }. 섞이지 않았으면 null, 섞였는데 깨끗이 못 나누면 addr 이 '' */
  function splitSite(addr, site) {
    const src = stripSite(addr, site).trim(); if (!WORK.test(src)) return null;   // 현장명과 같은 조각은 종이에 이미 안 찍힘
    const got = [], tidy = s => s.replace(/\s*,\s*(?=,|$)/g, '').replace(/^\s*,\s*/, '').replace(/ {2,}/g, ' ').trim();
    let out = src.replace(/\s*\(([^()]*)\)/g, (m, g) => WORK.test(g) ? (got.push(g.trim()), '') : m);
    out = out.split(/,(?![^(]*\))/).filter((x, i) => !(i && WORK.test(x)) || (got.push(x.trim()), false)).join(',');
    if (WORK.test(out)) {   // 쉼표 없이 뒤에 붙은 것: 도로명+번호 다음(괄호까지)부터가 공사 이름
      const m = ROAD.exec(out) || LOT.exec(out), end = m ? m.index + m[0].length : 0, tail = m ? /^(?:\s*\([^()]*\))*/.exec(out.slice(end))[0].length : 0;
      if (m && !WORK.test(out.slice(0, end + tail))) { got.push(out.slice(end + tail).trim()); out = out.slice(0, end + tail); }
    }
    out = tidy(out); const name = got.length === 1 ? got[0] : '';
    return { addr: out && !WORK.test(out) && got.length ? out : '', site: name };
  }
  const telKey = s => str(s).replace(/\D/g, ''), dayGap = (a, b) => Math.round((ymd(b) - ymd(a)) / 864e5);
  const whoKey = s => { let t = str(s).replace(/\s/g, '').replace(/님$/, ''); const m = /^([가-힣]{2,4}?)(이사|소장|과장|차장|부장|대리|팀장|반장|실장|사장|대표|주임|기사|전무|상무|회장)$/.exec(t); return m ? m[1] : t; };
  /** 종이에 찍힐 값의 문제 목록 [{ f, st: 빠짐|다름|헷갈림|참고, why, fix?, kin(지난 건하고만 견준 것) }]. f: site·addr·item·who·tel·date·time. jobs: 앱이 아는 다른 건, today: 한국 날짜 */
  function checkRules(job, jobs, today) {
    const out = [], add = (f, st, why, fix, kin) => out.push({ f, st, why, ...(fix ? { fix } : {}), ...(kin ? { kin } : {}) }), has = k => !!str(job[k]).trim();
    const arr = /^\d{4}-\d\d-\d\d$/.test(str(job.arrive_date)) ? str(job.arrive_date) : '', load = /^\d{4}-\d\d-\d\d$/.test(str(job.load_date)) ? str(job.load_date) : '';
    if (arr && today && arr < today) return [{ f: 'date', st: '헷갈림', why: `도착 날짜(${shortDate(arr)})가 이미 지났어요.`, past: true }];   // 지난 건은 나머지를 안 따짐(화면의 다른 알림과 같음)
    const co = siteKey(job.company), t = telKey(job.phone), addr = str(job.dest_addr).trim(), site = str(job.site_name).trim();
    const mine = (jobs || []).filter(x => String(x.id) !== String(job.id) && co && siteKey(x.company) === co), kin = t.length < 9 ? [] : mine.filter(x => telKey(x.phone) === t && (!arr || str(x.arrive_date) <= arr)).sort((a, b) => str(b.arrive_date).localeCompare(str(a.arrive_date)));
    // 현장명
    const mix = addr ? splitSite(addr, site) : null;
    if (!site) add('site', '빠짐', '현장명(공사명)이 비어 있어요.');
    else if (addrSpot(site, '') && !WORK.test(site)) add('site', '헷갈림', '현장명 칸에 주소가 적혀 있는 것 같아요.');
    if (site && !siteNoOk(site) && !job.own_site) {   // own_site: 현장명을 우리가 정해 붙이는 양식(설계 74)
      const was = kin.find(x => str(x.site_name).trim() && !siteNoOk(x.site_name));
      if (was && siteKey(was.site_name) !== siteKey(site)) add('site', '헷갈림', `같은 회사·같은 전화의 지난 건(${str(was.arrive_date) ? shortDate(was.arrive_date) + ' 도착' : '날짜 모름'}) 현장명과 달라요: ${str(was.site_name).trim()}`, { site: str(was.site_name).trim() }, true);
    }
    // 하차지
    if (!addr) add('addr', '빠짐', '하차지가 비어 있어요.');
    else {
      if (mix) add('addr', '헷갈림', `하차지에 공사 이름이 섞여 있어요${mix.site ? `: ${mix.site}` : '.'}`, mix.addr ? { addr: mix.addr, ...(mix.site ? { name: mix.site } : {}) } : undefined);
      const thin = thinAddr(mix && mix.addr ? mix.addr : addr, site); if (thin.length) add('addr', '빠짐', `하차지에 ${thin.join(', ')}가 빠졌어요.`.replace('시·도가', '시·도(서울·경기 등)가'));
    }
    // 제품·수량
    const its = job.items || [], tons = x => (x.items || []).filter(i => i.unit === '톤');
    if (!its.length) add('item', '빠짐', '품목이 없어요.');
    its.forEach(i => { if (!str(i.product).trim() || !(Number(i.qty) > 0) || !i.unit) add('item', '빠짐', `${str(i.product).trim() || '이름 없는 품목'}의 이름·수량·단위 가운데 빈 것이 있어요.`); });
    const same = arr ? kin.filter(x => str(x.arrive_date) === arr) : [], sig = x => (x.items || []).map(i => siteKey(i.product) + Number(i.qty) + i.unit).sort().join('|');
    if (its.length && same.some(x => sig(x) === sig(job))) add('item', '헷갈림', '같은 날 같은 분께 가는 똑같은 건이 하나 더 있어요. 두 번 들어온 것인지 봐 주세요.');
    else if (same.length && tons(job).length && same.some(x => tons(x).length)) {
      const sum = x => tons(x).reduce((n, i) => n + Number(i.qty), 0), all = [job, ...same.filter(x => tons(x).length)].map(sum);
      add('item', '참고', `같은 날 같은 분께 가는 건이 더 있어요: ${all.map(n => +n.toFixed(2) + '톤').join(' + ')} = 모두 ${+all.reduce((a, b) => a + b, 0).toFixed(2)}톤 (앞이 이 건)`);
    }
    // 받는 분·전화
    if (!has('receiver')) add('who', '빠짐', '받는 분이 비어 있어요.');
    if (!has('phone')) add('tel', '빠짐', '받는 분 전화번호가 비어 있어요.'); else if (!/^0\d{8,10}$/.test(t) || (/^010/.test(t) && t.length !== 11)) add('tel', '헷갈림', '전화번호 자릿수가 이상해요.');
    if (has('receiver')) {
      const w = kin.find(x => whoKey(x.receiver) && whoKey(x.receiver) !== whoKey(job.receiver)); if (w) add('who', '헷갈림', `같은 전화의 지난 건은 받는 분이 ${str(w.receiver).trim()}(으)로 적혀 있었어요.`, null, true);
    }
    // 날짜·시간
    if (!arr) add('date', '빠짐', '도착 날짜가 비어 있어요.');
    else {
      if (ymd(arr).getUTCDay() === 0) add('date', '헷갈림', '도착일이 일요일이에요.');
      const g = load ? dayGap(load, arr) : null, k = str(job.ship_type);
      if (g !== null && g < 0) add('date', '다름', `상차일(${shortDate(load)})이 도착일보다 뒤예요.`);
      else if (g !== null && ((k === '당착' && g !== 0) || (k === '야상' && g !== 1) || (k === '월도착' && ymd(arr).getUTCDay() !== 1))) add('date', '헷갈림', `${k}인데 상차 ${longDate(load)}, 도착 ${longDate(arr)}이에요.`);
    }
    if (job.ship_type !== '당착' && !has('arrive_time')) add('time', '빠짐', '도착 시간이 비어 있어요.');
    return out;
  }

  // ---- ② 발주 원문과 견주기 ----
  const LABELS = [['site', /^(?:공사\s*명|현장\s*명|공사\s*이름|현장)$/], ['addr', /^(?:납품\s*(?:장소|주소|처)|하차\s*(?:지|장소)|도착\s*(?:지|장소)|배송지|현장\s*주소|주소|장소)$/], ['date', /^(?:납품\s*(?:일자|일시|일|시간)|도착\s*(?:일자|일시|일|시간)?|일시|일자|납기|하차\s*(?:일시|시간))$/],
    ['who', /^(?:인수자|인수인|받는\s*(?:분|이|사람)|수령인|담당자?|현장\s*담당자?)$/], ['tel', /^(?:연락처|전화(?:번호)?|핸드폰|휴대폰)$/], ['item', /^(?:품목|제품|물량|수량|품명|자재)$/], ['etc', /^(?:특기\s*사항|특이\s*사항|비고|참고|참조|송장(?:\s*표기)?|상차\S*(?:\s*\S+)?|빠렛|파레트|차량|배차)$/]];
  const GU = /(?:^|\s)[가-힣]{1,4}[구군시]\s+\S/;
  const TEL = /01[016789][\s.-]?\d{3,4}[\s.-]?\d{4}|0\d{1,2}[\s.-]\d{3,4}[\s.-]\d{4}/, wide = s => str(s).normalize('NFKC').replace(/\r/g, '').replace(/[\u200b\ufeff]/g, '');
  /** 글 속 날짜: 해가 없으면 글을 보낸 날에서 가장 가까운 해. [{ date, dow, at, len }] */
  function datesIn(t, sent) {
    const out = [], base = Date.parse(str(sent)) || Date.now(), re = /(?:(\d{4}|\d{2})\s*[년.\-/]\s*)?(\d{1,2})\s*(?:월\s*(\d{1,2})\s*일?|\/\s*(\d{1,2})(?!\d))\s*(?:\(\s*([일월화수목금토])\s*\)|([일월화수목금토])(?:요일|(?=\s|$)))?/g;
    for (const m of t.matchAll(re)) {
      const mo = +m[2], d = +(m[3] || m[4]); if (mo < 1 || mo > 12 || d < 1 || d > 31) continue;
      const y0 = new Date(base).getUTCFullYear(), ys = m[1] ? [+m[1] < 100 ? 2000 + +m[1] : +m[1]] : [y0 - 1, y0, y0 + 1];
      const best = ys.map(y => Date.UTC(y, mo - 1, d)).filter(x => new Date(x).getUTCDate() === d).sort((a, b) => Math.abs(a - base) - Math.abs(b - base))[0]; if (best === undefined) continue;
      out.push({ date: new Date(best).toISOString().slice(0, 10), dow: m[5] || m[6] || '', at: m.index, len: m[0].length });
    }
    return out;
  }
  /** '오전 6시 30분'·'오전 06시30'·'07:30'·'오전 6시반' → 분. 없으면 null */
  function minutes(t) {
    const m = /(오전|오후|새벽|아침|저녁|밤)?\s*(\d{1,2})\s*(?:시\s*(?:(\d{1,2})\s*분?|(반))?|:\s*(\d{2}))/.exec(wide(t)); if (!m) return null;
    let h = +m[2]; const mi = m[4] ? 30 : +(m[3] || m[5] || 0); if (h > 24 || mi > 59) return null;
    if (/오후|저녁|밤/.test(m[1] || '') && h < 12) h += 12; if (/오전|새벽|아침/.test(m[1] || '') && h === 12) h = 0; return h * 60 + mi;
  }
  const UNIT = { 톤: '톤', t: '톤', T: '톤', 말: '말', 통: '말', 세트: '세트', set: '세트' };
  /** '메디콘 몰탈 25.5톤 (1200포)' → 품목들. 날짜·시간·전화는 먼저 지움 */
  function itemsIn(t, sent) {
    let s = wide(t).replace(TEL, ' '); for (const d of datesIn(s, sent).reverse()) s = s.slice(0, d.at) + ' '.repeat(d.len) + s.slice(d.at + d.len);
    s = s.replace(/(?:오전|오후|새벽)?\s*\d{1,2}\s*시\s*(?:\d{1,2}\s*분?|반)?/g, ' ').replace(/\((?:\s*[\d,.]+\s*(?:포|kg|KG|톤씩)\s*,?)+\)?/g, ' ').replace(/\d+(?:\.\d+)?\s*톤\s*(?:씩|축|차)/g, ' ').replace(/\d+\s*(?:대|개|PLT|빠렛|파레트)/gi, ' ');
    const out = []; let from = 0;
    for (const m of s.matchAll(/(\d+(?:\.\d+)?)\s*(톤|말|통|세트|set|[tT](?![a-zA-Z]))/g)) { out.push({ name: s.slice(from, m.index).replace(/^[\s/,+·:\-)]+|[\s:\-(]+$/g, '').trim(), qty: +m[1], unit: UNIT[m[2]] }); from = m.index + m[0].length; }
    return out.filter(x => x.qty > 0);
  }
  /** 카톡·문자 글 하나 → 납품 건들 [{ site, addr, days:[{ date, dow, min, items }], who, tel, items }]. 못 읽은 칸은 '' */
  function readOrders(text, sent) {
    const out = [], blank = o => ({ site: (o && o.site) || '', addr: '', days: [], min: null, who: '', tel: '', items: [], tail: '' });
    let b = blank(), lab = '', paired = false; const full = () => b.addr || b.days.length || b.tel || b.items.length;
    const push = () => { if (full()) out.push(b); b = blank(b); lab = ''; };
    for (const raw of wide(text).split('\n')) {
      if (/^\s*[*※]\s*\S/.test(raw) && !/[::]/.test(raw)) continue;   // '* 송장은 …' 같은 덧붙임 글은 품목이 아님
      const line = raw.replace(/^[\s\-●•*▶■□◆◇○·ㆍ>]+/, '').trim(); if (!line || /^[`ㅡ=_-]+$/.test(line)) { if (lab !== 'item') lab = ''; continue; }
      if (/^\(?\s*(?:\d{1,2}|[가-힣]{0,4}\s*출고\s*\d*)\s*\)$|^\(.*출고\s*\d*\)$/.test(line)) { push(); continue; }
      let k = '', v = line; const m = /^([가-힣]{1,5}(?:\s?[가-힣]{1,4})?)\s*[::]\s*(.*)$/.exec(line), w = m ? null : /^(인수자|받는\s*(?:분|이|사람)|공사명|현장명|납품장소)\s+(.+)$/.exec(line);
      const g = m || w; if (g) { const f = LABELS.find(x => x[1].test(g[1].trim())); if (f) { k = f[0]; v = g[2].trim(); } }
      if (k === 'site' && b.site && full()) { push(); b.site = ''; }
      if ((k === 'addr' && b.addr && !b.loose) || (k === 'date' && b.days.length && paired)) push();
      if (k) { lab = k; paired = true; } else if (lab === 'etc') continue; else if (lab !== 'item') lab = '';
      if (k === 'etc' || /송장/.test(line)) { if (k !== 'item' || /^송장/.test(v)) { if (k === 'etc') continue; if (!k) continue; } v = v.split(/\s*[-–(]?\s*송장/)[0]; }
      if (k === 'site') { b.site = v; continue; }
      if (k === 'addr') { b.addr = v; b.loose = false; continue; }
      const tel = TEL.exec(v), ds = datesIn(v, sent), its = k === 'addr' ? [] : itemsIn(v, sent);
      if (tel) {
        b.tel = b.tel || tel[0].replace(/\D/g, ''); const n = v.slice(0, tel.index).replace(/[\s:,/()-]+$/, '').trim();
        if (!b.who && n) b.who = n; else if (!b.who && !k && b.tail) b.who = b.tail; if (!ds.length) { b.tail = ''; continue; }
      } else if (k === 'who') { b.who = v; continue; }
      if (ds.length && (k === 'date' || !k)) { const min = minutes(v); ds.forEach(d => b.days.push({ date: d.date, dow: d.dow, min, items: ds.length === 1 ? its : [] })); if (min !== null && b.min === null) b.min = min; b.tail = ''; continue; }
      if (!k && !lab && minutes(v) !== null && !its.length) { b.min = minutes(v); continue; }   // '각 오전6시 30분'
      if (its.length) { b.items.push(...its); b.tail = ''; continue; }
      const gu = GU.test(line);   // 이름표 없는 주소: 시·구가 든 줄이 우선(공사 구간의 길 이름을 주소로 보지 않게)
      if (!k && !lab && (!b.addr || (b.loose && gu && !GU.test(b.addr))) && (gu || ROAD.test(line) || LOT.test(line)) && !WORK.test(line)) { b.addr = line; b.loose = true; continue; }
      if (!k && !lab && /^\(.*\)$/.test(line) && b.addr && !b.tail) { b.addr += ' ' + line; continue; }
      b.tail = /^[가-힣]{2,4}(?:\s*[가-힣]{1,3}님?)?$/.test(line) ? line : '';
    }
    push(); return out;
  }
  const itemKey = s => siteKey(s).replace(/몰탈|모르타르|몰타르/g, '').replace(/코팅제/g, '코팅재').toLowerCase(), said = (m, q) => ({ quote: str(q).replace(/[\x00-\x1f]+/g, ' ').trim().slice(0, 120), at: m.at, from: m.mine ? '내가 보낸 글' : '받은 글' });
  /** 원문에는 있고 건에는 없는 품목이 '송장에만 있는 것'일 수 있으면 그대로 적을 송장 표기 글(설계 69). 실제 품목은 원문과 수량까지 같아야 함 */
  function onlyFix(job, src) {
    src = src.map(i => ({ ...i, name: str(i.name).split(/[,+/]/).pop().trim() }));   // '거래명세표 첨부,○○프라이머 8말' → 쉼표 뒤가 품명
    if (str(job.invoice_note).trim() || !src.every(i => i.name)) return undefined;
    const own = job.items || [], used = new Set(), t = src.map(i => { const k = own.findIndex((x, n) => !used.has(n) && x.unit === i.unit && Number(x.qty) === i.qty && M.sameName(x.product, i.name)); if (k >= 0) used.add(k); return `${k >= 0 ? str(own[k].product).trim() : i.name} ${i.qty}${i.unit}`; }).join(', ');
    const o = used.size === own.length ? M.invoiceOnly({ ...job, invoice_note: t }) : null; return o && o.items.length && o.pairs.length === own.length ? { inv: t } : undefined;
  }
  /** 원문들과 견줌. msgs: [{ at, text, mine, own(이 건의 발주 글) }]. 칸마다 하나씩 [{ f, st: 맞음|빠짐|다름|헷갈림, why, quote?, at?, from?, fix? }]. 원문에 없는 칸은 안 넣음 */
  function checkOrigin(job, jobs, msgs) {
    const t = telKey(job.phone), arr = str(job.arrive_date), site = str(job.site_name).trim(), spot = addrSpot(job.dest_addr, job.site_name), addr = str(job.dest_addr).trim(), out = [];
    const all = []; for (const m of msgs || []) readOrders(m.text, m.at).forEach(b => all.push({ ...b, m }));
    const near = b => (t.length >= 9 && b.tel === t) || (!b.tel && b.m.own) || (spot && b.addr && addrSpot(b.addr, b.site) === spot);
    const mine = all.filter(near).sort((a, b) => str(b.m.at).localeCompare(str(a.m.at))), hit = mine.filter(b => b.days.some(d => d.date === arr));
    if (!mine.length) return { found: false, cells: [] };
    const put = (f, st, why, b, q, fix) => out.push({ f, st, why, ...(b ? said(b.m, q) : {}), ...(fix ? { fix } : {}) }), day = b => b.days.find(d => d.date === arr);
    if (!hit.length) { put('date', '헷갈림', `이 도착일(${arr ? shortDate(arr) : '빈칸'})이 적힌 발주 글을 못 찾았어요. 찾은 글의 날짜: ${[...new Set(mine.flatMap(b => b.days.map(d => shortDate(d.date))))].slice(0, 4).join(', ') || '없음'}`, mine[0], ''); return { found: true, cells: out }; }
    const pick = has => hit.find(has);
    // 날짜·시간
    const d0 = day(hit[0]), dow = '일월화수목금토'[ymd(arr).getUTCDay()];
    if (d0.dow && d0.dow !== dow) put('date', '헷갈림', `원문의 요일(${d0.dow})이 날짜와 안 맞아요. ${shortDate(arr)}은 ${dow}요일이에요.`, hit[0], `${shortDate(arr)} ${d0.dow}`); else put('date', '맞음', '', hit[0], longDate(arr));
    const bt = pick(b => (day(b).min ?? b.min) !== null), jm = minutes(job.arrive_time), hm = n => `${n < 720 ? '오전' : '오후'} ${n % 720 < 60 ? 12 : Math.floor(n % 720 / 60)}시${n % 60 ? ` ${n % 60}분` : ''}`;
    if (bt && job.ship_type !== '당착') { const n = day(bt).min ?? bt.min; if (jm === null) put('time', '빠짐', `원문에는 ${hm(n)}이에요.`, bt, hm(n)); else put('time', jm === n ? '맞음' : '다름', jm === n ? '' : `원문은 ${hm(n)}인데 출고증은 ${str(job.arrive_time).trim()}이에요.`, bt, hm(n)); }
    // 현장명: 우리가 붙이는 이름(관리 번호, own_site)은 원문에 없음
    const bs = pick(b => b.site);
    if (bs && !siteNoOk(site) && !(job.own_site && site)) {
      if (siteKey(bs.site) === siteKey(site)) put('site', '맞음', '', bs, bs.site);
      else put('site', site ? '다름' : '빠짐', site ? '원문의 공사명과 달라요.' : '원문에는 공사명이 적혀 있어요.', bs, bs.site, { site: bs.site });
    }
    // 하차지
    const ba = pick(b => addrSpot(b.addr, b.site)) || pick(b => b.addr);
    if (ba) {
      const s = addrSpot(ba.addr, ba.site), to = fillSido(ba.addr.trim(), ba.addr);
      if (s && spot) { if (s === spot) put('addr', '맞음', '', ba, ba.addr); else put('addr', '다름', '원문의 납품장소와 달라요.', ba, ba.addr, { addr: to }); }
      else if (s) put('addr', '빠짐', '원문에는 도로명이나 번지까지 적혀 있어요.', ba, ba.addr, { addr: to });
      else if (addr && siteKey(addr).includes(siteKey(ba.addr))) put('addr', '맞음', '', ba, ba.addr);
      else if (!spot) put('addr', '헷갈림', '원문에도 도로명이나 번지가 없어요. 지난 주소나 받는 분께 확인해 주세요.', ba, ba.addr);
    }
    // 받는 분·전화
    const bw = pick(b => b.who && (b.tel === t || !b.tel));
    if (bw) { const same = whoKey(bw.who) === whoKey(job.receiver); put('who', same ? '맞음' : str(job.receiver).trim() ? '다름' : '빠짐', same ? '' : '원문의 받는 분과 달라요.', bw, bw.who, same ? undefined : { who: bw.who }); }
    const bp = pick(b => b.tel); if (bp) put('tel', bp.tel === t ? '맞음' : t ? '다름' : '빠짐', bp.tel === t ? '' : '원문의 전화번호와 달라요.', bp, bp.tel.replace(/^(01\d)(\d{3,4})(\d{4})$/, '$1-$2-$3'), bp.tel === t ? undefined : { tel: bp.tel.replace(/^(01\d)(\d{3,4})(\d{4})$/, '$1-$2-$3') });
    // 제품·수량: 같은 날 같은 분께 가는 다른 건(나눠 싣기)까지 더함
    const bi = pick(b => day(b).items.length || b.items.length);
    if (bi) {
      const src = day(bi).items.length ? day(bi).items : bi.items, sib = (jobs || []).filter(x => String(x.id) !== String(job.id) && t && telKey(x.phone) === t && str(x.arrive_date) === arr), list = x => (x.items || []).map(i => ({ name: str(i.product), qty: Number(i.qty), unit: UNIT[i.unit] || i.unit }));
      const sum = (xs, u) => +xs.filter(i => i.unit === u).reduce((n, i) => n + i.qty, 0).toFixed(3), own = list(job), group = own.concat(...sib.map(list)), q = src.map(i => `${i.name ? i.name + ' ' : ''}${i.qty}${i.unit}`).join(', ');
      const only = M.invoiceOnly(job).items, ship = own.concat(only.map(i => ({ name: i.product, qty: i.qty, unit: i.unit }))), paper = u => only.length > 0 && sum(src, u) === sum(ship, u), bad = [...new Set(src.concat(own).map(i => i.unit))].filter(u => sum(src, u) !== sum(own, u) && sum(src, u) !== sum(group, u) && !paper(u));
      const names = new Map(src.map(i => [itemKey(i.name), i])), one = src.length > 1 && own.length === src.length && own.every(i => names.has(itemKey(i.name))) ? own.find(i => names.get(itemKey(i.name)).qty !== i.qty) : null;
      const word = i => itemKey(i.name).replace(/철근방청제/g, '방청제').replace(/\(.*$/, '').replace(/(벽체용|바닥용)$/, ''), text = itemKey(wide(bi.m.text)).replace(/철근방청제/g, '방청제');
      const parts = i => str(i.name).trim().split(/\s+/).map(x => word({ name: x === '철근' ? '' : x })).filter(Boolean), lost = own.find(i => word(i) && !text.includes(word(i)) && !(/방청제/.test(i.name) && parts(i).every(x => text.includes(x))));   // 원문은 공법과 '방청제'를 줄을 나눠 적기도 함(설계 68)
      if (bad.length) put('item', '다름', `원문은 ${bad.map(u => sum(src, u) + u).join(', ')}인데 출고증은 ${bad.map(u => sum(own, u) + u).join(', ')}이에요.${sib.length ? ` (같은 날 다른 건까지 더하면 ${bad.map(u => sum(group, u) + u).join(', ')})` : ''}`, bi, q, sib.length ? undefined : onlyFix(job, src));
      else if (one) put('item', '다름', `원문은 ${one.name} ${names.get(itemKey(one.name)).qty}${one.unit}인데 출고증은 ${one.qty}${one.unit}이에요.`, bi, q);
      else if (lost) put('item', '헷갈림', `원문에서 '${lost.name}' 이름을 못 찾았어요. 제품이 맞는지 봐 주세요.`, bi, q);
      else if (only.length && only.some(i => sum(src, i.unit) !== sum(own, i.unit))) put('item', '맞음', `원문의 ${only.map(i => `${i.product} ${i.qty}${i.unit}`).join(', ')}은(는) 송장에만 있는 품목으로 적혀 있어요. 출고증에는 찍고 장부에는 안 넣어요.`, bi, q);
      else put('item', '맞음', sib.length && sum(src, '톤') !== sum(own, '톤') ? `원문 ${sum(src, '톤')}톤을 나눠 실어요: ${[job, ...sib].map(x => sum(list(x), '톤') + '톤').join(' + ')}` : '', bi, q);
    }
    return { found: true, cells: out };
  }

  /** ①과 ②를 한 목록으로. cells = 봐야 할 것과 참고, good = 원문과 같은 칸, found = 발주 글을 찾았나. msgs 가 null 이면 원문을 아직 안 봄 */
  function checkSlip(job, jobs, today, msgs) {
    const base = checkRules(job, jobs, today); if (base.length === 1 && base[0].past) return { cells: base, good: [], found: false };
    const o = msgs ? checkOrigin(job, jobs, msgs) : { found: false, cells: [] }, good = o.cells.filter(x => x.st === '맞음'), bad = o.cells.filter(x => x.st !== '맞음'), ok = f => good.some(x => x.f === f), no = (f, st) => bad.some(x => x.f === f && x.st === st);
    const keep = base.filter(x => !(x.kin && ok(x.f)) && !(x.st === '빠짐' && no(x.f, '빠짐') && x.f !== 'addr') && !(x.st === '참고' && good.some(g => g.f === x.f && g.why)));
    // 원문대로 바꾸면 하차지 문제가 다 풀리면 같은 칸을 여러 번 말하지 않음
    const A = bad.find(x => x.f === 'addr' && x.st === '빠짐' && x.fix), site = str(job.site_name).trim() || ((bad.find(x => x.f === 'site' && x.fix) || {}).fix || {}).site;
    if (A && site && !checkRules({ ...job, dest_addr: A.fix.addr, site_name: site }, jobs, today).some(x => x.f === 'addr' && x.st !== '참고')) {
      if (keep.some(x => x.f === 'addr' && /섞여/.test(x.why))) A.why += ' 지금 하차지에는 공사 이름도 섞여 있어요.';
      for (let i = keep.length; i--;) if (keep[i].f === 'addr') keep.splice(i, 1);
    }
    const cells = bad.concat(keep).sort((a, b) => ORDER.indexOf(a.f) - ORDER.indexOf(b.f) || (a.st === '참고') - (b.st === '참고'));
    return { cells: cells.concat(good.filter(g => g.why).map(g => ({ ...g, st: '참고' }))), good: good.filter(g => !cells.some(x => x.f === g.f && x.st !== '참고')), found: o.found };
  }
  const ORDER = ['site', 'addr', 'item', 'who', 'tel', 'date', 'time'];

  const api = { WORK, checkSlip, splitSite, checkRules, readOrders, checkOrigin, minutes, datesIn, itemsIn };
  if (typeof module === 'object' && module.exports) module.exports = api; else root.SlipCheck = api;
})(typeof window !== 'undefined' ? window : globalThis);
