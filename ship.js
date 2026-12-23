/* 장부 앱 — 출고 발주 문자 만들기 (v0.4.0). 브라우저와 node 시험에서 같이 씀.
   규칙 출처: 사용자가 고친 최종 양식(12/9~12/17). 확인 안 된 문구는 UNCONFIRMED 에 적음. */
(function (root) {
  'use strict';
  // 회사·공장 이름과 연락처는 코드에 두지 않음(공개 저장소). 로그인 뒤 서버 설정(ship_settings)에서 setConfig로 채움.
  const CFG = {
    FACTORY: {
      '당진': { name: '당진 공장', head: '당진 공장', load: '당진 공장', monLoadTime: '오전 중', p2: false },
      '공주': { name: '공주 공장', head: '공주 공장', load: '공주 공장', monLoadTime: '오후 5시 이전', p2: true },
    },
    NO_RECORD_COMPANIES: [],                      // 발주 확인 문자에 "* 출고기록" 줄 안 넣는 회사
    COMPANY_NAME: '',
    COMPANY_PHONE: '',
    LOGISTICS: '물류회사',
    LID_DISPATCH: { '백색': '백색', '황색': '노랑', '청색': '파랑', '녹색': '녹색', '회색': '회색', '적색': '빨강' },
    LIQUID_KG: 20,                                // 1말 = 20kg, 1세트 = 20kg
    LINE: '-------------------',
    CONFIRM_TO: '',                               // 확인 문자 받는 사람(미정이면 빈칸)
    CONFIRM_TEMPLATE: '',                         // 빈칸 = 기본 틀
  };
  // ① 발주 확인 문자 기본 틀 — v0.5.6(12/21) 사용자 예시 모양: 공장·출고기록 줄 없음(틀에 넣으면 나옴)
  const CONFIRM_DEFAULT = '[출고 발주 확인]\n\n- 납품일시 : {납품일시}\n- 납품장소 : {납품장소}\n- 제품 : {제품}\n{송장표기줄}\n{인수자줄}';
  const tplUses = name => (CFG.CONFIRM_TEMPLATE || CONFIRM_DEFAULT).includes('{' + name); // 틀에 {출고공장…} 같은 이름이 있나
  const CONFIRM_VARS = ['납품일시', '납품장소', '제품', '출고공장', '송장표기', '인수자', '출고기록', '출고공장줄', '송장표기줄', '인수자줄', '출고기록줄'];
  const factoryLabel = f => f ? `${f} 공장` : ''; // 공장 표기는 어디서나 '당진 공장' 모양 하나
  // 틀 검사: 괄호 짝, 모르는 {이름}. 문제 없으면 ''.
  function checkTemplate(t) {
    t = String(t || '');
    if (!t.trim()) return '틀이 비었어요';
    let depth = 0;
    for (const ch of t) { if (ch === '{') { if (depth) return '{ 안에 { 가 있어요'; depth = 1; } else if (ch === '}') { if (!depth) return '} 짝이 없어요'; depth = 0; } }
    if (depth) return '{ 짝이 없어요';
    const bad = [...t.matchAll(/\{([^}]*)\}/g)].map(m => m[1]).filter(v => !CONFIRM_VARS.includes(v));
    if (bad.length) return '모르는 이름: ' + bad.map(v => '{' + v + '}').join(', ');
    if (t.length > 2000) return '틀이 너무 길어요';
    return '';
  }
  // 서버 설정 → CFG. s = {factories:{당진:{name,head,load,monLoadTime},공주:{...}}, no_record_companies:[], company_name, company_phone, logistics}
  function setConfig(x) {
    if (!x || typeof x !== 'object') return;
    const f = x.factories || {};
    ['당진', '공주'].forEach(k => { if (f[k]) Object.keys(CFG.FACTORY[k]).forEach(p => { if (p !== 'p2' && typeof f[k][p] === 'string' && f[k][p].trim()) CFG.FACTORY[k][p] = f[k][p].trim(); }); });
    if (Array.isArray(x.no_record_companies)) CFG.NO_RECORD_COMPANIES = x.no_record_companies.map(String).map(v => v.trim()).filter(Boolean);
    if (typeof x.company_name === 'string') CFG.COMPANY_NAME = x.company_name.trim();
    if (typeof x.company_phone === 'string') CFG.COMPANY_PHONE = x.company_phone.trim();
    if (typeof x.logistics === 'string' && x.logistics.trim()) CFG.LOGISTICS = x.logistics.trim();
    const c = x.confirm || {};
    CFG.CONFIRM_TO = typeof c.to === 'string' ? c.to.trim() : '';
    CFG.CONFIRM_TEMPLATE = typeof c.template === 'string' && c.template.trim() && !checkTemplate(c.template) ? c.template.replace(/\r/g, '') : '';
    CFG.SLIP = x.slip && typeof x.slip === 'object' ? x.slip : {};
  }
  const UNCONFIRMED = ['당착 배차 문자 마무리 줄', '추가 묶음 마무리 줄', '공장 출고 문자 제목(야상·월도착)', '입차 문자 양식 전체'];
  const DOW = ['일', '월', '화', '수', '목', '금', '토'];

  // ---------- 작은 도움 ----------
  function d(s) { const [y, m, dd] = String(s).split('-').map(Number); return new Date(Date.UTC(y, m - 1, dd)); }
  function md(s) { const x = d(s); return `${x.getUTCMonth() + 1}/${x.getUTCDate()}(${DOW[x.getUTCDay()]})`; }
  function dayDow(s) { const x = d(s); return `${x.getUTCDate()}일(${DOW[x.getUTCDay()]})`; }
  function num(n) { return String(Math.round(n * 100) / 100); }
  function isLiquid(it) { return it.unit === '말' || it.unit === '세트'; }
  function isPowder(it) { return it.unit === '톤' || it.unit === '포'; }
  function tons(it) { if (it.unit === '톤') return it.qty; if (isLiquid(it)) return it.qty * CFG.LIQUID_KG / 1000; return 0; }
  function jobTons(j) { return j.items.reduce((a, it) => a + tons(it), 0); }
  function perPallet(it) { // 톤당 빠렛 기준(메모리 규칙)
    if (/바탕조정재|퍼티/.test(it.product)) return 1.2;
    if (/충진/.test(it.product)) return 1.6;
    return 1.5;
  }
  function suggestPallets(it) {
    if (it.unit === '톤') return Math.ceil(it.qty / perPallet(it) - 1e-9);
    if (isLiquid(it)) return it.qty <= 2 ? 0 : null;   // 1~2말은 빠렛 아님, 그 이상은 사람이 정함
    return null;
  }
  function hasDong(addr) { return /[가-힣0-9]+(동|읍|면|리|가)\)|[가-힣0-9]+(동|읍|면|리)(\s|$)/.test(addr || ''); }
  function liquidKind(p) { const m = /(프라이머|코팅재|코팅제|코트|구체강화제|방청제)/.exec(p); return m ? (m[1] === '코팅제' ? '코팅재' : m[1]) : p; }

  // ---------- 필수 칸 ----------
  const LABEL = { arrive_date: '도착 날짜', arrive_time: '도착 시간', dest_addr: '하차지', dong: '하차지 동 이름', items: '품목',
    lid_color: '뚜껑색', factory: '공장', ship_type: '종류(당착·야상·월도착)', load_date: '상차일', pallets: '빠렛 수', label: '라벨(있음·무지)', dispatch: '배차 확정' };
  function missing(job, kind) {
    const m = [];
    const need = (ok, k, extra) => { if (!ok) m.push(extra ? `${LABEL[k]} (${extra})` : LABEL[k]); };
    need(job.arrive_date, 'arrive_date');
    if (job.ship_type !== '당착') need(job.arrive_time, 'arrive_time');
    need(job.dest_addr, 'dest_addr');
    if (job.dest_addr && kind !== '확인' && kind !== '변경확인') need(hasDong(job.dest_addr), 'dong'); // 확인 문자는 동 이름 안 받음(12/21 예시)
    need(job.items && job.items.length, 'items');
    (job.items || []).forEach(it => { if (isLiquid(it) && !(it.unit === '세트' && /방청제/.test(it.product))) need(it.lid_color, 'lid_color', `${it.product} ${num(it.qty)}${it.unit}`); });
    if ((kind !== '확인' && kind !== '변경확인') || tplUses('출고공장')) need(job.factory, 'factory'); // ① 은 틀에 공장이 있을 때만 필수
    if (kind === '확인' || kind === '변경확인') return m;
    need(job.ship_type, 'ship_type'); need(job.load_date, 'load_date');
    (job.items || []).forEach(it => { if (it.unit === '톤' && it.pallets == null) need(false, 'pallets', it.product); });
    if (kind === '배차') return m;
    (job.items || []).forEach(it => { if (it.unit === '말') need(it.label, 'label', it.product); });   // 라벨은 말통만(준 규칙)
    if (kind === '공장출고') return m;
    need(job.dispatch && job.dispatch.match_state === '사용자 확정', 'dispatch');
    return m;
  }
  function blocked(jobs, kind) { // 묶음에서 한 건이라도 막히면 전체 안 만듦
    return jobs.map(j => ({ job: j, missing: missing(j, kind) })).filter(x => x.missing.length);
  }

  // ---------- ① 발주 확인 / 변경 확인 ----------
  function itemConfirm(it) {
    let s = `${it.product} ${num(it.qty)}${it.unit}`;
    if (isLiquid(it) && it.lid_color) s += `(${it.lid_color})`;
    if (it.label === '무지') s += '(무지)';
    return s;
  }
  // 시·도 줄이기 + 시·도 없는 서울 구 주소에 '서울' 붙이기 + 괄호 앞 한 칸 (확인 문자 전용)
  const SIDO = [[/^서울(특별)?시$/, '서울'], [/^(부산|대구|인천|광주|대전|울산)(광역)?시$/, '$1'], [/^세종(특별자치)?시$/, '세종'], [/^경기도$/, '경기'],
    [/^강원(특별자치)?도$/, '강원'], [/^충청북도$/, '충북'], [/^충청남도$/, '충남'], [/^(전라북도|전북특별자치도)$/, '전북'], [/^전라남도$/, '전남'],
    [/^경상북도$/, '경북'], [/^경상남도$/, '경남'], [/^제주(특별자치)?도$/, '제주']];
  const SEOUL_GU = ['종로구', '용산구', '성동구', '광진구', '동대문구', '중랑구', '성북구', '강북구', '도봉구', '노원구', '은평구', '서대문구', '마포구',
    '양천구', '구로구', '금천구', '영등포구', '동작구', '관악구', '서초구', '강남구', '송파구', '강동구']; // 중구·강서구는 다른 시에도 있어 뺌
  function confirmAddr(a) {
    let s = String(a || '').replace(/\s+/g, ' ').trim();
    const sp = s.indexOf(' '), first = sp < 0 ? s : s.slice(0, sp), rest = sp < 0 ? '' : s.slice(sp);
    const hit = SIDO.find(([re]) => re.test(first));
    if (hit) s = first.replace(hit[0], hit[1]) + rest;
    else if (SEOUL_GU.includes(first)) s = '서울 ' + s;
    return s.replace(/([^\s(])\(/g, '$1 (');
  }
  const noZeroHour = t => String(t || '').replace(/(^|[^0-9])0(\d)\s*시/g, '$1$2시');
  const receiverName = r => /님$/.test(r) ? r : r + '님';
  function confirmLines(j) {
    const when = j.ship_type === '당착' && !j.arrive_time ? `${md(j.arrive_date)} 당착` : `${md(j.arrive_date)} ${noZeroHour(j.arrive_time)} 도착`;
    const L = [['납품일시', when], ['납품장소', confirmAddr(j.dest_addr)], ['제품', j.items.map(itemConfirm).join(' / ')]];
    if (j.factory && tplUses('출고공장')) L.push(['출고 공장', factoryLabel(j.factory)]);
    if (j.invoice_note) L.push(['송장 표기', j.invoice_note]);
    if (j.receiver) L.push(['인수자', [receiverName(String(j.receiver).trim()), j.phone].filter(Boolean).join(' ')]);
    return L;
  }
  function confirmText(j) {
    const m = missing(j, '확인'); if (m.length) return { ok: false, missing: m };
    const L = Object.fromEntries(confirmLines(j));
    const rec = j.company && !CFG.NO_RECORD_COMPANIES.includes(j.company) ? j.company : '';
    const V = { '납품일시': L['납품일시'], '납품장소': L['납품장소'], '제품': L['제품'], '출고공장': L['출고 공장'] || '', '출고공장줄': L['출고 공장'] ? `- 출고 공장 : ${L['출고 공장']}` : '', '송장표기': L['송장 표기'] || '', '인수자': L['인수자'] || '', '출고기록': rec,
      '송장표기줄': L['송장 표기'] ? `- 송장 표기 : ${L['송장 표기']}` : '', '인수자줄': L['인수자'] ? `- 인수자 : ${L['인수자']}` : '', '출고기록줄': rec ? `* 출고기록 : ${rec}` : '' };
    const out = [];
    (CFG.CONFIRM_TEMPLATE || CONFIRM_DEFAULT).split('\n').forEach(line => {
      const only = /^\s*\{([^}]+)\}\s*$/.exec(line);
      if (only && !V[only[1]]) return;              // 값이 빈 {…} 한 줄은 지움
      out.push(line.replace(/\{([^}]+)\}/g, (_, k) => V[k] ?? ''));
    });
    return { ok: true, text: out.join('\n'), to: CFG.CONFIRM_TO };
  }

  // ---------- ⑤ 출고증 요청 검사(서버 ship_slip_check 와 같은 규칙) ----------
  const SLIP_D = { form_types: ['D1 지원 양식 종류', ['A', 'A,B,C']], date_style: ['D2 거래일자 모양', ['날짜값', '글자']], nested_copy: ['D3 중첩 사본 폴더', ['뺌', '포함']],
    broken_formula: ['D4 깨진 수식 칸', ['지움', '그대로']], save_rule: ['D5 저장 폴더 규칙', ['회사', '제품']] };
  function slipCheck(j, it, cfg) {
    cfg = cfg || {}; const d = [], m = [];
    if (cfg.enabled !== true) d.push('출고증 꺼짐');
    Object.entries(SLIP_D).forEach(([k, [n, ok]]) => { if (!ok.includes(cfg[k])) d.push(n); });
    [['arrive_date', '도착 날짜'], ['dest_addr', '하차지'], ['site_name', '현장명'], ['receiver', '인수자'], ['company', '회사']].forEach(([k, n]) => { if (!String(j[k] || '').trim()) m.push(n); });
    if (!it || !it.product || !it.unit || !(Number(it.qty) > 0)) m.push('품목 수량·단위');
    else {
      if (isLiquid(it) && !it.lid_color && !/방청제/.test(it.product)) m.push('뚜껑색');
      if (it.unit === '포' && !(Number((cfg.kg_per_bag || {})[it.product]) > 0)) m.push('포당 kg');
    }
    if (d.length) return { status: '준 결정 필요', reasons: d.concat(m) };
    if (m.length) return { status: '빈 칸 있음', reasons: m };
    return { status: '요청됨', reasons: [] };
  }
  const CHG_LABEL = { '납품일시': '납품일시변경', '납품장소': '납품장소변경', '제품': '제품수량변경', '출고 공장': '출고 공장변경', '송장 표기': '송장표기변경', '인수자': '인수자변경' };
  function changeText(oldJob, j) {
    const m = missing(j, '변경확인'); if (m.length) return { ok: false, missing: m };
    return changeTextCore(Object.fromEntries(confirmLines(oldJob)), j);
  }

  // 보낸 확인 문자 글(old)과 지금 건을 줄 단위로 비교 → 변경 확인 문자 (서버 모드: 옛 건 모양 대신 옛 글로 비교)
  function changeTextFromOld(oldBody, j) {
    const m = missing(j, '변경확인'); if (m.length) return { ok: false, missing: m };
    const before = {};
    String(oldBody || '').split('\n').forEach(l => { const x = /^- (.+?) : (.*)$/.exec(l); if (x) before[x[1]] = x[2]; });
    return changeTextCore(before, j);
  }
  function changeTextCore(before, j) {
    const changed = [], out = ['[출고 발주 변경 확인]'];
    confirmLines(j).forEach(([k, v]) => {
      if (before[k] !== undefined && before[k] !== v) { out.push(`- ${CHG_LABEL[k]} : 기존 ${before[k]} → 변경 ${v}`); changed.push(out.length - 1); }
      else if (before[k] === undefined) { out.push(`- ${k} : ${v}`); if (k !== '출고 공장') changed.push(out.length - 1); } // 공장 줄이 없던 옛 문자와 비교: 새 줄로만 보여 주고 변경으로 안 침
      else out.push(`- ${k} : ${v}`);
    });
    if (tplUses('출고기록') && j.company && !CFG.NO_RECORD_COMPANIES.includes(j.company)) out.push(`* 출고기록 : ${j.company}`);
    return { ok: true, text: out.join('\n'), changedLines: changed };
  }

  // ---------- 묶음 이름 ----------
  function blockName(type, seq, i) {
    if (seq > 1) return type === '월도착' ? `(월도착추가${i})` : `(추가${type}${i})`;
    return `(${type}${i})`;
  }
  function sortJobs(jobs) { return jobs.slice().sort((a, b) => jobTons(a) - jobTons(b)); } // 작은 차량 먼저

  // ---------- ② 배차 문자 ----------
  function dispatchText(batch, jobs) {
    if (!jobs.length) return { ok: false, missing: ['건이 없습니다'] };
    const bl = blocked(jobs, '배차'); if (bl.length) return { ok: false, blocked: bl };
    const F = CFG.FACTORY[batch.factory], seq = batch.seq || 1, n = jobs.length, T = batch.ship_type;
    const title = seq > 1 ? (T === '월도착' ? `추가 출고 ${n}건` : `추가 ${T} ${n}건`) : (T === '월도착' ? `출고 ${n}건` : `${T} ${n}건`);
    const out = [`* ${md(batch.load_date)} ${F.head} ${title}`];
    if (T === '월도착') out.push('<월요일 도착>'); else if (T === '야상') out.push('<내일 야상>');
    out.push(`- 상차지 : ${F.load}`);
    const loadTime = jobs[0].load_time || (T === '월도착' ? F.monLoadTime : T === '당착' ? '오전 중' : '');
    if (loadTime) out.push(`- 상차시간 : ${loadTime}`);
    out.push(CFG.LINE);
    const notes = [];
    sortJobs(jobs).forEach((j, idx) => {
      const name = blockName(T, seq, idx + 1);
      const pw = j.items.filter(isPowder), lq = j.items.filter(isLiquid);
      const prod = [];
      if (pw.length) prod.push([...new Set(pw.map(it => /바탕조정재|퍼티/.test(it.product) ? '바탕조정재' : '몰탈'))].join(' / '));
      lq.forEach(it => prod.push(/방청제/.test(it.product) && it.unit === '세트' ? `철근방청제 ${num(it.qty)}세트(사각)`
        : `${liquidKind(it.product)} ${num(it.qty)}${it.unit}(${CFG.LID_DISPATCH[it.lid_color]}뚜껑)`));
      const pal = [];
      let pwPal = 0, pwT = 0; pw.forEach(it => { pwPal += it.pallets || 0; pwT += tons(it); });
      if (pw.length) pal.push(`몰탈 ${num(pwPal)}개(${num(perPallet(pw[0]))}톤씩)`);
      const lqQty = lq.reduce((a, it) => a + it.qty, 0), lqPal = lq.reduce((a, it) => a + (it.pallets || 0), 0);
      const lqUnit = lq.every(it => it.unit === '말') ? '말' : 'EA';
      if (lq.length) pal.push(`액상 ${num(lqQty)}${lqUnit}(${num(lqQty * CFG.LIQUID_KG)}kg)`);
      out.push(name, `- 하차지 : ${j.dest_addr}`, `- 하차시간 : ${j.arrive_time ? j.arrive_time.replace(/\s*도착$/, '') + ' 도착' : '도착 시간 미정'}`,
        `- 제품 : ${prod.join(' / ')}`, `- 빠렛 : ${pal.join(' / ')}`);
      if (pw.length && lq.length) out.push(`* 총빠렛 : ${num(pwPal + lqPal)}개(${num(jobTons(j))}톤)`);
      const lids = [...new Set(lq.filter(it => it.lid_color).map(it => CFG.LID_DISPATCH[it.lid_color] + '뚜껑'))];
      if (lids.length) out.push(`- 참조 : ${lids.join(', ')} 확인`);
      out.push(CFG.LINE);
      const t = jobTons(j);
      if (t > 13 && t < 15) notes.push(F.p2 ? `# ${name.slice(1, -1)}건(${num(t)}톤) 25톤 차량 배차 가능합니다.` : `# ${name.slice(1, -1)}건도 25톤 차량 배차 하시면 됩니다.`);
    });
    out.push(...notes);
    const what = seq > 1 ? `추가 ${T === '월도착' ? '월요일 도착 야상' : T} ${n}건` : (T === '월도착' ? `월요일 도착 야상 ${n}건` : T === '야상' ? `내일 야상 ${n}건` : `당착 ${n}건`);
    out.push(`# ${F.name} ${what} 배차 부탁드립니다.`);
    return { ok: true, text: out.join('\n') };
  }

  // ---------- ③ 공장 출고 문자 ----------
  function factoryText(batch, jobs) {
    if (!jobs.length) return { ok: false, missing: ['건이 없습니다'] };
    const bl = blocked(jobs, '공장출고'); if (bl.length) return { ok: false, blocked: bl };
    const F = CFG.FACTORY[batch.factory], seq = batch.seq || 1, T = batch.ship_type, n = jobs.length;
    const list = sortJobs(jobs);
    if (F.p2) {
      if (!CFG.COMPANY_NAME || !CFG.COMPANY_PHONE) return { ok: false, missing: ['설정: 회사 이름·연락처'] };
      const out = [`* ${md(batch.load_date)} ${seq > 1 ? '추가 ' : ''}${T === '월도착' ? '출고' : T + ' 출고'} ${n}건`, `업체명 : ${CFG.COMPANY_NAME}`, `연락처 : ${CFG.COMPANY_PHONE}`, CFG.LINE];
      const ref = [], extra = [];
      list.forEach((j, i) => {
        out.push(blockName(T, seq, i + 1));
        j.items.forEach(it => {
          const use = it.use_type && it.use_type !== '없음' ? ` (${it.use_type}용)` : '';
          out.push(`제품명 : ${it.product}${use}`, it.unit === '톤' ? `수량 : ${num(it.qty)}톤 (${num(it.pallets)}PLT)` : `수량 : ${num(it.qty)}${it.unit}${it.lid_color ? '(' + it.lid_color + ')' : ''}`);
          ref.push(it.unit === '톤' ? `${it.product} ${num(it.qty)}톤(${num(it.pallets)}PLT)` : `${it.product} ${num(it.qty)}${it.unit}`);
        });
        out.push(`도착지 : ${j.dest_addr}`, `도착시간 : ${dayDow(j.arrive_date)} ${j.arrive_time || ''}`.trimEnd(), `출고번호 : ${j.ship_no || '미기재'}`);
        if (j.invoice_note) {
          const pw = j.items.find(it => it.unit === '톤');
          out.push(`특이사항 : 송장표기 ${j.invoice_note}`);
          if (pw) { out.push(`실제출고 : ${pw.product} ${num(pw.pallets)}PLT (${num(pw.qty)}톤)`); extra.push(`${pw.product} 제품은 송장 내용 상관 없이 실제 출고 ${num(pw.qty)}톤입니다.`); }
        }
        out.push(CFG.LINE);
      });
      out.push('# 참조사항', `1) ${ref.join(', ')} 출고 확인 부탁드립니다.`);
      let k = 2; extra.forEach(e => out.push(`${k++}) ${e}`));
      out.push(`${k++}) 송장 아래 첨부합니다.`, `${k++}) 차량 배차 중이며, 배차시 입차 문자 발송 예정입니다.`);
      return { ok: true, text: out.join('\n') };
    }
    const head = seq > 1 ? `추가 출고 ${n}건` : (T === '월도착' ? `월요일 도착 ${n}건` : `${T} ${n}건`);
    const out = [`* ${md(batch.load_date)} ${head}`];
    list.forEach((j, i) => {
      out.push(blockName(T, seq, i + 1));
      const sharp = [];
      j.items.forEach(it => {
        if (it.unit === '세트' && /방청제/.test(it.product)) { out.push(`- 철근방청제 ${num(it.qty)}세트(주제,경화제)`); sharp.push(`# 철근방청제 ${num(it.qty)}세트 출고입니다.`); return; }
        if (isLiquid(it)) { out.push(`- ${it.product} ${num(it.qty)}${it.unit}(${it.lid_color})`); sharp.push(`# ${it.product} ${num(it.qty)}${it.unit} 출고입니다.`); return; }
        const use = it.use_type && it.use_type !== '없음' && !CFG.NO_RECORD_COMPANIES.includes(j.company) ? ` (${it.use_type})` : '';
        let line = `- ${it.product}${use} ${num(it.qty)}${it.unit}${it.unit === '톤' ? ` <${num(it.pallets)}P>` : ''}`;
        if (j.invoice_note && it.unit === '톤') line += ` - 송장표기 ${j.invoice_note}`;
        out.push(line); sharp.push(`# ${it.product} ${num(it.qty)}${it.unit} 출고입니다.`);
      });
      out.push(`=> ${j.dest_addr} / ${j.arrive_time ? j.arrive_time.replace(/\s*도착$/, '') + ' 도착' : '당착'}`);
      out.push(...sharp);
      if (j.items.some(it => it.label)) out.push(j.items.some(it => it.label === '무지') ? '# 라벨지 부착 없습니다.' : '# 라벨지 부착 부탁드립니다.');   // 말통 없는 건은 라벨 줄 없음
      if (j.invoice_note) out.push(`# 송장 표기는 ${j.invoice_note}입니다.`, '# 상차시 한번 더 확인 부탁드립니다.');
      if (i < list.length - 1) out.push(CFG.LINE);
    });
    out.push('@ 송장 팩스로 보냈습니다', '@ 차량 수배 요청하였습니다');
    return { ok: true, text: out.join('\n') };
  }

  // ---------- ④ 입차 문자(양식 미확인 → 초안) ----------
  function enterText(batch, jobs) {
    const bl = blocked(jobs, '입차'); if (bl.length) return { ok: false, blocked: bl };
    const F = CFG.FACTORY[batch.factory], T = batch.ship_type, seq = batch.seq || 1;
    const out = [`* ${md(batch.load_date)} ${F.name} 입차 안내 ${jobs.length}건`];
    sortJobs(jobs).forEach((j, i) => {
      const x = j.dispatch;
      out.push(blockName(T, seq, i + 1), `- 하차지 : ${j.dest_addr}`, `- 차량 : ${x.car_no || '미정'}${x.car_size ? ' (' + x.car_size + ')' : ''}`,
        `- 기사 : ${[x.driver, x.driver_phone].filter(Boolean).join(' ') || '미정'}`, `- 입차 : ${x.enter_time || '미정'}`, CFG.LINE);
    });
    return { ok: true, draft: true, text: out.join('\n') };
  }

  // ---------- 물류회사 회신 맞추기 ----------
  // ext = AI가 뽑은 값 {load_date, block, city_gu, car_no, ...}. 자동은 날짜+블록 이름+시·구 셋 다 맞을 때만.
  function matchReply(ext, rows) {
    const sameDay = rows.filter(r => r.load_date === ext.load_date);
    const byBlock = ext.block ? sameDay.filter(r => r.block === ext.block) : [];
    const byPlace = ext.city_gu ? sameDay.filter(r => (r.dest_addr || '').includes(ext.city_gu)) : [];
    if (byBlock.length === 1 && byPlace.length === 1 && byBlock[0] === byPlace[0]) return { state: '자동 맞춤', job: byBlock[0], candidates: byBlock };
    const cand = [...new Set([...byBlock, ...byPlace])];
    return { state: '사용자 확인 필요', job: null, candidates: cand.length ? cand : sameDay };
  }

  // ---------- 보낸 글 자동 확인(닮음 정도) ----------
  function bigrams(s) { const t = String(s).replace(/\s+/g, ''); const m = new Map(); for (let i = 0; i < t.length - 1; i++) { const g = t.slice(i, i + 2); m.set(g, (m.get(g) || 0) + 1); } return m; }
  function similarity(a, b) {
    const A = bigrams(a), B = bigrams(b); let inter = 0, na = 0, nb = 0;
    A.forEach(v => na += v); B.forEach(v => nb += v); A.forEach((v, k) => inter += Math.min(v, B.get(k) || 0));
    return na + nb ? (2 * inter) / (na + nb) : 0;
  }
  function isSentCopy(copied, outgoing) { return similarity(copied, outgoing) >= 0.9; }

  const api = { CFG, setConfig, CONFIRM_DEFAULT, confirmAddr, tplUses, factoryLabel, checkTemplate, slipCheck, SLIP_D, UNCONFIRMED, md, missing, blocked, suggestPallets, hasDong, confirmText, changeText, changeTextFromOld, dispatchText, factoryText, enterText, matchReply, similarity, isSentCopy, jobTons, blockName };
  if (typeof module === 'object' && module.exports) module.exports = api; else root.Ship = api;
})(typeof window !== 'undefined' ? window : globalThis);
