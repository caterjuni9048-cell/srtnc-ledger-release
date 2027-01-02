/* 장부 앱 — 출고 건 검사·설정 (v0.6.6). 브라우저와 node 시험에서 같이 씀.
   발주 확인·배차·공장·입차 문자는 업무비서에서 만듦(12/23 준). 옛 문자 코드는 커밋 f18b2bd 의 web/ship.js. */
(function (root) {
  'use strict';
  // 공장 이름은 코드에 두지 않음(공개 저장소). 로그인 뒤 서버 설정(ship_settings)에서 setConfig로 채움.
  const CFG = { FACTORY: { '당진': { name: '당진 공장' }, '공주': { name: '공주 공장' } } };
  const factoryLabel = f => f ? `${f} 공장` : ''; // 공장 표기는 어디서나 '당진 공장' 모양 하나
  // 서버 설정 → CFG. s = {factories:{당진:{name},공주:{name}}, slip:{…}, …} 그 밖의 값(옛 문자 설정)은 읽지 않음
  function setConfig(x) {
    if (!x || typeof x !== 'object') return;
    const f = x.factories || {};
    Object.keys(CFG.FACTORY).forEach(k => { const n = f[k] && f[k].name; if (typeof n === 'string' && n.trim()) CFG.FACTORY[k].name = n.trim(); CFG.FACTORY[k].fax = String((f[k] && f[k].fax) || '').trim(); });   // fax: 공장 팩스 번호(설계 43). 코드에는 안 적음
    CFG.SLIP = x.slip && typeof x.slip === 'object' ? x.slip : {};
    const units = o => Object.fromEntries(Object.entries(o || {}).map(([f, l]) => [f, (Array.isArray(l) ? l : []).filter(e => Array.isArray(e) && e[0] && ['톤', '말', '세트', '포'].includes(e[1]))])), g = x.ledger && typeof x.ledger === 'object' ? x.ledger : null, b2 = g && g.book2;
    CFG.LEDGER = g ? { mode: g.mode, slip_since: /^\d{4}-\d\d-\d\d$/.test(g.slip_since) ? g.slip_since : '', companies: Array.isArray(g.companies) ? g.companies : [], in_items: (Array.isArray(g.in_items) ? g.in_items : []).filter(i => Array.isArray(i) && i[0]).map(i => i.slice(0, 7).map(v => String(v || ''))), day_items: units(g.day_items), maker_cmp: g.maker_cmp && typeof g.maker_cmp === 'object' ? g.maker_cmp : null, maker_pdf: g.maker_pdf && typeof g.maker_pdf === 'object' ? g.maker_pdf : null, raw: g.raw && typeof g.raw === 'object' ? g.raw : null,
      book2: b2 && String(b2.name || '').trim() ? { name: String(b2.name).trim(), mode: ['시험', '실제'].includes(b2.mode) ? b2.mode : '끔', items: units(b2.items) } : null } : {};   // 둘째 장부 묶음(설계 40): 회사 이름이 name 으로 시작하는 건. items 셋째 값 = 더 보기
  }
  const DOW = ['일', '월', '화', '수', '목', '금', '토'];
  function d(s) { const [y, m, dd] = String(s).split('-').map(Number); return new Date(Date.UTC(y, m - 1, dd)); }
  function md(s) { const x = d(s); return `${x.getUTCMonth() + 1}/${x.getUTCDate()}(${DOW[x.getUTCDay()]})`; }
  function num(n) { return String(Math.round(n * 100) / 100); }
  function isLiquid(it) { return it.unit === '말' || it.unit === '세트'; }
  function hasDong(addr) { return /[가-힣0-9]+(동|읍|면|리|가)\)|[가-힣0-9]+(동|읍|면|리)(\s|$)/.test(addr || ''); }

  // ---------- 카드의 빈 칸 = 출고증에 들어가는 칸(서버 ship_slip_check 와 같음) + 도착 시간 ----------
  const NEED = [['arrive_date', '도착 날짜'], ['dest_addr', '하차지'], ['site_name', '현장명'], ['receiver', '인수자'], ['company', '회사']];
  const blank = v => !String(v || '').trim();
  const needLid = it => isLiquid(it) && !it.lid_color && !/방청제/.test(it.product);
  function missing(job) {
    const m = NEED.filter(([k]) => blank(job[k])).map(([, n]) => n), items = job.items || [];
    if (job.ship_type !== '당착' && blank(job.arrive_time)) m.push('도착 시간');
    if (!items.length) m.push('품목');
    items.forEach(it => { if (!it.product || !it.unit || !(Number(it.qty) > 0)) m.push('품목 수량·단위'); else if (needLid(it)) m.push(`뚜껑색 (${it.product} ${num(it.qty)}${it.unit})`); });
    return [...new Set(m)];
  }

  // ---------- 출고증 요청 검사(서버 ship_slip_check 와 같은 규칙) ----------
  const SLIP_D = { form_types: ['D1 지원 양식 종류', ['A', 'A,B,C']], date_style: ['D2 거래일자 모양', ['날짜값', '글자']], nested_copy: ['D3 중첩 사본 폴더', ['뺌', '포함']],
    broken_formula: ['D4 깨진 수식 칸', ['지움', '그대로']], save_rule: ['D5 저장 폴더 규칙', ['회사', '제품']] };
  function slipCheck(j, it, cfg) {
    cfg = cfg || {}; const d = [], m = [];
    if (cfg.enabled !== true) d.push('출고증 꺼짐');
    Object.entries(SLIP_D).forEach(([k, [n, ok]]) => { if (!ok.includes(cfg[k])) d.push(n); });
    NEED.forEach(([k, n]) => { if (blank(j[k])) m.push(n); });
    if (!it || !it.product || !it.unit || !(Number(it.qty) > 0)) m.push('품목 수량·단위');
    else {
      if (needLid(it)) m.push('뚜껑색');
      if (it.unit === '포' && !(Number((cfg.kg_per_bag || {})[it.product]) > 0)) m.push('포당 kg');
    }
    if (d.length) return { status: '준 결정 필요', reasons: d.concat(m) };
    if (m.length) return { status: '빈 칸 있음', reasons: m };
    return { status: '요청됨', reasons: [] };
  }

  const api = { CFG, setConfig, factoryLabel, slipCheck, SLIP_D, md, missing, hasDong };
  if (typeof module === 'object' && module.exports) module.exports = api; else root.Ship = api;
})(typeof window !== 'undefined' ? window : globalThis);
