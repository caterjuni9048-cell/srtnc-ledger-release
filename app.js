/* 장부 앱 — 출고 처리 화면 (v0.4.0). 서버 모드(업무비서 Supabase) / 시험 모드(가짜 데이터, ?demo 또는 설정 비었을 때). */
{
const CFG = window.LEDGER_CONFIG || {};
const DEMO = /[?&]demo\b/.test(location.search) || !CFG.supabaseUrl || !CFG.anonKey || !window.supabase;
const $ = id => document.getElementById(id);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const KCOL = { '확인': 'c', '변경확인': 'c', '배차': 'd', '공장출고': 'f', '입차': 'e' };
const STAGES = ['신규', '발주확인', '배차요청', '공장전달', '배차확정', '입차안내'];
const tm = iso => { const d = new Date(iso); return `${d.getMonth() + 1}/${d.getDate()} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`; };
let D = { jobs: [], batches: {}, texts: [], stage: {}, reply: null, slips: [], devices: [] };
const SLIP_TONE = { '만들어짐': 'ok', '실패': 'rd', '준 결정 필요': 'am', '빈 칸 있음': 'am', '취소': '', '요청됨': '', '처리중': '', '저장중': '' };
const itemKey = (j, it, i) => it.id || `${j.id}:${i}`;
let msg = '';

// ================= 시험 모드 =================
const KEY = 'ledger_ship_demo_v2';
const SEED = () => ({
  jobs: [
    { id: 'j1', company: '회사A', factory: '당진', ship_type: '월도착', load_date: '2026-12-19', arrive_date: '2026-12-21', arrive_time: '오전 7시',
      dest_addr: '경기 가상시 가상로 10 (가상동)', site_name: '현장A', receiver: '홍길동 소장', phone: '010-0000-0000',
      items: [{ product: '제품A', use_type: '벽체', unit: '톤', qty: 9, pallets: 6, label: '있음' }, { product: '코팅재 #300', unit: '말', qty: 4, pallets: 1, lid_color: '회색', label: '있음' }] },
    { id: 'j2', company: '회사B', factory: '당진', ship_type: '월도착', load_date: '2026-12-19', arrive_date: '2026-12-21', arrive_time: '오전 8시',
      dest_addr: '서울 샘플구 샘플로 5', items: [{ product: '제품B', use_type: '벽체', unit: '톤', qty: 13.5, pallets: 9, label: '있음' }] },
    { id: 'j3', company: '회사C', factory: '당진', ship_type: null, load_date: '2026-12-19', arrive_date: '2026-12-21', arrive_time: '오전 9시',
      dest_addr: '서울 다른구 다른로 1 (다른동)', items: [{ product: '제품C', use_type: '바닥', unit: '톤', qty: 6, pallets: 4, label: '무지' }] },
  ],
  texts: [], dispatch: {}, changed: {},
  reply: { body: '월요일 가상시 건 00가0000 홍기사 010-0000-0000 입차 오후 3시', ext: { load_date: '2026-12-19', city_gu: '가상시', car_no: '00가0000', car_size: '25톤', driver: '홍기사', driver_phone: '010-0000-0000', enter_time: '12/19(토) 오후 3시' }, done: false },
});
const DEMO_CFG = { factories: { 당진: { name: '공장P1', head: '공장P1', load: '공장P1' }, 공주: { name: '공장P2', head: '공장P2(지역)', load: '공장P2(지역)' } }, no_record_companies: ['회사X'], company_name: '회사H', company_phone: '010-0000-0000', logistics: '물류회사' };
let S;
const demoSave = () => { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) {} };
const demoKey = j => j.ship_type && j.load_date && j.factory ? `${j.load_date}|${j.factory}|${j.ship_type}|1` : null;
function demoLoad() {
  D.jobs = S.jobs.map(j => ({ ...j, batch_id: demoKey(j), dispatch: S.dispatch[j.id], changed_after_send: !!S.changed[j.id] }));
  D.batches = {}; D.jobs.forEach(j => { if (j.batch_id) { const [load_date, factory, ship_type] = j.batch_id.split('|'); D.batches[j.batch_id] = { id: j.batch_id, load_date, factory, ship_type, seq: 1 }; } });
  D.texts = S.texts; D.reply = S.reply.done ? null : S.reply;
  D.stage = {}; D.jobs.forEach(j => D.stage[j.id] = demoStage(j));
}
function demoStage(j) {
  const sent = k => sentOf(k, tgt(k, j));
  if (j.batch_id && sent('입차')) return '입차안내';
  if (j.dispatch?.match_state === '사용자 확정') return '배차확정';
  if (j.batch_id && sent('공장출고')) return '공장전달';
  if (j.batch_id && sent('배차')) return '배차요청';
  if (sent('확인')) return '발주확인';
  return '신규';
}
const DemoAPI = {
  async load() { Ship.setConfig(S.settings || DEMO_CFG); demoLoad(); D.slips = S.slips || []; D.devices = S.devices || []; },
  async saveSettings(x) { S.settings = x; demoSave(); await DemoAPI.recheck(); },
  async copy(kind, target, body) {
    let t = S.texts.find(x => x.target === target && x.kind === kind && x.status === '유효' && !x.sent_at && x.body === body);
    if (!t) {
      S.texts.filter(x => x.target === target && KCOL[x.kind] === KCOL[kind] && x.status === '유효' && !x.sent_at).forEach(x => { x.status = '무효'; x.void_reason = '새 글로 바뀜'; });
      const n = S.texts.filter(x => x.target === target && KCOL[x.kind] === KCOL[kind] && x.sent_at).length + 1;
      t = { id: 't' + Date.now(), kind, target, body, status: '유효', issue_no: n, copy_count: 0 }; S.texts.push(t);
    }
    t.copy_count++; t.copied_at = new Date().toISOString(); demoSave(); return t;
  },
  async sent(kind, target, body, job) {
    const t = await DemoAPI.copy(kind, target, body); t.copy_count--; t.sent_at = new Date().toISOString(); t.sent_by = '손';
    if (KCOL[kind] === 'c') delete S.changed[job.id];
    demoSave();
  },
  async undo(id) { const t = S.texts.find(x => x.id === id); if (t) { t.status = '무효'; t.void_reason = '되돌리기'; } demoSave(); },
  async saveJob(job, patch, items) {
    const j = S.jobs.find(x => x.id === job.id);
    const hadSent = S.texts.some(t => t.status === '유효' && t.sent_at && (t.target === 'job:' + j.id || t.target === 'batch:' + demoKey(j)));
    Object.assign(j, patch); if (items) j.items = items;
    if (hadSent) { S.texts.forEach(t => { if (t.status === '유효' && t.sent_at && (t.target === 'job:' + j.id || t.target === 'batch:' + demoKey(job))) { t.status = '무효'; t.void_reason = '보낸 뒤 내용 바뀜'; } }); S.changed[j.id] = true; }
    demoSave();
  },
  async dispatch(jobId, ext) { S.dispatch[jobId] = { ...ext, match_state: '사용자 확정' }; S.reply.done = true; demoSave(); },
  async replyLater() { S.reply.done = true; demoSave(); },
  async slipRequest(job, force, itemId) {
    S.slips = S.slips || [];
    const cfg = (S.settings || {}).slip || {};
    (job.items || []).forEach((it, i) => {
      const key = itemKey(job, it, i); if (itemId && key !== itemId) return;
      let x = S.slips.find(y => y.job_id === job.id && y.item_key === key);
      if (x && ['요청됨', '처리중', '저장중'].includes(x.status)) return;
      if (x && x.status === '만들어짐' && !force) return;
      const c = Ship.slipCheck(job, it, cfg);
      if (!x) { x = { id: 's' + Date.now() + i, job_id: job.id, item_key: key, rev: 1 }; S.slips.push(x); } else if (x.status === '만들어짐') x.rev++;
      Object.assign(x, { status: c.status, reasons: c.reasons, stale: false, product: it.product, requested_at: new Date().toISOString(), updated_at: new Date().toISOString() });
    });
    demoSave();
  },
  async slipCancel(id) { const x = (S.slips || []).find(y => y.id === id); if (x && !['만들어짐', '취소'].includes(x.status)) x.status = '취소'; demoSave(); },
  async recheck() {
    const cfg = (S.settings || {}).slip || {};
    (S.slips || []).filter(x => ['준 결정 필요', '빈 칸 있음'].includes(x.status)).forEach(x => {
      const j = S.jobs.find(y => y.id === x.job_id); const i = (j.items || []).findIndex((it, k) => itemKey(j, it, k) === x.item_key);
      if (i < 0) return; const c = Ship.slipCheck(j, j.items[i], cfg); x.status = c.status; x.reasons = c.reasons;
    });
    demoSave();
  },
  async deviceRegister() { S.devices = S.devices || []; S.devices.push({ id: 'd' + Date.now(), name: '노트북', created_at: new Date().toISOString() }); demoSave(); return 'demo-' + Math.random().toString(16).slice(2); },
  async deviceRevoke(id) { const d = (S.devices || []).find(x => x.id === id); if (d) d.revoked_at = new Date().toISOString(); demoSave(); },
};

// ================= 서버 모드 =================
let sb = null, uid = null, SETTINGS = {};
const CloudAPI = {
  async load() {
    const since = new Date(Date.now() - 14 * 864e5).toISOString().slice(0, 10);
    const [jobs, batches, texts, stage, st, slips, devs] = await Promise.all([
      sb.from('ship_jobs').select('*, ship_items(*), ship_dispatch(*)').is('hidden_at', null).gte('arrive_date', since).order('load_date'),
      sb.from('ship_batches').select('*').gte('load_date', since),
      sb.from('ship_texts').select('*').gte('created_at', since),
      sb.from('ship_job_stage').select('id, stage'),
      sb.from('ship_settings').select('data'),
      sb.from('ship_slips').select('id, job_id, item_id, item_key, status, reasons, rev, stale, mode, out_name, out_folder, cancel_requested, attempts, requested_at, updated_at, snapshot').gte('requested_at', since),
      sb.from('ship_devices').select('id, name, created_at, last_seen, revoked_at').order('created_at'),
    ]);
    for (const r of [jobs, batches, texts, stage, st, slips, devs]) if (r.error) throw r.error;
    D.slips = slips.data.map(x => ({ ...x, product: x.snapshot?.item?.product })); D.devices = devs.data;
    SETTINGS = (st.data && st.data[0] && st.data[0].data) || {}; Ship.setConfig(SETTINGS);
    D.jobs = jobs.data.map(j => ({ ...j, items: (j.ship_items || []).sort((a, b) => a.line_no - b.line_no), dispatch: Array.isArray(j.ship_dispatch) ? j.ship_dispatch[0] : j.ship_dispatch }));
    D.batches = Object.fromEntries(batches.data.map(b => [b.id, b]));
    D.texts = texts.data.map(t => ({ ...t, target: t.job_id ? 'job:' + t.job_id : 'batch:' + t.batch_id }));
    D.stage = Object.fromEntries(stage.data.map(s => [s.id, s.stage]));
    D.reply = null;
  },
  async rpc(fn, args) { const { data, error } = await sb.rpc(fn, args); if (error) throw error; return data; },
  async copy(kind, target, body) {
    const [k, id] = target.split(':');
    const tid = await CloudAPI.rpc('ship_text_save', { p_kind: kind, p_job: k === 'job' ? id : null, p_batch: k === 'batch' ? id : null, p_body: body });
    const c = await CloudAPI.rpc('ship_text_copied', { p_id: tid });
    return { id: tid, copy_count: c };
  },
  async sent(kind, target, body) { const t = await CloudAPI.copy(kind, target, body); await CloudAPI.rpc('ship_text_sent', { p_id: t.id, p_by: '손', p_msg: null }); },
  async undo(id) { await CloudAPI.rpc('ship_text_void', { p_id: id, p_reason: '되돌리기' }); },
  async saveJob(job, patch, items) {
    const edited = [...new Set([...(job.user_edited || []), ...Object.keys(patch)])];
    const { error } = await sb.from('ship_jobs').update({ ...patch, user_edited: edited }).eq('id', job.id);
    if (error) throw error;
    if (items) {
      const keep = items.filter(i => i.id).map(i => i.id);
      const gone = (job.items || []).filter(i => !keep.includes(i.id)).map(i => i.id);
      if (gone.length) { const r = await sb.from('ship_items').delete().in('id', gone); if (r.error) throw r.error; }
      for (const [n, it] of items.entries()) {
        const row = { job_id: job.id, line_no: n + 1, product: it.product, use_type: it.use_type || null, unit: it.unit, qty: it.qty, pallets: it.pallets, lid_color: it.lid_color || null, label: it.label || null, user_edited: ['product', 'qty', 'unit', 'pallets', 'lid_color', 'label'] };
        const r = it.id ? await sb.from('ship_items').update(row).eq('id', it.id) : await sb.from('ship_items').insert(row);
        if (r.error) throw r.error;
      }
    }
    await CloudAPI.rpc('ship_assign_batch', { p_job: job.id });
  },
  async dispatch(jobId, ext) { await CloudAPI.rpc('ship_dispatch_set', { p_job: jobId, p: ext, p_state: '사용자 확정', p_msg: null }); },
  async importTasks() { return CloudAPI.rpc('ship_import_tasks', {}); },
  async saveSettings(x) { const { error } = await sb.from('ship_settings').upsert({ owner_id: uid, data: x }); if (error) throw error; await CloudAPI.rpc('ship_slip_recheck', {}); },
  async slipRequest(job, force, itemId) { await CloudAPI.rpc('ship_slip_request', { p_job: job.id, p_force: !!force, p_item: itemId || null }); },
  async slipCancel(id) { await CloudAPI.rpc('ship_slip_cancel', { p_id: id }); },
  async recheck() { await CloudAPI.rpc('ship_slip_recheck', {}); },
  async deviceRegister(name) { return CloudAPI.rpc('ship_device_register', { p_name: name }); },
  async deviceRevoke(id) { await CloudAPI.rpc('ship_device_revoke', { p_id: id }); },
};
const API = DEMO ? DemoAPI : CloudAPI;

// ================= 공통 =================
const batchOf = j => j.batch_id ? D.batches[j.batch_id] : null;
const tgt = (kind, j) => KCOL[kind] === 'c' ? 'job:' + j.id : (j.batch_id ? 'batch:' + j.batch_id : null);
const live = (kind, target) => D.texts.filter(t => t.target === target && KCOL[t.kind] === KCOL[kind] && t.status === '유효');
const sentOf = (kind, target) => live(kind, target).find(t => t.sent_at);
function btnState(kind, j) {
  const t = live(kind, tgt(kind, j)).pop();
  if (!t) return '아직';
  return t.sent_at ? `보냄 ${tm(t.sent_at)}${t.issue_no > 1 ? ' · ' + t.issue_no + '번째' : ''}` : `복사 ${t.copy_count}번 · 아직 안 보냄`;
}
function lastSentConfirmBody(j) { // 무효가 된 옛 확인 문자(보낸 것) — 변경 확인용
  return D.texts.filter(t => t.target === 'job:' + j.id && KCOL[t.kind] === 'c' && t.sent_at).sort((a, b) => String(a.sent_at).localeCompare(String(b.sent_at))).pop()?.body;
}
function build(kind, j) {
  if (KCOL[kind] === 'c') {
    const old = j.changed_after_send && !sentOf('확인', tgt('확인', j)) ? lastSentConfirmBody(j) : null;
    return old ? { ...Ship.changeTextFromOld(old, j), change: true } : Ship.confirmText(j);
  }
  const B = batchOf(j); if (!B) return { ok: false, missing: ['종류(당착·야상·월도착)'] };
  const grp = D.jobs.filter(x => x.batch_id === j.batch_id);
  if (kind === '배차') return Ship.dispatchText(B, grp);
  if (kind === '공장출고') return Ship.factoryText(B, grp);
  return Ship.enterText(B, grp);
}
function render() {
  const groups = {};
  D.jobs.forEach(j => { const k = j.batch_id || 'none'; (groups[k] = groups[k] || []).push(j); });
  const pend = D.texts.filter(t => t.status === '유효' && t.copied_at && !t.sent_at);
  const old = pend.filter(t => Date.now() - Date.parse(t.copied_at) > 30 * 60e3);
  let h = DEMO ? `<div class="demo">시험 모드: 가짜 데이터예요. <button class="bt" style="min-height:36px;width:auto;font-size:13px;margin-left:6px" data-a="reset">처음으로</button></div>`
    : `<div class="demo">업무비서 서버와 연결됨 · 최근 14일 출고 ${D.jobs.length}건 <button class="bt" style="min-height:36px;width:auto;font-size:13px;margin-left:6px" data-a="import">업무비서에서 가져오기</button></div>`;
  if (msg) h += `<div class="warn" role="status">${esc(msg)}</div>`;
  if (pend.length) h += `<div class="warn" role="status">복사했지만 보냄 확인 안 된 문자 ${pend.length}건${old.length ? ` (30분 넘음 ${old.length}건)` : ''}. 보냈으면 [보냈어요]를 눌러 주세요.</div>`;
  if (D.reply) h += replyCard();
  if (!D.jobs.length) h += `<div class="cd">처리할 출고 건이 없어요. 업무비서에서 승인한 출고 업무가 있으면 [업무비서에서 가져오기]를 눌러 주세요.</div>`;
  Object.keys(groups).sort((a, b) => a === 'none' ? -1 : b === 'none' ? 1 : (D.batches[a]?.load_date || '').localeCompare(D.batches[b]?.load_date || '')).forEach(k => {
    const g = groups[k];
    if (k === 'none') h += `<div class="warn">종류(당착·야상·월도착)·공장·상차일을 고를 건 ${g.length}개 — 묶음에 아직 안 들어갔어요</div>`;
    else { const B = D.batches[k]; h += `<div class="grp">${Ship.md(B.load_date)} 상차 · ${esc(Ship.CFG.FACTORY[B.factory].name)} · ${B.ship_type}${B.seq > 1 ? ' 추가' : ''} ${g.length}건</div>`; }
    g.forEach(j => h += card(j));
  });
  $('app').innerHTML = h;
}
function card(j) {
  const s = D.stage[j.id] || '신규', si = STAGES.indexOf(s);
  const it = (j.items || []).map(x => `<div>${esc(x.product)} ${x.qty}${x.unit}${x.lid_color ? ` <span class="chip">${esc(x.lid_color)}뚜껑</span>` : ''}${x.label === '무지' ? ' (무지)' : ''}<span style="float:right;color:#A1A1AA">${x.pallets ?? '?'}빠렛</span></div>`).join('') || '<div>품목 없음</div>';
  const miss = Ship.missing(j, j.batch_id ? '공장출고' : '확인');
  const B = (kind, label) => { const r = build(kind, j); const dis = !r.ok; return `<div><button class="bt ${kind === '배차' ? 'bp' : ''}" data-a="open" data-k="${kind}" data-j="${esc(j.id)}" ${dis ? 'disabled' : ''}>${label}</button><div class="bs">${dis ? (kind === '입차' ? '배차 확정 후' : '빈 칸 있음') : btnState(kind, j)}</div></div>`; };
  return `<section class="cd ${j.changed_after_send ? 'chg' : ''}">
  <div class="top"><b>${esc(j.company || '회사 미정')} · ${esc(j.site_name || (j.dest_addr || '하차지 미정').split(' ').slice(0, 2).join(' '))}</b><span class="chip ${si ? 'ok' : ''}" style="margin-left:auto">${s}</span>${j.changed_after_send ? '<span class="chip am">변경됨 · 다시 보내야 함</span>' : ''}</div>
  <div class="row"><span>도착</span><span>${j.arrive_date ? Ship.md(j.arrive_date) : '날짜 미정'} ${esc(j.arrive_time || (j.ship_type === '당착' ? '당착' : ''))}</span></div>
  <div class="row"><span>하차지</span><span>${esc(j.dest_addr || '미정')}</span></div>
  ${j.receiver ? `<div class="row"><span>인수자</span><span>${esc(j.receiver)} ${esc(j.phone || '')}</span></div>` : ''}
  ${j.note ? `<div class="row"><span>참조</span><span>${esc(j.note)}</span></div>` : ''}
  <div class="items">${it}</div>
  ${miss.length ? `<div class="warn">빈 칸: ${miss.map(esc).join(', ')}</div>` : ''}
  <button class="bt" data-a="edit" data-j="${esc(j.id)}" style="min-height:48px">${miss.length ? '빈 칸 채우기' : '고치기'}</button>
  <div class="steps" aria-label="진행 단계 ${s}">${STAGES.map((x, i) => `<span class="st ${i < si ? 'd' : i === si ? 'n' : ''}">${x}</span>`).join('')}</div>
  <div class="btns">${B('확인', '① 발주 확인')}${B('배차', '② 배차 문자')}${B('공장출고', '③ 공장 문자')}${B('입차', '④ 입차 문자')}</div>
  <div><button class="bt" data-a="slips" data-j="${esc(j.id)}">⑤ 출고증</button><div class="bs">${esc(slipSummary(j))}</div></div>
  </section>`;
}
function slipsOf(j) { return D.slips.filter(x => x.job_id === j.id); }
function slipSummary(j) {
  const xs = slipsOf(j), n = (j.items || []).length;
  if (!xs.length) return (Ship.CFG.SLIP || {}).enabled ? `제품 ${n}개 · 아직 요청 안 함` : '출고증 꺼짐 · 설정에서 켜기';
  const c = st => xs.filter(x => x.status === st).length;
  const parts = [`제품 ${n}개`];
  if (c('만들어짐')) parts.push(`만들어짐 ${c('만들어짐')}`);
  if (c('요청됨') + c('처리중') + c('저장중')) parts.push(`기다림 ${c('요청됨') + c('처리중') + c('저장중')}`);
  if (c('준 결정 필요')) parts.push('준 결정 필요');
  if (c('빈 칸 있음')) parts.push('빈 칸 있음');
  if (c('실패')) parts.push(`실패 ${c('실패')}`);
  if (xs.some(x => x.stale)) parts.push('내용 바뀜');
  return parts.join(' · ');
}
function slipLine(x) {
  if (x.status === '만들어짐') return x.out_name || '';
  if (x.status === '취소' && x.out_name) return '취소했지만 파일은 이미 만들어졌어요: ' + x.out_name;
  if (x.status === '저장중' && x.cancel_requested) return '취소 요청됨 · 노트북이 저장을 끝내면 취소로 바뀌어요';
  if (['요청됨', '처리중', '저장중'].includes(x.status)) return '노트북이 켜져 있을 때 만들어져요';
  return (x.reasons || []).join(', ');
}
function openSlips(j) {
  cur = { slips: j };
  const cfg = Ship.CFG.SLIP || {}, mode = cfg.mode === '실제' ? '실제(회사·제품 폴더에 저장)' : '시험(시험 폴더에만 저장)';
  const rows = (j.items || []).map((it, i) => {
    const key = itemKey(j, it, i), x = slipsOf(j).find(y => y.item_key === key || y.item_id === key);
    const st = x ? x.status : '요청 전', old = x && x.status === '저장중' && Date.now() - Date.parse(x.updated_at) > 3600e3;
    const btn = !x || ['취소', '실패', '준 결정 필요', '빈 칸 있음'].includes(x.status) ? `<button class="bt bp" data-a="sreq" data-i="${esc(key)}">만들기 요청</button>`
      : x.status === '만들어짐' ? `<button class="bt ${x.stale ? 'bp' : ''}" data-a="sre" data-i="${esc(key)}">다시 만들기</button>` : '';
    const cancel = x && ['요청됨', '처리중', '저장중', '준 결정 필요', '빈 칸 있음'].includes(x.status) && !x.cancel_requested ? `<button class="bt br" data-a="scancel" data-s="${esc(x.id)}">취소</button>` : '';
    return `<div class="cd" style="margin:8px 0"><div class="top"><b>${esc(it.product)} ${esc(it.qty)}${esc(it.unit)}</b>
      <span class="chip ${SLIP_TONE[st] || ''}" style="margin-left:auto">${esc(st)}</span>${x && x.mode === '시험' && x.out_name ? '<span class="chip">시험</span>' : ''}${x && x.stale ? '<span class="chip am">내용 바뀜 · 다시 만들기</span>' : ''}</div>
      ${x ? `<div class="lb">${esc(slipLine(x))}</div>` : ''}${old ? '<div class="warn">1시간 넘게 저장중이에요. 노트북을 켜서 프로그램을 한 번 돌리면 정리돼요.</div>' : ''}
      <div class="btns">${btn}${cancel}</div></div>`;
  }).join('') || '<div class="lb">품목이 없어요.</div>';
  $('sh').innerHTML = `<h2 id="shT" style="margin:0;font-size:19px">⑤ 출고증 · ${esc(j.company || '')} ${esc(j.site_name || '')}</h2>
  <div class="lb">제품마다 출고증 한 파일. 기존 양식을 복사해 칸만 채우고, 기존 파일은 덮어쓰지 않아요. 노트북이 켜져 있을 때 만들어져요.</div>
  <div class="row"><span>지금 모드</span><span>${esc(mode)}</span></div>
  ${rows}
  <div class="btns"><button class="bt" disabled title="나중에">자동 만들기 · 나중에</button><button class="bt" data-a="close">닫기</button></div>
  <div class="lb" id="shMsg"></div>`;
  $('sheet').classList.add('on');
}
function replyCard() {
  const rows = D.jobs.filter(j => j.batch_id);
  const m = Ship.matchReply(D.reply.ext, rows);
  const c = m.candidates.map((j, i) => `<label class="r"><input type="radio" name="rp" value="${esc(j.id)}" ${i === 0 ? 'checked' : ''}> ${esc(j.company)} · ${esc(j.dest_addr)}</label>`).join('');
  return `<section class="cd" style="border-color:#F59E0B"><div class="top"><b>${esc(Ship.CFG.LOGISTICS)} 회신 · ${m.state}</b></div>
  <div class="lb">받은 문자(예시)</div><pre class="msg">${esc(D.reply.body)}</pre>
  <div class="row"><span>차량</span><span>${esc(D.reply.ext.car_no)} · ${esc(D.reply.ext.car_size)}</span></div>
  <div class="row"><span>기사</span><span>${esc(D.reply.ext.driver)} ${esc(D.reply.ext.driver_phone)}</span></div>
  <div class="row"><span>입차</span><span>${esc(D.reply.ext.enter_time)}</span></div>
  <fieldset style="border:1px solid #3A3A3C;border-radius:12px;margin:0"><legend class="lb">어느 건에 넣을까요?</legend>${c}</fieldset>
  <div class="btns"><button class="bt" data-a="rlater">나중에</button><button class="bt bp" data-a="rput">이 건에 넣기 (확정)</button></div>
  <div class="lb">블록 이름·날짜·시·구가 모두 맞을 때만 자동으로 넣어요. ④ 입차 문자는 확정한 건만 켜져요.</div></section>`;
}
let cur = null;
function openSheet(kind, j) {
  const r = build(kind, j); if (!r.ok) return;
  const target = tgt(kind, j), sent = sentOf(kind, target);
  const body = r.changedLines ? r.text.split('\n').map((l, i) => r.changedLines.includes(i) ? `<span class="c">${esc(l)}</span>` : esc(l)).join('\n') : esc(r.text);
  cur = { kind: r.change ? '변경확인' : kind, target, text: r.text, j, sentId: sent?.id };
  $('sh').innerHTML = `<h2 id="shT" style="margin:0;font-size:19px">${{ '확인': r.change ? '① 발주 변경 확인' : '① 발주 확인', '배차': '② 배차 문자', '공장출고': '③ 공장 출고 문자', '입차': '④ 입차 문자' }[kind]} 미리보기</h2>
  ${r.draft ? '<div class="warn">입차 문자 양식은 아직 미확인이에요. 초안으로만 보세요.</div>' : ''}
  ${sent ? `<div class="warn" role="alert">${tm(sent.sent_at)}에 보냈어요. 같은 글을 다시 보내면 중복이에요.</div>` : ''}
  <pre class="msg">${body}</pre>
  <div class="btns"><button class="bt bp" data-a="copy">복사</button><button class="bt bg" data-a="sent" ${sent ? 'disabled' : ''}>보냈어요</button></div>
  <div class="btns"><button class="bt br" data-a="undo" ${sent ? '' : 'disabled'}>보낸 것 되돌리기</button><button class="bt" data-a="close">닫기</button></div>
  <div class="lb" id="shMsg">복사만 하면 단계는 그대로예요. 직접 보낸 뒤 [보냈어요]를 눌러 주세요.</div>`;
  $('sheet').classList.add('on'); $('sh').querySelector('[data-a=copy]').focus();
}
const OPT = (list, v) => list.map(x => `<option value="${esc(x)}" ${x === (v ?? '') ? 'selected' : ''}>${x || '고르기'}</option>`).join('');
function itemRow(x, i) {
  return `<div class="it" data-i="${i}"><input aria-label="제품" data-f="product" value="${esc(x.product || '')}" placeholder="제품"><input aria-label="수량" data-f="qty" inputmode="decimal" value="${esc(x.qty ?? '')}" placeholder="수량">
  <select aria-label="단위" data-f="unit">${OPT(['톤', '포', '말', '세트'], x.unit || '톤')}</select><input aria-label="빠렛" data-f="pallets" inputmode="decimal" value="${esc(x.pallets ?? '')}" placeholder="빠렛">
  <select aria-label="용도" data-f="use_type">${OPT(['', '벽체', '바닥', '없음'], x.use_type)}</select><select aria-label="뚜껑색" data-f="lid_color">${OPT(['', '백색', '황색', '청색', '녹색', '회색', '적색'], x.lid_color)}</select>
  <select aria-label="라벨" data-f="label">${OPT(['', '있음', '무지'], x.label)}</select><button class="bt br" style="min-height:44px" data-a="idel" data-i="${i}" aria-label="품목 지우기">빼기</button>
  <input type="hidden" data-f="id" value="${esc(x.id || '')}"></div>`;
}
function openEdit(j) {
  cur = { edit: j };
  const F = (k, label, v, extra = '') => `<label for="e_${k}">${label}</label><input id="e_${k}" data-k="${k}" value="${esc(v ?? '')}" ${extra}>`;
  $('sh').innerHTML = `<h2 id="shT" style="margin:0;font-size:19px">${esc(j.company || '')} 칸 고치기</h2>
  <div class="fm">
  <label for="e_ship_type">종류</label><select id="e_ship_type" data-k="ship_type">${OPT(['', '당착', '야상', '월도착'], j.ship_type)}</select>
  <label for="e_factory">공장</label><select id="e_factory" data-k="factory">${OPT(['', '당진', '공주'], j.factory)}</select>
  ${F('load_date', '상차일', j.load_date, 'type="date"')}${F('arrive_date', '도착일', j.arrive_date, 'type="date"')}${F('arrive_time', '도착 시간', j.arrive_time, 'placeholder="오전 7시"')}
  ${F('dest_addr', '하차지', j.dest_addr, 'placeholder="시·도 + 주소 + (동)"')}${F('site_name', '현장명', j.site_name)}${F('receiver', '인수자', j.receiver)}${F('phone', '전화', j.phone, 'inputmode="tel"')}
  ${F('invoice_note', '송장 표기', j.invoice_note, 'placeholder="실제와 다를 때만"')}${F('ship_no', '출고번호', j.ship_no)}
  </div>
  <div class="lb">품목 (제품 · 수량 · 단위 · 빠렛 / 용도 · 뚜껑색 · 라벨)</div>
  <div id="items">${(j.items || []).map(itemRow).join('')}</div>
  <button class="bt" data-a="iadd">품목 더하기</button>
  <div class="btns"><button class="bt" data-a="close">닫기</button><button class="bt bp" data-a="esave">저장</button></div>
  <div class="lb" id="shMsg">이미 보낸 문자가 있는 건을 고치면 그 문자는 무효가 되고 '변경됨'으로 표시돼요.</div>`;
  $('sheet').classList.add('on');
}
function readEdit() {
  const patch = {};
  $('sh').querySelectorAll('[data-k]').forEach(e => { patch[e.dataset.k] = e.value.trim() || null; });
  const items = [...$('sh').querySelectorAll('.it')].map(r => { const o = {}; r.querySelectorAll('[data-f]').forEach(e => o[e.dataset.f] = e.value.trim()); return o; })
    .filter(o => o.product || o.qty).map(o => ({ id: o.id || undefined, product: o.product, qty: Number(o.qty), unit: o.unit, pallets: o.pallets === '' ? null : Number(o.pallets), use_type: o.use_type || null, lid_color: o.lid_color || null, label: o.label || null }));
  const bad = items.find(i => !i.product || !(i.qty > 0) || (i.pallets != null && !(i.pallets >= 0)));
  return { patch, items, bad };
}
function curSettings() {
  const C = Ship.CFG, F = C.FACTORY;
  return { factories: { 당진: { name: F['당진'].name, head: F['당진'].head, load: F['당진'].load, monLoadTime: F['당진'].monLoadTime }, 공주: { name: F['공주'].name, head: F['공주'].head, load: F['공주'].load, monLoadTime: F['공주'].monLoadTime } },
    no_record_companies: C.NO_RECORD_COMPANIES.slice(), company_name: C.COMPANY_NAME, company_phone: C.COMPANY_PHONE, logistics: C.LOGISTICS,
    confirm: { to: C.CONFIRM_TO, template: C.CONFIRM_TEMPLATE || Ship.CONFIRM_DEFAULT },
    slip: { enabled: false, auto: false, mode: '시험', form_types: '미정', date_style: '미정', nested_copy: '미정', broken_formula: '미정', save_rule: '미정', folder_alias: {}, kg_per_bag: {}, ...(C.SLIP || {}) } };
}
const pairs = o => Object.entries(o || {}).map(([k, v]) => `${k}=${v}`).join('\n');
const unpairs = (t, num) => Object.fromEntries(String(t || '').split('\n').map(l => l.split('=')).filter(a => a.length === 2 && a[0].trim() && a[1].trim()).map(([k, v]) => [k.trim(), num ? Number(v) : v.trim()]).filter(([, v]) => !num || v > 0));
function openSettings() {
  cur = { settings: true }; const x = curSettings();
  const SEL = (k, label, v, list) => `<label for="s_${k}">${label}</label><select id="s_${k}" data-s="${k}">${list.map(o => `<option ${o === v ? 'selected' : ''}>${o}</option>`).join('')}</select>`;
  const F = (k, label, v, extra = '') => `<label for="s_${k}">${label}</label><input id="s_${k}" data-s="${k}" value="${esc(v ?? '')}" ${extra}>`;
  const fac = (k, t) => `${F(k + '.name', t + ' 이름(배차 문자)', x.factories[k].name)}${F(k + '.head', t + ' 머리말', x.factories[k].head)}${F(k + '.load', t + ' 상차지', x.factories[k].load)}${F(k + '.monLoadTime', t + ' 월도착 상차시간', x.factories[k].monLoadTime)}`;
  $('sh').innerHTML = `<h2 id="shT" style="margin:0;font-size:19px">설정</h2>
  <div class="lb">문자에 들어가는 회사·공장 이름과 연락처예요. 서버에 내 계정으로만 저장돼요.</div>
  <div class="fm">${fac('당진', '당진')}${fac('공주', '공주')}
  ${F('no_record_companies', '출고기록 줄 뺄 회사', x.no_record_companies.join(', '), 'placeholder="쉼표로 나눠 적기"')}
  ${F('company_name', '우리 회사 이름', x.company_name)}${F('company_phone', '우리 회사 연락처', x.company_phone, 'inputmode="tel"')}${F('logistics', '물류회사 이름', x.logistics)}</div>
  <h3 style="margin:14px 0 4px;font-size:16px">① 발주 확인 문자</h3>
  <div class="fm">${F('confirm.to', '받는 사람 (비우면 "준 결정 필요")', x.confirm.to)}
  <label for="s_confirm.template">문구 틀</label><textarea id="s_confirm.template" data-s="confirm.template" rows="8">${esc(x.confirm.template)}</textarea></div>
  <div class="lb">쓸 수 있는 이름: {납품일시} {납품장소} {제품} {송장표기줄} {인수자줄} {출고기록줄} (값이 없는 {…줄}은 그 줄을 지워요)</div>
  <h3 style="margin:14px 0 4px;font-size:16px">⑤ 출고증</h3>
  <div class="fm">${SEL('slip.enabled', '출고증 만들기', x.slip.enabled ? '켜기' : '끄기', ['끄기', '켜기'])}
  ${SEL('slip.mode', '모드', x.slip.mode, ['시험', '실제'])}
  ${SEL('slip.form_types', 'D1 지원 양식 (지금은 A형만 만들어요)', x.slip.form_types, ['미정', 'A', 'A,B,C'])}
  ${SEL('slip.date_style', 'D2 거래일자 모양', x.slip.date_style, ['미정', '날짜값', '글자'])}
  ${SEL('slip.nested_copy', 'D3 중첩 사본 폴더', x.slip.nested_copy, ['미정', '뺌', '포함'])}
  ${SEL('slip.broken_formula', 'D4 깨진 수식 칸(#REF!)', x.slip.broken_formula, ['미정', '지움', '그대로'])}
  ${SEL('slip.save_rule', 'D5 저장 폴더 규칙', x.slip.save_rule, ['미정', '회사', '제품'])}
  <label for="s_slip.folder_alias">폴더 별칭 (이름=폴더 이름, 한 줄에 하나)</label><textarea id="s_slip.folder_alias" data-s="slip.folder_alias" rows="3">${esc(pairs(x.slip.folder_alias))}</textarea>
  <label for="s_slip.kg_per_bag">포당 kg (제품=kg, 한 줄에 하나)</label><textarea id="s_slip.kg_per_bag" data-s="slip.kg_per_bag" rows="2">${esc(pairs(x.slip.kg_per_bag))}</textarea></div>
  <div class="lb">자동 만들기: 나중에. 미정인 항목이 있으면 출고증은 만들지 않고 "준 결정 필요"로 보여요.</div>
  <div class="lb">노트북 연결</div>
  ${(D.devices || []).map(d => `<div class="row"><span>${esc(d.name)}${d.revoked_at ? ' (끊김)' : ''}</span><span>${d.last_seen ? '마지막 ' + tm(d.last_seen) : '아직 연결 안 됨'} ${d.revoked_at ? '' : `<button class="bt br" style="min-height:36px;width:auto" data-a="drevoke" data-d="${esc(d.id)}">끊기</button>`}</span></div>`).join('') || '<div class="lb">연결된 노트북 없음</div>'}
  <button class="bt" data-a="dreg">노트북 연결 코드 만들기</button><pre class="msg" id="dtok" hidden></pre>
  <div class="btns"><button class="bt" data-a="close">닫기</button><button class="bt bp" data-a="ssave">저장</button></div>
  <div class="lb" id="shMsg"></div>`;
  $('sheet').classList.add('on');
}
function readSettings() {
  const x = curSettings();
  $('sh').querySelectorAll('[data-s]').forEach(e => {
    const k = e.dataset.s, v = e.value.trim();
    if (k.startsWith('confirm.')) x.confirm[k.slice(8)] = e.tagName === 'TEXTAREA' ? e.value.replace(/\r/g, '').trim() : v;
    else if (k === 'slip.enabled') x.slip.enabled = v === '켜기';
    else if (k === 'slip.folder_alias') x.slip.folder_alias = unpairs(e.value, false);
    else if (k === 'slip.kg_per_bag') x.slip.kg_per_bag = unpairs(e.value, true);
    else if (k.startsWith('slip.')) x.slip[k.slice(5)] = v;
    else if (k.includes('.')) { const [f, p] = k.split('.'); x.factories[f][p] = v; }
    else if (k === 'no_record_companies') x[k] = v.split(/[,，]/).map(t => t.trim()).filter(Boolean);
    else x[k] = v;
  });
  return x;
}
function closeSheet() { $('sheet').classList.remove('on'); cur = null; render(); }
async function refresh() { try { await API.load(); } catch (e) { msg = '불러오기 실패: ' + (e.message || e); } render(); }
async function act(fn) { try { await fn(); msg = ''; } catch (e) { msg = '저장 실패: ' + (e.message || e); } await refresh(); }
document.addEventListener('click', async e => {
  const b = e.target.closest('[data-a]'); if (!b) return;
  const a = b.dataset.a, job = id => D.jobs.find(j => String(j.id) === String(id));
  if (a === 'reset') { S = SEED(); demoSave(); await refresh(); return; }
  if (a === 'import') { await act(async () => { const n = await CloudAPI.importTasks(); setTimeout(() => { msg = `업무비서에서 새 출고 ${n}건을 가져왔어요.`; render(); }, 0); }); return; }
  if (a === 'open') { openSheet(b.dataset.k, job(b.dataset.j)); return; }
  if (a === 'edit') { openEdit(job(b.dataset.j)); return; }
  if (a === 'close') { closeSheet(); return; }
  if (a === 'settings') { e.preventDefault(); if (!DEMO && !uid) return; openSettings(); return; }
  if (a === 'ssave') {
    const x = readSettings(); const bad = Ship.checkTemplate(x.confirm.template);
    if (bad) { $('shMsg').textContent = '확인 문자 틀: ' + bad; return; }
    if (x.confirm.template === Ship.CONFIRM_DEFAULT) x.confirm.template = '';
    if (x.slip.mode === '실제' && (Ship.CFG.SLIP || {}).mode !== '실제' && b.dataset.sure !== '1') { b.dataset.sure = '1'; b.textContent = '실제 모드로 저장'; $('shMsg').textContent = '실제 모드면 회사·제품 폴더에 새 출고증이 생겨요. 맞으면 한 번 더 눌러 주세요.'; return; } $('sheet').classList.remove('on'); cur = null; await act(() => API.saveSettings(x)); return; }
  if (a === 'slips') { openSlips(job(b.dataset.j)); return; }
  if (a === 'sreq' || a === 'sre') { const j = cur.slips; await act(() => API.slipRequest(j, a === 'sre', b.dataset.i)); openSlips(D.jobs.find(x => x.id === j.id)); return; }
  if (a === 'scancel') { const j = cur.slips; await act(() => API.slipCancel(b.dataset.s)); openSlips(D.jobs.find(x => x.id === j.id)); return; }
  if (a === 'dreg') { try { const tok = await API.deviceRegister('노트북'); const el = $('dtok'); el.hidden = false; el.textContent = tok; $('shMsg').textContent = '이 코드는 지금 한 번만 보여요. 노트북 설정 파일에 넣어 주세요.'; D.devices = (await (DEMO ? Promise.resolve(S.devices) : sb.from('ship_devices').select('id, name, created_at, last_seen, revoked_at').then(r => r.data))) || D.devices; } catch (err) { $('shMsg').textContent = '실패: ' + (err.message || err); } return; }
  if (a === 'drevoke') { await act(() => API.deviceRevoke(b.dataset.d)); openSettings(); return; }
  if (a === 'iadd') { $('items').insertAdjacentHTML('beforeend', itemRow({}, $('items').children.length)); return; }
  if (a === 'idel') { b.closest('.it').remove(); return; }
  if (a === 'esave') {
    const r = readEdit(); if (r.bad) { $('shMsg').textContent = '품목은 제품 이름과 0보다 큰 수량이 있어야 해요.'; return; }
    const j = cur.edit; $('sheet').classList.remove('on'); cur = null; await act(() => API.saveJob(j, r.patch, r.items)); return;
  }
  if (a === 'copy') {
    let ok = true; try { await navigator.clipboard.writeText(cur.text); } catch (err) { ok = false; }
    try { const t = await API.copy(cur.kind, cur.target, cur.text); $('shMsg').textContent = ok ? `복사했어요 (${t.copy_count}번째). 보낸 뒤 [보냈어요]를 눌러 주세요.` : '복사가 막혔어요. 글을 길게 눌러 직접 복사해 주세요.'; }
    catch (err) { $('shMsg').textContent = '기록 실패: ' + (err.message || err); }
    return;
  }
  if (a === 'sent') {
    if (b.dataset.sure !== '1') { b.dataset.sure = '1'; b.textContent = '맞아요, 보냈어요'; $('shMsg').textContent = `"${cur.text.split('\n')[0]}" 문자를 보냈는지 한 번 더 확인해 주세요.`; return; }
    const c = cur; $('sheet').classList.remove('on'); cur = null; await act(() => API.sent(c.kind, c.target, c.text, c.j)); return;
  }
  if (a === 'undo') { const c = cur; $('sheet').classList.remove('on'); cur = null; if (c.sentId) await act(() => API.undo(c.sentId)); else render(); return; }
  if (a === 'rlater') { await act(() => API.replyLater()); return; }
  if (a === 'rput') { const id = (document.querySelector('input[name=rp]:checked') || {}).value; if (!id) return; await act(() => API.dispatch(id, D.reply.ext)); return; }
  if (a === 'login') {
    const em = $('em').value.trim(); if (!em) return;
    const { error } = await sb.auth.signInWithOtp({ email: em, options: { shouldCreateUser: false, emailRedirectTo: location.origin + location.pathname } });
    $('lmsg').textContent = error ? '보내기 실패: ' + error.message : '메일로 로그인 링크를 보냈어요. 이 기기에서 링크를 열어 주세요.'; return;
  }
});
document.addEventListener('keydown', e => { if (e.key === 'Escape' && $('sheet').classList.contains('on')) closeSheet(); });
$('sheet').addEventListener('click', e => { if (e.target.id === 'sheet') closeSheet(); });

(async () => {
  if (DEMO) { try { S = JSON.parse(localStorage.getItem(KEY)) || SEED(); } catch (e) { S = SEED(); } await refresh(); return; }
  sb = window.supabase.createClient(CFG.supabaseUrl, CFG.anonKey, { auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true } });
  const { data } = await sb.auth.getSession();
  uid = data.session && data.session.user ? data.session.user.id : null;
  if (!data.session) {
    $('app').innerHTML = `<section class="cd login"><b style="font-size:18px">로그인</b><div class="lb">업무비서와 같은 계정이에요. 메일로 받은 링크를 이 기기에서 열면 로그인돼요.</div>
    <label for="em" class="lb">이메일</label><input id="em" type="email" autocomplete="email"><button class="bt bp" data-a="login">로그인 링크 받기</button><div class="lb" id="lmsg" role="status"></div></section>`;
    sb.auth.onAuthStateChange((ev, s) => { if (s) location.reload(); });
    return;
  }
  try { const n = await CloudAPI.importTasks(); if (n) msg = `업무비서에서 새 출고 ${n}건을 가져왔어요.`; } catch (e) { msg = '가져오기 실패: ' + (e.message || e); }
  await refresh();
})();
}
