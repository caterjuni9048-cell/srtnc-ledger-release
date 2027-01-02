/* 준의 장부정리 — 5탭 화면 (v0.5.0). 대기 탭 = 출고 처리. 서버 모드(업무비서 Supabase) / 시험 모드(가짜 데이터, ?demo 또는 설정 비었을 때). */
{
const CFG = window.LEDGER_CONFIG || {};
const DEMO = /[?&]demo\b/.test(location.search) || !CFG.supabaseUrl || !CFG.anonKey || !window.supabase;
const BOARD = window.LEDGER_BOARD || null;   // 윈도우 출고 대시보드(설계 80, board.html): 읽기만. 그리기는 board.js
// 업무비서 공장 문자 창 안에 뜨는 출고증 화면(설계 99): ?slip=<업무비서 업무 번호>. 머리·탭 없이 그 건의 출고증만. 보내기·받기·팩스·기록은 아래의 같은 코드
const EMB = BOARD ? '' : (/[?&]slip=([0-9a-zA-Z-]{1,40})(?:&|$)/.exec(location.search) || [])[1] || '', INNER = (() => { try { return window.parent !== window; } catch (e) { return true; } })();
const $ = id => document.getElementById(id);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const tm = iso => { const d = new Date(iso); return `${d.getMonth() + 1}/${d.getDate()} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`; };
let D = { jobs: [], batches: {}, texts: [], stage: {}, slips: [], outs: [], outsErr: '', files: [], puts: [], devices: [], removed: [], learn: null, days: [], dayMode: '끔', fix: { mode: '끔', need: [], rows: [] } };
const SLIP_COLS = 'id, job_id, item_id, item_key, status, reasons, rev, stale, mode, out_name, out_folder, cancel_requested, attempts, requested_at, updated_at, snapshot';
const timeOf = o => o.arrive_time ? { arrive_time: SlipMake.timeText(o.arrive_time) } : {};   // 도착 시간은 어디서나 '오전 7시 30분' 한 모양(설계 59)
const slipRow = x => ({ ...x, product: x.snapshot?.item?.product }), WAITING = ['요청됨', '처리중', '저장중'], APP_ONLY = '앱에서만 만드는 양식';
const SLIP_TONE = { '만들어짐': 'ok', '실패': 'rd', '준 결정 필요': 'am', '빈 칸 있음': 'am', '다시 요청 필요': 'am', '취소': '', '요청됨': '', '처리중': '', '저장중': '' };
const itemKey = (j, it, i) => it.id || `${j.id}:${i}`;
let msg = '';
const ST_WORD = { 사본만: '시험(사본에만)', 교체중: '넣는 중', 처리중: '넣는 중', 대기: '기다림', '생산 대기': '생산 기다림' }, stWord = s => ST_WORD[s] || s;   // 화면에 찍는 말만 바꿈. 판정은 원래 이름으로(설계 45)
// ---- 5탭 (v0.5.0) ----
const TABS = [['home', '홈'], ['pending', '진행 업무'], ['book', '장부'], ['daily', '전달표'], ['close', '월말결산'], ['history', '기록'], ['settings', '설정']];
const TAB_OK = t => TABS.some(x => x[0] === t), tabOf = h => h === 'input' ? 'book' : h;   // 옛 주소 #input 은 [장부] > 생산으로(설계 87)
let TAB = !BOARD && TAB_OK(tabOf(location.hash.slice(1))) ? tabOf(location.hash.slice(1)) : 'home';
// ---- 컴퓨터용·모바일용 화면(설계 51): 너비 1000px 이상이면 컴퓨터용. 그릴 때 정함. 창이 열린 동안 너비가 바뀌면 닫은 뒤에 바뀜 ----
const WIDE = window.matchMedia ? window.matchMedia('(min-width:1000px)') : null;
let LAY = !!BOARD, JV = false, TODO_ALL = false, FLOWO = null, HF = 'all';   // LAY 컴퓨터용 · JV 모바일에서 건 하나를 보는 중 · FLOWO '장부 반영'을 펼쳤는지 · HF 기록 거르기
const HP = { ok: false, on: false, left: null, err: '', talk: null, ms: [], ref: new Map(), n: 0, got: [], said: '', busy: '', text: '', say: '', live: new Map(), pick: new Map(), pv: new Map(), pvb: new Set(), more: new Set(), run: 0, far: 0, wait: 0, q: Promise.resolve(), lost: false, want: location.hash === '#helper', from: 'home', rec: null, cnt: null, wipe: false, poll: false, polled: 0, read: (() => { try { return localStorage.getItem('ledger_hp_read') === '1'; } catch (e) { return false; } })() };   // ms 대화 · ref 이번 물음의 표식 → 줄 · got 읽은 자료 · live 누를 수 있는 카드 · pv 만들어 둔 미리보기
const hpOn = () => !BOARD && !EMB && HP.ok && HP.on && !!window.Helper, hpFull = () => !LAY && TAB === 'helper';   // 비서(설계 136)
const wide = () => LAY, jobView = () => !LAY && TAB === 'pending' && !!PV && PV.open != null;
if (WIDE && WIDE.addEventListener) WIDE.addEventListener('change', () => { if (!sheetOpen() && (DEMO || uid)) render(); });
const ICON = { none: 'M4 6h16v14H4zM4 10h16M8 3v4M16 3v4M9.5 12.7l5 5M14.5 12.7l-5 5', home: 'M3 11l9-8 9 8v10h-6v-6H9v6H3z', pending: 'M4 5h16v15H4zM4 10h16M8 3v4M16 3v4', book: 'M4 4h16v16H4zM4 9h16M4 14.5h16M10 9v11', daily: 'M6 3h12v18H6zM9 8h6M9 12h6M9 16h3', close: 'M5 4h14v16H5zM5 9h14M9 14l2.2 2.2L15.5 12', helper: 'M4 5h16v11H9l-5 4zM8.5 10.5h.01M12 10.5h.01M15.5 10.5h.01', history: 'M12 3a9 9 0 100 18 9 9 0 000-18zM12 7v5l3 2', settings: 'M4 7h10M18 7h2M4 17h2M10 17h10M14 4v6M8 14v6',
  biseo: 'M4 5h16v11H9l-5 4z', get: 'M12 4v11M7 11l5 5 5-5M4 20h16', xl: 'M4 4h16v16H4zM4 10h16M4 15h16M10 4v16' };
const icon = k => `<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="${ICON[k]}"/></svg>`;
let FILTER = '전체', SERVER = DEMO ? 'demo' : 'wait', TREE = false, toastTimer = null;
let DEMO_LAPTOP = false, DEMO_SCHEMA = false, DEMO_REJECT = false, REJ = null;
const LAPTOP_MIN = 10;
let BK = { st: 'none', err: '', books: [], maps: {}, mapErr: {}, pst: 'none', perr: '', open: null, ref: false, q: '' };   // 장부 지도(3-2), 읽기만

let NF = { g: 0, m: {} }, LK = null, BN = null;   // 대기 카드 정식명 표시(3-3): 결과 기억(종류+글자) · 이름 연결 시트
let NM = { st: 'none', err: '', names: [], aliases: [], kind: '제품', q: '', adding: null, saving: false };   // 정식명(3-1)
let IMPORTING = null, IMPORT_RES = null; // 가져오기 잠금(자동·수동 겹침 방지) + 마지막 결과
const LAST_KEY = 'ledger_last_import';
const lastImport = () => { try { return localStorage.getItem(LAST_KEY); } catch (e) { return null; } };
// ---- v0.5.3 업무비서 승인 자동 알림 ----
const SEEN_KEY = DEMO ? 'ledger_seen_new_demo' : 'ledger_seen_new';
const DEB = DEMO ? 300 : 1500, POLL_MS = 120e3, BACK_MS = 30e3;
let RT = DEMO ? 'demo' : 'wait', AGAIN = false, DEFER = false, sigTimer = null, lastAuto = 0, rtOnce = false, demoTs = 0;
const getSeen = () => { try { return localStorage.getItem(SEEN_KEY); } catch (e) { return null; } };
const setSeen = v => { try { localStorage.setItem(SEEN_KEY, v); } catch (e) {} };
const fromTask = j => j.task_id && j.created_at;
const latestCreated = () => nowJobs().filter(fromTask).reduce((m, j) => !m || Date.parse(j.created_at) > Date.parse(m) ? j.created_at : m, null);
function newJobs() { const s = getSeen(); if (!s) return []; const t = Date.parse(s); return nowJobs().filter(j => fromTask(j) && Date.parse(j.created_at) > t); }
// ---- v0.5.5 새로 승인된 건 '신규 승인' 표시(대기 탭 맨 위) ----
const FRESH_KEY = DEMO ? 'ledger_fresh_new_demo' : 'ledger_fresh_new', FRESH_MS = 24 * 3600e3;
function getFresh() { try { const o = JSON.parse(localStorage.getItem(FRESH_KEY) || '{}'); return o && typeof o === 'object' && !Array.isArray(o) ? o : {}; } catch (e) { return {}; } }
function setFresh(o) {
  const now = Date.now(), ids = new Set(D.jobs.map(j => String(j.id))), out = {};
  Object.keys(o || {}).forEach(k => { const t = Date.parse(o[k]); if (t && now - t < FRESH_MS && (!D.jobs.length || ids.has(k))) out[k] = o[k]; });
  try { localStorage.setItem(FRESH_KEY, JSON.stringify(out)); } catch (e) {}
}
function addFresh(list) { const o = getFresh(), at = new Date().toISOString(); list.forEach(j => { if (!o[j.id]) o[j.id] = at; }); setFresh(o); }
function freshJobs(list) {
  const o = getFresh(), now = Date.now();
  return list.filter(j => { const t = Date.parse(o[j.id]); return t && now - t < FRESH_MS && (D.stage[j.id] || '신규') === '신규'; })
    .sort((a, b) => (Date.parse(b.created_at) || 0) - (Date.parse(a.created_at) || 0));
}
// 신규 승인 확인(설계 103): 그 건의 표시만 풀고 업무일로 감. '봤다'는 표시뿐이라 값·엑셀·출고증은 그대로
const FRK = { undo: null, t: 0 }, freshBtn = (j, c = 'bp') => `<button class="bt ${c}" data-a="freshok" data-v="${esc(j.id)}">확인${j.load_date ? ` · ${Ship.md(j.load_date)}로 이동` : ''}</button>`;
function freshOk(ids) {
  const l = D.jobs.filter(j => ids.includes(String(j.id))); if (!l.length) { render(); toast('이 건이 목록에서 빠졌어요.'); return; }
  const o = getFresh(), old = {}; l.forEach(j => { if (o[j.id]) old[j.id] = o[j.id]; delete o[j.id]; }); FRK.undo = { old, pv: { ...PV }, f: FILTER }; setFresh(o);
  PV.by = 'load_date'; const j = l.slice().sort((a, b) => (pvDate(a) || '9999').localeCompare(pvDate(b) || '9999'))[0], n = l.length, d = pvDate(j);
  if (FILTER !== '전체' && j.factory !== FILTER) FILTER = '전체'; pvShow(j); if (!LAY) PV.open = null; PV.hit = String(j.id); render();
  clearTimeout(FRK.t); FRK.t = setTimeout(() => { if (PV) PV.hit = null; document.querySelectorAll('.pvr.hit').forEach(e => e.classList.remove('hit')); }, 4e3);
  const e = document.querySelector('.pvr.hit'); if (e) { if (e.scrollIntoView) e.scrollIntoView({ block: 'center' }); e.focus({ preventScroll: true }); }
  const fx = l.filter(needFix).length, nd = l.filter(needJob).length - fx, left = [fx && `고쳐야 할 것 ${fx}건`, nd && `확인 필요 ${nd}건`].filter(Boolean).join(', ');
  toast(`${n > 1 ? `${n}건을 확인했어요. ` : ''}${d ? `${Ship.md(d)} 업무로 ${n > 1 ? '가장 빠른 날부터 보여요' : '옮겼어요'}.` : "업무일이 비어서 '날짜 없음'에 있어요."}${left ? ` ${left}은 남아 있어요.` : ''}`, null, '<button class="bt sm" data-a="freshundo">되돌리기</button>', 10e3);
}
function freshUndo() { const u = FRK.undo; FRK.undo = null; hideToast(); if (!u) return; setFresh({ ...getFresh(), ...u.old }); PV = { ...u.pv, hit: null }; FILTER = u.f; render(); toast('되돌렸어요. 다시 신규 승인으로 보여요.'); }
function markSeen() { const nj = newJobs(); if (nj.length) addFresh(nj); const l = latestCreated(), s = getSeen(); if (l && (!s || Date.parse(l) > Date.parse(s))) setSeen(l); }
// ---- v0.5.4 휴대폰 설치 ----
let INSTALL_EVT = null, INSTALL_MSG = '', NEWVER = null;
const APP_VERSION = '0.94.3';
async function checkVersion() {
  try { const r = await fetch('version.json', { cache: 'no-store' }); if (!r.ok) return; const v = (await r.json()).version;
    if (v && v !== APP_VERSION) { if (v !== NEWVER) { NEWVER = v; render(); } if (!BOARD && !EMB && !upOf(v)) await upLoad(); } } catch (e) {}
}
// ---- 업데이트 기록(설계 125). updates.json = {list: [{v 번호, d 올린 날, t 제목, l 바뀐 내용}]}, 새것이 위. 새 버전을 올릴 때 맨 위에 한 줄 더함(tests/updates.test.js 가 빠졌는지 봄) ----
const UP = { list: null, err: '', busy: null, q: '', open: null, seen: null }, UP_KEY = 'ledger_seen_ver';
const verCmp = (a, b) => { const x = String(a).split('.'), y = String(b).split('.'); for (let i = 0; i < 3; i++) { const n = (+x[i] || 0) - (+y[i] || 0); if (n) return n; } return 0; };
const upOf = v => (UP.list || []).find(x => x.v === v), upAbove = (lo, hi) => (UP.list || []).filter(x => verCmp(x.v, lo) > 0 && verCmp(x.v, hi) <= 0);
const upSeen = () => { try { return localStorage.getItem(UP_KEY) || UP.seen; } catch (e) { return UP.seen; } }, upSaw = v => { UP.seen = v; try { localStorage.setItem(UP_KEY, v); } catch (e) {} };
function upLoad() {
  return UP.busy || (UP.busy = (async () => {
    const was = JSON.stringify(UP.list);
    try {
      const r = await fetch('updates.json', { cache: 'no-store' }); if (!r.ok) throw new Error(`서버 응답 ${r.status}`); const l = (await r.json()).list;
      if (!Array.isArray(l) || !l.length) throw new Error('기록 모양이 달라요');
      UP.list = l.filter(x => x && /^\d+\.\d+\.\d+$/.test(x.v) && /^\d{4}-\d\d-\d\d$/.test(x.d) && x.t).map(x => ({ v: x.v, d: x.d, t: String(x.t), l: (Array.isArray(x.l) ? x.l : []).map(String) })).sort((a, b) => verCmp(b.v, a.v)); UP.err = '';
    } catch (e) { UP.err = (e && e.message) || String(e); }
    UP.busy = null; upDraw(); if (JSON.stringify(UP.list) !== was && !BOARD && !EMB) render();
  })());
}
const upLines = x => x.l.length ? `<ul class="upl">${x.l.map(t => `<li>${esc(t)}</li>`).join('')}</ul>` : '';
function upShort(l) {   // 띠 안: 셋까지
  return `<div class="upn">${l.slice(0, 3).map(x => `<div><b>${esc(x.t)}</b>${l.length > 1 ? ` <span class="mono upv">${esc(x.v)}</span>` : ''}${upLines(x)}</div>`).join('')}${l.length > 3 ? `<div>그 밖에 ${l.length - 3}개 버전이 더 있어요.</div>` : ''}</div>`;
}
function upBar() {   // 새 버전 띠, 또는 이미 바뀐 뒤 홈에서 한 번
  if (EMB) return '';
  if (NEWVER) { const l = upAbove(APP_VERSION, NEWVER); return `<div class="good newbar" id="verbar"><span style="flex:1">새 버전 <b class="mono">${esc(NEWVER)}</b>이 있어요</span>${l.length ? '<button class="bt sm" data-a="upgo">모두 보기</button>' : ''}<button class="bt bp sm" data-a="reload">새로 고침</button>${upOf(NEWVER) ? upShort(l) : UP.err || UP.list ? '<div class="upn">바뀐 내용은 새로 고침한 뒤 [설정]의 업데이트 기록에서 볼 수 있어요.</div>' : ''}</div>`; }
  if (TAB !== 'home' || !upOf(APP_VERSION)) return ''; const seen = upSeen(), l = seen ? upAbove(seen, APP_VERSION) : [upOf(APP_VERSION)];
  return l.length ? `<div class="good newbar" id="upbar"><span style="flex:1"><b class="mono">${esc(APP_VERSION)}</b> 버전으로 바뀌었어요</span><button class="bt sm" data-a="upgo">모두 보기</button><button class="bt bp sm" data-a="upok">확인</button>${upShort(l)}</div>` : '';
}
const upCard = () => { const x = upOf(APP_VERSION); return `<div class="cd" id="upcard"><div class="top"><b>업데이트 기록</b></div><div class="row"><span>지금 버전</span><span><span class="mono">${APP_VERSION}</span>${x ? ` · ${Ship.md(x.d)} 올림` : ''}</span></div>${x ? `<div>${esc(x.t)}</div>` : ''}<div class="lb">버전마다 무엇이 바뀌었는지 날짜별로 볼 수 있어요.</div><div class="btns"><button class="bt bp" data-a="upgo">업데이트 기록 보기</button></div></div>`; };
function upOpen() {
  if (upOf(APP_VERSION)) upSaw(APP_VERSION); xlDrop(); svDrop(); LV = null; cur = { up: true }; UP.q = ''; UP.open = null;
  $('sh').innerHTML = `<div class="xmh"><div class="top"><h2 id="shT" style="margin:0;font-size:19px;flex:1;min-width:0">업데이트 기록</h2><button class="bt sm" data-a="close">닫기</button></div></div><input id="upq" type="search" placeholder="찾기 (예: 카톡, 운반비)" aria-label="업데이트 기록에서 찾기"><div id="uplist"></div>`;
  $('sheet').classList.add('on'); $('sh').scrollTop = 0; upDraw(); if (!UP.list) upLoad();
}
function upDraw() {
  const e = $('uplist'); if (!e) return;
  if (!UP.list) { e.innerHTML = UP.err ? `<div class="warn">기록을 못 불러왔어요 · ${esc(UP.err)} <button class="bt sm" data-a="upre">다시</button></div>` : '<div class="lb">불러오는 중…</div>'; return; }
  if (!UP.open) UP.open = new Set([UP.list[0].d]);
  const k = UP.q.trim().toLowerCase().split(/\s+/).filter(Boolean), hit = UP.list.filter(x => { const t = [x.v, x.t, ...x.l].join(' ').toLowerCase(); return k.every(w => t.includes(w)); }), days = [...new Set(hit.map(x => x.d))];
  const say = x => x.v === APP_VERSION ? ' <span class="chip ok">지금 버전</span>' : verCmp(x.v, APP_VERSION) > 0 ? ' <span class="chip am">새로 고침하면 바뀜</span>' : '';
  e.innerHTML = `<div class="lb" role="status">${k.length ? (hit.length ? `찾은 것 ${hit.length}개` : '찾는 내용이 없어요.') : `지금까지 ${UP.list.length}번 올렸어요. 날짜를 누르면 펼쳐져요.`}</div>${upOf(APP_VERSION) || k.length ? '' : `<div class="warn">지금 쓰는 ${APP_VERSION} 버전은 바뀐 내용이 안 적혀 있어요.</div>`}
  ${days.map(d => { const l = hit.filter(x => x.d === d); return `<details class="xmg upd" data-d="${d}" ${k.length || UP.open.has(d) ? 'open' : ''}><summary><b>${+d.slice(0, 4) === +kstToday().slice(0, 4) ? '' : d.slice(0, 4) + '년 '}${Ship.md(d)}</b> <span class="lb">${l.length}개</span></summary>${l.map(x => `<div class="upr"><div class="top"><span class="mono upv">${esc(x.v)}</span>${say(x)}</div><div class="upt">${esc(x.t)}</div>${upLines(x)}</div>`).join('')}</details>`; }).join('')}`;
}
document.addEventListener('toggle', e => { const d = e.target.classList && e.target.classList.contains('upd') && e.target.dataset.d; if (!d || UP.q.trim() || !e.target.isConnected) return; if (e.target.open) UP.open.add(d); else UP.open.delete(d); }, true);
document.addEventListener('input', e => { if (e.target && e.target.id === 'upq') { UP.q = e.target.value; upDraw(); } });
function upClick(a) {
  if (a === 'upgo') upOpen(); else if (a === 'upre') { UP.err = ''; upDraw(); upLoad(); } else if (a === 'upok') { upSaw(APP_VERSION); render(); }
}
const standalone = () => { try { return (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches) || navigator.standalone === true; } catch (e) { return false; } };
window.addEventListener('beforeinstallprompt', e => { if (BOARD) return; e.preventDefault(); INSTALL_EVT = e; render(); });
window.addEventListener('appinstalled', () => { INSTALL_EVT = null; INSTALL_MSG = '설치했어요. 홈 화면의 장부정리 아이콘으로 여세요.'; render(); });
function installCard() {
  const st = standalone() ? '앱으로 실행 중' : INSTALL_MSG || (INSTALL_EVT ? '설치할 수 있어요' : 'Chrome 메뉴 ⋮ → 홈 화면에 추가(또는 앱 설치)를 눌러 주세요');
  return `<div class="cd"><b>휴대폰 앱</b><div class="row"><span>설치</span><span id="instate">${esc(st)}</span></div>
  ${INSTALL_EVT && !standalone() ? '<button class="bt bp" data-a="install">휴대폰에 앱으로 설치</button>' : ''}
  <div class="lb">로그인은 Chrome과 함께 써요. Chrome에서 한 번 로그인하면 앱도 로그인된 상태로 열려요.</div></div>`;
}
const sheetOpen = () => $('sheet').classList.contains('on');
function signal() { clearTimeout(sigTimer); sigTimer = setTimeout(autoImport, DEB + (DEMO ? 0 : Math.floor(Math.random() * 1000))); }
function autoImport() {
  if (EMB && sheetOpen()) return;   // 보고 있는 출고증을 뒤에서 바꾸지 않음. 바뀐 것은 embNew 가 알림
  if (BOARD) { const w = lastAuto + 5e3 - Date.now(); if (w > 0) { clearTimeout(sigTimer); sigTimer = setTimeout(autoImport, w); return; } return boardLoad(); }   // 신호가 몰려도 5초에 한 번
  if (sheetOpen()) { if (!DEFER) { DEFER = true; render(); } return; }
  if (IMPORTING) { AGAIN = true; return; }
  return runImport(true);
}

// ================= 시험 모드 =================
const KEY = 'ledger_ship_demo_v3';
const SEED = () => ({
  jobs: [
    { id: 'j1', company: '회사A', factory: '당진', ship_type: '월도착', load_date: '2026-12-19', arrive_date: '2026-12-21', arrive_time: '오전 7시',
      dest_addr: '경기 가상시 가상로 10 (가상동)', site_name: '현장A', receiver: '홍길동 소장', phone: '010-0000-0000',
      items: [{ product: '제품A', use_type: '벽체', unit: '톤', qty: 9, pallets: 6, label: '있음' }, { product: '코팅재 #300', unit: '말', qty: 4, pallets: 1, lid_color: '회색', label: '있음' }] },
    { id: 'j2', company: '회사B', factory: '당진', ship_type: '월도착', load_date: '2026-12-19', arrive_date: '2026-12-21', arrive_time: '오전 8시',
      dest_addr: '서울 샘플구 샘플로 5', items: [{ product: '제품B', use_type: '벽체', unit: '톤', qty: 13.5, pallets: 9, label: '있음' }] },
    { id: 'j3', company: '회사C', factory: null, ship_type: null, load_date: '2026-12-19', arrive_date: '2026-12-21', arrive_time: '오전 9시',
      dest_addr: '서울 다른구 다른로 1 (다른동)', items: [{ product: '제품C', use_type: '바닥', unit: '톤', qty: 6, pallets: 4, label: '무지' }] },
  ],
  texts: [],
});
// 시험 모드 정식명(가짜). 서버 ledger_names·ledger_aliases 와 같은 모양
// 시험 모드 장부 지도(가짜). 서버 ledger_books 와 같은 모양
const BK_SEED = () => {
  const sh = (sheet, role, auto, extra) => ({ sheet, role, hidden: false, warnings: [], ref_errors: 0, auto_input: auto, ...(extra || {}) });
  const B = (id, file_name, folder, is_primary, map_status, sheets, extra) => ({ id, rel_path: folder + '\\' + file_name, file_name, role: (sheets[0] || {}).role || '확인 필요', is_primary, map_status,
    confirmed_by: map_status === 'CONFIRMED' ? '준' : null, confirmed_at: map_status === 'CONFIRMED' ? '2026-12-21T12:09:00Z' : null, stale_at: null, updated_at: '2026-12-21T12:09:00Z', map: { made: '2026-12-21', sheets }, ...(extra || {}) });
  const books = [
    B('b1', '예시 출고 장부.xlsx', '예시폴더A', true, 'CONFIRMED', [sh('202612', '월', '가능'), sh('202611', '월', '가능'), sh('총괄', '총괄', '쓰지 않음(총괄·집계·역할 외)')]),
    B('b2', '예시 생산 장부.xlsx', '예시폴더A', true, 'CONFIRMED', [sh('제품A', '제품', '가능'), sh('제품B', '제품', '멈춤(경고)', { warnings: ['합계 줄 위 빈 줄 없음(줄 끼워 넣기 필요) → 확인 필요', '외부 파일 참조 수식 1칸', '예시 경고 셋'] }), sh('옛시트', '확인 필요', '쓰지 않음(총괄·집계·역할 외)', { hidden: true })]),
    B('b3', '예시 결산 장부.xlsx', '예시폴더B', true, 'STALE', [sh('집계', '집계표', '가능')], { stale_at: '2026-12-23T00:10:00Z' }),
    B('b4', '예시 참고 일지.xlsx', '예시폴더B\\일지', false, 'DRAFT', [sh('12월1일', '일지', null), sh('12월2일', '일지', null)]),
    B('b5', '예시 참고 운반비.xlsx', '예시폴더C', false, 'DRAFT', [sh('12월', '운반비', null, { warnings: ['옛 xls 형식: 수식·서식 미분석(값만)'] })]),
  ];
  return books;
};
const LN_SEED = () => {
  const N = (id, kind, name, extra = {}) => ({ id, kind, name, category: kind === '제품' ? '제품' : kind, auto_input: true, status: '확정', note: '', ...extra });
  const names = [N('n1', '제품', '제품A 상도'), N('n2', '제품', '제품B 코팅재'), N('n3', '제품', '제품C 프라이머'), N('n4', '제품', '제품D 라벨지', { category: '부자재', auto_input: false }),
    N('n5', '제품', '제품E 모르타르', { status: '미확인', auto_input: false }), N('c1', '업체', '회사A'), N('c2', '업체', '회사B'), N('c3', '업체', '회사B(지점)'), N('s1', '규격', '20kg'), N('s2', '규격', '18L')];
  const aliases = names.map(n => ({ alias: n.name, name_id: n.id, approved_by: '1단계 자동' })).concat([{ alias: '제품A상도', name_id: 'n1', approved_by: '1단계 자동' }, { alias: 'B코팅', name_id: 'n2', approved_by: '준' }, { alias: '제품B', name_id: 'n2', approved_by: '준' }, { alias: '상도A', name_id: 'n1', approved_by: '준' }]);
  return { names, aliases };
};
const nkey = t => String(t ?? '').toLowerCase().replace(/[\s\-_]/g, '');   // 화면 찾기·시험 모드 열쇠(서버 ledger_key 의 일부). 실제 중복 판단은 서버 ledger_name_find·unique 가 함
const DEMO_CFG = { factories: { 당진: { name: '공장P1', head: '공장P1', load: '공장P1' }, 공주: { name: '공장P2', head: '공장P2(지역)', load: '공장P2(지역)' } }, no_record_companies: ['회사X'], company_name: '회사H', company_phone: '010-0000-0000', logistics: '물류회사' };
let S;
const demoSave = () => { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) {} };
const demoKey = j => j.ship_type && j.load_date && j.factory ? `${j.load_date}|${j.factory}|${j.ship_type}|1` : null;
function demoLoad() {
  D.jobs = S.jobs.filter(j => !j.removed).map(j => ({ ...j, ...timeOf(j), batch_id: demoKey(j) })); D.removed = S.jobs.filter(j => j.removed).map(j => ({ ...j }));
  D.batches = {}; D.jobs.forEach(j => { if (j.batch_id) { const [load_date, factory, ship_type] = j.batch_id.split('|'); D.batches[j.batch_id] = { id: j.batch_id, load_date, factory, ship_type, seq: 1 }; } });
  D.texts = S.texts || []; D.stage = S.stage || {};
}
let OUT_T = 0, DEMO_FORMS = [];   // 시험 모드 양식 묶음(저장 안 함)
const demoPutView = id => { const t = (r, a, n) => ({ r, new: n || 0, t: a }), H = t(8, ['월', '일', '품목', '단위', '수량', '납품장소', '송장번호', '비고']);
  const p = (sheet, title, file, r) => ({ sheet, title, file, cols: [['A', 25], ['B', 25], ['C', 110], ['D', 30], ['E', 60], ['F', 190], ['G', 70], ['I', 90]], merge: [[r, 6, r + 1, 6]], rows: [H, t(r - 2, ['12', '22', '제품A 모르타르', 'kg', '24,000', '경기 예시시 예시로 1', '예시-1', '']), t(r - 1, ['12', '23', '제품B 모르타르', 'kg', '18,000', '경기 예시시 예시로 2', '예시-2', '']), t(r, ['12', '25', '제품A 모르타르', 'kg', '25,500', '경기 예시시 예시로 3', '예시-3', '송장 27톤'], 1), t(r + 1, ['', '', '제품A 프라이머', 'kg', '60', '', '', ''], 1), { ...t(r + 2, ['합계', '', '', '', '67,560', '', '', '']), bg: ['fff2cc', '', '', '', 'fff2cc'] }] });
  return { at: new Date().toISOString(), view: { 월별: p('202612', '', 0, 41), 총출고: p('총출고내용', '', 1, 555), 현장: p('제품A_예시', '예시 현장', 1, 20) }, files: [{ name: '1. 가짜 월별.xlsx', size: 1, here: true }, { name: '3. 가짜 총출고.xlsx', size: 1, here: true }] }; };
const demoPick = (x, ask, v) => { const r = (x && x.result) || {}; if (!x || x.status !== '확인 필요') throw new Error('고를 것이 없습니다'); if (r.ask_id !== ask) throw new Error('물음이 바뀌었어요. 화면을 새로 열고 다시 골라 주세요');
  if (!r.ask.every(a => a.options.includes(v[a.key]))) throw new Error('보기에서 모두 골라 주세요'); Object.assign(x, { status: '대기', picks: { ...(x.picks || {}), ...v }, reasons: [], look: [], result: null, updated_at: new Date().toISOString() }); };
const wetKey = x => ['말', '세트'].includes(x.unit) && (x.lid_color || x.unit === '세트') ? nkey(x.product).replace(/코팅제/g, '코팅재') + '|' + (x.lid_color || '-') + (x.label === '무지' ? ' 무지' : '') : '';   // 시험 모드 기억 열쇠(서버 ledger_key + ledger_lid_key)
const demoAskName = i => ({ ...i, book_ask: !i.book_name && ['말', '세트'].includes(i.unit) && !(/#\s*[0-9가-힣a-z]/i.test(i.product || '') && ((S.ln && S.ln.aliases) || []).some(a => nkey(a.alias) === nkey(i.product))) });
const demoBook = (i, o) => o && nkey(o.product) === nkey(i.product) && wetKey(o) === wetKey(i) && o.unit === i.unit ? { ...i, book_name: o.book_name, book_ask: o.book_ask } : demoAskName({ ...i, book_name: (S.colors || {})[wetKey(i)] || null });
const DemoAPI = {
  async load() { Ship.setConfig(S.settings || DEMO_CFG); setOwn(S.settings); demoLoad(); D.slips = (S.slips || []).map(x => ({ ...x })); D.devices = S.devices || []; await loadOuts(D.jobs.concat(D.removed).map(j => j.id)); D.slips = D.slips.filter(x => !slipDone(x)); await loadPuts(); await loadMarks(); await loadFixes(); await loadProducts(); await loadDays(); await loadJournals(); await loadFreights(), loadPlants(); await loadLearn(); await loadPast(); await loadWait(); await loadChg(); await loadCars(); await loadSends(); await loadAsks(); await loadCells(); },
  async saveSettings(x) { S.settings = x; demoSave(); await DemoAPI.recheck(); },
  async freshSettings() {}, async saveOwn(x) { if (window.__demoOwnFail) throw new Error('시험: 저장 실패'); S.settings = x; demoSave(); },   // 시험용 손잡이: window.__demoOwnFail
  async outsOfJobs(ids) { if (window.__demoOutsFail) throw new Error('시험: 기록 실패'); return (S.outs || []).filter(x => ids.includes(x.job_id)).map(x => ({ ...x })); },   // 시험용 손잡이: window.__demoOutsFail
  async outAdd(o) {   // 서버 ship_slip_out_add 와 같은 규칙
    if (window.__demoOutsFail) throw new Error('시험: 기록 실패');
    S.outs = S.outs || []; const mine = S.outs.filter(x => x.job_id === o.job_id && x.item_key === o.item_key), last = mine.sort((a, b) => b.rev - a.rev || String(b.created_at).localeCompare(String(a.created_at)))[0];
    const rev = last && last.rev >= o.rev && canon(last.content) !== canon(o.content) ? last.rev + 1 : o.rev;
    OUT_T = Math.max(Date.now(), OUT_T + 1); S.outs.push({ ...o, rev, created_at: new Date(OUT_T).toISOString() }); demoSave(); return rev;
  },
  async filesOfJobs(ids) { if (window.__demoFilesFail) throw new Error('시험: 저장 실패'); return (S.files || []).filter(x => ids.includes(x.job_id)).map(x => ({ ...x })); },   // 시험용 손잡이: window.__demoFilesFail
  async fileAdd(o) {   // 서버 ship_slip_file_add 와 같은 규칙(자료는 저장 안 함)
    if (window.__demoFilesFail) throw new Error('시험: 저장 실패');
    S.files = S.files || []; const j = S.jobs.find(x => x.id === o.job_id && !x.removed); if (!j) throw new Error('건이 없습니다');
    let f = S.files.find(x => x.job_id === o.job_id && x.item_key === o.item_key && x.rev === o.rev);
    if (f && !['실패', '취소'].includes(f.status)) return f.status;
    if (!((S.settings || {}).slip || {}).enabled) return '꺼짐';
    if (arrived(j)) return '지난 건';
    const { data, ...row } = o; OUT_T = Math.max(Date.now(), OUT_T + 1); const at = new Date(OUT_T).toISOString();
    S.files = S.files.filter(x => x !== f); f = { ...row, id: 'f' + OUT_T, status: '대기', reasons: [], out_name: null, out_folder: null, mode: null, created_at: at, updated_at: at }; S.files.push(f);
    S.files.forEach(x => { if (x.job_id === j.id && ['대기', '실패'].includes(x.status) && fileOver(j, x, f)) x.status = '취소'; });
    (S.slips || []).forEach(x => { if (x.job_id === j.id && ['요청됨', '처리중', '빈 칸 있음', '준 결정 필요', '실패'].includes(x.status) && (/^[*~]$/.test(o.item_key) || o.items.includes(x.item_key))) { x.status = '취소'; x.reasons = [BY_APP]; } });
    demoSave(); return '대기';
  },
  async works() { if (window.__demoWorks) return window.__demoWorks(); const n = Date.now(), next = new Date((Math.floor(n / 300e3) + 1) * 300e3).toISOString(); return { now: new Date(n).toISOString(), checks: DEMO_LAPTOP ? [WK_PUT, '출고증'].map(kind => ({ kind, at: new Date(n).toISOString(), next_at: next })) : [], works: [] }; },
  async puts() { if (window.__demoPutsFail) throw new Error('시험: 장부 상태 실패'); return (S.puts || []).map(x => ({ ...x })); },   // 시험용 손잡이: window.__demoPutsFail
  async putAsk(id, same) {   // 서버 ledger_put_request 와 같은 규칙
    if (window.__demoPutsFail) throw new Error('시험: 장부 요청 실패');
    S.puts = S.puts || []; const x = S.puts.find(y => y.job_id === id), at = new Date().toISOString();
    if (x && ['대기', '처리중', '교체중', '들어감'].includes(x.status)) return x.status;
    S.puts = S.puts.filter(y => y !== x).concat({ job_id: id, status: '대기', reasons: [], look: [], same_ok: (same || []).filter(t => x && x.look.includes(t)), result: null, mode: null, changed: false, cancel_requested: false, requested_at: at, updated_at: at }); demoSave(); return '대기';
  },
  async autoList() { if (window.__demoAutoFail) throw new Error('시험: 못 읽음'); return JSON.parse(JSON.stringify({ since: '2026-12-31', rows: [], ...(window.__demoAuto || {}), on: !!S.autoOn })); },   // 시험용 손잡이: window.__demoAuto = {since, rows}
  async autoSwitch(on) { S.autoOn = on; demoSave(); return on; },
  async alertList() { if (!window.__demoAlert) throw new Error('시험: 068 없음'); return JSON.parse(JSON.stringify({ at: new Date().toISOString(), key: null, devices: [], rows: [], ...window.__demoAlert })); },   // 시험용 손잡이: window.__demoAlert = {at, key, devices, rows}, window.__demoPush = 서비스워커 흉내
  async alertMute(id, on) { const x = window.__demoAlert.rows.find(y => y.id === id); x.mute = on; return true; },
  async pushOn(e, k, a, name) { const l = window.__demoAlert.devices = window.__demoAlert.devices || [], o = l.find(x => x.end === e.slice(-24)); if (o) Object.assign(o, { off: false, err: null }); else l.push({ id: 'd' + (l.length + 1), name, end: e.slice(-24), ok_at: null, err: null, off: false }); return 'd'; },
  async pushOff(id) { Object.assign(window.__demoAlert.devices.find(x => x.id === id), { off: true, err: null }); return true; }, async pushTest(id) { (window.__demoTests = window.__demoTests || []).push(id); return true; },
  async putPick(id, ask, v) { const x = (S.puts || []).find(y => y.job_id === id); demoPick(x, ask, v); demoSave(); return '대기'; },   // 서버 ledger_put_pick 과 같은 규칙
  async dayPick(id, ask, v) { demoPick((S.days || []).find(y => y.id === id), ask, v); demoSave(); return '대기'; },
  async putCancel(id) { const x = (S.puts || []).find(y => y.job_id === id); if (x && x.status === '처리중') x.cancel_requested = true; else if (x && ['대기', '확인 필요', '실패'].includes(x.status)) x.status = '취소'; demoSave(); return x && x.status; },
  async putView(id) { if (window.__demoPutsFail) throw new Error('시험: 미리보기 실패'); return window.__demoPutView === undefined ? demoPutView(id) : window.__demoPutView; },   // 시험용 손잡이: window.__demoPutView
  async putFile(id, i) { return window.__demoPutFile || { name: ['1. 가짜 월별.xlsx', '3. 가짜 총출고.xlsx'][i], data: btoa('PK 시험'.replace(/[^\x00-\x7f]/g, '')) }; },
  async closes() { if (window.__demoCloseFail) throw window.__demoCloseFail; return JSON.parse(JSON.stringify(window.__demoClose || { mode: '끔', months: [], books: [], picks: [] })); },   // 월말결산(설계 113). 시험용 손잡이: window.__demoClose
  async closePick(key, row, name) { const c = window.__demoClose; c.picks = c.picks.filter(x => x.key !== key); if (row) c.picks.unshift({ key, to: row, name, at: new Date().toISOString() }); return DemoAPI.closes(); },
  async closeCut(month, sheet, l) { const c = window.__demoClose, f = x => !(x.month === month && x.sheet === sheet); if (window.__demoCutFail) throw window.__demoCutFail; c.cuts = (c.cuts || []).filter(f); c.plains = (c.plains || []).filter(f); if (l) c.cuts.push({ sheet, month, day: l[0], nth: l[1], kg: l[2] }); else c.plains.push({ sheet, month }); return DemoAPI.closes(); },
  async closeForce(month, book, rev, keys) { const x = window.__demoClose.books.find(y => y.month === month && y.book === book); if (x.rev !== rev) throw new Error('그 사이 바뀌었어요. 새로 고친 뒤 다시 눌러 주세요'); x.force = [...new Set([...(x.force || []), ...keys])]; x.status = '대기'; x.rev++; return DemoAPI.closes(); },
  async mapExtra() { if (window.__demoExtraFail) throw window.__demoExtraFail; return JSON.parse(JSON.stringify(window.__demoExtra || { works: [], fresh: [] })); },
  async fileKnown(rel) { const x = window.__demoExtra; x.fresh = x.fresh.filter(f => f.rel !== rel); return DemoAPI.mapExtra(); },
  async matches() { if (window.__demoMatchFail) throw window.__demoMatchFail; return { files: window.__demoFolder || [], at: new Date().toISOString(), seen: new Date().toISOString(), match: JSON.parse(JSON.stringify(S.match || {})) }; },
  async matchSet(key, rel, was, seen) { const m = S.match = S.match || {}, o = m[key]; if (window.__demoMatchSetFail) throw new Error('시험: 저장 실패'); if ((o ? o.rel : null) !== (seen || null)) throw new Error('다른 화면에서 이 짝이 먼저 바뀌었습니다. 다시 열어 확인해 주세요'); if (rel) m[key] = { rel, was: was || (o && o.was) || null, at: new Date().toISOString() }; else delete m[key]; demoSave(); return DemoAPI.matches(); },
  async shotList() { if (window.__demoShotsFail) throw new Error('시험: 목록 실패'); return window.__demoShots || BK_SEED().filter(b => b.is_primary).map(b => ({ rel: b.rel_path, name: b.file_name, tag: null, size: 1, has: true, why: null, file_at: b.updated_at, sheets: b.map.sheets.filter(x => !x.hidden).map((x, i) => ({ sheet: x.sheet, key: null, at: null, why: '시험 모드에는 엑셀 그림이 없어요', fresh: false, on: !i })) })); },   // 시험용 손잡이: window.__demoShots · __demoShotGet
  async shotGet(rel, key) { return window.__demoShotGet ? window.__demoShotGet(rel, key) : { name: '예시.xlsx', data: btoa('PK demo') }; },
  async putMark(id) { const x = (S.puts || []).find(y => y.job_id === id); if (x) x.status = '이미 있음'; demoSave(); },
  async makerFiles() { if (window.__demoVcFail) throw window.__demoVcFail; return (window.__demoVc || []).filter(x => !x.hid).map(({ data, ...x }) => x).sort((a, b) => a.at < b.at ? 1 : -1); },   // 거래처 명세(설계 95). 시험용 손잡이: window.__demoVc
  async makerGet(id) { const x = (window.__demoVc || []).find(y => y.id === id); return x ? { name: x.name, sha: x.sha, data: x.data } : null; }, async makerHide(id) { (window.__demoVc || []).find(y => y.id === id).hid = true; return true; },
  async makerPut(x) { const l = window.__demoVc = window.__demoVc || [], o = l.find(y => y.sha === x.sha), at = new Date(Date.now() + l.length).toISOString(); if (o) { const had = !o.hid; Object.assign(o, { at, hid: false, name: x.name }); return { id: o.id, had }; } l.push({ ...x, id: 'v' + (l.length + 1), size: atob(x.data).length, at }); return { id: l.at(-1).id, had: false }; },
  async mpList() { if (window.__demoMpFail) throw window.__demoMpFail; return (window.__demoMp || []).filter(x => !x.hid).map(({ data, ...x }) => JSON.parse(JSON.stringify(x))).sort((a, b) => a.at < b.at ? 1 : -1); },   // 거래명세서 PDF(설계 127). 시험용 손잡이: window.__demoMp
  async mpGet(id) { const x = (window.__demoMp || []).find(y => y.id === id); return x ? { name: x.name, sha: x.sha, data: x.data } : null; }, async mpHide(id) { (window.__demoMp || []).find(y => y.id === id).hid = true; return true; },
  async mpPut(x) { const l = window.__demoMp = window.__demoMp || [], o = l.find(y => y.sha === x.sha && y.maker === x.maker), at = new Date(Date.now() + l.length).toISOString(), v = { name: x.name, month: x.month.slice(0, 7), parsed: x.parsed, at, hid: false }; if (o) { const had = !o.hid; Object.assign(o, v); return { id: o.id, had }; } l.push({ maker: x.maker, sha: x.sha, data: x.data, size: atob(x.data).length, id: 'mp' + (l.length + 1), ...v }); return { id: l.at(-1).id, had: false }; },
  async rawList() { const o = window.__demoRp; if (!o) return { mode: '끔', rows: [] }; if (o.fail) throw o.fail; return JSON.parse(JSON.stringify({ mode: o.mode, rows: o.rows.map(({ data, ...x }) => x).sort((a, b) => a.month < b.month ? 1 : -1) })); },   // 공장 월말 PDF(설계 97). 시험용 손잡이: window.__demoRp = {mode, rows}
  async rawGet(id) { const x = window.__demoRp.rows.find(y => y.id === id); return x ? { name: x.name, sha: x.sha, data: x.data } : null; },
  async rawPut(x) { const o = window.__demoRp, at = new Date().toISOString(), y = o.rows.find(z => z.month === x.month); if (y && ['들어감', '교체중'].includes(y.status)) throw new Error(y.status === '들어감' ? '이미 장부에 적은 달이에요' : '지금 장부에 적는 중이에요'); const row = { id: y ? y.id : 'rp' + x.month, name: x.name, sha: x.sha, data: x.data, size: x.data.length * .75, month: x.month, parsed: x.parsed, want: null, status: '대기', rev: y ? y.rev + 1 : 1, reasons: [], result: null, at, updated_at: at }; if (y) Object.assign(y, row); else o.rows.push(row); return { id: row.id, rev: row.rev, status: row.status }; },
  async rawPick(id, rev, p) { const x = window.__demoRp.rows.find(y => y.id === id); if (x.rev !== rev) throw new Error('그 사이 바뀌었어요. 새로 고친 뒤 다시 눌러 주세요'); const w = {}; if (p.use) w.use = p.use; if (p.sand) w.sand = true; Object.assign(x, { want: Object.keys(w).length ? w : null, status: p.skip ? '안 적기' : '대기', rev: rev + 1, reasons: [], updated_at: new Date().toISOString() }); return { status: x.status, rev: x.rev }; },
  async days() { if (window.__demoDaysFail) throw new Error('시험: 생산일보 실패'); return { mode: (((S.settings || {}).ledger || {}).day) || '끔', mode2: (((S.settings || {}).ledger || {}).book2 || {}).mode || '끔', rows: (S.days || []).filter(x => x.status !== '취소' || x.kind === '출고').map(x => ({ ...x })) }; },   // 서버 ledger_day_* 와 같은 규칙. 시험용 손잡이: window.__demoDaysFail
  async dayAdd(rows) { if (window.__demoDaysFail) throw new Error('시험: 생산 적기 실패'); S.days = S.days || []; let n = 0; rows.forEach(r => { if (S.days.some(x => x.id === r.id)) return; n++; S.days.push({ ...r, kind: '생산', job_id: null, status: '대기', reasons: [], look: [], result: null, updated_at: new Date().toISOString() }); }); demoSave(); if (window.__demoDayCut) { window.__demoDayCut = false; throw new Error('시험: 답이 끊김'); } return n; },
  async daySet(id, st, o) { const x = (S.days || []).find(y => y.id === id); Object.assign(x, { status: st, reasons: [], look: [], result: null, updated_at: new Date().toISOString() }, o || {}); demoSave(); return st; },
  async dayCancel(id) { return this.daySet(id, '취소'); }, async dayMark(id) { return this.daySet(id, '이미 있음'); }, async dayAsk(id, same, asis) { return this.daySet(id, '대기', { same_ok: same, as_is: asis }); },
  async dayView(id) { return demoPutView(id); }, async dayFile(id, i) { return this.putFile(id, i); },
  async putAlone(id, own) { const x = (S.puts || []).find(y => y.job_id === id); Object.assign(x, { status: '대기', reasons: [], look: [], result: null, skip_day: true, day_own: !!own }); demoSave(); return '대기'; },
  // 서버 ledger_fix_* 와 같은 규칙을 줄인 것. 시험용 손잡이: window.__demoFixFail
  async fixes() { if (window.__demoFixFail) throw new Error('시험: 고치기 없음'); return { mode: ((S.settings || {}).ledger || {}).fix || '끔', need: (S.fixNeed || []).map(x => ({ ...x })), rows: (S.fixes || []).filter(x => !['취소', '그대로 둠'].includes(x.status)).map(x => ({ ...x })) }; },
  fixSet(find, o) { S.fixes = S.fixes || []; let x = S.fixes.find(find); if (!x) S.fixes.push(x = { id: newId() }); Object.assign(x, { reasons: [], look: [], result: null, updated_at: new Date().toISOString() }, o); demoSave(); return x.status; },
  async fixAsk(id) { const n = (S.fixNeed || []).find(x => x.job_id === id); if (!n) throw new Error('장부와 달라진 것이 없습니다'); return this.fixSet(x => x.job_id === id, { job_id: id, act: n.need === '고치기' ? '고치기' : '빼기', status: '대기' }); },
  async fixKeep(id) { S.fixNeed = (S.fixNeed || []).filter(x => x.job_id !== id); return this.fixSet(x => x.job_id === id, { job_id: id, status: '그대로 둠' }); },
  // 서버 ledger_product_* 와 같은 규칙을 줄인 것. 시험용 손잡이: window.__demoNpFail(실패), __demoNpCut(들어갔는데 답이 끊김), __demoNpNone(서버 049 없음)
  async products() { if (window.__demoNpNone) throw new Error('Could not find the function public.ledger_product_list'); return { mode: ((S.settings || {}).ledger || {}).product || '끔', rows: (S.products || []).filter(x => x.status !== '취소').map(x => ({ ...x })), edits: (S.bookEdits || []).map(x => ({ ...x })) }; },
  async productPut(p) {
    if (window.__demoNpFail) throw new Error('시험: 새 제품 실패'); S.products = S.products || []; const book = p.book || ((curSettings().ledger || {}).companies || [])[0] || '첫 회사', x = S.products.find(y => y.book === book && y.factory === p.factory && npKey(y.name) === npKey(p.name) && y.status !== '취소'); if (x) throw new Error(`${x.name} 은(는) 이미 넣는 중이에요`);
    const at = new Date().toISOString(); S.products.push({ id: newId(), ...p, book, status: '대기', by_hand: false, reasons: [], result: null, mode: null, at, updated_at: at, done_at: null }); demoSave(); if (window.__demoNpCut) { window.__demoNpCut = false; throw new Error('Failed to fetch'); }
  },
  async productCancel(id) { const x = (S.products || []).find(y => y.id === id); if (!x || ['교체중', '들어감', '취소'].includes(x.status)) throw new Error('이미 엑셀에 넣는 중이거나 끝났어요'); x.status = '취소'; demoSave(); },
  async productRetry(id) { const x = (S.products || []).find(y => y.id === id); if (!x || !['확인 필요', '실패', '사본만'].includes(x.status)) throw new Error('다시 할 것이 없습니다'); Object.assign(x, { status: '대기', reasons: [], result: null }); demoSave(); },
  async productKnow(id, i, p) { const e = (S.bookEdits || []).find(y => y.id === id), it = e && e.items[i]; if (!it || !it.product) throw new Error('제품 시트를 찾지 못했습니다'); const at = new Date().toISOString(); (S.products = S.products || []).push({ id: newId(), book: e.book, factory: it.factory, ...p, bags: null, status: '들어감', by_hand: true, reasons: [], result: { sheet: it.sheet }, mode: '실제', at, updated_at: at, done_at: at }); demoSave(); },
  async bookSeen(ids) { (S.bookEdits || []).forEach(x => { if (ids.includes(x.id)) x.seen_at = new Date().toISOString(); }); demoSave(); },
  // 서버 ledger_cell_* 와 같은 규칙을 줄인 것
  async cells() { return { mode: ((S.settings || {}).ledger || {}).fix || '끔', rows: (S.cells || []).filter(x => x.status !== '취소').map(x => JSON.parse(JSON.stringify(x))).sort((a, b) => b.updated_at.localeCompare(a.updated_at)) }; },
  async cellPut(p) {
    S.cells = S.cells || []; const x = S.cells.find(y => y.rel === p.rel && y.sheet === p.sheet && !['취소', '들어감'].includes(y.status)), cs = { ...(x || {}).cells }, at = new Date().toISOString(); if (x && x.status === '교체중') throw new Error('지금 엑셀에 넣는 중이에요. 끝난 뒤에 다시 고쳐 주세요');
    for (const [a, c] of Object.entries(p.cells)) { const near = p.near[a.replace(/^[A-Z]+/, '')]; if (!Array.isArray(near) || near.length !== 3) throw new Error('앞뒤 글이 없습니다'); if ((c.was ?? null) === (c.now ?? null)) delete cs[a]; else cs[a] = c; }
    const none = !Object.keys(cs).length; if (none && !x) throw new Error('달라진 것이 없습니다'); if (x) Object.assign(x, none ? { status: '취소' } : { cells: cs, status: '대기', reasons: [], result: null, updated_at: at }); else S.cells.push({ id: newId(), rel: p.rel, sheet: p.sheet, cells: cs, near: p.near, status: '대기', reasons: [], result: null, mode: null, at, updated_at: at, done_at: null }); demoSave();
  },
  async cellCancel(id) { (S.cells || []).find(x => x.id === id).status = '취소'; demoSave(); }, async cellRetry(id) { Object.assign((S.cells || []).find(x => x.id === id), { status: '대기', reasons: [], result: null }); demoSave(); },
  // 서버 ledger_edit_* 와 같은 규칙을 줄인 것
  async edits() { return { mode: ((S.settings || {}).ledger || {}).fix || '끔', rows: (S.edits || []).filter(x => x.status !== '취소').map(x => ({ ...x })) }; },
  async editPut(p) {
    S.edits = S.edits || []; const T = v => String(v ?? '').replace(/\s+/g, ' ').trim(), id = JSON.stringify(p.key), x = S.edits.find(y => JSON.stringify(y.key) === id && !['취소', '들어감'].includes(y.status)); if (x && x.status === '교체중') throw new Error('지금 엑셀에 넣는 중이에요. 끝난 뒤에 다시 고쳐 주세요');
    const sets = { ...(x || {}).sets, ...p.sets }, was = { ...p.was, ...(x || {}).was }; for (const f of Object.keys(sets)) { sets[f] = T(sets[f]); if (/^[=＝]/.test(sets[f])) throw new Error('= 로 시작하는 글은 못 넣어요'); if (sets[f] === T(was[f])) delete sets[f]; } for (const f of Object.keys(was)) if (!(f in sets)) delete was[f];
    const at = new Date().toISOString(), none = !Object.keys(sets).length; if (none && !x) throw new Error('달라진 것이 없습니다'); if (x) Object.assign(x, none ? { status: '취소' } : { sets, was, status: '대기', reasons: [], result: null, updated_at: at }); else S.edits.push({ id: newId(), kind: p.kind, key: p.key, was, sets, status: '대기', reasons: [], result: null, mode: null, at, updated_at: at, done_at: null }); demoSave();
  },
  async editCancel(id) { (S.edits || []).find(x => x.id === id).status = '취소'; demoSave(); }, async editRetry(id) { Object.assign((S.edits || []).find(x => x.id === id), { status: '대기', reasons: [], result: null }); demoSave(); },
  async putWith(id, no, note, ok) { const s = await this.putAsk(id, ok), x = (S.puts || []).find(y => y.job_id === id); if (x) { x.picks = { ...(no ? { 번호: no } : {}), ...(note != null ? { 비고: note } : {}) }; demoSave(); } return s; },
  async fixCancel(id) { return this.fixSet(x => x.id === id, { status: '취소' }); }, async fixRetry(id, ok) { return this.fixSet(x => x.id === id, { status: '대기', same_ok: ok }); },
  async fixPick(id, ask, v) { demoPick((S.fixes || []).find(y => y.id === id), ask, v); demoSave(); return '대기'; },
  async fixDay(id, row) { const x = (S.days || []).find(y => y.id === id); if (window.__demoFixFail) throw new Error('시험: 고치기 없음'); if (x.status !== '들어감') return this.daySet(id, row ? '대기' : '취소', row || {}); return this.fixSet(y => y.day_id === id, { day_id: id, act: row ? '고치기' : '빼기', new_row: row, status: '대기' }); },
  async fixView(id) { return demoPutView(id); }, async fixFile(id, i) { return this.putFile(id, i); },
  async freights() { if (window.__demoFrFail) throw new Error('시험: 운반비 실패'); const g = (S.settings || {}).ledger || {}; return { mode: (g.freight_since && g.freight) || '끔', since: g.freight_since || null, rows: (S.freights || []).map(x => ({ ...x })) }; },   // 서버 ledger_freight_* 와 같은 규칙. 시험용 손잡이: window.__demoFrFail
  async freightCar(id, car) { if (window.__demoFrFail) throw new Error('시험: 차량 적기 실패'); const x = (S.freights || []).find(y => y.id === id); x.car = car.no || car.tons || car.sub ? car : null; demoSave(); return '대기'; },
  async freightAsk(id) { const x = (S.freights || []).find(y => y.id === id); Object.assign(x, { status: '대기', reasons: [] }); demoSave(); return '대기'; },
  async freightView(id) { return demoPutView(id); }, async freightFile(id, i) { return this.putFile(id, i); },
  async marks() { if (window.__demoMkFail) throw new Error('시험: 못 읽음'); const rows = window.__demoMarks || []; return { unseen: rows.filter(x => !x.seen).length, rows: rows.map(x => ({ ...x })) }; },   // 시험용 손잡이: window.__demoMarks
  async marksSeen(at) { if (window.__demoMkFail) throw new Error('시험: 못 적음'); (window.__demoMarks || []).forEach(x => { if (x.at <= at) x.seen = true; }); return 1; },
  async plants() { if (window.__demoPlFail) throw new Error('시험: 공장 장부 실패'); const g = (S.settings || {}).ledger || {}; return { mode: (g.plant_since && g.plant) || '끔', since: g.plant_since || null, rows: (S.plants || []).map(x => ({ ...x })) }; },   // 서버 ledger_plant_* 와 같은 규칙. 시험용 손잡이: window.__demoPlFail
  async plantSet(id, o) { if (window.__demoPlFail) throw new Error('시험: 공장 장부 실패'); Object.assign((S.plants || []).find(y => y.id === id), { reasons: [], look: [], ...o }); demoSave(); return o.status; },
  async plantAsk(id) { return this.plantSet(id, { status: '대기' }); }, async plantOk(id, ok) { return this.plantSet(id, { status: '대기', ok }); }, async plantMark(id) { return this.plantSet(id, { status: '이미 있음', own: false }); },
  async plantView(id) { return demoPutView(id); }, async plantFile(id, i) { return this.putFile(id, i); },
  async journals() { if (window.__demoJnFail) throw new Error('시험: 일지 실패'); const g = (S.settings || {}).ledger || {}; return { mode: (g.journal_since && g.journal) || '끔', since: g.journal_since || null, ins: (S.ins || []).filter(x => !x.gone).map(x => ({ ...x })), rows: (S.journals || []).map(x => ({ ...x })) }; },   // 서버 ledger_journal_* 와 같은 규칙. 시험용 손잡이: window.__demoJnFail
  async inAdd(rows) { if (window.__demoJnFail) throw new Error('시험: 입고 적기 실패'); S.ins = S.ins || []; let n = 0; rows.forEach(r => { if (S.ins.some(x => x.id === r.id)) return; n++; S.ins.unshift({ ...r }); }); demoSave(); if (window.__demoInCut) { window.__demoInCut = false; throw new Error('시험: 답이 끊김'); } return n; },
  async inEdit(id, r, at) { if (window.__demoJnFail) throw new Error('시험: 고치기 실패'); const x = (S.ins || []).find(y => y.id === id); if (!x || x.gone) throw new Error('이미 지운 입고예요'); if (['day', 'factory', 'item', 'maker', 'qty', 'unit', 'memo', 'kind'].every(k => (x[k] || '') === (r[k] || ''))) return false; if ((x.at || null) !== (at || null)) throw new Error('그 사이 이 입고가 바뀌었어요. 새로 읽은 내용을 보고 다시 고쳐 주세요'); Object.assign(x, r, { at: new Date().toISOString() }); demoSave(); return true; },
  async inTasks() { if (window.__demoInqFail) throw new Error('시험: 업무비서 입고 실패'); return S.inq ? JSON.parse(JSON.stringify(S.inq)) : { on: false, asks: [], from: {} }; },   // 서버 ledger_in_tasks_* 의 모양만(셈은 서버에)
  async inTask(task, key, act, look, row) { const x = S.inq.asks.find(y => y.task === task && y.key === key); if (!x || x.look !== look) throw new Error('그 사이 업무비서 내용이 바뀌었어요. 새로 읽은 내용을 보고 다시 눌러 주세요'); if (act === '적기') { await this.inAdd([row]); S.inq.from[row.id] = true; } S.inq.asks = S.inq.asks.filter(y => y !== x); (window.__demoInAct = window.__demoInAct || []).push(act); demoSave(); return true; },
  async inDrop(id) { const x = (S.ins || []).find(y => y.id === id); if (x) x.gone = true; demoSave(); return !!x; },
  // 비서: 시험용 손잡이 window.__demoHp = {on, ask(body) → 답}. 없으면 069 전과 같은 화면
  async hpList() { const h = window.__demoHp; if (!h) throw new Error('시험: 비서 없음'); const l = (S.talks || []).filter(x => !x.gone), t = l.length ? l[l.length - 1].talk : null; return { on: !!h.on, left: h.left ?? 150, talk: t, rows: l.filter(x => x.talk === t).map(x => JSON.parse(JSON.stringify(x))) }; },
  async hpAdd(talk, rows) { if (window.__demoHp.cut) throw new Error('시험: 끊김'); S.talks = (S.talks || []).concat(rows.map(r => ({ ...JSON.parse(JSON.stringify(r)), talk, at: new Date().toISOString() }))); demoSave(); return rows.length; }, async hpSet(id, body, data) { const x = (S.talks || []).find(y => y.id === id); if (x) { x.body = body; x.data = JSON.parse(JSON.stringify(data)); } demoSave(); return !!x; }, async hpWipe(talk) { (S.talks || []).forEach(x => { if (x.talk === talk) x.gone = true; }); demoSave(); return 1; }, async hpSwitch(on) { window.__demoHp.on = on; return on; }, async hpAsk(body) { return window.__demoHp.ask(JSON.parse(JSON.stringify(body))); },
  async journalAsk(id) { const x = (S.journals || []).find(y => y.id === id); Object.assign(x, { status: '대기', reasons: [] }); demoSave(); return '대기'; },
  async journalView(id) { return demoPutView(id); }, async journalFile(id, i) { return this.putFile(id, i); },
  async learnView() {   // 기억(설계 33). 시험용 손잡이: window.__demoLearn(가짜 자료 넣기), window.__demoLearnFail
    if (window.__demoLearnFail) throw new Error('시험: 기억 실패');
    if (window.__demoLearn) { S.learn = window.__demoLearn; window.__demoLearn = null; demoSave(); }
    return JSON.parse(JSON.stringify({ rules: [], uses: [], asks: [], ...(S.learn || {}), mode: ((S.settings || {}).learn || {}).mode || '끔' })); },
  async learnAnswer(id, yes) { const L = S.learn, my = L.asks.filter(x => x.job_id === id); L.asks = L.asks.filter(x => x.job_id !== id);
    if (yes) my.forEach((x, i) => L.rules.unshift({ id: 'r' + Date.now() + i, field: x.field, scope_text: x.where, from_text: x.from, to_text: x.to, status: '씀', used: 0 })); demoSave(); return my.length; },
  async learnSet(id, on) { const x = S.learn.rules.find(y => y.id === id); if (!x) throw new Error('그 기억이 없습니다'); x.status = on ? '씀' : '끔'; x.off_reason = on ? null : '준이 지움'; demoSave(); },
  async learnUndo(id) { const L = S.learn, u = L.uses.find(x => x.id === id), j = u && S.jobs.find(x => x.id === u.job_id); if (!u) return; const o = u.ref === j.id ? j : j.items.find(x => x.id === u.ref); o[u.field] = u.before || null;
    L.uses = L.uses.filter(x => x !== u); const x = L.rules.find(y => y.id === u.rule_id); if (x) { x.status = '끔'; x.off_reason = '준이 되돌림'; } demoSave(); },
  async slipFacts() { if (window.__demoFacts instanceof Error) throw window.__demoFacts; return window.__demoFacts || []; },
  async slipAi() { if (window.__demoAi instanceof Error) throw window.__demoAi; return window.__demoAi || { st: '아직' }; },
  async slipAgain() { window.__demoAi = { st: '아직' }; },
  // 카톡방 바로 보내기(설계 60). 시험용 손잡이: window.__demoTalk { room, note, rows }
  async talkView(id) { const T = window.__demoTalk; if (T instanceof Error) throw T; if (!T) return { room: null }; return { room: T.room, host: T.note ? { note: T.note } : null, rows: (T.rows || []).filter(x => x.job === id).map(x => ({ ...x })) }; },
  async talkAdd(o) { const T = window.__demoTalk, was = T.rows.find(x => x.job === o.job_id && x.key === o.item_key && x.kind === o.kind && ['보냄', '확인 필요'].includes(x.status)); (T.adds = T.adds || []).push(o); if (T.fail) throw new Error(T.fail);
    if (was && !o.again) return { again: was.at, was: was.status }; T.rows.unshift({ id: o.id, job: o.job_id, key: o.item_key, kind: o.kind, rev: o.rev, status: '대기', at: new Date().toISOString(), content: o.content }); return { id: o.id, status: '대기' }; },
  async talkCancel(id) { const x = [window.__demoTalk, window.__demoBookTalk].flatMap(t => (t && t.rows) || []).find(y => y.id === id); if (x.status === '대기') x.status = '취소'; return x.status; },
  async talkAnswer(id, yes) { const x = [window.__demoTalk, window.__demoBookTalk].flatMap(t => (t && t.rows) || []).find(y => y.id === id); x.status = yes ? '보냄' : '실패'; return x.status; },
  async bookTalk() { const T = window.__demoBookTalk; if (T instanceof Error) throw T; if (!T) return { room: null, rows: [] }; return { room: T.room, host: T.note ? { note: T.note } : null, rows: (T.rows || []).map(x => ({ ...x })) }; },
  async bookTalkAdd(o) { const T = window.__demoBookTalk, was = T.rows.find(x => x.rel === o.rel && x.file_at === o.file_at && ['보냄', '확인 필요'].includes(x.status)); (T.adds = T.adds || []).push(o); if (T.fail) throw new Error(T.fail);
    if (was && !o.again) return { again: was.at, was: was.status }; T.rows.unshift({ id: o.id, rel: o.rel, file_at: o.file_at, room: T.room, status: '대기', at: new Date().toISOString() }); return { id: o.id, status: '대기' }; },
  async slipPass(id, what, why) { (S.passes = S.passes || []).push({ id, what, why }); },
  async pastJobs() { return S.jobs.filter(x => !x.removed).map(x => ({ ...x })); },
  async slipsOfJobs(ids) { return (S.slips || []).filter(x => ids.includes(x.job_id)).map(x => ({ ...x })); },
  async saveJob(job, patch, items) {
    const j = S.jobs.find(x => x.id === job.id);
    const old = j.items || []; Object.assign(j, patch); if (items) j.items = items.map(({ as_typed, ...i }) => as_typed ? { ...i, user_edited: [SlipMake.AS_TYPED] } : i).map(i => demoBook(i, old.find(o => o.id && o.id === i.id)));
    demoSave();
  },
  // 말통 장부 이름(설계 109). 서버 ledger_item_name_set 과 같은 규칙. 시험용 손잡이: window.__demoBnFail
  async bookName(o) {
    await new Promise(r => setTimeout(r, 5)); if (window.__demoBnFail) throw new Error('시험: 저장 실패'); const x = S.jobs.flatMap(j => j.items || []).find(y => y.id === o.id);
    if (!x || x.product !== o.product || (x.lid_color || '') !== (o.lid || '') || (x.book_name || null) !== (o.was || null) || (x.label === '무지') !== (o.label === '무지')) throw new Error('그 사이 이 품목이 바뀌었습니다. 다시 열어 확인해 주세요');
    S.ln = S.ln || LN_SEED(); let n = 0; const k = wetKey(x), C = S.colors = S.colors || {};
    if (o.name && !S.ln.names.some(y => y.kind === '제품' && y.name === o.name)) { if (!o.isNew) throw new Error('정식명에 없는 이름입니다'); const id = 'b' + Date.now(); S.ln.names.push({ id, kind: '제품', name: o.name, category: '제품', auto_input: true, status: '확정', note: '' }); S.ln.aliases.push({ alias: o.name, name_id: id, approved_by: '준' }); }
    x.book_name = o.name || null; x.book_ask = demoAskName(x).book_ask;
    if (o.keep && k) { if (!o.name) delete C[k]; else { C[k] = o.name; const two = in2(S.jobs.find(j => (j.items || []).includes(x))); S.jobs.forEach(j => (j.items || []).forEach(y => { if (y !== x && in2(j) === two && !y.book_name && wetKey(y) === k && !(S.puts || []).some(p => p.job_id === j.id)) { y.book_name = o.name; y.book_ask = false; n++; } })); } }
    demoSave(); return { name: x.book_name, n }; },
  async savePrint(id, key, e) { if (window.__demoPrintFail) throw new Error('시험: 저장 실패'); const j = S.jobs.find(x => x.id === id), p = { ...(j.slip_print || {}) }; if (e) p[key] = JSON.parse(JSON.stringify(e)); else delete p[key]; j.slip_print = p; demoSave(); },
  async savePlt(id, rows) { if (window.__demoPltFail) throw new Error('시험: 저장 실패'); const j = S.jobs.find(x => x.id === id);
    for (const r of rows) { const x = j && j.items.find(y => y.id === r.id && y.qty === r.qty && y.unit === r.unit && (y.pallets ?? null) === r.was); if (!x) throw Object.assign(new Error(r.name), { stale: true }); x.pallets = r.pallets; r.done = true; } demoSave(); },
  async removeJob(id) {   // 서버 ship_job_remove 와 같은 규칙
    const j = S.jobs.find(x => x.id === id); if (!j) throw new Error('건이 없습니다'); j.removed = new Date().toISOString();
    (S.slips || []).filter(x => x.job_id === id).forEach(x => { if (x.status === '저장중') x.cancel_requested = true; else if (!['만들어짐', '취소'].includes(x.status)) x.status = '취소'; }); demoSave();
  },
  async restoreJob(id) { const j = S.jobs.find(x => x.id === id); if (j) delete j.removed; demoSave(); },
  async sends() { if (window.__demoSendFail) throw new Error('시험: 못 읽음'); return { on: !!S.sendOn, rows: S.sendOn ? (S.sends || []).map(x => ({ ...x })) : [] }; },   // 시험용 손잡이: S.sends(서버 답 모양). 고침을 카드로 만드는 일은 서버가 함
  async sendAnswer(id, how) { const x = (S.sends || []).find(y => y.id === id); if (!x || x.state !== '거절됨') throw new Error('그 사이 바뀌었어요. 다시 봐 주세요'); x.seen = true; (S.sendAns = S.sendAns || []).push([id, how]); demoSave(); return how; },
  async sendSwitch(on) { S.sendOn = on; demoSave(); return on; },
  // 시험용 손잡이: S.asks = 서버 ship_day_asks 의 asks 모양([{job, why:[{code, text, bulk, face, ok}]}]). 없으면 054 전 모양. __demoAskFail, __demoAskMoved
  async dayAsks() { if (window.__demoAskFail) throw new Error('시험: 못 읽음'); if (!S.asks) throw Object.assign(new Error('ship_day_asks'), { code: 'PGRST202' }); return { moved: 0, asks: JSON.parse(JSON.stringify(S.asks.filter(x => x.why.length))), twins: (S.twins || []).filter(x => !x.ok && ![x.a, x.b].some(i => (S.ins || []).some(y => y.id === i && y.gone))) }; },
  async okSet(rows, one) { if (window.__demoOkFail) throw new Error('시험: 저장 실패'); const done = [], changed = [];
    for (const r of rows) { const x = S.asks.find(y => String(y.job) === String(r.job)), w = Object.entries(r.seen).map(([c, f]) => x && x.why.find(y => y.code === c && y.face === f)); if (w.some(y => !y)) { changed.push(r.job); continue; } if (!one && w.some(y => !y.bulk)) throw new Error('하나씩 확인해야 하는 건입니다'); w.forEach(y => { y.ok = true; }); done.push(r); }
    demoSave(); return { n: done.length, done, changed }; },
  async pairOk(a, b, face, on) { if (window.__demoOkFail) throw new Error('시험: 저장 실패'); const x = (S.twins || []).find(y => y.a === a && y.b === b && y.face === face); if (!x) throw new Error('그 사이 입고가 바뀌었어요. 다시 보고 눌러 주세요'); x.ok = on; demoSave(); return true; },
  async okClear(rows) { for (const r of rows) { const x = S.asks.find(y => String(y.job) === String(r.job)); if (x) x.why.forEach(y => { if (r.seen[y.code] === y.face) y.ok = false; }); } demoSave(); return rows.length; },
  async taskChanges() { if (window.__demoChgFail) throw new Error('시험: 못 읽음'); return JSON.parse(JSON.stringify(window.__demoChg || {})); },   // 시험용 손잡이: window.__demoChg(서버 답 모양), __demoChgAns(누른 답), 칸의 to = 바꿀 값
  async taskAnswer(id, how, sig) {
    const c = window.__demoChg || {}, all = [...(c.changes || []), ...(c.removed || [])], x = all.find(y => y.job_id === id), j = S.jobs.find(y => y.id === id);
    if (!x || x.sig !== sig) throw new Error('그 사이 내용이 또 바뀌었어요. 새 내용을 다시 봐 주세요'); window.__demoChgAns = [id, how];
    if (!['그대로', '지운 채'].includes(how)) x.fields.filter(y => y.ok && !(how === '고친 칸 두기' && y.ed)).forEach(y => { j[y.f] = y.to; }); if (how === '올리기') delete j.removed;
    for (const k of ['changes', 'removed']) c[k] = (c[k] || []).filter(y => y !== x); demoSave(); return how; },
  async checkSeen(id) { const c = window.__demoChg || {}; c.ai = (c.ai || []).filter(x => x.job_id !== id); },
  async slipRequest(job, force, itemId) {
    S.slips = S.slips || [];
    const cfg = (S.settings || {}).slip || {};
    (job.items || []).forEach((it, i) => {
      const key = itemKey(job, it, i); if (itemId && key !== itemId) return;
      let x = S.slips.find(y => y.job_id === job.id && y.item_key === key);
      if (x && ['요청됨', '처리중', '저장중'].includes(x.status)) return;
      if (x && x.status === '만들어짐' && !force) return;
      const c = jobForm(job) ? { status: '취소', reasons: [APP_ONLY] } : Ship.slipCheck(job, it, cfg);
      if (!x) { x = { id: 's' + Date.now() + i, job_id: job.id, item_key: key, rev: 1 }; S.slips.push(x); } else if (x.status === '만들어짐') x.rev++;
      Object.assign(x, { status: c.status, reasons: c.reasons, stale: false, product: it.product, requested_at: new Date().toISOString(), updated_at: new Date().toISOString() });
    });
    demoSave();
  },
  async forms() { return DEMO_FORMS.map(({ product, ver, created_at, data }) => ({ product, ver, created_at, names: data.names, per: data.per, alias: data.alias })); },
  async form(product, ver) { const f = DEMO_FORMS.find(x => x.product === product && x.ver === ver); return f && f.data; },
  async saveForm(f) { DEMO_FORMS = DEMO_FORMS.filter(x => x.ver !== f.ver).concat({ ...f, created_at: new Date().toISOString() }); },
  async slipCancel(id) { const x = (S.slips || []).find(y => y.id === id); if (x && !['만들어짐', '취소'].includes(x.status)) x.status = '취소'; demoSave(); },
  async recheck() {
    const cfg = (S.settings || {}).slip || {};
    (S.slips || []).filter(x => ['준 결정 필요', '빈 칸 있음'].includes(x.status)).forEach(x => {
      const j = S.jobs.find(y => y.id === x.job_id); const i = (j.items || []).findIndex((it, k) => itemKey(j, it, k) === x.item_key);
      if (i < 0 || j.removed || arrived(j)) return; const c = jobForm(j) ? { status: '취소', reasons: [APP_ONLY] } : Ship.slipCheck(j, j.items[i], cfg); x.status = c.status; x.reasons = c.reasons;
    });
    demoSave();
  },
  async importTasks() {
    const at = () => { demoTs = Math.max(Date.now(), demoTs + 1, Date.parse(getSeen() || 0) + 1); return new Date(demoTs).toISOString(); };
    let n = 0;
    if (!S.imported) { S.imported = true; n++;
      S.jobs.push({ id: 'j4', task_id: 'd4', created_at: at(), company: '회사D', factory: null, ship_type: null, load_date: '2026-12-19', arrive_date: '2026-12-22', arrive_time: '오전 10시',
        dest_addr: '경기 예시시 예시로 3 (예시동)', items: [{ product: '제품D', use_type: '벽체', unit: '톤', qty: 6, pallets: 4, label: '있음' }] }); }
    (S.q || []).forEach(j => { S.jobs.push({ ...j, created_at: at() }); n++; }); S.q = [];
    demoSave(); return n;
  },
  async deviceRegister() { S.devices = S.devices || []; S.devices.push({ id: 'd' + Date.now(), name: '노트북', created_at: new Date().toISOString() }); demoSave(); return 'demo-' + Math.random().toString(16).slice(2); },
  async deviceRevoke(id) { const d = (S.devices || []).find(x => x.id === id); if (d) d.revoked_at = new Date().toISOString(); demoSave(); },
  async cars(ids) { if (window.__demoCars) return window.__demoCars(ids); return { rows: (S.cars || []).filter(t => ids.includes(t.id)), bad: [] }; },   // S.cars = 업무비서 tasks 줄(가짜)
  async taskWait() {   // 시험용 손잡이: window.__demoWaitFail. S.tasks = 업무비서의 생산·자동 등록 업무(가짜), mark = 서버 ship_task_marks
    if (window.__demoWaitFail) throw new Error('시험: 못 읽음'); const T = S.tasks || [], G = x => x.kind === '생산' && (x.auto ? x.mark === '올림' : !x.mark);
    return { makes: T.filter(G).map(x => ({ ...x })), autos: T.filter(x => x.auto && !x.mark).map(x => ({ ...x })), gone: T.filter(x => x.mark === '뺌').map(x => ({ ...x })) }; },
  async taskMark(id, st) { const x = (S.tasks || []).find(y => y.id === id); if (!x) throw new Error('업무비서에 이 생산·출고 업무가 없습니다'); x.mark = st || null; x.gone_at = st === '뺌' ? new Date().toISOString() : null; demoSave(); return st; },
  async taskDays(id, rows) { const x = (S.tasks || []).find(y => y.id === id); if (!x || x.mark === '적음') throw new Error(x ? '이미 적은 생산입니다' : '업무비서에서 취소되었거나 종류가 바뀐 생산입니다'); const n = await DemoAPI.dayAdd(rows); x.mark = '적음'; demoSave(); return n; },
  async names() {   // 시험용 손잡이: window.__demoLedgerFail(실패 흉내), window.__demoLedger(가짜 목록 바꾸기)
    await new Promise(r => setTimeout(r, 10)); if (window.__demoLedgerFail) throw new Error('시험: 불러오기 실패');
    if (window.__demoLedger) { S.ln = window.__demoLedger; window.__demoLedger = null; demoSave(); }
    S.ln = S.ln || LN_SEED(); return { names: S.ln.names.map(x => ({ ...x })), aliases: S.ln.aliases.map(x => ({ ...x })) }; },
  async nameFind(kind, text) {   // 시험용 손잡이: window.__demoNameHit(한 번만 이 답, wait 늦게·err 실패)
    if (window.__demoNameHit) { const h = window.__demoNameHit; window.__demoNameHit = null; if (h.wait) await new Promise(r => setTimeout(r, h.wait)); if (h.err) throw new Error('시험: 찾기 실패'); return h; }
    S.ln = S.ln || LN_SEED(); const t = String(text || '').trim(); const byId = id => S.ln.names.find(n => n.id === id);
    const hit = S.ln.aliases.find(a => byId(a.name_id).kind === kind && a.alias === t) || S.ln.aliases.find(a => byId(a.name_id).kind === kind && nkey(a.alias) === nkey(t));
    return hit ? { name_id: hit.name_id, name: byId(hit.name_id).name, status: byId(hit.name_id).status, how: hit.alias === t ? '정확' : '열쇠' } : { name_id: null, name: null, status: null, how: '없음' };
  },
  async books() {   // 시험용 손잡이: window.__demoBooksFail(목록 실패), window.__demoMapFail(지도 실패), window.__demoBooks(가짜 목록 바꾸기, 저장 안 함)
    await new Promise(r => setTimeout(r, 10)); if (window.__demoBooksFail) throw new Error('시험: 불러오기 실패');
    if (window.__demoBooks) { S.bk = window.__demoBooks; window.__demoBooks = null; }
    return (S.bk || BK_SEED()).map(({ map, ...b }) => ({ ...b })); },
  async bookMaps(q) {
    await new Promise(r => setTimeout(r, 10)); if (window.__demoMapFail) throw new Error('시험: 지도 실패');
    return (S.bk || BK_SEED()).filter(b => q.primary ? b.is_primary : b.id === q.id).map(b => ({ id: b.id, map: JSON.parse(JSON.stringify(b.map)) })); },
  async aliasAdd(row) {
    S.ln = S.ln || LN_SEED(); await new Promise(r => setTimeout(r, 30));
    if (S.ln.aliases.some(a => S.ln.names.find(n => n.id === a.name_id).kind === row.kind && nkey(a.alias) === nkey(row.alias))) { const e = new Error('duplicate key'); e.code = '23505'; throw e; }
    S.ln.aliases.push({ alias: row.alias, name_id: row.name_id, approved_by: row.approved_by }); demoSave();
  },
};

// ================= 서버 모드 =================
let sb = null, uid = null, SETTINGS = {};
// 로그인 시간이 지난 채 읽지 않기(설계 61): 로그인 없이 나갈 요청은 토큰을 기다리고, 401 이면 토큰을 다시 받아 한 번만 더 보냄. 401 은 실행 전 거절이라 두 번 저장되지 않음
let TOKP = null, TOKOFF = 0, TOKWAIT = [0, 1000, 2000, 4000];
function freshToken(used) {   // used: 서버가 거절한 토큰. 동시에 한 번만 받음
  if (Date.now() < TOKOFF) return Promise.resolve(null);
  return TOKP || (TOKP = (async () => {
    for (const ms of TOKWAIT) {
      if (ms) await new Promise(r => setTimeout(r, ms));
      try {
        let s = (await sb.auth.getSession()).data.session;
        if (s && s.access_token === used) s = (await sb.auth.refreshSession()).data.session;
        if (s && s.access_token !== used) return s.access_token;
      } catch (e) {}
    }
    TOKOFF = Date.now() + 5000; return null;
  })().finally(() => { TOKP = null; }));
}
// 대시보드는 읽기만(설계 80): 읽기 함수 넷과 로그인 갱신 말고는 보내기 전에 막음
const BOARD_RPC = ['ledger_put_states', 'ship_task_changes', 'ledger_shot_list', 'ledger_shot_get'];
function boardOk(url, how) {
  const p = new URL(url, location.href).pathname, m = /^\/rest\/v1\/rpc\/([^/]+)$/.exec(p);
  if (p.startsWith('/auth/v1/')) return p === '/auth/v1/user' && how === 'GET' || p === '/auth/v1/token' && how === 'POST' && new URL(url, location.href).searchParams.get('grant_type') === 'refresh_token';
  return (m ? BOARD_RPC.includes(m[1]) : p.startsWith('/rest/v1/') && ['GET', 'HEAD'].includes(how));
}
async function authFetch(input, init) {
  const url = String((input && input.url) || input);
  if (BOARD && !boardOk(url, String((init && init.method) || (input && input.method) || 'GET').toUpperCase())) throw new Error('대시보드는 읽기만 해요');
  if (!uid || !url.includes('/rest/v1/')) return fetch(input, init);
  const h = new Headers((init && init.headers) || {}), send = t => { h.set('Authorization', 'Bearer ' + t); return fetch(input, { ...init, headers: h }); };
  let used = String(h.get('Authorization') || '').replace(/^Bearer /, ''), res;
  if (used === CFG.anonKey) { const t = await freshToken(used); if (t) { used = t; res = await send(t); } }
  if (!res) res = await fetch(input, init);
  if (res.status !== 401) return res;
  const t = await freshToken(used);
  return t ? send(t) : res;
}
const CloudAPI = {
  async load(again) {
    const back = Math.max(PV_BACK, farNeed()), ago = n => new Date(Date.now() - n * 864e5).toISOString().slice(0, 10), since = ago(back), old = ago(PV_BACK);   // 달력을 앞으로 넘긴 만큼 더 읽음(설계 124)
    const before = ago(back + 10);   // 묶음은 상차일 기준이라 더 앞까지(14일 전 도착 건의 상차일은 그보다 앞)
    const all = async f => { const r = await f(); if (r.error || (r.data || []).length < 1000) return r; for (let n = 1000; ; n += 1000) { const q = await f().range(n, n + 999); if (q.error) return q; r.data.push(...q.data); if (q.data.length < 1000) return r; } };   // 서버는 한 번에 1000줄까지만 줌
    const [jobs, batches, texts, stage, st, slips, devs, gone] = await Promise.all([
      all(() => sb.from('ship_jobs').select('*, ship_items(*)').is('hidden_at', null).or(`arrive_date.gte.${since},arrive_date.is.null`).order('load_date').order('id')),
      all(() => sb.from('ship_batches').select('*').gte('load_date', before).order('id')),
      all(() => sb.from('ship_texts').select('*').gte('created_at', since).order('id')),
      all(() => sb.from('ship_job_stage').select('id, stage').order('id')),
      sb.from('ship_settings').select('data'),
      all(() => sb.from('ship_slips').select(SLIP_COLS).gte('requested_at', since).order('id')),
      sb.from('ship_devices').select('id, name, created_at, last_seen, revoked_at').order('created_at'),
      sb.from('ship_jobs').select('id, company, site_name, dest_addr, arrive_date, hidden_at, ship_items(product, qty, unit, line_no)').eq('hide_reason', '준 삭제').or(`arrive_date.gte.${since},arrive_date.is.null`),
    ]);
    for (const r of [jobs, batches, texts, stage, st, slips, devs, gone]) if (r.error) throw r.error;
    const mine = await CloudAPI.slipsOfJobs(jobs.data.map(j => j.id)), has = new Set(mine.map(x => x.id));   // 보이는 건의 출고증은 요청한 날과 상관없이(안 읽으면 '요청 전'으로 잘못 보임)
    D.slips = mine.concat(slips.data.filter(x => !has.has(x.id)).map(slipRow)); D.devices = devs.data;
    SETTINGS = (st.data && st.data[0] && st.data[0].data) || {}; Ship.setConfig(SETTINGS); setOwn(SETTINGS);
    D.jobs = jobs.data.map(j => ({ ...j, ...timeOf(j), past: !!j.arrive_date && j.arrive_date < old, items: (j.ship_items || []).sort((a, b) => a.line_no - b.line_no) })); FAR.n = back;
    D.removed = gone.data.map(j => ({ ...j, removed: j.hidden_at, items: (j.ship_items || []).sort((a, b) => a.line_no - b.line_no) }));
    D.batches = Object.fromEntries(batches.data.map(b => [b.id, b]));
    D.texts = texts.data.map(t => ({ ...t, target: t.job_id ? 'job:' + t.job_id : 'batch:' + t.batch_id }));
    D.stage = Object.fromEntries(stage.data.map(s => [s.id, s.stage]));
    await Promise.all([loadOuts(D.jobs.concat(D.removed).map(j => j.id)), loadPuts(), loadFixes(), loadDays(), loadJournals(), loadFreights(), loadPlants(), loadLearn(), loadPast(), loadWait(), loadChg(), loadCars(), loadMarks(), loadEdits(), loadCells(), loadProducts(), loadSends(), loadAsks()]);
    D.slips = D.slips.filter(x => !slipDone(x));
    if (askOf().moved && !again) return CloudAPI.load(true);   // 서버가 상차일을 업무일로 맞췄으면 한 번만 다시 읽음
  },
  slipFacts: id => CloudAPI.rpc('ship_check_facts', { p_job: id }),   // 발주 원문(카톡·문자). 서버 036
  slipAi: id => CloudAPI.rpc('ship_check_ai', { p_job: id }), slipAgain: id => CloudAPI.rpc('ship_check_again', { p_job: id }),   // 노트북 AI가 미리 본 답. 서버 037
  talkView: id => CloudAPI.rpc('ship_talk_view', { p_job: id }), talkCancel: id => CloudAPI.rpc('ship_talk_cancel', { p_id: id }), talkAnswer: (id, yes) => CloudAPI.rpc('ship_talk_answer', { p_id: id, p_sent: yes }),   // 카톡방 바로 보내기. 서버 040
  bookTalk: () => CloudAPI.rpc('ship_talk_book_view', {}), bookTalkAdd: o => CloudAPI.rpc('ship_talk_book_add', { p_id: o.id, p_rel: o.rel, p_file_at: o.file_at, p_again: !!o.again }),   // 장부를 정해 둔 방으로. 파일은 서버에 올라와 있는 것 그대로. 서버 048
  talkAdd: o => CloudAPI.rpc('ship_talk_add', { p_id: o.id, p_job: o.job_id, p_key: o.item_key, p_rev: o.rev, p_kind: o.kind, p_name: o.file_name, p_sha: o.sha, p_size: o.size, p_data: o.data, p_content: o.content, p_again: !!o.again }),
  slipPass: (id, what, why) => CloudAPI.rpc('ship_check_pass', { p_job: id, p_what: what, p_why: why }),
  async pastJobs() {   // 같은 현장의 지난 주소 찾기(설계 48). 숨긴 건은 빼고 최근 120일
    const { data, error } = await sb.from('ship_jobs').select('id, company, site_name, dest_addr, receiver, phone, arrive_date').is('hidden_at', null).not('dest_addr', 'is', null).gte('arrive_date', new Date(Date.now() - 120 * 864e5).toISOString().slice(0, 10)).order('arrive_date', { ascending: false }).limit(500);
    if (error) throw error; return data || [];
  },
  async slipsOfJobs(ids) {
    const out = [];
    for (let i = 0; i < ids.length; i += 50) { const { data, error } = await sb.from('ship_slips').select(SLIP_COLS).in('job_id', ids.slice(i, i + 50)); if (error) throw error; out.push(...(data || []).map(slipRow)); }
    return out;
  },
  async outsOfJobs(ids) {
    const out = [];
    for (let i = 0; i < ids.length; i += 50) for (let n = 0; ; n += 1000) {
      const { data, error } = await sb.from('ship_slip_outs').select('id, job_id, item_key, rev, how, file_name, content, created_at').in('job_id', ids.slice(i, i + 50)).order('created_at').order('id').range(n, n + 999);
      if (error) throw error; out.push(...(data || [])); if ((data || []).length < 1000) break;
    }
    return out;
  },
  async filesOfJobs(ids) {
    const out = [];
    for (let i = 0; i < ids.length; i += 50) { const { data, error } = await sb.from('ship_slip_files').select('id, job_id, item_key, items, rev, product, file_name, status, reasons, out_name, out_folder, mode, created_at, updated_at').in('job_id', ids.slice(i, i + 50)).neq('status', '취소').order('created_at').limit(1000); if (error) throw error; out.push(...(data || [])); }
    return out;
  },
  async fileAdd(o) { return CloudAPI.rpc('ship_slip_file_add', { p_job: o.job_id, p_key: o.item_key, p_items: o.items, p_rev: o.rev, p_product: o.product, p_name: o.file_name, p_sha: o.sha, p_size: o.size, p_data: o.data }); },
  async puts() { return (await CloudAPI.rpc('ledger_put_states', {})) || []; },
  async works() { return CloudAPI.rpc('ledger_work_list', {}); },
  async putAsk(id, same) { return CloudAPI.rpc('ledger_put_request', { p_job: id, p_same_ok: same || [] }); },
  async putPick(id, ask, v) { return CloudAPI.rpc('ledger_put_pick', { p_job: id, p_ask: ask, p_picks: v }); },
  async dayPick(id, ask, v) { return CloudAPI.rpc('ledger_day_pick', { p_id: id, p_ask: ask, p_picks: v }); },
  async autoList() { return CloudAPI.rpc('ledger_auto_list', {}); }, async autoSwitch(on) { return CloudAPI.rpc('ledger_auto_switch', { p_on: on }); },   // 서버 066
  async alertList() { return CloudAPI.rpc('ledger_alert_list', {}); }, async alertMute(id, on) { return CloudAPI.rpc('ledger_alert_mute', { p_id: id, p_on: on }); },   // 장부 알림(SQL 068)
  async pushOn(e, k, a, name) { return CloudAPI.rpc('ledger_push_on', { p_endpoint: e, p_p256dh: k, p_auth: a, p_name: name }); }, async pushOff(id) { return CloudAPI.rpc('ledger_push_off', { p_id: id }); }, async pushTest(id) { return CloudAPI.rpc('ledger_push_test', { p_id: id }); },
  async putCancel(id) { return CloudAPI.rpc('ledger_put_cancel', { p_job: id }); },
  async putView(id) { return CloudAPI.rpc('ledger_put_view', { p_job: id }); },
  async putFile(id, i) { return CloudAPI.rpc('ledger_put_file', { p_job: id, p_i: i }); },
  async shotList() { return (await CloudAPI.rpc('ledger_shot_list', {})) || []; },
  async closes() { return CloudAPI.rpc('ledger_close_list', {}); }, async closePick(key, row, name) { return CloudAPI.rpc('ledger_close_pick', { p_key: key, p_row: row, p_name: name }); },   // 월말결산(SQL 059)
  async closeCut(month, sheet, l) { return CloudAPI.rpc('ledger_close_cut', { p_month: month, p_sheet: sheet, p_day: l ? l[0] : null, p_nth: l ? l[1] : null, p_kg: l ? l[2] : null }); },   // 월말 경계(SQL 063)
  async closeForce(month, book, rev, keys) { return CloudAPI.rpc('ledger_close_force', { p_month: month, p_book: book, p_rev: rev, p_keys: keys }); },
  async mapExtra() { return CloudAPI.rpc('ledger_map_extra', {}); }, async fileKnown(rel) { return CloudAPI.rpc('ledger_file_known', { p_rel: rel }); },   // 새 엑셀, 엑셀에 적는 업무
  async matches() { return await CloudAPI.rpc('ledger_match_list', {}); },   // 폴더의 엑셀 이름과 바꾼 짝(SQL 055)
  async matchSet(key, rel, was, seen) { return await CloudAPI.rpc('ledger_match_set', { p_key: key, p_rel: rel, p_was: was || null, p_seen: seen || null }); },
  async makerFiles() { return CloudAPI.rpc('ledger_maker_file_list', {}); }, async makerGet(id) { return CloudAPI.rpc('ledger_maker_file_get', { p_id: id }); }, async makerHide(id) { return CloudAPI.rpc('ledger_maker_file_hide', { p_id: id }); },   // 거래처 명세(설계 95). 서버 051
  async makerPut(x) { return CloudAPI.rpc('ledger_maker_file_put', { p_name: x.name, p_sha: x.sha, p_data: x.data, p_months: x.months }); },
  async mpList() { return CloudAPI.rpc('ledger_maker_pdf_list', {}); }, async mpGet(id) { return CloudAPI.rpc('ledger_maker_pdf_get', { p_id: id }); }, async mpHide(id) { return CloudAPI.rpc('ledger_maker_pdf_hide', { p_id: id }); },   // 거래명세서 PDF(설계 127). 서버 067
  async mpPut(x) { return CloudAPI.rpc('ledger_maker_pdf_put', { p_maker: x.maker, p_name: x.name, p_sha: x.sha, p_data: x.data, p_month: x.month, p_parsed: x.parsed }); },
  async rawList() { return CloudAPI.rpc('ledger_raw_list', {}); }, async rawGet(id) { return CloudAPI.rpc('ledger_raw_get', { p_id: id }); }, async rawPick(id, rev, p) { return CloudAPI.rpc('ledger_raw_pick', { p_id: id, p_rev: rev, p }); },   // 공장 월말 PDF(설계 97). 서버 052
  async rawPut(x) { return CloudAPI.rpc('ledger_raw_put', { p_name: x.name, p_sha: x.sha, p_data: x.data, p_month: x.month, p_parsed: x.parsed }); },
  async shotGet(rel, key) { return CloudAPI.rpc('ledger_shot_get', { p_rel: rel, p_key: key || null }); },
  async putMark(id) { return CloudAPI.rpc('ledger_put_mark', { p_job: id }); },
  async days() { return CloudAPI.rpc('ledger_day_list', {}); },
  async dayAdd(rows) { return CloudAPI.rpc('ledger_day_add', { p_rows: rows }); },
  async cars(ids) {   // 업무비서 배차 기록(설계 77). 읽기만. 못 읽은 묶음의 건만 bad
    const rows = [], bad = [], cut = []; for (let i = 0; i < ids.length; i += 50) cut.push(ids.slice(i, i + 50));
    await Promise.all(cut.map(async c => { try { const { data, error } = await sb.from('tasks').select('id, category, status, hidden_at, done, task_date, product:details->>product, dispatch, checks').in('id', c); if (error) throw error; rows.push(...(data || [])); } catch (e) { bad.push(...c); } }));
    return { rows, bad };
  },
  async taskWait() { return CloudAPI.rpc('ship_task_wait', {}); },
  async taskMark(id, st) { return CloudAPI.rpc('ship_task_mark', { p_task: id, p_state: st }); },
  async taskDays(id, rows) { return CloudAPI.rpc('ship_task_days', { p_task: id, p_rows: rows }); },
  async dayCancel(id) { return CloudAPI.rpc('ledger_day_cancel', { p_id: id }); },
  async dayMark(id) { return CloudAPI.rpc('ledger_day_mark', { p_id: id }); },
  async dayAsk(id, same, asis) { return CloudAPI.rpc('ledger_day_retry', { p_id: id, p_same_ok: same || [], p_as_is: !!asis }); },
  async dayView(id) { return CloudAPI.rpc('ledger_day_view', { p_id: id }); },
  async dayFile(id, i) { return CloudAPI.rpc('ledger_day_file', { p_id: id, p_i: i }); },
  async putAlone(id, own) { return CloudAPI.rpc('ledger_put_alone', { p_job: id, p_own: !!own }); },
  async products() { return CloudAPI.rpc('ledger_product_list', {}); }, async productPut(p) { return CloudAPI.rpc('ledger_product_put', { p }); }, async productCancel(id) { return CloudAPI.rpc('ledger_product_cancel', { p_id: id }); }, async productRetry(id) { return CloudAPI.rpc('ledger_product_retry', { p_id: id }); }, async productKnow(id, i, p) { return CloudAPI.rpc('ledger_product_know', { p_edit: id, p_i: i, p }); }, async bookSeen(ids) { return CloudAPI.rpc('ledger_book_edit_seen', { p_ids: ids }); },   // 새 제품·원본 바뀐 곳. 서버 049
  async cells() { return CloudAPI.rpc('ledger_cell_list', {}); }, async cellPut(p) { return CloudAPI.rpc('ledger_cell_put', { p }); }, async cellCancel(id) { return CloudAPI.rpc('ledger_cell_cancel', { p_id: id }); }, async cellRetry(id) { return CloudAPI.rpc('ledger_cell_retry', { p_id: id }); },   // 칸 고치기. 서버 065
  async edits() { return CloudAPI.rpc('ledger_edit_list', {}); }, async editPut(p) { return CloudAPI.rpc('ledger_edit_put', { p }); }, async editCancel(id) { return CloudAPI.rpc('ledger_edit_cancel', { p_id: id }); }, async editRetry(id) { return CloudAPI.rpc('ledger_edit_retry', { p_id: id }); },   // 장부 줄 고치기. 서버 047
  async putWith(id, no, note, ok) { return CloudAPI.rpc('ledger_put_with', { p_job: id, p_no: no, p_note: note, p_same_ok: ok || [] }); },
  async fixes() { return CloudAPI.rpc('ledger_fix_list', {}); },
  async fixAsk(id) { return CloudAPI.rpc('ledger_fix_request', { p_job: id }); },
  async fixKeep(id) { return CloudAPI.rpc('ledger_fix_keep', { p_job: id }); },
  async fixCancel(id) { return CloudAPI.rpc('ledger_fix_cancel', { p_id: id }); },
  async fixRetry(id, ok) { return CloudAPI.rpc('ledger_fix_retry', { p_id: id, p_ok: ok || [] }); },
  async fixPick(id, ask, v) { return CloudAPI.rpc('ledger_fix_pick', { p_id: id, p_ask: ask, p_picks: v }); },
  async fixDay(id, row) { return CloudAPI.rpc('ledger_fix_day', { p_id: id, p_row: row }); },
  async fixView(id) { return CloudAPI.rpc('ledger_fix_view', { p_id: id }); },
  async fixFile(id, i) { return CloudAPI.rpc('ledger_fix_file', { p_id: id, p_i: i }); },
  async freights() { return CloudAPI.rpc('ledger_freight_list', {}); },
  async freightCar(id, car) { return CloudAPI.rpc('ledger_freight_car', { p_job: id, p_car: car }); },
  async freightAsk(id) { return CloudAPI.rpc('ledger_freight_retry', { p_id: id }); },
  async freightView(id) { return CloudAPI.rpc('ledger_freight_view', { p_id: id }); },
  async freightFile(id, i) { return CloudAPI.rpc('ledger_freight_file', { p_id: id, p_i: i }); },
  async plants() { return CloudAPI.rpc('ledger_plant_list', {}); },
  async marks() { return CloudAPI.rpc('ledger_marks_list', {}); }, async marksSeen(at) { return CloudAPI.rpc('ledger_marks_seen', { p_until: at }); },   // 고친 곳. 서버 044
  async plantAsk(id) { return CloudAPI.rpc('ledger_plant_retry', { p_id: id }); },
  async plantOk(id, ok) { return CloudAPI.rpc('ledger_plant_ok', { p_id: id, p_ok: ok }); },
  async plantMark(id) { return CloudAPI.rpc('ledger_plant_mark', { p_id: id }); },
  async plantView(id) { return CloudAPI.rpc('ledger_plant_view', { p_id: id }); },
  async plantFile(id, i) { return CloudAPI.rpc('ledger_plant_file', { p_id: id, p_i: i }); },
  async journals() { return CloudAPI.rpc('ledger_journal_list', {}); },
  async inAdd(rows) { return CloudAPI.rpc('ledger_in_add', { p_rows: rows }); },
  async inDrop(id) { return CloudAPI.rpc('ledger_in_drop', { p_id: id }); },
  async inEdit(id, row, at) { return CloudAPI.rpc('ledger_in_edit', { p_id: id, p_row: row, p_at: at }); },
  async inTasks() { return CloudAPI.rpc('ledger_in_tasks_list', {}); },
  async inTask(task, key, act, look, row) { return CloudAPI.rpc('ledger_in_task_set', { p_task: task, p_key: key, p_act: act, p_look: look, p_row: row }); },
  async journalAsk(id) { return CloudAPI.rpc('ledger_journal_retry', { p_id: id }); },
  // 비서(설계 136): 대화는 서버 표, AI는 서버 함수 ledger-ai
  async hpList() { return CloudAPI.rpc('ledger_talk_list', {}); }, async hpAdd(talk, rows) { return CloudAPI.rpc('ledger_talk_add', { p_talk: talk, p_rows: rows }); }, async hpSet(id, body, data) { return CloudAPI.rpc('ledger_talk_set', { p_id: id, p_body: body, p_data: data }); }, async hpWipe(talk) { return CloudAPI.rpc('ledger_talk_wipe', { p_talk: talk }); }, async hpSwitch(on) { return CloudAPI.rpc('ledger_ai_switch', { p_on: on }); },
  async hpAsk(body) {
    const { data } = await sb.auth.getSession(), t = data && data.session && data.session.access_token; if (!t) return { ok: false, why: '로그인' }; const c = new AbortController(), k = setTimeout(() => c.abort(), 32e3);
    try { const r = await fetch(`${CFG.supabaseUrl}/functions/v1/ledger-ai`, { method: 'POST', signal: c.signal, headers: { Authorization: 'Bearer ' + t, apikey: CFG.anonKey, 'Content-Type': 'application/json' }, body: JSON.stringify(body) }); return await r.json().catch(() => null) || { ok: false, why: '서버' }; } catch (e) { return { ok: false, why: c.signal.aborted ? '늦음' : '연결' }; } finally { clearTimeout(k); }
  },
  async journalView(id) { return CloudAPI.rpc('ledger_journal_view', { p_id: id }); },
  async journalFile(id, i) { return CloudAPI.rpc('ledger_journal_file', { p_id: id, p_i: i }); },
  async learnView() { return CloudAPI.rpc('ship_learn_view', {}); },
  async learnAnswer(id, yes) { return CloudAPI.rpc('ship_learn_answer', { p_job: id, p_yes: yes }); },
  async learnSet(id, on) { return CloudAPI.rpc('ship_learn_set', { p_id: id, p_on: on }); },
  async learnUndo(id) { return CloudAPI.rpc('ship_learn_undo', { p_use: id }); },
  async outAdd(o) { return CloudAPI.rpc('ship_slip_out_add', { p_job: o.job_id, p_key: o.item_key, p_rev: o.rev, p_how: o.how, p_name: o.file_name, p_content: o.content }); },
  async freshSettings() { const { data, error } = await sb.from('ship_settings').select('data'); if (error) throw error; SETTINGS = (data && data[0] && data[0].data) || {}; },
  async rpc(fn, args) { const { data, error } = await sb.rpc(fn, args); if (error) throw error; return data; },
  async savePrint(id, key, e) { return CloudAPI.rpc('ship_slip_print', { p_job: id, p_key: key, p_edit: e }); },   // 출고증만 고쳐 쓴 글(SQL 057). 건의 다른 칸·판 번호는 안 바뀜
  async saveJob(job, patch, items, ver) {   // ver: 이 판일 때만 저장(다른 기기가 방금 고친 것을 덮지 않게)
    const diff = Object.keys(patch).filter(k => (patch[k] ?? '') !== (job[k] ?? ''));   // 실제로 바꾼 칸만 '준이 고침'
    const edited = [...new Set([...(job.user_edited || []), ...diff])];
    let q = sb.from('ship_jobs').update({ ...patch, user_edited: edited }).eq('id', job.id); if (ver != null) q = q.eq('version', ver).select('id, version');
    const { data, error } = await q;
    if (error) throw error;
    if (ver != null && !(data || []).length) { const e = new Error('그 사이 이 건의 내용이 바뀌었어요. 바꾸지 않았어요. 다시 봐 주세요.'); e.stale = true; throw e; }
    if (ver != null) job.version = data[0].version;   // 품목에서 실패해 다시 저장해도 이어지게
    if (items) {
      const keep = items.filter(i => i.id).map(i => i.id);
      const gone = (job.items || []).filter(i => !keep.includes(i.id)).map(i => i.id);
      if (gone.length) { const r = await sb.from('ship_items').delete().in('id', gone); if (r.error) throw r.error; }
      for (const [n, it] of items.entries()) {
        const row = { job_id: job.id, line_no: n + 1, product: it.product, use_type: it.use_type || null, unit: it.unit, qty: it.qty, pallets: it.pallets, lid_color: it.lid_color || null, label: it.label || null, user_edited: ['product', 'qty', 'unit', 'pallets', 'lid_color', 'label', ...(it.as_typed ? [SlipMake.AS_TYPED] : [])] };
        const r = it.id ? await sb.from('ship_items').update(row).eq('id', it.id) : await sb.from('ship_items').insert(row).select('id').single();
        if (r.error) throw r.error;
        if (!it.id && r.data) it.id = r.data.id;   // 뒤 품목에서 실패해 다시 저장해도 두 번 안 들어가게
      }
    }
    await CloudAPI.rpc('ship_assign_batch', { p_job: job.id });
    if ((D.slips || []).some(x => x.job_id === job.id)) await CloudAPI.rpc('ship_job_resnap', { p_job: job.id });   // 기다리는 출고증은 고친 내용으로(SQL 011)
  },
  async bookName(o) { return CloudAPI.rpc('ledger_liquid_name_set', { p_item: o.id, p_name: o.name || null, p_keep: !!o.keep, p_new: !!o.isNew, p_product: o.product, p_lid: o.lid || null, p_was: o.was || null, p_label: o.label || '' }); },   // 액상 장부 이름(SQL 061)
  async savePlt(id, rows) {   // PLT 칸만. '준이 고침' 표시는 안 건드림(업무비서에서 수량이 바뀌면 전처럼 따라가게). 그 사이 수량이나 PLT가 바뀐 품목은 안 적음
    for (const r of rows) { const { data, error } = await sb.from('ship_items').update({ pallets: r.pallets }).eq('id', r.id).eq('job_id', id).eq('qty', r.qty).eq('unit', r.unit)[r.was === null ? 'is' : 'eq']('pallets', r.was).select('id'); if (error) throw error; if (!(data || []).length) throw Object.assign(new Error(r.name), { stale: true }); r.done = true; }
  },
  async removeJob(id) { await CloudAPI.rpc('ship_job_remove', { p_job: id }); },   // 지우지 않고 숨김(SQL 011). 업무비서 업무는 그대로
  async restoreJob(id) { await CloudAPI.rpc('ship_job_restore', { p_job: id }); },
  async importTasks() { return CloudAPI.rpc('ship_import_tasks', {}); },
  async sends() { return CloudAPI.rpc('ledger_send_list', {}); }, async sendAnswer(id, how) { return CloudAPI.rpc('ledger_send_answer', { p_id: id, p_how: how }); }, async sendSwitch(on) { return CloudAPI.rpc('ledger_send_switch', { p_on: on }); },   // 업무비서 승인으로 보내기. 서버 053
  async dayAsks() { return CloudAPI.rpc('ship_day_asks', {}); }, async okSet(rows, one) { return CloudAPI.rpc('ship_ok_set', { p_rows: rows, p_one: !!one }); }, async okClear(rows) { return CloudAPI.rpc('ship_ok_clear', { p_rows: rows }); }, async pairOk(a, b, face, on) { return CloudAPI.rpc('ledger_in_pair_ok', { p_a: a, p_b: b, p_face: face, p_on: on }); },   // 업무일·확인 필요(SQL 054)
  async taskChanges() { return CloudAPI.rpc('ship_task_changes', {}); },   // 가져온 뒤 업무비서에서 바뀐 것(SQL 041)
  async taskAnswer(id, how, sig) { return CloudAPI.rpc('ship_task_answer', { p_job: id, p_how: how, p_sig: sig }); },
  async checkSeen(id) { return CloudAPI.rpc('ship_check_seen', { p_job: id }); },
  async saveOwn(x) { const { error } = await sb.from('ship_settings').upsert({ owner_id: uid, data: x }); if (error) throw error; },   // 직접 적은 제품만 바뀜: 노트북 요청을 다시 볼 까닭이 없음
  async saveSettings(x) { const { error } = await sb.from('ship_settings').upsert({ owner_id: uid, data: x }); if (error) throw error; await CloudAPI.rpc('ship_slip_recheck', {}); },
  async slipRequest(job, force, itemId) { await CloudAPI.rpc('ship_slip_request', { p_job: job.id, p_force: !!force, p_item: itemId || null }); },
  async forms() { const { data, error } = await sb.from('ship_slip_forms').select('product, ver, created_at, names:data->names, per:data->>per, alias:data->alias').order('created_at', { ascending: false }); if (error) throw error; return data; },
  async form(product, ver) { const { data, error } = await sb.from('ship_slip_forms').select('data').eq('product', product).eq('ver', ver).single(); if (error) throw error; return data.data; },
  async saveForm(f) { const { error } = await sb.from('ship_slip_forms').insert({ product: f.product, ver: f.ver, data: f.data }); if (error && error.code !== '23505') throw error; },   // 23505 = 같은 묶음이 이미 있음
  async slipCancel(id) { await CloudAPI.rpc('ship_slip_cancel', { p_id: id }); },
  async recheck() { await CloudAPI.rpc('ship_slip_recheck', {}); },
  async deviceRegister(name) { return CloudAPI.rpc('ship_device_register', { p_name: name }); },
  async deviceRevoke(id) { await CloudAPI.rpc('ship_device_revoke', { p_id: id }); },
  async names() {   // 정식명(3-1): 설정 탭·정식명 시트에서만 읽음(처음 불러오기엔 안 넣음). 1000줄 넘어도 다 읽게 나눠 읽기
    const all = allRows;
    const [names, aliases] = await Promise.all([all('ledger_names', 'id, kind, name, category, auto_input, status, note'), all('ledger_aliases', 'id, alias, name_id, approved_by')]);
    return { names, aliases };
  },
  async nameFind(kind, text) { const d = await CloudAPI.rpc('ledger_name_find', { p_kind: kind, p_text: text }); return (Array.isArray(d) ? d[0] : d) || { how: '없음' }; },
  async aliasAdd(row) { const { error } = await sb.from('ledger_aliases').insert(row); if (error) throw error; },
  async books() { return allRows('ledger_books', 'id, rel_path, file_name, role, is_primary, map_status, confirmed_by, confirmed_at, stale_at, updated_at'); },   // 장부 지도(3-2): map 빼고 목록만
  async bookMaps(q) { const r = sb.from('ledger_books').select('id, map'); const { data, error } = await (q.primary ? r.eq('is_primary', true) : r.eq('id', q.id)); if (error) throw error; return data || []; },
};
async function allRows(t, cols) { const out = []; for (let i = 0; ; i += 1000) { const { data, error } = await sb.from(t).select(cols).order('id').range(i, i + 999); if (error) throw error; out.push(...data); if (data.length < 1000) return out; } }
const API = DEMO ? DemoAPI : CloudAPI;
// 장부앱에서 고치거나 넣은 뒤에는 잠깐 모았다가 업무비서로 보낼 것을 맞춤(설계 97). 앱을 닫아도 노트북이 5분마다 맞춤
for (const k of ['saveJob', 'removeJob', 'restoreJob', 'taskAnswer', 'dayAdd', 'taskDays', 'dayCancel', 'fixDay', 'inAdd', 'inDrop', 'inEdit', 'inTask', 'editPut', 'editCancel', 'productPut', 'productCancel', 'learnUndo', 'learnAnswer'])
  if (API[k]) { const f = API[k]; API[k] = async (...a) => { const r = await f.apply(API, a); bzSoon(); return r; }; }

// ================= 공통 =================
// ---- 대기 탭: 한 주 날짜 줄 + 펼치는 달력 + 접은 줄(설계 30) ----
const addDay = (s, n) => { const [y, m, d] = s.split('-').map(Number); return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10); };
const weekOf = s => { const [y, m, d] = s.split('-').map(Number); return addDay(s, -(new Date(Date.UTC(y, m - 1, d)).getUTCDay())); };   // 그 주 일요일(준 12/29)
const mdOf = s => `${+s.slice(5, 7)}/${+s.slice(8)}`;
const PV_BACK = 14, DAY_MIN = '2020-01-01';   // 처음 읽는 범위(도착일 14일)와 고를 수 있는 가장 앞 날. 며칠이 지나도 고칠 수 있게(설계 124)
const FAR = { n: DEMO ? 3650 : PV_BACK, st: '', bad: 0, hist: 0 };   // n = 지금 읽어 둔 날 수(가짜 자료는 날짜가 오래돼도 보임), hist = 기록 탭에서 더 보기로 고른 날 수
const farDay = d => d < addDay(kstToday(), -60) ? `<div class="warn">60일이 지난 날짜(${+d.slice(0, 4)}년 ${+d.slice(5, 7)}월 ${+d.slice(8)}일)예요. 맞으면 그대로 적으세요.</div>` : '';   // 막지 않고 연도만 봐 달라고
const daysAgo = d => Math.round((Date.parse(kstToday()) - Date.parse(d)) / 864e5), farLo = () => addDay(kstToday(), -FAR.n);
function farNeed() {   // 지금 펼친 달력·고른 날까지 몇 일 앞을 읽어야 하나
  if (BOARD || EMB) return 0;
  const v = [], grid = m => v.push(weekOf(m + '-01')); if (PV) { v.push(PV.day, PV.wk); if (PV.mo) grid(PV.mo); } if (HD.day) v.push(HD.day); if (HD.wk) v.push(HD.wk);
  if (LAY && TAB !== 'book' && TAB !== 'pending') grid(MC || (TAB === 'home' ? hdDay() : kstToday()).slice(0, 7));
  return Math.max(FAR.hist, HP.far, ...v.filter(d => d >= DAY_MIN).map(daysAgo));
}
function farGo() {   // 그린 뒤에: 아직 안 읽은 앞 날짜를 보고 있으면 더 읽음
  if (DEMO || BOARD || EMB || !uid || SERVER !== 'ok' || TAB === 'book' || FAR.st === 'wait') return;
  const n = farNeed(); if (n <= FAR.n || FAR.st === 'err' && n <= FAR.bad) return;
  FAR.st = 'wait'; setTimeout(async () => { try { await API.load(); FAR.st = ''; } catch (e) { FAR.st = 'err'; FAR.bad = n; } render(); }, 0);
}
const farLine = () => farNeed() <= FAR.n ? '' : FAR.st === 'err' ? '<div class="lb farl">앞 날짜를 못 읽었어요. <button class="bt sm" data-a="faragain">다시 읽기</button></div>' : '<div class="lb farl">앞 날짜를 읽는 중이에요…</div>';
const nowJobs = () => D.jobs.filter(j => !j.past);   // 할 일을 세는 곳: 달력을 넘겨 더 읽은 옛 건은 빼고 셈
let PV = null;   // 보는 자리 {by 기준, day 고른 날, wk 그 주 일요일, mo 펼친 달, chk 확인할 건, open 펼친 건, big 큰 달력, today}
const pvReset = () => { const t = kstToday(); PV = { by: 'load_date', day: t, wk: weekOf(t), mo: null, chk: null, open: null, big: false, today: t }; };
const pvWord = () => PV.by === 'load_date' ? '상차' : '도착';
const pvDate = j => { const v = String(j[PV.by] || ''); return /^\d{4}-\d\d-\d\d$/.test(v) && v >= addDay(farLo(), -10) ? v : null; };
const pvVis = () => D.jobs.filter(j => FILTER === '전체' || j.factory === FILTER);
const pvOn = d => pvVis().filter(j => pvDate(j) === d);
const pvPick = j => !arrived(j) && (!j.factory || !j.ship_type), pvMiss = j => !arrived(j) && Ship.missing(j).length > 0;
const PV_CHK = {   // 날짜와 상관없이 모아 보는 건(고른 공장 안에서)
  need: ['확인 필요', l => needJobs(l)],   // 생산·입고·자동 등록까지 센 수는 chkN(설계 99)
  fresh: ['신규 승인', l => freshJobs(l)], miss: ['빈 칸', l => l.filter(pvMiss)], pick: ['공장·종류 미정', l => l.filter(pvPick)], none: ['날짜 없음', l => l.filter(j => !pvDate(j))],
  chg: ['업무비서에서 바뀜', l => l.filter(chgOf)], ai: ['AI가 다르게 봄', l => l.filter(aiOf)],
  todo: ['처리할 출고', l => todoOf(l)], car: ['배차 안 끝난 출고', l => carTodo(l)],
  car0: ['배차 전인 출고', l => edCar(l, '전', '다시')], car1: ['배차 답·차 확인이 남은 출고', l => edCar(l, '요청', '확인')],   // 여기부터는 빈 날 화면에서만 옴(설계 108)
  nomake: ['출고증이 아직 없는 출고', l => edSlip(l, 'nomake')], nosend: ['출고증을 안 보낸 출고', l => edSlip(l, 'nosend')], resend: ['출고증을 다시 보낼 출고', l => edSlip(l, 'resend')], left: ['안 끝난 지난 출고', l => edPast(l).filter(j => !edDone(j))] };
for (const k of Object.keys(PV_CHK)) { const f = PV_CHK[k][1]; PV_CHK[k][1] = l => f(l.filter(j => !j.past)); }
const PV_ED = ['car0', 'car1', 'nomake', 'nosend', 'resend', 'left'];   // 이 둘은 컴퓨터용 홈의 숫자 칸에서만 옴(설계 67·77). '확인할 건' 줄에는 안 보임
const pvGo = d => { PV.big = false; PV.day = d; PV.wk = weekOf(d); PV.mo = null; PV.chk = null; };
function pvShow(j) { const d = pvDate(j); if (d) pvGo(d); else { PV.chk = 'none'; PV.mo = null; } PV.open = j.id; }
function pvSync() {   // 그리기 전에 맞춤: 자정 넘김, 펼친 건이 옮겨졌거나 빠짐
  if (!PV) pvReset();
  const t = kstToday();
  if (PV.today !== t && !sheetOpen()) { if (PV.day === PV.today && !PV.chk && !PV.open && (!PV.mo || LAY)) { PV.day = t; PV.wk = weekOf(t); PV.mo = null; } PV.today = t; }
  if (PV.open != null) {
    const j = D.jobs.find(x => String(x.id) === String(PV.open));
    if (!j) { PV.open = null; toast('이 건이 목록에서 빠졌어요.'); }
    else {
      if (FILTER !== '전체' && j.factory !== FILTER) FILTER = '전체';   // 펼친 건의 공장을 바꾸면 따라감
      const d = pvDate(j);
      if (PV.chk ? !PV_CHK[PV.chk][1](pvVis()).includes(j) : d !== PV.day) { const chk = PV.chk; pvShow(j); if (!chk) toast(d ? `${Ship.md(d)} ${pvWord()}로 옮겼어요.` : `${pvWord()}일이 비어서 '날짜 없음'으로 옮겼어요.`); }
    }
  }
  if (PV.chk && !chkN(PV.chk, pvVis())) PV.chk = null;
  if (PV.big && (!LAY || PV.chk || PV.open != null)) PV.big = false;   // 큰 달력은 여기 한 곳에서 저절로 작아짐(설계 108)
  if (LAY && !PV.mo) PV.mo = PV.day.slice(0, 7);   // 컴퓨터용은 늘 한 달
}
function pvCell(d, lo) {
  const l = pvOn(d), o = wdOn(d), c = l.length + o.length, t = kstToday(), on = d === PV.day && !PV.chk, w = askOn() ? l.some(needJob) || o.some(x => x.need) : l.some(j => pvMiss(j) || pvPick(j)), fx = w && askOn() && (l.some(needFix) || o.some(x => x.need && x.fix));
  return `<button class="pvd${d === t ? ' td' : ''}${on ? ' on' : ''}${PV.mo && d.slice(0, 7) !== PV.mo ? ' out' : ''}" data-a="pvday" data-v="${d}" aria-pressed="${on}" aria-label="${Ship.md(d)}${d === t ? ' 오늘' : ''} ${c}건${w ? fx ? ' 고쳐야 할 것 있음' : askOn() ? ' 확인 필요 있음' : ' 빈 칸 있음' : ''}" ${d < lo ? 'disabled' : ''}><b>${d.slice(8) === '01' ? mdOf(d) : +d.slice(8)}</b><span class="n${c ? '' : ' z'}">${c || ''}</span>${w ? `<i${fx ? ' class="fx"' : ''}></i>` : ''}</button>`;
}
const pvLo = () => DAY_MIN;   // 누를 수 있는 가장 앞 날
const pvBy = () => `<span class="pvs" role="group" aria-label="날짜 기준">${[['load_date', askOn() ? '업무일(상차)' : '상차일'], ['arrive_date', '도착일']].map(([k, l]) => `<button data-a="pvby" data-v="${k}" class="${PV.by === k ? 'on' : ''}" aria-pressed="${PV.by === k}">${l}</button>`).join('')}</span>`;
function pvCal() {
  const t = kstToday(), lo = pvLo(), cells = [];
  if (PV.mo) { let d = weekOf(PV.mo + '-01'); do { for (let i = 0; i < 7; i++, d = addDay(d, 1)) cells.push(pvCell(d, lo)); } while (d.slice(0, 7) === PV.mo); }
  else for (let i = 0; i < 7; i++) cells.push(pvCell(addDay(PV.wk, i), lo));
  const title = PV.mo ? `${+PV.mo.slice(0, 4)}년 ${+PV.mo.slice(5)}월` : `${mdOf(PV.wk)} ~ ${mdOf(addDay(PV.wk, 6))}`;
  const away = PV.chk || PV.day !== t || (PV.mo ? PV.mo !== t.slice(0, 7) : PV.wk !== weekOf(t));
  return `<div class="pvc" id="pvcal"><div class="pvh"><button class="pvn" data-a="pvmv" data-v="-1" aria-label="이전 ${PV.mo ? '달' : '주'}">◀</button><b id="pvttl">${title}</b><button class="pvn" data-a="pvmv" data-v="1" aria-label="다음 ${PV.mo ? '달' : '주'}">▶</button></div>
  <div class="pvg">${['일', '월', '화', '수', '목', '금', '토'].map((x, i) => `<span class="w${i === 6 ? ' s' : i === 0 ? ' u' : ''}">${x}</span>`).join('')}${cells.join('')}</div>
  ${farLine()}
  <div class="pvf">${pvBy()}<span style="flex:1"></span>${away ? '<button class="fc" data-a="pvtoday">오늘</button>' : ''}${LAY ? '<button class="fc" data-a="pvbig" aria-label="달력 크게">크게</button>' : `<button class="fc ${PV.mo ? 'on' : ''}" data-a="pvmon" aria-expanded="${!!PV.mo}">${PV.mo ? '달력 접기' : '달력'}</button>`}</div></div>`;
}
function slipChip(j) {   // 접은 줄의 출고증 한마디. 자세한 상태는 펼친 카드(slipSummary)
  const L = ownSlips(j).map(x => slipState(j, x).st), fs = filesOf(j).map(f => f.status), has = (...k) => L.some(x => k.includes(x)), o = outsOf(j).at(-1);
  if (needRemake(j)) return ['am', '출고증 내용 바뀜'];
  if (faxOpen(j)) return ['am', '팩스 확인 필요'];
  if (has('실패') || fs.includes('실패')) return ['rd', '출고증 실패'];
  if (o) return ['ok', `출고증 ${outWord(o) === '보낸' ? '보냄' : '받아 둠'}`];
  if (has('만들어짐') || fs.includes('저장됨')) return ['ok', '출고증 만들어짐'];
  if (has(...WAITING) || fs.some(x => ['대기', '저장중'].includes(x))) return ['', '출고증 기다림'];
  if (!arrived(j) && has('준 결정 필요', '빈 칸 있음', '다시 요청 필요')) return ['am', '출고증 확인 필요'];
  return ['', '출고증 아직 안 만듦'];
}
function putChip(j) {
  const x = putOf(j), s = x && x.status; if (!s) { const a = autoRow(j); return !a ? null : a.st === '넣기' ? ['', '장부 곧 들어감'] : ['am', '장부 확인 필요']; } if (s === '취소') return null;
  if (s === '들어감') return x.changed ? ['am', '장부 넣은 뒤 바뀜'] : ['ok', '장부 들어감'];
  return { '이미 있음': ['ok', '장부에 있음'], 사본만: ['', '장부 사본만'], 대기: ['', '장부 기다림'], 처리중: ['', '장부 넣는 중'], 교체중: ['', '장부 넣는 중'] }[s] || ['am', '장부 확인 필요'];
}
// 완료(설계 76) = 지금 내용의 출고증을 보냈고 장부에도 들어간 건. 손볼 것(바뀜·빈 칸·저장 안 한 수정)이 있으면 아님
const jobDone = j => slipChip(j)[1] === '출고증 보냄' && ['보냄', '전부터'].includes(slipSt(j)) && (putChip(j) || [])[0] === 'ok' && !chgOf(j) && !aiOf(j) && !pvMiss(j) && !draftOf(j.id);
function jobRow(j, fresh, sel) {
  const it = j.items || [], d = (n, v) => `${n} ${v ? Ship.md(v) : '미정'}`, L = d('상차', j.load_date), A = `${d('도착', j.arrive_date)} ${esc(j.arrive_time || '')}`.trim();
  const when = PV.chk ? `${L} → ${A}` : PV.by === 'load_date' ? A : `${L}${j.arrive_time ? ' · ' + esc(j.arrive_time) : ''}`;
  const steps = (stepsOf(j) || []).some(x => x.k === 'slip' && x.st === 'on'), nw = needWhy(j), chips = [nw.length ? nw.some(whyFix) ? ['fix', '고쳐야 해요'] : ['need', '확인 필요'] : null, chgOf(j) ? CHG_CHIP : null, aiOf(j) ? AI_CHIP : null, pvMiss(j) ? ['am', `빈 칸 ${Ship.missing(j).length}`] : null, draftOf(j.id) ? ['am', '저장 안 한 수정'] : null, slipChip(j), putChip(j)].filter(c => c && !(c[1] === '출고증 보냄' && steps)), done = jobDone(j);   // 단계 줄의 출고증 ✓와 같은 말은 한 번만
  if (done) chips.unshift(['dn', '✓ 완료']);
  return `<button class="pvr ${facTone(j.factory)}${fresh ? ' fresh' : ''}${sel ? ' sel' : ''}${PV.hit === String(j.id) ? ' hit' : ''}${done ? ' done' : ''}" data-a="pvopen" data-j="${esc(j.id)}"${LAY ? ` aria-pressed="${!!sel}"` : ''}><span class="bd"><span class="jtl">${stepRow(j)}<b>${esc(jobName(j))}</b></span><span>${itemLines(j)}</span><span class="lb">${esc(j.factory || '공장 미정')}${j.ship_type ? ' · ' + esc(j.ship_type) : ''} · ${when}</span><span class="cs">${chips.map(([c, t]) => `<span class="chip ${c}">${esc(t)}</span>`).join('')}<span data-bzj="${esc(j.id)}">${(z => z ? `<span class="chip ${z[0]}">${z[1]}</span>` : '')(bzChip(j))}</span></span>${nw.some(whyFix) ? PV.chk === 'need' ? '' : whyLine(whyRows(j)) : ''}${PV.chk === 'need' && nw.some(whyFix) ? '' : nw.filter(x => !whyFix(x)).map(x => whySpan(x.text)).join('')}</span><span class="ar" aria-hidden="true">›</span></button>`;
}
function pvItems() {   // 지금 목록에 보일 건, 보이는 차례대로
  if (PV.chk) { const l = PV_CHK[PV.chk][1](pvVis()), key = j => pvDate(j) || ''; return ['fresh', 'need'].includes(PV.chk) ? l : l.slice().sort((a, b) => key(a).localeCompare(key(b))); }
  const key = j => `${j.factory || ''}|${j.ship_type || ''}`; return pvOn(PV.day).sort((a, b) => key(a).localeCompare(key(b), 'ko'));
}
const pvShown = l => l.find(j => String(j.id) === String(PV.open)) || (LAY ? l[0] : undefined);   // 컴퓨터용에서 안 골랐으면 첫 건을 보임(고른 것으로 기억하지는 않음)
// 목록 제목 옆 공장 버튼: 지금 목록 범위를 공장별로 셈(고른 공장과 상관없이). 공장 안 정한 건은 전체에만
function facTabs(facs, on = d => d === PV.day) {   // on = 셀 날짜(큰 달력은 그 달)
  const all = PV.chk ? PV_CHK[PV.chk][1](D.jobs) : D.jobs.filter(j => on(pvDate(j) || '')), o = PV.chk === 'need' ? WDL.filter(x => x.need) : PV.chk ? [] : WDL.filter(x => on(x.day)), cnt = f => f === '전체' ? all.length + o.length : all.filter(j => j.factory === f).length + o.filter(x => x.fac === f).length;
  return `<div class="chips pvfac" role="group" aria-label="공장 고르기">${['전체', ...facs].map(f => `<button class="fc ${f === '전체' ? '' : facTone(f)} ${FILTER === f ? 'on' : ''}" data-a="filter" data-v="${esc(f)}" aria-pressed="${FILTER === f}">${esc(f)} ${cnt(f)}건</button>`).join('')}</div>`;
}
function pvList(facs) {
  const vis = pvVis(), l = pvItems(), me = pvShown(l), fr = new Set(freshJobs(vis).map(j => j.id)), rows = l => l.map(j => jobRow(j, fr.has(j.id), j === me)).join('');
  if (PV.chk === 'need') return `<div class="pvt" id="pvlt"><span>고치거나 확인할 것</span>${facTabs(facs)}<span class="lb">날짜와 상관없이 모두</span></div>${needList(rows)}`;
  if (PV.chk) { const f = PV.chk === 'fresh';
    return `<div class="pvt" id="pvlt"><span>${PV_CHK[PV.chk][0]} ${l.length}건</span>${facTabs(facs)}${f ? l.length > 1 ? `<button class="fc" data-a="freshx" data-v="${l.map(j => esc(j.id)).join(' ')}">${l.length}건 모두 확인</button>` : '' : PV_ED.includes(PV.chk) ? `<button class="fc" data-a="pvchk" data-v="${PV.chk}">돌아가기</button>` : '<span class="lb">날짜와 상관없이 모두</span>'}</div>${f ? l.map(j => `<div class="nx">${rows([j])}<div class="btns ndb">${freshBtn(j)}</div></div>`).join('') : rows(l)}`; }
  const t = kstToday();
  const o = wdOn(PV.day), word = askOn() && PV.by === 'load_date' ? '업무' : pvWord(), cntOf = d => pvOn(d).length + wdOn(d).length;
  let h = `<div class="pvt" id="pvlt"><span>${Ship.md(PV.day)}${PV.day === t ? ' 오늘' : ''} ${word} · ${l.length + o.length}건</span>${facTabs(facs)}</div>`;
  const more = l.length ? '' : edNext(vis, fr);
  if (o.length) { const of = k => o.filter(x => x.k === k), sh = of('o');   // 출고·생산·입고로 나눠 보임(설계 99)
    return h + (!l.length && o.every(x => x.k === 'i') ? pvNone(vis, o.length, cntOf) : '') + (l.length || sh.length ? wdSec(PV.by === 'load_date' ? '출고' : '도착하는 출고', l.length + sh.length, rows(l) + sh.map(x => wdCard(x)).join('')) : '') + ['m', 'i'].filter(k => of(k).length).map(k => wdSec(WD_K[k][0], of(k).length, of(k).map(x => wdCard(x)).join(''))).join('') + more; }
  if (l.length) return h + rows(l);
  h += pvNone(vis, 0, cntOf);
  return h + (LAY ? '' : edTodo(vis)) + more + (LAY ? '' : edLast(vis));
}
// 생산도 출고도 없는 날(설계 112): 크게. 못 읽은 것은 없다고 하지 않음. inN = 그날 입고 수
function pvNone(vis, inN, cntOf) {
  const load = PV.by === 'load_date', d = `${PV.day === kstToday() ? '오늘' : Ship.md(PV.day)}${FILTER === '전체' ? '' : ' ' + esc(FILTER)}`, box = (t, s, c = '') => `<div class="noday${c}" id="pvnone">${c ? '' : `<span class="ni">${icon('none')}</span>`}<div><b>${t}</b>${s}</div></div>`;
  if (SERVER === 'err') return box(`${d} 업무 확인 불가`, '<p>서버에서 못 읽어서 없는 날인지 알 수 없어요.</p>', ' q');
  if (SERVER === 'wait') return box('업무를 읽는 중…', '', ' q');
  const mk = askOn() && !D.daysBad && !D.waitBad, ds = pvDays(vis), nx = ds.find(x => x > PV.day), pr = ds.filter(x => x < PV.day).pop(), w = askOn() && load ? '업무' : pvWord(), und = vis.filter(j => !pvDate(j)).length;
  return box(`${d} <span>${mk ? '생산·' : ''}${load ? '출고' : '도착'} 없음</span>`, `${mk ? '' : '<p>생산이 있는지는 확인 불가: 지금 못 읽었어요.</p>'}${inN ? `<p>입고는 ${inN}건 있어요. 아래에서 볼 수 있어요.</p>` : ''}${nx ? `<p>다음 ${w}${w === '도착' ? '은' : '는'} ${Ship.md(nx)} ${cntOf(nx)}건이에요.</p>` : pr ? `<button class="bt" data-a="pvday" data-v="${pr}">앞 ${w} ${Ship.md(pr)} ${cntOf(pr)}건 보기</button>` : ''}${und ? `<button class="bt" data-a="pvchk" data-v="none">날짜를 못 정한 출고 ${und}건 보기</button>` : ''}${vis.length ? '' : '<p>업무비서에서 승인한 출고 업무가 있으면 [새 건 가져오기]를 눌러 주세요.</p>'}`);
}
function pvAct(a, b) {
  const v = b.dataset.v;
  if (a === 'pvslip') { const e = $('slipstp'); if (e) { e.scrollIntoView({ block: 'center' }); const g = e.querySelector('button'); if (g) g.focus({ preventScroll: true }); } return; }
  if (a === 'pvstk') { go('home'); hsClick('hsgo'); return; }
  if (a === 'pvfr') { Object.assign(FV, { tab: 'all', all: v, day: null, msg: '', only: false, see: true, hit: '', ix: -1 }); bookGo('fr'); return; }
  if (a === 'pvraw') { const mo = edMonth(); SM.raw = 'i1'; BX.tab = 'raw'; if (!RP.err && !(RP.list || []).some(x => rpYm(x.month) === mo)) { RP.need = mo; RP.drop = true; } go('book'); spSee($('rpz') || $('rpv')); return; }
  if (a === 'pvnext') { const j = D.jobs.find(x => String(x.id) === b.dataset.j); if (!j) { toast('이 건이 목록에서 빠졌어요.'); render(); return; } pvShow(j); }
  if (a === 'pvbig') { PV.big = !PV.big; PV.chk = null; PV.open = null; }
  if (a === 'pvday') { pvGo(v); PV.open = null; }
  if (a === 'pvmv') { if (PV.mo) { const [y, m] = PV.mo.split('-').map(Number); PV.mo = new Date(Date.UTC(y, m - 1 + +v, 1)).toISOString().slice(0, 7); } else PV.wk = addDay(PV.wk, 7 * v); }
  if (a === 'pvtoday') { const mo = PV.mo, by = PV.by, big = PV.big; pvReset(); PV.by = by; PV.big = big; if (mo) PV.mo = PV.today.slice(0, 7); }
  if (a === 'pvmon') PV.mo = PV.mo ? null : (PV.day >= PV.wk && PV.day <= addDay(PV.wk, 6) ? PV.day : PV.wk).slice(0, 7);
  if (a === 'pvby' && PV.by !== v) { PV.by = v; const j = !PV.chk && PV.open != null && D.jobs.find(x => String(x.id) === String(PV.open)), mo = PV.mo; if (j) { pvShow(j); PV.mo = mo && PV.day.slice(0, 7); } }
  if (a === 'pvchk') { PV.chk = PV.chk === v ? null : v; PV.open = null; }
  if (a === 'pvopen') PV.open = b.dataset.j;
  const back = a === 'pvback' && PV.open; if (back) PV.open = null;
  render();
  if (jobView()) { const h = $('hback'); if (h) h.focus({ preventScroll: true }); return; }
  const nx = a === 'pvnext'; if (LAY && (nx || a === 'pvbig')) try { window.scrollTo(0, 0); } catch (e) {}
  const k = back || nx || a === 'pvopen' ? 'j' : 'v', v2 = back ? String(back) : b.dataset[k], el = [...document.querySelectorAll(`#app [data-a=${back || nx ? 'pvopen' : a}]`)].find(x => x.dataset[k] === v2);
  if (el) el.focus({ preventScroll: true });   // 다시 그려도 누른 자리 그대로(키보드)
}
// ---- 빈 날 화면 + 큰 달력(설계 108). 읽기만 함. 센 수와 눌러서 나오는 목록은 같은 함수(PV_CHK) ----
const ED_DAYS = 5, ED_CELL = 4;
const pvDays = vis => [...new Set([...vis.map(pvDate).filter(Boolean), ...WDL.filter(x => wdFac(x)).map(x => x.day)])].sort();   // 무엇이든 있는 날
const edSee = () => LAY && TAB === 'pending' && !!PV && !PV.big && !PV.chk && !pvOn(PV.day).length;   // 오른쪽이 빈 날 화면일 때
const edGo = l => carAhead(l).filter(j => carOf(j).k !== '취소'), edCar = (l, ...k) => edGo(l).filter(j => k.includes(carOf(j).k));
function edKind(j) {   // 출고증: 아직 없음 | 만들고 안 보냄(받아만 둔 것 포함) | 바뀌어 다시 보낼 것 | ''
  const s = slipSt(j); if (s === '바뀜') return 'resend'; if (s === '받아 둠') return 'nosend';
  return s !== '안 보냄' ? '' : outsOf(j).length || needRemake(j) || faxOpen(j) || slipChip(j)[0] === 'ok' ? 'nosend' : 'nomake';
}
const edSlip = (l, k) => D.outsErr ? [] : edGo(l).filter(j => edKind(j) === k);
const edPast = l => { const t = kstToday(), lo = addDay(t, -7); return l.filter(j => j.load_date && j.load_date >= lo && j.load_date < t && carOf(j).k !== '취소'); };
function edLeft(j) {   // 지난 출고가 안 끝난 까닭, 끝났으면 ''. 장부에 자동으로 안 적는 회사는 출고증까지만 봄
  if (!['보냄', '전부터'].includes(slipSt(j))) return '출고증을 안 보냄';
  const p = putOf(j); if (putOn(j) && !(p && ['들어감', '이미 있음', '사본만'].includes(p.status) && !p.changed)) return '장부에 안 들어감';
  return chgOf(j) || aiOf(j) || draftOf(j.id) ? '확인할 것이 남음' : '';
}
const edDone = j => !edLeft(j);
const edLn = (n, t, s, at, c = '') => `<button class="edl ${c}" ${at}><span class="n">${n}</span><span class="w">${t}${s ? `<small>${s}</small>` : ''}</span><span class="ar" aria-hidden="true">›</span></button>`;
function edRow(k, vis, t, why) {   // 0건이면 안 보임
  const l = PV_CHK[k][1](vis).slice().sort((a, b) => String(a.load_date).localeCompare(String(b.load_date))), j = l[0];
  return j ? edLn(`${l.length}건`, t, `${mdOf(j.load_date)} ${esc(jobName(j))}${why ? ` · ${why(j)}` : ''}${l.length > 1 ? ` 외 ${l.length - 1}건` : ''}`, `data-a="pvchk" data-v="${k}"`) : '';
}
function edTodo(vis) {
  const go = edGo(vis), f = askOn() ? fixOf(vis) : 0, no = [LAY && go.some(j => carOf(j).k === '불가') && '배차', D.outsErr && '출고증 보낸 기록'].filter(Boolean);
  const h = (f ? edLn(`${f}건`, '고쳐야 할 것', esc(whySum(vis.filter(needFix), WDL.filter(x => x.need && x.fix && wdFac(x)))), 'data-a="pvchk" data-v="need"', 'rd') : '')
    + (LAY ? edRow('car0', vis, '배차 전') + edRow('car1', vis, '배차 답·차 확인이 남음') : '') + edRow('nomake', vis, '출고증이 아직 없음') + edRow('nosend', vis, '출고증을 만들고 안 보냄') + edRow('resend', vis, '내용이 바뀌어 출고증을 다시 보낼 것');
  return `<div class="cd edc" id="edtodo"><div class="top"><b>미리 해 둘 일</b><span class="lb">${go.length ? `오늘부터 상차할 출고 ${go.length}건` : ''}</span></div>${h ? `<div>${h}</div>` : no.length ? '' : `<div class="lb">${go.length ? '미리 할 일이 없어요.' : '오늘부터 상차할 출고가 없어요.'}</div>`}${no.length ? `<div class="warn">${no.join(', ')}은 확인 불가: 지금 못 읽었어요.</div>` : ''}</div>`;
}
function edNext(vis, fr) {   // 고른 날 뒤의 업무를 날짜별 한 줄로(이미 그 날짜에 있는 건이라 카드로 안 늘어놓음). 누르면 그날. 없으면 ''
  const t = kstToday(), wk = askOn() && PV.by === 'load_date', ds = pvDays(vis).filter(d => d > PV.day), cut = ds.slice(0, ED_DAYS), rest = ds.slice(ED_DAYS), cnt = d => pvOn(d).length + wdOn(d).length;
  const line = d => {
    const l = pvOn(d), o = wdOn(d), ton = tonSum(l), fx = l.filter(needFix).length, nd = l.filter(j => !needFix(j) && (needJob(j) || fr.has(j.id))).length + o.filter(x => x.need).length;
    const w = [...new Set(l.map(j => j.company || '회사 미정'))].concat([['m', '생산'], ['i', '입고'], ['o', '자동 등록']].map(([k, s]) => [s, o.filter(x => x.k === k).length]).filter(x => x[1]).map(x => x.join(' '))).join(' · ');
    return `<button class="edh${fx || nd ? ' ck' : ''}" data-a="pvday" data-v="${d}"><b>${Ship.md(d)}${d === t ? ' 오늘' : d === addDay(t, 1) ? ' 내일' : ''}</b><i>${cnt(d)}건</i><span class="edn">${esc(w)}</span>${fx ? `<span class="chip fix">고칠 것 ${fx}</span>` : ''}${nd ? `<span class="chip need">확인할 것 ${nd}</span>` : ''}<em>${ton ? tonsText(ton) : ''}</em><span class="ar" aria-hidden="true">›</span></button>`;
  };
  return cut.length ? `<div id="ednext"><div class="sec">${wk ? '날짜로 옮겨진 업무' : '다음 ' + pvWord()} <span class="lb">누르면 그날로 가요</span></div>${cut.map(line).join('')}${rest.length ? `<button class="bt" data-a="pvday" data-v="${rest[0]}">그 뒤 ${rest.reduce((a, d) => a + cnt(d), 0)}건 · ${Ship.md(rest[0])}부터 보기</button>` : ''}</div>` : '';
}
function edLast(vis) {
  const l = edPast(vis), t = kstToday(), no = D.outsErr || D.putsBad, ok = l.filter(edDone).length; if (!l.length) return '';
  return `<div class="cd edc" id="edlast"><div class="top"><b>지난 업무 마무리</b><span class="lb">${Ship.md(addDay(t, -7))} ~ ${Ship.md(addDay(t, -1))} 상차 ${l.length}건</span></div>${no ? '<div class="warn">확인 불가: 출고증·장부 기록을 지금 못 읽었어요.</div>' : `<div>${edRow('left', vis, '아직 안 끝남', edLeft)}${ok ? `<div class="edl ok"><span class="n">${ok}건</span><span class="w">${ok === l.length ? '모두 끝남' : '끝남'}<small>출고증 보냄 · 장부에 적음</small></span></div>` : ''}</div>`}</div>`;
}
function edStock() {   // 홈 재고와 같은 셈(hsCalc). 나갈 것이 있는 줄만
  if (!window.StockLeft || !window.BookRead) return ''; const go = new Set(edGo(nowJobs()).map(j => String(j.id))); if (!go.size) return '';
  const R = hsCalc(), nm = c => (bxCos().find(x => x[0] === c) || ['', ''])[1], L = hsTags().map(([c, t]) => ({ c, b: skFind(t).b, m: hsBook(t), x: BX.bk[t] })), re = '<button class="bt sm" data-a="hsre">다시</button>';
  const bad = L.filter(({ b, m, x }) => !m && SK.list && (!b || !b.has || (x && x.err && x.bad === bxKey(b)))), wait = L.filter(y => !y.m && !bad.includes(y)), err = !SK.list && (SK.err || SERVER === 'err') ? SK.err || '서버에 연결되지 않았어요' : NM.st === 'err' ? '정식명을 못 읽었어요' : R && R.err ? R.err : '';
  const rows = R && R.rows ? L.flatMap(({ c }) => (R.rows[c] || []).filter(x => x.go > 0 && (FILTER === '전체' || !x.f || x.f === FILTER)).map(x => ({ ...x, c }))).sort((a, b) => b.short - a.short) : [], off = R && R.rows ? [...R.ask, ...R.lost].filter(e => go.has(String(e.j))).length : 0, at = L.filter(y => y.m && y.b.file_at).map(y => y.b.file_at).sort()[0];
  const cell = (x, v) => `${bxN(v)}<i>${x.u}</i>`;
  const tb = rows.length ? `<table class="tbl edt"><thead><tr><th>제품</th><th>나갈 양</th><th>지금 재고</th><th>남을 양</th></tr></thead><tbody>${rows.map(x => `<tr class="${x.short ? 'low' : ''}"><td class="wrap"><button class="edp" data-a="hsrow" data-v="${esc(x.k)}" data-c="${x.c}" data-s="${esc(x.sheet || '')}" title="생산일보 줄 보기"><b>${esc(x.name)}</b><small>${[x.f || '액상', nm(x.c)].filter(Boolean).map(esc).join(' · ')}${x.late ? ` · 장부에 없는 지난 출고 ${bxN(x.late)}${x.u}도 뺌` : ''}${x.ask ? ` · 확인 필요 ${bxN(x.ask)}${x.u}` : ''}</small></button></td><td>${cell(x, x.go)}</td><td>${cell(x, x.now)}</td><td><b>${cell(x, x.left)}</b>${x.short ? '<span class="chip rd">부족</span>' : ''}</td></tr>`).join('')}</tbody></table>` : '';
  return `<div class="cd edc" id="edstk"><div class="top"><b>나갈 제품 재고</b><span class="lb">${FILTER === '전체' ? '' : esc(FILTER) + ' · '}${at ? `${tm(at)}에 저장한 장부` : ''}</span><button class="fc" data-a="pvstk">재고 전체</button></div>
  ${err ? `<div class="warn hsb"><span>재고를 셈하지 못했어요 · ${esc(err)}</span>${re}</div>` : ''}${err ? '' : bad.map(y => `<div class="warn hsb"><span>${esc(nm(y.c))} 생산일보를 못 읽음</span>${re}</div>`).join('')}${err ? '' : wait.length ? '<div class="lb" role="status">생산일보를 읽는 중…</div>' : ''}${err ? '' : tb}${!err && !wait.length && R && R.rows && !rows.length && bad.length < L.length ? '<div class="lb">재고에서 뺄 출고가 없어요.</div>' : ''}${!err && off ? `<div class="lb da">재고와 못 맞춘 품목 ${off}개는 빠졌어요. [재고 전체]에서 까닭을 볼 수 있어요.</div>` : ''}${tb && !err ? '<div class="lb">앞으로 생산할 것은 안 더했어요.</div>' : ''}</div>`;
}
// 마감 점검: 25일~말일은 이번 달, 1~5일은 지난달. 그 밖에는 ''
const edMonth = () => { const t = kstToday(), d = +t.slice(8); return d >= 25 ? t.slice(0, 7) : d <= 5 ? addDay(t.slice(0, 8) + '01', -1).slice(0, 7) : ''; };
const edFr = mo => fvList().find(b => skWhen(b) === +mo.replace('-', ''));
function edClose() {
  const mo = edMonth(); if (!mo) return ''; const b = edFr(mo), m = b && FV.m[b.rel], f = m && m.f && rxBook(b, m.f, b.rel), all = f && f.sheets.all, n = all ? all.rows.filter(q => q.fare == null).length : 0, at = b ? `data-a="pvfr" data-v="${esc(b.rel)}"` : 'disabled';
  const fr = !SK.list ? edLn(SK.err ? '?' : '…', '운반비 금액', SK.err ? '확인 불가: 장부 목록을 못 읽음' : '읽는 중', 'disabled') : !b || !b.has ? edLn('-', '운반비 금액', '이달 장부가 아직 안 올라왔어요', 'disabled') : m && m.err && !f ? edLn('?', '운반비 금액', '확인 불가: 장부를 못 읽음', at) : !all ? edLn('…', '운반비 금액', '읽는 중', 'disabled') : n ? edLn(`${n}줄`, '운반비 금액이 빈 줄', '누르면 빈 칸을 빨갛게 보여 줘요', at, 'rd') : edLn('✓', '운반비 금액을 모두 적음', '', at, 'ok');
  let pdf = ''; if (rpOn()) { const x = (RP.list || []).find(y => rpYm(y.month) === mo), g = x && RP_TONE[x.status] === 'g'; pdf = edLn(RP.err ? '?' : x ? g ? '✓' : '!' : '없음', `${esc(rpWho())} 월말 원자재 PDF`, RP.err ? '확인 불가' : x ? esc(RP_SAY[x.status] || x.status) : '아직 안 올렸어요', 'data-a="pvraw"', g ? 'ok' : ''); }
  return `<div class="cd edc" id="edclose"><div class="top"><b>${+mo.slice(5)}월 마감 점검</b></div><div>${fr}${pdf}</div></div>`;
}
let EDQ = null;
function edLoad(age = SK_AGE) {   // 빈 날 화면이 보일 때만. 장부 목록 → 생산일보(hsLoad) → 마감 점검에 쓸 운반비 장부·PDF 목록
  if (!edSee() || EDQ || !(DEMO || uid) || SERVER === 'err' || document.visibilityState === 'hidden') return EDQ || Promise.resolve();
  return EDQ = (async () => {
    if (hsOn()) await hsLoad(age); const mo = edMonth(); if (!mo || !edSee()) return false; let ch = false;
    if (SK.busy) { await SK.p; ch = true; } else if (!SK.list && skStale(age)) { await skList(); ch = true; }
    const b = edFr(mo); if (b) ch = await fvRead(b) || ch;
    if (window.RawPdf && !RP.no && Date.now() - RP.at > SK_AGE) { await rpList(); ch = true; }
    return ch;
  })().catch(() => false).then(ch => { EDQ = null; if (ch && edSee() && !sheetOpen()) hsDraw(); });
}
function pvBig(facs) {   // 한 달 큰 달력. 기준(업무일·도착일)·공장·달은 작은 달력과 같은 자리(PV, FILTER)를 씀
  const t = kstToday(), lo = pvLo(), cells = []; let d = weekOf(PV.mo + '-01'), w = 0;
  const job = j => { const fx = needFix(j), nd = !fx && needJob(j), dn = jobDone(j), q = (j.items || [])[0]; return `<button class="bgj ${facTone(j.factory)}${dn ? ' done' : ''}" data-a="pvnext" data-j="${esc(j.id)}" title="${esc(jobName(j))}" aria-label="${esc(jobName(j))}${q ? ' ' + esc(qtyName(q)) : ''}${dn ? ' 완료' : fx ? ' 고쳐야 해요' : nd ? ' 확인 필요' : ''}">${fx || nd ? `<u class="${fx ? 'fx' : ''}"></u>` : ''}<b>${esc(j.site_name || jobName(j))}</b> ${q ? `${q.qty}${esc(q.unit)}${j.items.length > 1 ? ` +${j.items.length - 1}` : ''}` : ''}${dn ? ' ✓' : ''}</button>`; };
  const other = x => `<button class="bgj ${WD_K[x.k][1]}" data-a="pvday" data-v="${x.day}">${x.need ? `<u class="${x.fix ? 'fx' : ''}"></u>` : ''}${WD_K[x.k][0]} <b>${x.title}</b></button>`;
  do { w++; for (let i = 0; i < 7; i++, d = addDay(d, 1)) {
    const off = d < lo, l = pvOn(d).sort((a, b) => `${a.factory || ''}`.localeCompare(`${b.factory || ''}`, 'ko')), o = wdOn(d), n = l.length + o.length, ton = tonSum(l), all = [...l.map(j => [job, j]), ...o.map(x => [other, x])];
    cells.push(`<div class="bgc${d === t ? ' td' : ''}${d === PV.day ? ' on' : ''}${d.slice(0, 7) !== PV.mo ? ' out' : ''}${off ? ' off' : ''}"><button class="bgd${i === 0 ? ' u' : i === 6 ? ' s' : ''}" data-a="pvday" data-v="${d}" aria-label="${Ship.md(d)}${d === t ? ' 오늘' : ''} ${off ? '범위 밖' : n + '건'}" ${off ? 'disabled' : ''}><b>${d.slice(8) === '01' ? mdOf(d) : +d.slice(8)}</b>${d === t ? '<span>오늘</span>' : ''}<em>${off ? '범위 밖' : n ? `${n}건${ton ? ' ' + tonsText(ton) : ''}` : ''}</em></button>${all.slice(0, ED_CELL).map(([f, x]) => f(x)).join('')}${n > ED_CELL ? `<button class="bgm" data-a="pvday" data-v="${d}">+${n - ED_CELL}건</button>` : ''}</div>`);
  } } while (d.slice(0, 7) === PV.mo);
  return `<div class="pvc" id="pvbigcal"><div class="bgh"><button class="pvn" data-a="pvmv" data-v="-1" aria-label="이전 달">◀</button><b id="pvttl">${+PV.mo.slice(0, 4)}년 ${+PV.mo.slice(5)}월</b><button class="pvn" data-a="pvmv" data-v="1" aria-label="다음 달">▶</button>${PV.day !== t || PV.mo !== t.slice(0, 7) ? '<button class="fc" data-a="pvtoday">오늘</button>' : ''}${pvBy()}${facTabs(facs, d => d.slice(0, 7) === PV.mo)}<button class="fc bgx" data-a="pvbig" aria-label="달력 작게">작게</button></div>
  <div class="lb">날짜를 누르면 그날 목록으로, 업무를 누르면 그 건으로 가요. ✓ 는 끝난 건이에요.</div>${farLine()}
  <div class="bgg" style="--w:${w}">${['일', '월', '화', '수', '목', '금', '토'].map((x, i) => `<span class="w${i === 6 ? ' s' : i === 0 ? ' u' : ''}">${x}</span>`).join('')}${cells.join('')}</div></div>`;
}
// ---- 업무비서에서 승인된 생산(설계 55). 수량은 계획이라 저절로 안 적고, 적으러 갈 때 날짜·공장만 맞춰 둠 ----
const WAIT0 = () => ({ makes: [], autos: [], gone: [] });
let TW_AUTO = false;   // 자동 등록 줄을 펼쳤는지
async function loadWait() { try { D.wait = { ...WAIT0(), ...(await API.taskWait()) }; D.waitBad = false; } catch (e) { D.wait = WAIT0(); D.waitBad = true; } }   // SQL 033 없음 포함: 나머지 화면은 그대로
const waitOf = () => D.wait || WAIT0(), twIn = x => FILTER === '전체' || !x.factory || x.factory === FILTER, twFind = id => [...waitOf().makes, ...waitOf().autos, ...waitOf().gone].find(x => x.id === id);
const twOut = x => x.kind === '출고' && !!(x.done || x.car), waitN = () => waitOf().makes.length + waitOf().autos.filter(twOut).length;   // 자동 등록인데 배차됐거나 끝난 출고 = 실제로 나갔을 수 있어 접어 두지 않음(설계 63)
const twBtn = (x, a, t, c = 'sm') => `<button class="bt ${c}" data-a="${a}" data-t="${esc(x.id)}">${t}</button>`;
const twHead = x => `<b>${Ship.md(x.day)} · ${esc(x.factory ? facName(x.factory) : '공장 미정')}</b>${x.company ? ` <span class="lb">${esc(x.company)}</span>` : ''}`;
function twMade(x) {   // 그날 그 공장에 이미 적은 생산(두 번 적지 않게)
  const l = D.days.filter(y => y.kind === '생산' && y.day === x.day && y.status !== '취소' && (!x.factory || y.factory === x.factory));
  return l.length ? `<div class="lb twm">이날 이미 적은 생산: ${l.map(y => `${esc(y.product)} ${Number(y.qty).toLocaleString('ko-KR')}${esc(y.unit)}`).join(', ')}</div>` : '';
}
function waitBox() {
  const m = waitOf().makes.filter(twIn), a = waitOf().autos.filter(twIn), o = a.filter(twOut), u = a.filter(x => !twOut(x)); if (!m.length && !a.length) return '';
  const row = (x, btns, more = '') => `<div class="twr" data-tw="${esc(x.id)}">${twHead(x)}<div>${esc(x.text)}</div>${more}<div class="btns">${btns}</div></div>`;
  return `<div class="cd" id="twbox">${o.length ? `<b>장부에 없는 출고 <span class="mono">${o.length}</span>건</b><div class="lb">통화에서 승인 없이 바로 등록됐는데 이미 ${o.every(x => x.done) ? '끝난' : '배차됐거나 끝난'} 출고예요. 장부에 적을 것이면 올리세요.</div>${o.map(x => row(x, twBtn(x, 'twup', '진행 업무에 올리기', 'bp sm') + twBtn(x, 'twno', '빼기'), `<div class="lb">${[x.car && '배차 완료', x.done && '업무비서에서 끝남'].filter(Boolean).join(' · ')}</div>`)).join('')}` : ''}
  ${m.length ? `<b>승인된 생산 <span class="mono">${m.length}</span>건</b>${m.map(x => row(x, twBtn(x, 'twgo', '생산일보에 적기', 'bp sm') + twBtn(x, 'twno', '진행 업무에서 빼기'), twMade(x))).join('')}` : ''}
  ${u.length ? `<button class="tdl" data-a="twauto" aria-expanded="${TW_AUTO}"><span>승인 안 된 자동 등록 ${u.length}건</span><span class="ar" aria-hidden="true">${TW_AUTO ? '▴' : '▾'}</span></button>${TW_AUTO ? `<div class="lb">통화에서 승인 없이 바로 등록된 업무예요. 장부에 적을 것만 올리세요.</div>${u.map(x => row(x, twBtn(x, 'twup', '진행 업무에 올리기') + twBtn(x, 'twno', '빼기'), `<div class="lb">${esc(x.kind)}</div>`)).join('')}` : ''}` : ''}</div>`;
}
const waitHome = () => { const n = waitOf().makes.length, o = waitOf().autos.filter(twOut).length; return (o ? tdl('data-a="chkgo" data-v="make"', `장부에 없는 출고 ${o}건 · 진행 업무에 올릴지 고르기`) : '') + (n ? tdl('data-a="chkgo" data-v="make"', `승인된 생산 ${n}건 · 생산일보에 안 적음`) : ''); };
function waitGone() {   // 기록 탭: 뺀 것 되살리기
  const l = waitOf().gone; return l.length ? `<div class="cd" id="twgone"><b>진행 업무에서 뺀 생산·자동 등록</b>${l.map(x => `<div class="hl" style="flex-wrap:wrap"><div style="flex:1;min-width:0">${twHead(x)}<div class="lb">${esc(x.kind)} · ${esc(x.text)}</div></div>${twBtn(x, 'twback', '되살리기')}</div>`).join('')}</div>` : '';
}
function twLink() {   // 생산 입력 화면 맨 위: 무엇을 보고 적는지
  const x = DY.from; if (!x) return '';
  if (x.done) return `<div class="good" id="twlink" style="display:block">업무비서 ${twHead(x)}<br>${esc(x.text)}<div class="lb">첫 줄을 적었어요. 더 만든 제품이 있으면 이어서 적으세요.</div>${twBtn(x, 'twoff', '다 적었어요')}</div>`;   // 한 건에 제품이 여럿일 수 있음(설계 54)
  if (!D.waitBad && !waitOf().makes.some(y => y.id === x.id)) return `<div class="warn" id="twlink">적으려던 생산이 진행 업무에서 빠졌어요. 다른 기기에서 적었거나 업무비서에서 취소됐어요.<div class="btns">${twBtn(x, 'twoff', '확인했어요')}</div></div>`;
  return `<div class="good" id="twlink" style="display:block">업무비서 ${twHead(x)}<br>${esc(x.text)}<div class="lb">수량은 계획일 수 있어요. 실제로 만든 양을 적어 주세요.</div>${twMade(x)}${twBtn(x, 'twoff', '연결 끊기')}</div>`;
}
const twGone = () => !!DY.from && !DY.from.done && !D.waitBad && !waitOf().makes.some(y => y.id === DY.from.id);
async function twClick(a, b) {
  const id = b.dataset.t, x = twFind(id);
  if (a === 'twauto') { TW_AUTO = !TW_AUTO; render(); const e = document.querySelector('[data-a=twauto]'); if (e) e.focus({ preventScroll: true }); return; }
  if (a === 'twoff') { DY.from = null; render(); return; }
  if (!x) { await refresh(); toast('이 건이 목록에서 빠졌어요.'); return; }
  if (a === 'twgo') {
    const t = kstToday(), two = book2() && String(x.company || '').trim().startsWith(book2().name), bk = dayBooks().map(y => y[0]);
    if (!(DY.from && DY.from.id === x.id) && (DY.text.trim() || DY.qty.trim())) { bookGo('make'); toast('적던 것이 있어요. 먼저 적거나 지운 뒤 다시 눌러 주세요.'); return; }   // 적던 수량이 다른 날짜로 따라가지 않게
    if (DY.from && DY.from.id === x.id) { bookGo('make'); return; }
    DY.from = x; DY.date = x.day >= t ? '' : x.day; DY.oth = false; if (two && bk.includes(book2().name)) DY.book = book2().name; else if (!two && bk.includes('')) DY.book = '';
    if (x.factory && dayFacs(DY.book).includes(x.factory)) DY.fac = x.factory;
    bookGo('make'); return;
  }
  b.disabled = true; await act(() => API.taskMark(id, a === 'twup' ? '올림' : a === 'twback' ? '' : '뺌')); if (msg) return;
  if (a === 'twup' && x.kind === '출고') {
    await runImport(true); const j = D.jobs.find(y => y.task_id === id);
    if (j) { FILTER = '전체'; go('pending', () => pvShow(j)); setTimeout(() => toast('진행 업무에 올렸어요. 날짜와 품목이 맞는지 봐 주세요.'), 0); return; }   // 도착이 지난 건은 목록에서 찾기 어려워 바로 보여 줌
    if (IMPORT_RES && !IMPORT_RES.ok) { toast('진행 업무에 올리기로 표시했어요. 가져오기가 안 돼서 다음에 열 때 다시 가져와요.'); return; }
  }
  toast(a === 'twno' ? '진행 업무에서 뺐어요. 업무비서의 업무는 그대로예요. 기록 탭에서 되살릴 수 있어요.' : a === 'twback' ? (x.auto ? "'승인 안 된 자동 등록' 줄로 되살렸어요." : '되살렸어요.') : '대기에 올렸어요.');
}
// ---- 업무일에 놓기 + 확인 필요 + 한꺼번에 확인(설계 99, 서버 054). 확인은 '봤다'는 기록만: 값·엑셀·출고증은 안 바꿈 ----
const ASK0 = () => ({ on: false, bad: false, moved: 0, m: new Map(), twins: [] }), askOf = () => D.ask || ASK0(), askOn = () => askOf().on;
const ND = { off: new Set(), busy: false };   // off = 한꺼번에 확인에서 뺀 건
async function loadAsks() {   // 읽으면서 서버가 상차일을 업무일로 맞춤. 054 없음 포함: 못 읽으면 전 모양
  if (BOARD) return;
  try { const r = await API.dayAsks(); D.ask = { on: true, bad: false, moved: r.moved || 0, m: new Map((r.asks || []).map(x => [String(x.job), x])), twins: r.twins || [] }; }   // twins = 겹친 입고(056)
  catch (e) { const no = /PGRST202|ship_day_asks/.test((e.code || '') + (e.message || '')); D.ask = no ? ASK0() : { ...askOf(), moved: 0, bad: true }; }
}
const askRow = j => askOf().m.get(String(j.id)) || { why: [] }, askOpen = j => askOn() && !arrived(j) ? askRow(j).why.filter(x => !x.ok) : [];
function needWhy(j) {   // 아직 확인 안 한 까닭. 앞은 서버가 본 것, 뒤는 전부터 그 건에서 풀던 것(한꺼번에 안 됨)
  if (!askOn() || arrived(j)) return [];
  const o = askOpen(j).slice(), ms = Ship.missing(j), pk = [!j.factory && '공장', !j.ship_type && '종류'].filter(Boolean);
  if (ms.length || pk.length) o.push({ code: 'miss', text: `빈 칸이 있어요: ${[...pk, ...ms].join(', ')}` });
  if (chgOf(j)) o.push({ code: 'chg', text: '업무비서에서 바뀌었어요. 어느 내용을 쓸지 골라 주세요' });
  if (aiOf(j)) o.push({ code: 'ai', text: `노트북 AI가 발주 원문과 다르게 봤어요: ${aiNames(j)}` });
  const pl = pltAsk(j); if (pl.length) o.push({ code: 'plt', text: `PLT 수를 넣어 주세요: ${pl.map(x => `${x.product} ${x.qty}${x.unit}`).join(', ')}` });
  return o;
}
// ---- PLT 수(설계 103): 액상은 3말부터 물음(품목마다). 노랑이고 출고증은 안 막음. 숫자를 적어야 사라짐(0 = 안 쓰거나 같이 실음) ----
const PLT_MAL = 3, pltNeed = x => x.unit === '말' && Number(x.qty) >= PLT_MAL && x.pallets == null;
const pltAsk = j => arrived(j) || !(j.items || []).some(pltNeed) || jobDone(j) ? [] : j.items.filter(pltNeed);
function pltTag(j, x) {   // 카드의 PLT 글 = 고치는 단추
  const n = x.pallets, wet = ['말', '세트'].includes(x.unit), need = pltNeed(x) && !arrived(j), none = wet && !need && (n == null || (Number(n) === 0 && Number(x.qty) < PLT_MAL));
  return `<button class="plb${need ? ' need' : none ? ' none' : ''}" data-a="plt" data-j="${esc(j.id)}" data-i="${esc(x.id || '')}" aria-label="${esc(x.product)} PLT 수 ${n == null || none ? '적기' : `${n}, 고치기`}">${none ? 'PLT 적기' : `${n ?? '?'} PLT`}</button>`;
}
function openPlt(j, at) {
  const l = (j.items || []).map(x => ({ ...x })); cur = { plt: { ...j, items: l } };   // 창을 연 때의 값. 저장할 때 견줌
  $('sh').innerHTML = `<h2 id="shT" style="margin:0;font-size:19px">PLT 수 고치기</h2><div class="lb">${esc(jobName(j))}</div>
  ${l.map((x, i) => `<label class="plr" for="plt_${i}"><span><b>${esc(x.product)} ${x.qty}${esc(x.unit)}</b>${pltNeed(x) ? '<span class="why">액상 3말부터는 PLT 수를 넣어요</span>' : ''}</span><input id="plt_${i}" data-k="plt_${i}" inputmode="decimal" autocomplete="off" value="${esc(x.pallets ?? '')}"><em>PLT</em></label>`).join('')}
  <div class="lb">PLT를 안 쓰거나 다른 품목과 같이 실으면 0을 적으세요. 출고증과 엑셀에는 안 적혀요. 업무비서에서 수량이 바뀌면 다시 물어요.</div>
  <div class="sbar"><div class="lb" id="shMsg" role="status"></div><div class="btns"><button class="bt" data-a="close">닫기</button><button class="bt bp" data-a="pltsave">저장</button></div></div>`;
  $('sheet').classList.add('on'); cur.snap = formNow();
  const k = Math.max(0, at ? l.findIndex(x => String(x.id) === at) : l.findIndex(pltNeed)), e = $('plt_' + k); if (e) { e.focus(); e.select(); }
}
async function pltSave(b) {
  const j = cur && cur.plt; if (!j) return; const rows = [];
  for (const [i, x] of j.items.entries()) {
    const t = $('plt_' + i).value.trim().replace(',', '.'), n = t === '' ? null : Number(t);
    if (n !== null && !(/^\d+(\.\d+)?$/.test(t) && n <= 999)) { shSay(`${x.product} ${x.qty}${x.unit}: 0부터 999까지 숫자만 적어 주세요.`); $('plt_' + i).focus(); return; }
    if (n !== (x.pallets == null ? null : Number(x.pallets))) rows.push({ id: x.id, qty: x.qty, unit: x.unit, was: x.pallets ?? null, name: `${x.product} ${x.qty}${x.unit}`, pallets: n });
  }
  if (!rows.length) { closeSheet(); return; }
  const me = cur; let bad = null; b.disabled = true;
  if (await saveSheet(async () => { try { await API.savePlt(j.id, rows); } catch (e) { bad = e; throw e; } }, () => rows.forEach(r => { if (r.done) j.items.find(x => x.id === r.id).pallets = r.pallets; }))) { if (!msg) toast('PLT 수를 저장했어요.'); return; }   // 앞 품목만 저장되고 끊기면 다시 눌렀을 때 나머지만 이어서 저장
  if (!bad || !bad.stale || cur !== me) return;
  await refresh(); if (cur !== me) return; const n = D.jobs.find(x => String(x.id) === String(j.id)); if (!n) { closeSheet(); toast('이 건이 목록에서 빠졌어요.'); return; }
  openPlt(n); shSay(`그 사이 ${bad.message} 내용이 바뀌어 새로 불러왔어요. 숫자를 다시 보고 저장해 주세요.`);
}
// 빨강 '고쳐야 해요' = 값이 틀렸거나 빠짐(한꺼번에 확인이 안 되는 까닭). 노랑 '확인 필요' = 보기만 하면 됨(설계 102)
const whyFix = x => x.bulk === false || ['miss', 'chg', 'ai'].includes(x.code), needFix = j => needWhy(j).some(whyFix);
// 왜 고쳐야 하는지(설계 102 8장). [짧은 이름, 그대로 두면, 고치는 법]. 모르는 까닭은 서버 글만
const okWord = w => w.length === 1 && w[0].code === 'lost' ? '빼도 돼요' : '이대로 맞아요', edWord = w => { const has = k => w.some(x => x.code === k); return has('lost') ? '품목 적기' : ['arr', 'day', 'move'].some(has) ? '날짜 고치기' : '수정'; };
const FIX_WHY = {
  lost: (j, e, k) => ['품목 빠짐', '이 품목이 출고증과 엑셀 장부에서 빠져요.', `실제로 나가는 품목이면 [${e}], 안 나가는 것이면 [${k}]를 누르세요.`],
  arr: (j, e, k) => ['도착일 확인', '출고증과 장부에 틀린 날로 적힐 수 있어요.', `날짜가 틀렸으면 [${e}], 맞으면 [${k}]를 누르세요.`],
  day: (j, e, k) => ['날짜 안 맞음', '출고증과 장부에 틀린 날로 적힐 수 있어요.', `날짜가 틀렸으면 [${e}], 맞으면 [${k}]를 누르세요.`],
  move: (j, e, k) => ['장부와 날짜 다름', '장부의 상차일이 업무비서와 다르게 남아요.', `날짜가 틀렸으면 [${e}], 장부가 맞으면 [${k}]를 누르세요.`],
  miss: () => ['빈 칸', '출고증을 못 만들거나 빈 칸인 채로 나가요.', '[수정]을 눌러 빈 칸을 채우세요.'],
  chg: j => ['업무비서에서 바뀜', chgOf(j).hold ? '앱에는 옛 내용이 남아 있고, 정할 때까지 장부에는 안 들어가요.' : '앱에는 옛 내용이 남아 있어요.', '이 건을 열어 업무비서 내용과 앱 내용 가운데 맞는 쪽을 고르세요.'],
  ai: () => ['원문과 다름', '틀린 내용이 출고증과 장부로 갈 수 있어요.', '틀렸으면 [수정], 앱이 맞으면 이 건을 열어 [봤어요, 건이 맞아요]를 누르세요.'],
};
const aiSay = j => aiOf(j).cells.filter(c => CK_F[c.f]).map(c => ({ t: `${CK_F[c.f]}: ${c.why || (c.st === '빠짐' ? '원문에 있는 내용이 빠진 것 같아요.' : '원문과 다른 것 같아요.')}`, q: c.quote || '' }));
function whyRows(j) {   // 빨간 까닭마다 { t 무엇이, s 짧은 이름, why, how, q 원문 글 }
  const w = needWhy(j), o = askOpen(j), e = edWord(o), k = okWord(o), same = w.some(x => x.code === 'lost') && aiOf(j) && aiOf(j).cells.every(c => c.f === 'item');   // 못 읽은 품목과 AI의 품목은 같은 이야기라 한 번만
  return w.filter(x => whyFix(x) && !(same && x.code === 'ai')).map(x => {
    const [s, why, how] = FIX_WHY[x.code] ? FIX_WHY[x.code](j, e, k) : ['고칠 것'], a = x.code === 'ai' || (same && x.code === 'lost') ? aiSay(j) : [];
    return { t: x.code === 'chg' ? `업무비서에서 바뀌었어요: ${[...new Set(chgOf(j).fields.map(y => CHG_F[y.f] || y.f))].join(', ')}` : x.code === 'ai' ? a.map(y => y.t).join(' / ') || x.text : x.text, s, why, how, q: [...new Set(a.map(y => y.q).filter(Boolean))].join(' / ') };
  });
}
const whyBox = (l, btns = '', more = [], at = '') => `<div class="fxc"${at} role="group" aria-label="왜 고쳐야 하나요"><div class="fxt"><i aria-hidden="true">!</i>왜 고쳐야 하나요?</div>${l.map(x => `<div class="fxr"><b>${esc(x.t)}</b>${x.q ? `<div class="fxq"><span>원문 글</span>${esc(x.q.length > 160 ? x.q.slice(0, 160) + '…' : x.q)}</div>` : ''}${x.why ? `<div><em>그대로 두면</em>${esc(x.why)}</div>` : ''}${x.how ? `<div><em class="g">고치는 법</em>${esc(x.how)}</div>` : ''}</div>`).join('')}${more.length ? `<div class="da">함께 볼 것: ${more.map(x => esc(x.text)).join(' · ')}</div>` : ''}${btns}</div>`;
const whyLine = l => `<span class="fxs">${l.map(x => `<span><b>${esc(x.t)}</b>${x.why ? ` <span>그대로 두면 ${esc(x.why)}</span>` : ''}</span>`).join('')}</span>`;   // 그날 목록의 한 줄(단추 안이라 span 만)
const whySum = (js, ws) => { const m = new Map(), add = s => m.set(s, (m.get(s) || 0) + 1); js.forEach(j => new Set(whyRows(j).map(x => x.s)).forEach(add)); ws.forEach(x => add(x.fix.s)); return [...m].map(([s, n]) => `${s} ${n}`).join(' · '); };
// 까닭 → 카드의 줄·수정 창의 칸(설계 118). { 칸: { c: 'fix'|'ask', t: 짧은 까닭 } }
const SP_MISS = { 공장: 'factory', 종류: 'ship_type', '도착 날짜': 'arrive_date', '도착 시간': 'arrive_time', 하차지: 'dest_addr', 현장명: 'site_name', 인수자: 'receiver', 회사: 'company' };
const SP_AI = { site: 'site_name', addr: 'dest_addr', item: 'items', who: 'receiver', tel: 'phone', date: 'arrive_date', time: 'arrive_time' };
function spots(j) {
  const m = {}, put = (f, c, t) => { if (f && (!m[f] || (c === 'fix' && m[f].c !== 'fix'))) m[f] = { c, t }; }; if (arrived(j)) return m;
  for (const x of askOn() ? needWhy(j) : pvMiss(j) || pvPick(j) ? [{ code: 'miss' }] : []) {
    const c = whyFix(x) ? 'fix' : 'ask', all = (t, ...f) => f.forEach(y => put(y, c, t));
    if (x.code === 'miss') [!j.factory && '공장', !j.ship_type && '종류', ...Ship.missing(j)].filter(Boolean).forEach(n => put(SP_MISS[n] || 'items', c, SP_MISS[n] ? '빈 칸' : n));
    else if (x.code === 'chg') chgOf(j).fields.forEach(y => put(y.f, c, '업무비서에서 바뀜'));
    else if (x.code === 'ai') aiOf(j).cells.forEach(y => put(SP_AI[y.f], c, '원문과 다름'));
    else if (x.code === 'who') { for (const [n, f] of [['현장명', 'site_name'], ['인수자', 'receiver'], ['전화', 'phone']]) if (x.text.includes(n)) put(f, c, '지난 건을 보고 채움'); }
    else if (x.code === 'lost') all('품목 빠짐', 'items'); else if (x.code === 'arr') all('도착일 확인', 'arrive_date'); else if (x.code === 'move') all('장부와 날짜 다름', 'load_date'); else if (x.code === 'day') all('날짜 안 맞음', 'load_date', 'arrive_date');
    else if (x.code === 'fac') all('글에 없어 채움', 'factory'); else if (x.code === 'same') all('상차일과 도착일이 같음', 'load_date', 'arrive_date', 'ship_type'); else if (x.code === 'plt') all('PLT 수', 'items');
  }
  return m;
}
const spTag = (s, done) => `<span class="sptag ${done ? 'spd' : s.c === 'fix' ? 'spf' : 'spa'}">${done ? '고침 · 저장 전' : `${s.c === 'fix' ? '고칠 곳' : '확인'} · ${esc(s.t)}`}</span>`;
function spRow(sp, fs, name, html) {   // 카드의 한 줄. 걸린 칸이 있으면 칠함
  const l = fs.map(f => sp[f]).filter(Boolean), s = l.find(x => x.c === 'fix') || l[0]; return `<div class="row${s ? ` spr ${s.c === 'fix' ? 'spf' : 'spa'}` : ''}"><span>${name}</span><span>${html}${s ? ' ' + spTag(s) : ''}</span></div>`;
}
const SPE = { j: null, m: {} };
const spIn = f => f === 'items' ? $('items') : $('e_' + f);
function spForm(j) {   // [수정] 창: 걸린 칸을 칠하고 첫 칸이 보이게. 저장 규칙은 그대로
  SPE.j = j; SPE.m = spots(j); const l = Object.entries(SPE.m).filter(([f]) => spIn(f)); if (!l.length) return;
  for (const [f, s] of l) { const e = spIn(f); e.dataset.spf = f; s.was = f === 'items' ? spItems() : e.value;
    if (f === 'items') [...e.querySelectorAll('.it')].forEach((r, i) => {   // 걸린 품목과 그 안의 칸
      const x = (j.items || [])[i]; if (!x) return; const m = Ship.missing({ ship_type: '당착', arrive_date: 1, dest_addr: 1, site_name: 1, receiver: 1, company: 1, items: [x] }).join(), l = [/뚜껑색/.test(m) && 'lid_color', /수량/.test(m) && !(Number(x.qty) > 0) && 'qty', /수량/.test(m) && !x.unit && 'unit', /수량/.test(m) && !x.product && 'product', pltAsk(j).includes(x) && 'pallets'].filter(Boolean);
      if (l.length) r.classList.add('spi'); l.forEach(k => { const c = r.querySelector(`[data-f=${k}]`); if (c) c.classList.add('spi1'); });
    }); }
  spSync(); const e = [...$('sh').querySelectorAll('[data-spf]')]; spSee(e.find(x => x.classList.contains('spf')) || e[0]);
}
const spItems = () => [...$('items').querySelectorAll('input,select')].map(x => x.value).join('\u0001');
function spSync() {   // 고친 칸은 '고침', 되돌리면 다시 칠함
  for (const [f, s] of Object.entries(SPE.m)) { const e = spIn(f); if (!e || e.dataset.spf !== f) continue; const done = (f === 'items' ? spItems() : e.value) !== s.was, at = f === 'items' ? $('itemsT') : document.querySelector(`#sh label[for="e_${f}"]`), old = at && at.querySelector('.sptag');
    e.classList.toggle('spf', !done && s.c === 'fix'); e.classList.toggle('spa', !done && s.c !== 'fix'); e.classList.toggle('spd', done); if (!at) continue; if (old) old.remove(); at.insertAdjacentHTML('beforeend', ' ' + spTag(s, done)); }
}
for (const ev of ['input', 'change']) document.addEventListener(ev, e => { if (cur && cur.edit && cur.edit === SPE.j && e.target.closest && e.target.closest('#sh')) spSync(); });
const needJob = j => needWhy(j).length > 0, needBulk = j => { const w = needWhy(j); return w.some(x => x.code !== 'plt') && !w.some(whyFix); };   // PLT만 남은 건은 한꺼번에 확인할 것이 없음
const needKey = j => `${j.load_date || '9999'}|${j.factory || ''}`, needSort = l => l.slice().sort((a, b) => needKey(a).localeCompare(needKey(b), 'ko'));
const needJobs = l => { const n = l.filter(needJob); return [...needSort(n.filter(j => !needBulk(j))), ...needSort(n.filter(needBulk))]; };
// 출고가 아닌 업무: 생산·입고·승인 안 된 자동 등록. 늘 업무일에 놓음(도착일 보기에서도)
let WDL = [];
const inFix = x => {   // 업무비서에서 온 입고 가운데 고칠 것과 그 까닭
  const w = (x.why || []).join(' '), how = '[입고에서 정하기]를 눌러 맞는 쪽을 고르세요.', f = (s, why) => ({ s, why, how });
  if (x.ask !== '새것') return x.ask === '다름' ? f('입고 내용 다름', '앱의 입고와 업무비서가 서로 다른 채로 남아요.') : x.ask === '지운 것' ? f('지운 입고가 바뀜', '실제로 들어온 것이면 앱의 입고에서 빠져 있어요.') : f('취소된 입고', '안 들어온 것이면 입고가 실제보다 많게 적혀 있어요.');
  return x.in_id || /따로 있음/.test(w) ? f('입고 겹침', '또 적으면 같은 입고가 두 번 적혀요.') : /주문 글|도착 날짜/.test(w) ? f('주문 글', '아직 안 들어온 양이 입고로 적힐 수 있어요.') : null;
};
const wdText = x => x.product && String(x.text || '').replace(/\s*생산\s*$/, '').trim() !== x.product ? x.text : '';   // 제목과 같은 글은 두 번 안 보임
function wdCalc() {
  if (!askOn()) return WDL = [];
  const t = kstToday(), lo = farLo(), o = [], qty = y => `${Number(y.qty).toLocaleString('ko-KR')}${y.unit || ''}`;
  for (const x of waitOf().makes) { const later = x.day > t;
    o.push({ k: 'm', id: 'm' + x.id, day: x.day, fac: x.factory, title: esc(x.product ? `${x.product} 생산` : x.text), sub: [x.company && esc(x.company), '업무비서에서 승인'], text: wdText(x), more: twMade(x), chips: [later ? ['', '생산 예정'] : ['am', '생산일보에 안 적음']], fix: !x.product && { s: '생산 아닌 업무', why: '제품이 없으면 생산일보에 적을 수 없고, 진행 업무에 계속 남아요.', how: '생산이 아니면 [진행 업무에서 빼기], 생산이 맞으면 [생산일보에 적기]에서 제품을 고르세요.' }, need: !x.product ? '제품이 없어요. 생산이 아닌 업무가 생산으로 넘어온 것 같아요' : later ? '' : '실제로 만든 양을 적어야 해요',
      btns: x.product ? twBtn(x, 'twgo', '생산일보에 적기', later ? 'sm' : 'bp sm') + twBtn(x, 'twno', '진행 업무에서 빼기') : twBtn(x, 'twno', '진행 업무에서 빼기', 'bp sm') + twBtn(x, 'twgo', '생산일보에 적기') }); }
  const g = new Map(); if (!D.daysBad) for (const y of D.days) if (y.kind === '생산' && y.status !== '취소' && y.day >= lo) { const k = `${y.day}|${y.factory}|${y.book || ''}`; (g.get(k) || g.set(k, []).get(k)).push(y); }
  for (const [k, l] of g) { const bad = l.filter(y => ['확인 필요', '실패'].includes(y.status)).length, done = l.every(y => ['들어감', '이미 있음'].includes(y.status));
    o.push({ k: 'm', id: 'd' + k, day: l[0].day, fac: l[0].factory, title: `생산 ${l.length}개 적음`, sub: [l[0].book && esc(l[0].book)], text: l.slice(0, 6).map(y => `${y.product} ${qty(y)}`).join(', ') + (l.length > 6 ? ` 외 ${l.length - 6}개` : ''), chips: [bad ? ['am', '생산일보에서 확인할 것 있음'] : done ? ['ok', '생산일보에 적음'] : ['', '앱에 적음']], need: '', btns: '' }); }
  if (jnOn()) {
    for (const x of JN().ins) if (x.day >= lo) o.push({ k: 'i', id: 'i' + x.id, day: x.day, fac: x.factory, title: `${esc(x.item)} ${esc(inQty(x))}`, sub: [x.maker && esc(x.maker)], chips: [['ok', '입고 적음']], need: '', btns: '' });
    for (const x of inq().asks) { const v = x.now || x.base || x.mine || {}; if (!v.day) continue; const soon = x.ask === '예정';
      o.push({ k: 'i', id: `q${x.task}|${x.key}`, day: v.day, fac: v.factory, title: `${esc(v.item || '입고')}${v.qty == null ? '' : ' ' + esc(inQty(v))}`, sub: ['업무비서에서 승인'], text: x.src || x.raw || '', chips: [soon ? ['', '들어올 예정'] : ['am', x.ask === '새것' ? '입고에 안 적음' : '업무비서에서 바뀜']], fix: !soon && inFix(x),
        need: soon ? '' : x.ask === '새것' ? (x.in_id ? '이미 적은 입고와 같은 것 같아요' : (x.why || []).filter(s => s !== '수량 없음' || x.why.length > 1).join(' · ') || '들어온 수량을 적어야 해요') : x.ask === '다름' ? '업무비서가 바뀌었는데 앱에서도 고친 줄이에요' : x.ask === '지운 것' ? '앱에서 지운 입고인데 업무비서 내용이 바뀌었어요' : '업무비서에서 취소됐는데 앱에는 적혀 있어요',
        btns: soon ? '' : '<button class="bt bp sm" data-a="ingo" data-v="in">입고에서 정하기</button>' }); } }
  for (const x of askOf().twins) { const a = Ship.md(x.day_a), b = Ship.md(x.day_b), q = `${esc(x.item)} ${esc(inQty(x))}`, bt = (v, t, c = 'sm') => `<button class="bt ${c}" data-a="${v}" data-p="${esc(x.a + '|' + x.b)}">${t}</button>`;   // 같은 입고가 두 번(056)
    o.push({ k: 'i', id: 'w' + x.a + x.b, day: x.day_b, fac: x.factory, title: q, sub: [x.day_a !== x.day_b && `앞 것은 ${a}`], chips: [], fix: { s: '입고 겹침', why: `한 번만 들어온 것이면 입고가 ${inQty(x)} 많게 적혀 있어요.`, how: '한 번만 들어왔으면 하나를 지우고, 두 번 들어왔으면 [둘 다 맞아요]를 누르세요.' }, need: `${x.day_a === x.day_b ? `${b}에` : `${a}, ${b} 두 날에`} 같은 양이 두 번 적혀 있어요`, btns: bt('ndtwa', x.day_a === x.day_b ? '하나 지우기' : `${a} 것 지우기`) + (x.day_a === x.day_b ? '' : bt('ndtwb', `${b} 것 지우기`)) + bt('ndtwk', '둘 다 맞아요') }); }
  for (const x of waitOf().autos) o.push({ k: x.kind === '생산' ? 'm' : 'o', auto: true, id: 'a' + x.id, day: x.day, fac: x.factory, title: esc(x.product || x.text), sub: [x.company && esc(x.company), '통화에서 자동 등록'], text: wdText(x), chips: twOut(x) ? [['', [x.car && '배차 완료', x.done && '업무비서에서 끝남'].filter(Boolean).join(' · ')]] : [],
    need: twOut(x) ? '승인 안 된 출고인데 이미 배차됐거나 끝났어요. 장부에 적을 것이면 올리세요' : '업무비서에서 승인 안 된 업무예요', btns: twBtn(x, 'twup', '진행 업무에 올리기', 'bp sm') + twBtn(x, 'twno', '빼기') });
  return WDL = o;
}
const wdFac = (x, f = FILTER) => f === '전체' || !x.fac || x.fac === f, wdOn = d => WDL.filter(x => x.day === d && wdFac(x)), wdNeed = () => WDL.filter(x => x.need && wdFac(x)).sort((a, b) => a.day.localeCompare(b.day));
const WD_K = { m: ['생산', 'mk'], i: ['입고', 'in'], o: ['출고', ''] }, NEED_CHIP = '<span class="chip need">확인 필요</span>', FIX_CHIP = '<span class="chip fix">고쳐야 해요</span>', whySpan = (t, fix) => `<span class="why${fix ? ' fx' : ''}">${esc(t)}</span>`;
const wdCard = (x, date) => `<div class="tk ${WD_K[x.k][1]}${x.auto ? ' au' : ''}" data-wd="${esc(x.id)}"><b><span class="kd ${x.k}">${WD_K[x.k][0]}</span>${x.title}</b>${x.text ? `<span>${esc(x.text)}</span>` : ''}<span class="lb">${[date && Ship.md(x.day), x.fac ? esc(facName(x.fac)) : '공장 미정', ...x.sub].filter(Boolean).join(' · ')}</span>${x.more || ''}<span class="cs">${x.need ? x.fix ? FIX_CHIP : NEED_CHIP : ''}${x.chips.map(([c, s]) => `<span class="chip ${c}">${esc(s)}</span>`).join('')}</span>${x.need && x.fix ? whyBox([{ t: x.need, ...x.fix }], x.btns ? `<div class="btns">${x.btns}</div>` : '') : `${x.need ? whySpan(x.need) : ''}${x.btns ? `<div class="btns">${x.btns}</div>` : ''}`}</div>`;
const wdSec = (t, n, h, s = '건') => `<div class="sec">${t} <small>${n}${s}</small></div>${h}`;
const fixN = () => nowJobs().filter(needFix).length + WDL.filter(x => x.need && x.fix).length, needN = () => nowJobs().filter(needJob).length + WDL.filter(x => x.need).length - fixN();   // 둘은 겹치지 않음
const fixOf = l => l.filter(needFix).length + WDL.filter(x => x.need && x.fix && wdFac(x)).length;
const chkN = (k, l, f = FILTER) => PV_CHK[k][1](l).length + (k === 'need' ? WDL.filter(x => x.need && wdFac(x, f)).length : 0);
function needBtns(j, list) {
  const h = needBtns0(j, list), p = pltAsk(j).length ? `<button class="bt sm${h ? '' : ' bp'}" data-a="plt" data-j="${esc(j.id)}">PLT 넣기</button>` : '';
  return !p ? h : h ? h.replace(/<\/div>$/, p + '</div>') : `<div class="btns ndb">${p}</div>`;
}
function needBtns0(j, list) {   // 그 건 하나의 단추. 빈 칸·바뀜·AI는 건을 열어 전처럼 풂(모아 보기에서는 [수정]만 더함)
  const w = askOpen(j), ed = t => `<button class="bt sm" data-a="edit" data-j="${esc(j.id)}">${t}</button>`;
  return w.length ? `<div class="btns ndb">${ed(edWord(w))}<button class="bt sm" data-a="ndok" data-j="${esc(j.id)}">${okWord(w)}</button></div>` : list || Ship.missing(j).length ? `<div class="btns ndb">${ed('수정')}</div>` : '';
}
const needFixBox = (j, list) => whyBox(whyRows(j), needBtns(j, list), needWhy(j).filter(x => !whyFix(x)), ` data-need="${esc(j.id)}"`);
function needBox(j) {   // 펼친 건 맨 위
  const w = needWhy(j), ok = askOn() && !arrived(j) ? askRow(j).why.filter(x => x.ok) : [];
  return (needFix(j) ? needFixBox(j) : w.length ? `<div class="warn" data-need="${esc(j.id)}">${NEED_CHIP}<div class="nwl">${w.map(x => `<div>${esc(x.text)}</div>`).join('')}</div>${needBtns(j)}</div>` : '')
    + (ok.length ? `<div class="lb nok">확인함: ${ok.map(x => esc(x.text)).join(' · ')} <button class="bt sm" data-a="ndoff" data-j="${esc(j.id)}">확인 취소</button></div>` : '');
}
function needList(rows) {   // 날짜와 상관없이 모두. 고칠 것 → 한꺼번에 확인 → 적거나 정할 것(설계 102)
  const l = needJobs(pvVis()), a = l.filter(needBulk), b = l.filter(needFix), p = l.filter(j => !needBulk(j) && !needFix(j)), it = wdNeed(), ix = it.filter(x => x.fix), iy = it.filter(x => !x.fix), n = a.filter(j => !ND.off.has(String(j.id))).length, bad = b.length + ix.length;
  const ck = j => { const on = !ND.off.has(String(j.id)); return `<div class="nck"><button class="nbx${on ? ' on' : ''}" role="checkbox" aria-checked="${on}" aria-label="${esc(jobName(j))} 한꺼번에 확인에 넣기" data-a="ndck" data-j="${esc(j.id)}"><i>${on ? '✓' : ''}</i></button>${rows([j])}</div>`; };
  return (bad ? `<div class="bar fx" id="fxbar"><b>고쳐야 해요 ${bad}건</b><span class="lb">${esc(whySum(b, ix))}</span></div>${b.map(j => `<div class="nx">${rows([j])}${needFixBox(j, true).replace(' data-need=', ' data-nx=')}</div>`).join('')}${ix.map(x => wdCard(x, true)).join('')}` : '')
    + (a.length ? `<div class="bar" id="ndbar"><b>확인 필요 ${a.length}건</b><span class="lb">보고 맞으면 한꺼번에 확인해요. 엑셀에는 안 적히고 출고증도 안 나가요.</span><button class="bt bp" data-a="ndall" ${n && !ND.busy ? '' : 'disabled'}>${n ? `고른 ${n}건 한꺼번에 확인` : '고른 건이 없어요'}</button></div>${a.map(ck).join('')}` : '')
    + (p.length + iy.length ? wdSec('적거나 정할 것', p.length + iy.length, p.map(j => `<div class="nx">${rows([j])}${needBtns(j)}</div>`).join('') + iy.map(x => wdCard(x, true)).join('')) : '');
}
/** 출고증을 만들거나 보냈다고 적기 전에 꼭 정할 것. 이미 보낸 건은 안 막음 */
const needHard = j => outsOf(j).length ? [] : askOpen(j).filter(x => ['arr', 'day', 'lost'].includes(x.code));
function needStop(j) {
  const w = needHard(j); if (!w.length) return false; if (EMB) { closeSheet(); render(); return true; }
  if (cur) closeSheet(); if (TAB !== 'pending') go('pending', () => pvShow(j)); else if (String(PV.open) !== String(j.id)) { pvShow(j); render(); }
  const e = document.querySelector(`[data-need="${j.id}"]`); if (e) { e.classList.add('nhit'); if (e.scrollIntoView) e.scrollIntoView({ block: 'center' }); const k = e.querySelector('button'); if (k) k.focus({ preventScroll: true }); }
  toast(`출고증 전에 먼저 정해 주세요: ${w[0].text}`); return true;
}
const needRows = (l, bulk) => l.map(j => ({ job: j.id, seen: Object.fromEntries(askOpen(j).filter(x => x.bulk || !bulk).map(x => [x.code, x.face])) })).filter(x => Object.keys(x.seen).length);
async function needSave(rows, one) {
  let r = null; ND.busy = true; await act(async () => { try { r = await API.okSet(rows, one); } finally { ND.busy = false; } }); if (msg || !r) return;
  const c = (r.changed || []).length, t = r.n ? `${r.n}건을 확인한 것으로 적었어요.${c ? ` ${c}건은 그 사이 내용이 바뀌어 그대로 뒀어요.` : ''}` : '그 사이 내용이 바뀌었어요. 다시 보고 눌러 주세요.';
  ND.undo = r.n ? r.done : null; toast(t, null, r.n ? '<button class="bt sm" data-a="ndundo">되돌리기</button>' : '', 10e3);
}
async function needClick(a, b) {
  const j = b.dataset.j && D.jobs.find(x => String(x.id) === b.dataset.j); if (b.dataset.j && !j) { await refresh(); toast('이 건이 목록에서 빠졌어요.'); return; }
  if (a === 'ndck') { const k = String(j.id); if (!ND.off.delete(k)) ND.off.add(k); render(); const e = [...document.querySelectorAll('[data-a=ndck]')].find(x => x.dataset.j === k); if (e) e.focus({ preventScroll: true }); return; }
  if (a === 'ndall') {
    const l = needJobs(pvVis()).filter(x => needBulk(x) && !ND.off.has(String(x.id))); if (!l.length) return; cur = { need: needRows(l, true) };
    $('sh').innerHTML = `<h2 id="shT" style="margin:0;font-size:19px">${l.length}건을 확인한 것으로 할까요?</h2><div class="ndl">${l.map(x => `<div class="cd"><b>${esc(jobName(x))}</b><div>${esc(jobItems(x))}</div><div class="lb">상차 ${x.load_date ? Ship.md(x.load_date) : '미정'} · 도착 ${x.arrive_date ? Ship.md(x.arrive_date) : '미정'}</div>${needWhy(x).filter(y => y.code !== 'plt').map(y => `<div class="why">${esc(y.text)}</div>`).join('')}</div>`).join('')}</div>
    <div class="lb">확인 표시만 사라져요. 엑셀에 적히거나 출고증이 나가지 않아요.</div><div class="btns"><button class="bt" data-a="close">취소</button><button class="bt bp" data-a="ndgo">확인 완료</button></div><div class="lb" id="shMsg" role="status"></div>`;
    $('sheet').classList.add('on'); return; }
  if (a === 'ndgo') { const r = cur && cur.need; if (!r || ND.busy) return; b.disabled = true; closeSheet(); await needSave(r, false); return; }
  if (a === 'ndok') { if (ND.busy) return; b.disabled = true; await needSave(needRows([j], false), true); return; }
  if (a === 'ndoff') { b.disabled = true; await act(() => API.okClear([{ job: j.id, seen: Object.fromEntries(askRow(j).why.filter(x => x.ok).map(x => [x.code, x.face])) }])); if (!msg) toast('확인을 취소했어요. 다시 확인 필요로 보여요.'); return; }
  if (/^ndtw/.test(a)) {   // 겹친 입고. 지우기는 한 번 더 물음
    const p = b.dataset.p, x = askOf().twins.find(y => y.a + '|' + y.b === p), sheet = cur && cur.twin; if (!x) { if (sheet) closeSheet(); await refresh(); toast('그 사이 바뀌었어요. 다시 봐 주세요.'); return; }
    if (a === 'ndtwk') { b.disabled = true; await act(() => API.pairOk(x.a, x.b, x.face, true)); if (!msg) { ND.undo = { pair: x }; toast('둘 다 맞는 것으로 적었어요.', null, '<button class="bt sm" data-a="ndundo">되돌리기</button>', 10e3); } return; }
    const id = a === 'ndtwa' ? x.a : x.b, day = Ship.md(a === 'ndtwa' ? x.day_a : x.day_b), ins = JN().ins.find(y => y.id === id);
    if (a !== 'ndtwd') { cur = { twin: id }; $('sh').innerHTML = `<h2 id="shT" style="margin:0;font-size:19px">${day} 입고를 지울까요?</h2><div class="cd"><b>${esc(x.item)} ${esc(inQty(ins || x))}</b><div class="lb">${[x.factory && facName(x.factory), ins && ins.maker, ins && ins.memo].filter(Boolean).map(esc).join(' · ')}</div></div><div class="lb">앱의 입고에서만 지워요. 업무비서의 업무는 그대로예요.</div>
    <div class="btns"><button class="bt" data-a="close">취소</button><button class="bt br" data-a="ndtwd" data-p="${esc(p)}">지우기</button></div><div class="lb" id="shMsg" role="status"></div>`; $('sheet').classList.add('on'); return; }
    const kill = cur && cur.twin; if (!kill) return; b.disabled = true; closeSheet(); await act(() => API.inDrop(kill)); if (!msg) toast('입고 하나를 지웠어요.'); return; }
  if (a === 'ndundo' && ND.undo && ND.undo.pair) { const x = ND.undo.pair; ND.undo = null; hideToast(); await act(() => API.pairOk(x.a, x.b, x.face, false)); if (!msg) toast('되돌렸어요. 다시 고쳐야 할 것으로 보여요.'); return; }
  if (a === 'ndundo') { const r = ND.undo; ND.undo = null; hideToast(); if (!r) return; await act(() => API.okClear(r)); if (!msg) toast('되돌렸어요. 다시 확인 필요로 보여요.'); }
}
const needHome = () => { if (!askOn()) return ''; const f = fixN(), n = needN(), m = nowJobs().filter(needBulk).length; return (f ? tdl('data-a="chkgo" data-v="need"', `고쳐야 할 것 ${f}건 <small>${esc(whySum(nowJobs().filter(needFix), WDL.filter(x => x.need && x.fix)))}</small>`, true).replace('tdl warn', 'tdl warn fx') : '') + (n ? tdl('data-a="chkgo" data-v="need"', `확인 필요 ${n}건${m ? ` · ${m}건은 한꺼번에 확인할 수 있어요` : ''}`, true) : ''); };
// ---- 업무비서로 보낸 것(설계 97, 서버 053). 장부앱에서 고치거나 새로 넣은 것이 업무비서 승인 대기로 감. 엑셀은 승인과 상관없이 전처럼 들어감 ----
const BZ0 = () => ({ on: false, rows: [], bad: null, none: false });
let BZT = 0, BZ_ALL = false, BZSEQ = 0;
async function loadSends() {   // 읽으면서 서버가 맞춤. 053 없음 포함: 못 읽으면 표시만 안 나옴
  clearTimeout(BZT); BZT = 0; if (BOARD) return; const q = ++BZSEQ; let r;
  try { r = { ...BZ0(), ...(await API.sends()) }; } catch (e) { const no = /PGRST202|ledger_send_list/.test((e.code || '') + (e.message || '')); r = { ...BZ0(), on: !no && !!(D.bz || BZ0()).on, none: no, bad: no ? null : String(e.message || e) }; }
  if (q === BZSEQ) D.bz = r;
}
function bzSoon() { if (BOARD || !(D.bz || BZ0()).on) return; clearTimeout(BZT); BZT = setTimeout(async () => { await loadSends(); bzDraw(); }, 1500); }
const bzOf = () => D.bz || BZ0(), bzKey = x => x.kind + '|' + x.ref;
function bzRows() {   // 건마다 마지막 것 하나. 승인됨은 하루만, 본 거절은 안 보임
  const on = new Set(), day = Date.now() - 864e5;
  return bzOf().rows.filter(x => !on.has(bzKey(x)) && on.add(bzKey(x))).filter(x => x.state === '보냄' || x.state === '거절됨' && !x.seen || x.state === '승인됨' && Date.parse(x.updated_at) > day);
}
const BZ_W = { 보냄: ['bzw', '승인 대기'], 승인됨: ['ok', '승인됨'], 거절됨: ['rd', '거절함'] };
const bzJob = j => bzRows().find(x => x.kind === '출고' && x.ref === String(j.id));
const bzChip = j => { const x = bzJob(j); return x ? [BZ_W[x.state][0], x.state === '거절됨' ? '업무비서에서 거절함' : '업무비서 ' + BZ_W[x.state][1]] : null; };
const bzCells = x => x.fields.map(f => f.f === 'gone' || f.f === 'made' ? esc(f.b) : `${esc(f.k)} ${x.act === '새로' ? '' : `${f.a ? `<s>${esc(f.a)}</s>` : '빈칸'} → `}<b>${esc(f.b || '비움')}</b>`).join(' · ');
function bzName(x) {
  const v = k => (x.fields.find(f => f.f === k) || {}).b || '', j = x.kind === '출고' && (D.jobs.find(y => String(y.id) === x.ref) || (D.removed || []).find(y => String(y.id) === x.ref));
  return j ? jobName(j) : { 출고: '출고', 생산: '생산', 생산업무: '생산', 입고: '입고', 줄: '장부 줄 고침', 제품: '새 제품' }[x.kind] + (v('product') ? ' · ' + v('product') : x.kind === '제품' ? ' · ' + v('name') : '');
}
const bzSub = x => x.act === '새로' && ['생산', '입고', '제품'].includes(x.kind) ? [...x.fields.filter(f => !['product', 'name'].includes(f.f)).map(f => esc(f.b)), '새로 넣음'].join(' · ') : bzCells(x);
const bzAns = x => `<div class="bzb">${x.kind === '출고' ? `<button class="bt sm bzm" data-a="bzans" data-v="되돌리기" data-i="${esc(x.id)}">앞 값으로 되돌리기</button>` : ''}<button class="bt sm" data-a="bzans" data-v="그대로" data-i="${esc(x.id)}">그대로 두기</button></div>`;
function bzHome() {
  const S = bzOf(), l = bzRows(), rk = x => ({ 거절됨: 0, 보냄: 1 })[x.state] ?? 2, L = l.slice().sort((a, b) => rk(a) - rk(b)), w = l.filter(x => x.state === '보냄').length, n = l.filter(x => x.state === '거절됨').length;
  if (!S.on || !l.length && !S.bad) return '';
  const line = x => { const [c, t] = BZ_W[x.state], go = x.kind === '출고' && D.jobs.some(j => String(j.id) === x.ref), h = `<span class="bzt"><b>${esc(bzName(x))}</b><small>${bzSub(x)}</small></span><span class="chip ${c}">${t}</span>`;
    return `<div class="bzl">${go ? `<button class="bzg" data-a="gojob" data-j="${esc(x.ref)}">${h}</button>` : `<div class="bzg">${h}</div>`}${x.state === '거절됨' ? `<small>장부앱과 엑셀 값은 그대로예요.</small>${bzAns(x)}` : ''}</div>`; };
  return `<div class="cd bzc"><div class="bzh"><b>업무비서로 보낸 것</b>${n ? `<span class="chip rd">거절 ${n}</span>` : ''}${w ? `<span class="chip bzw">승인 대기 ${w}</span>` : ''}</div>${S.bad ? '<div class="warn">지금 업무비서로 못 보냈어요. 잠시 뒤 저절로 다시 해요.</div>' : ''}
  ${(BZ_ALL ? L : L.slice(0, 4)).map(line).join('')}${L.length > 4 ? `<button class="tdl tdmore" data-a="bzall" aria-expanded="${BZ_ALL}"><span>${BZ_ALL ? '접기 ▴' : `${L.length - 4}개 더 보기 ▾`}</span></button>` : ''}
  ${w ? `<a class="bt bzm bzgo" href="${BISEO_URL}" target="_blank" rel="noopener">업무비서에서 승인하기</a>` : ''}</div>`;
}
function bzBox(j) {   // 펼친 건 카드 안
  const x = bzJob(j); if (!x || x.state === '승인됨') return '';
  return x.state === '보냄' ? `<div class="bzn"><b>업무비서 승인 대기</b><div>${bzCells(x)}</div><div class="lb">엑셀에는 승인과 상관없이 들어가요.</div></div>`
    : `<div class="bzn no"><b>업무비서에서 거절했어요</b><div>${bzCells(x)}</div><div class="lb">장부앱과 엑셀 값은 그대로예요.</div>${bzAns(x)}</div>`;
}
function bzSet() {   // 설정
  const S = bzOf(); if (S.none) return '';
  return `<div class="cd" id="bzset"><div class="top"><b>업무비서 승인으로 보내기</b><span class="chip ${S.on ? 'ok' : ''}" style="margin-left:auto">${S.on ? '켜짐' : '꺼짐'}</span></div><div class="lb">장부앱에서 고치거나 새로 넣은 것이 업무비서의 승인 대기에 '장부앱에서 보냄'으로 올라가요. 엑셀에는 승인과 상관없이 전처럼 들어가요.${S.on ? ' 꺼도 이미 보낸 카드는 업무비서에 남아요.' : ' 켠 뒤에 고친 것부터 보내요.'}</div><button class="bt ${S.on ? '' : 'bp'}" data-a="bzon" data-v="${S.on ? '' : '1'}">${S.on ? '끄기' : '켜기'}</button></div>`;
}
function bzDraw() {   // 적던 것을 건드리지 않게 그 자리만
  const h = $('bzhome'); if (h) h.innerHTML = bzHome();
  document.querySelectorAll('[data-bzj]').forEach(e => { const j = D.jobs.find(x => String(x.id) === e.dataset.bzj); if (!j) return; if (e.dataset.bzk === 'box') { e.innerHTML = bzBox(j); return; } const c = bzChip(j); e.innerHTML = c ? `<span class="chip ${c[0]}">${c[1]}</span>` : ''; });
}
async function bzClick(a, b) {
  if (a === 'bzall') { BZ_ALL = !BZ_ALL; bzDraw(); const e = document.querySelector('[data-a=bzall]'); if (e) e.focus({ preventScroll: true }); return; }
  b.disabled = true;
  if (a === 'bzon') { const on = !!b.dataset.v; await act(() => API.sendSwitch(on)); if (!msg) toast(on ? '켰어요. 지금부터 고친 것이 업무비서 승인 대기로 가요.' : '껐어요.'); return; }
  const how = b.dataset.v, x = bzOf().rows.find(y => y.id === b.dataset.i), put = x && (D.puts.find(p => String(p.job_id) === x.ref) || {}).status;
  await act(() => API.sendAnswer(b.dataset.i, how)); if (!msg) toast(how === '그대로' ? '장부앱 값을 그대로 뒀어요.' : ['들어감', '이미 있음'].includes(put) ? '앞 값으로 되돌렸어요. 장부에 넣은 건은 장부도 고칠지 이어서 물어요.' : '앞 값으로 되돌렸어요.');
}
// ---- 가져온 뒤 업무비서에서 바뀐 건(설계 62). 안 내보낸 건은 서버가 저절로 맞추고(auto), 나머지는 여기서 물음. 지운 건은 알리기만 ----
const CHG0 = () => ({ changes: [], removed: [], auto: [], ai: [] }), CHG_CHIP = ['am', '업무비서에서 바뀜'], AI_CHIP = ['am', 'AI가 다르게 봄'];
async function loadChg() { try { D.chg = { ...CHG0(), ...(await API.taskChanges()) }; } catch (e) { D.chg = CHG0(); } }   // SQL 041 없음 포함: 나머지 화면은 그대로(장부 막기는 서버가 함)
const chgIn = (k, j) => ((D.chg || CHG0())[k] || []).find(x => String(x.job_id) === String(j.id)), chgOf = j => chgIn('changes', j);
const aiOf = j => ckOn() ? chgIn('ai', j) : undefined, aiNames = j => [...new Set(aiOf(j).cells.map(x => CK_F[x.f]).filter(Boolean))].join(', ');
const CHG_F = { items: '품목', arrive_date: '도착일', arrive_time: '도착 시간', dest_addr: '하차지', receiver: '인수자', phone: '전화', factory: '공장', company: '회사' };
const chgVal = (f, v) => v == null || v === '' ? '(빈칸)' : f === 'arrive_date' && /^\d{4}-\d\d-\d\d$/.test(v) ? Ship.md(v) : f === 'factory' ? facName(v) : String(v);
const chgRows = xs => `<div class="fxd">${xs.map(x => x.ok === false ? `<div><span class="lb">${CHG_F[x.f]}</span> 새 글을 못 읽었어요. 업무비서 글: <b>${esc(x.now)}</b></div>`
  : `<div><span class="lb">${CHG_F[x.f] || esc(x.f)}</span> ${x.mine == null || x.mine === '' ? '빈칸' : `<s>${esc(chgVal(x.f, x.mine))}</s>`} → <b>${esc(chgVal(x.f, x.now))}</b>${x.ed ? ' <span class="chip">앱에서 고친 칸</span>' : ''}</div>`).join('')}</div>`;
const chgBtn = (x, how, t, c = '') => `<button class="bt ${c}" data-a="cgans" data-j="${esc(x.job_id)}" data-v="${how}" data-sig="${esc(x.sig)}">${t}</button>`;
function chgBox(j) {
  const x = chgOf(j), au = chgIn('auto', j), ai = aiOf(j); let h = '';
  if (x) {
    const can = x.fields.filter(y => y.ok !== false), ed = can.filter(y => y.ed), sent = outsOf(j).length > 0, bad = x.fields.length > can.length;
    h += `<div class="warn" data-chg="${esc(j.id)}"><b>업무비서에서 이 건이 바뀌었어요.</b>${chgRows(x.fields)}
    ${['들어감', '이미 있음'].includes((putOf(j) || {}).status) ? '<div>장부에는 옛 내용이 들어 있어요. 바꾸면 장부를 고칠지 이어서 물어요.</div>' : x.hold ? '<div>정할 때까지 장부에는 안 들어가요.</div>' : ''}${can.length && sent ? '<div>바꾸면 출고증도 다시 보내야 할 수 있어요.</div>' : ''}${j.invoice_note && can.some(y => y.f === 'items') ? `<div>송장 표기 '${esc(j.invoice_note)}'도 맞는지 봐 주세요.</div>` : ''}${bad ? '<div>못 읽은 칸은 [수정]에서 직접 고친 뒤 [앱 내용 그대로 두기]를 눌러 주세요.</div>' : ''}
    <div class="btns" style="margin-top:8px">${can.length ? chgBtn(x, '바꾸기', '업무비서 내용으로 바꾸기', 'bp') : ''}${ed.length && ed.length < can.length ? chgBtn(x, '고친 칸 두기', '내가 고친 칸은 두고 바꾸기') : ''}${chgBtn(x, '그대로', '앱 내용 그대로 두기')}</div></div>`;
  }
  if (au) h += `<div class="lb" data-chgauto="${esc(j.id)}">업무비서에서 바뀌어 저절로 맞췄어요(${tm(au.at)}).${chgRows(au.fields)}</div>`;
  if (ai) h += `<div class="warn" data-chgai="${esc(j.id)}"><b>노트북 AI가 발주 원문과 다르게 봤어요.</b>${ai.cells.filter(c => CK_F[c.f]).map(c => `<div style="margin-top:6px"><b>${CK_F[c.f]}</b> ${esc(c.why || (c.st === '빠짐' ? '원문에 있는 내용이 빠진 것 같아요.' : '원문과 다른 것 같아요.'))}<div class="ckq">${esc(c.quote || '')}</div></div>`).join('')}
    <div class="lb">AI가 틀릴 수 있어요. 틀린 칸이 있으면 [수정]에서 고쳐 주세요.</div><button class="bt sm" data-a="cgseen" data-j="${esc(j.id)}" style="margin-top:6px">봤어요, 건이 맞아요</button></div>`;
  return h;
}
function chgGone() {   // 지운 뒤 업무비서에서 바뀐 건. 저절로 안 되살림
  const l = (D.chg || CHG0()).removed || []; if (!l.length) return '';
  return `<div class="cd" id="cggone"><b>지운 건이 업무비서에서 바뀌었어요 <span class="mono">${l.length}</span>건</b>${l.map(x => `<div class="twr" data-cg="${esc(x.job_id)}"><b>${esc(x.company || '회사 미정')} · ${esc(x.site_name || String(x.dest_addr || '하차지 미정').split(' ').slice(0, 2).join(' '))}</b> <span class="lb">${x.items ? esc(x.items) + ' · ' : ''}도착 ${x.arrive_date ? Ship.md(x.arrive_date) : '미정'}</span>${chgRows(x.fields)}<div class="btns">${chgBtn(x, '올리기', '진행 업무에 다시 올리기', 'bp sm')}${chgBtn(x, '지운 채', '지운 채로 두기', 'sm')}</div></div>`).join('')}</div>`;
}
function chgHome() {
  const n = k => askOn() ? 0 : PV_CHK[k][1](D.jobs).length, c = n('chg'), a = n('ai'), g = ((D.chg || CHG0()).removed || []).length;
  return !c && !a && !g ? '' : `<div id="homechg">${c ? tdl('data-a="chkgo" data-v="chg"', `업무비서에서 바뀐 출고 ${c}건`, true) : ''}${a ? tdl('data-a="chkgo" data-v="ai"', `AI가 원문과 다르게 본 출고 ${a}건`, true) : ''}${g ? tdl('data-a="chkgo" data-v="gone"', `지웠는데 업무비서에서 바뀐 출고 ${g}건`) : ''}</div>`;
}
async function chgClick(a, b) {
  const id = b.dataset.j; b.disabled = true;
  if (a === 'cgseen') { await act(() => API.checkSeen(id)); if (!msg) toast('확인한 것으로 적었어요.'); return; }
  const how = b.dataset.v; await act(() => API.taskAnswer(id, how, b.dataset.sig)); if (msg) return;
  const j = D.jobs.find(x => String(x.id) === String(id));
  if (how === '올리기' && j) { FILTER = '전체'; pvShow(j); render(); }
  toast(how === '올리기' ? '새 내용으로 진행 업무에 올렸어요. 빈 칸이 없는지 봐 주세요.' : how === '지운 채' ? '지운 채로 뒀어요. 또 바뀌면 다시 알려 드려요.' : how === '그대로' ? '앱 내용을 그대로 뒀어요. 또 바뀌면 다시 알려 드려요.' : j && outsOf(j).length && slipSt(j) === '바뀜' ? '바꿨어요. 바뀐 내용으로 출고증을 다시 보내 주세요.' : '바꿨어요.');
}
/** 장부에 넣기 전, AI가 다르게 본 칸이 남았으면 한 번만 물음 */
let PUT_OK = null;
function putHold(j, b) {
  const x = aiOf(j); if (!x || PUT_OK === `${j.id}|${x.at}` || b.dataset.go) { if (x && b.dataset.go) PUT_OK = `${j.id}|${x.at}`; return false; }
  const old = $('putask'); if (old) old.remove();
  b.insertAdjacentHTML('beforebegin', `<div class="warn" id="putask" role="group" aria-label="장부에 넣기 전 확인"><b>AI가 발주 원문과 다르게 본 칸이 있어요: ${aiNames(j)}</b><div class="btns" style="margin-top:8px"><button class="bt bp" data-a="edit" data-j="${esc(j.id)}">고치기</button><button class="bt" data-a="${esc(b.dataset.a)}" data-go="1" data-j="${esc(j.id)}">그래도 넣기</button></div></div>`);
  $('putask').querySelector('button').focus({ preventScroll: true }); return true;
}
function renderPending() {
  const facs = [...new Set([...Object.keys(Ship.CFG.FACTORY || {}), ...D.jobs.map(j => j.factory).filter(Boolean)])];
  if (FILTER !== '전체' && !facs.includes(FILTER)) FILTER = '전체';
  wdCalc(); pvSync();
  const vis = pvVis(), bad = IMPORT_RES && !IMPORT_RES.ok && !IMPORTING, line = `<div class="lb" id="impline"${bad ? '' : ' style="text-align:center"'}>${impLine()}</div>`;
  const ck = Object.entries(PV_CHK).filter(([k]) => ![...PV_ED, 'todo', 'car'].includes(k) && (askOn() ? !['miss', 'pick', 'chg', 'ai'].includes(k) : k !== 'need')).map(([k, [n]]) => [k, n, chkN(k, vis)]).filter(x => x[2]);   // 빈 칸·미정·바뀜·AI는 '확인 필요' 안에서 까닭으로 보임
  const facBar = LAY ? '' : `<div class="chips"><button class="fc" style="margin-left:auto" data-a="import" ${IMPORTING ? 'disabled' : ''}>${IMPORTING ? '가져오는 중…' : '새 건 가져오기'}</button></div>`;   // 공장 버튼은 목록 제목 옆(facTabs)
  const ckBar = ck.length ? `<div class="chips" id="pvck" role="group" aria-label="확인할 건"><span class="lb">확인할 건</span>${ck.map(([k, n, c]) => { const f = k === 'need' ? fixOf(vis) : 0; return `<button class="fc ck ${k === 'fresh' ? 'nw' : ''}${f ? ' fx' : ''} ${PV.chk === k ? 'on' : ''}" data-a="pvchk" data-v="${k}" aria-pressed="${PV.chk === k}">${f ? `고쳐야 해요 ${f}${c - f ? ` · 확인 필요 ${c - f}` : ''}` : `${n} ${c}`}</button>`; }).join('')}</div>` : '';
  const names = `<div id="nmline">${nameLine()}</div>`, forms = D.jobs.length ? formBar() : '', me = pvShown(pvItems()), one = me ? `<div class="pvo">${card(me, freshJobs(vis).includes(me))}</div>` : '';
  if (LAY && PV.big) return `<div class="col pvw">${bad ? line : ''}${pvBig(facs)}${ckBar}${bad ? '' : line}</div>`;
  const side = LAY && !me && !PV.chk; if (side) setTimeout(edLoad, 0);
  if (LAY) return `<div class="col scr" data-scr="cal">${pvCal()}${ckBar}${names}${side ? edClose() : ''}</div><div class="col">${bad ? line : ''}${chgGone()}${askOn() ? '' : waitBox()}${forms}${pvList(facs)}${bad ? '' : line}</div><div class="col scr" data-scr="job:${me ? esc(me.id) : ''}">${side ? edTodo(vis) + edStock() + edLast(vis) : one}</div>`;
  if (jobView()) return `${forms}${one}${names}`;   // 모바일: 고른 건만 화면 가득
  return `${facBar}
  ${bad ? line : ''}${chgGone()}${forms}${askOn() ? '' : waitBox()}
  ${pvCal()}
  ${ckBar}
  ${pvList(facs)}
  ${names}${bad ? '' : line}`;   // 정식명 줄은 길어질 수 있어 목록 아래(달력·목록을 밀지 않게)
}
function runImport(auto) {
  if (IMPORTING) { if (auto) AGAIN = true; return IMPORTING; }
  if (auto) lastAuto = Date.now();
  IMPORTING = (async () => {
    render();
    let ok = false;
    try {
      const n = await API.importTasks();
      const at = new Date().toISOString(); try { localStorage.setItem(LAST_KEY, at); } catch (e) {}
      IMPORT_RES = { n, at, ok: true }; ok = true;
      if (!auto) msg = n ? `업무비서에서 새 출고 ${n}건을 가져왔어요.` : '';
    } catch (e) {
      if (auto && e && e.code === '23505') IMPORT_RES = { n: 0, at: new Date().toISOString(), ok: true };   // 다른 기기·창이 같은 건을 먼저 가져감
      else { IMPORT_RES = { ok: false, err: e.message || String(e) }; if (!auto) msg = '가져오기 실패: ' + (e.message || e); }
    }
    IMPORTING = null;
    await refresh();
    if (!auto && ok) { markSeen(); render(); if (!IMPORT_RES.n && TAB === 'pending') toast('업무비서에 새 건이 없어요.'); }
    if (AGAIN) { AGAIN = false; setTimeout(autoImport, 0); }
  })();
  return IMPORTING;
}
function newBar(n) {
  return `<div class="good newbar" role="status" id="newbar"><span style="flex:1">업무비서에서 새로 승인된 출고 <b class="mono">${n}</b>건이 들어왔어요</span><button class="bt bp sm" data-a="newgo">진행 업무에서 보기</button><button class="bt sm" data-a="newx">닫기</button></div>`;
}
function impLine() {
  const last = lastImport(), res = IMPORT_RES;
  const line = IMPORTING ? '가져오는 중…' : res && !res.ok ? `<span style="color:var(--rd)">가져오기 실패: ${esc(res.err)}</span>`
    : res ? (res.n ? `새 출고 <b class="mono">${res.n}</b>건을 가져왔어요.` : '새 건이 없어요.') : '';
  return `${line}${last ? `${line ? ' · ' : ''}마지막 가져오기 <span class="mono">${tm(last)}</span> (이 기기)` : ''}`;
}
const importBtn = (c = '') => `<button class="bt ${c}" data-a="import" ${IMPORTING ? 'disabled' : ''}>${icon('get')}${IMPORTING ? '가져오는 중…' : '새 건 가져오기'}</button>`;
function importLine() {
  const res = IMPORT_RES;
  return `${res && res.ok && res.n ? '<div class="chips"><button class="bt sm" data-a="newgo">진행 업무에서 보기</button></div>' : ''}<div class="lb" id="impline">${impLine()}</div>`;
}
const facName = f => (Ship.CFG.FACTORY && Ship.CFG.FACTORY[f] && Ship.CFG.FACTORY[f].name) || f;
// 전에 ④ 입차 안내까지 끝낸 건(서버 기록)만 끝난 것으로 봄. 문자 버튼은 0.6.6에서 없앰(docs/15)
const isDone = j => (D.stage[j.id] || '신규') === '입차안내';
const pendingOf = list => list.filter(j => !isDone(j));
const todoOf = list => pendingOf(list).filter(j => !arrived(j));   // 할 일 숫자 = 도착이 안 지난 건(설계 36)
function laptop() {
  if (DEMO) return DEMO_LAPTOP ? 'on' : 'off';
  if (SERVER !== 'ok') return 'unknown';
  return (D.devices || []).some(d => !d.revoked_at && d.last_seen && Date.now() - Date.parse(d.last_seen) < LAPTOP_MIN * 60e3) ? 'on' : 'off';
}
function pill() {
  const sv = { demo: ['db', '시험'], ok: ['dg', '서버'], err: ['dr', '서버 끊김'], wait: ['dx', '서버'] }[SERVER];
  const lp = { on: ['dg', '노트북 연결됨'], off: ['da', '노트북 꺼짐'], unknown: ['dx', '노트북 확인 불가'] }[laptop()];
  if (!LAY && !DEMO) { const [c, t] = SERVER === 'err' ? ['dr', '서버 끊김'] : SERVER !== 'ok' ? ['dx', '연결 중'] : laptop() === 'on' ? ['dg', '연결됨'] : lp; return `<span class="${c}" id="lpstate">● ${t}</span>`; }   // 모바일은 한마디로
  return `<span class="${sv[0]}">● ${sv[1]}</span><span class="${lp[0]}" id="lpstate">● ${lp[1]}</span>${DEMO ? '<span class="dx">● 드라이브 준비 중</span>' : ''}`;
}
function go(t, show) { if (!TAB_OK(t)) return; TAB = t; if (t === 'pending') { markSeen(); pvReset(); if (show) show(); } if (t === 'home') HD = HD0(); if (t === 'book') BX.open = false; if (t === 'daily') TL.say = ''; if (t === 'close') { CL.mon = clFirst(); CL.say = CL.other = ''; CL.at = 0; } MC = null; try { history.replaceState(history.state, '', '#' + t); } catch (e) {} REJ = null; render(); try { window.scrollTo(0, 0); } catch (e) {} }
function toast(text, backId, more = '', ms = 5000) {
  if (EMB && !more && $('shMsg')) { shSay(text); return; }
  const el = $('toast'); el.innerHTML = `<span style="flex:1">${esc(text)}</span>${backId ? `<button class="bt sm" data-a="jback" data-j="${esc(backId)}">되살리기</button>` : ''}${more}`;
  el.classList.add('on'); clearTimeout(toastTimer); toastTimer = setTimeout(hideToast, ms);
}
function hideToast() { clearTimeout(toastTimer); $('toast').classList.remove('on'); $('toast').innerHTML = ''; }
function demoBar() {
  if (!DEMO) return '';
  const T = (v, on, a, b2) => `<button class="bt sm" data-a="dtog" data-v="${v}" aria-pressed="${on}">${on ? a : b2}</button>`;
  return `<div class="demo">시험 모드: 가짜 데이터예요. ${T('laptop', DEMO_LAPTOP, '노트북 연결됨', '노트북 꺼짐')}${T('schema', DEMO_SCHEMA, '구조 경고 발생', '구조 정상')}${T('reject', DEMO_REJECT, '거절 미리보기 끄기', '거절 미리보기')}<button class="bt sm" data-a="dapprove">시험: 업무비서 승인 1건</button><button class="bt sm" data-a="reset">처음으로</button></div>`;
}
function rejectBox(j) {
  if (!REJ || REJ.id !== j.id) return `<button class="bt br" data-a="rej" data-j="${esc(j.id)}">거절 (시험 · 저장 안 됨)</button>`;
  const chip = r => `<button class="fc ${REJ.reason === r ? 'on' : ''}" data-a="rejr" data-v="${r}" aria-pressed="${REJ.reason === r}">${r}</button>`;
  return `<div class="cd" style="border-color:rgba(239,68,68,.5)"><b style="color:var(--rd)">거절 사유를 골라 주세요 <span class="chip soon">시험 · 저장 안 됨</span></b>
  <div class="chips">${chip('오입력')}${chip('중복')}${chip('기타')}</div><div class="lb">사유를 골라야 거절하기가 켜져요.</div>
  <div class="btns"><button class="bt" data-a="rejc">취소</button><button class="bt" style="background:#B91C1C;border-color:#B91C1C" data-a="rejok" ${REJ.reason ? '' : 'disabled'}>거절하기</button></div></div>`;
}
function flowNodes() {
  const lp = laptop() === 'on';
  if (DEMO) {
    const s3 = DEMO_SCHEMA ? ['r', '멈춤'] : lp ? ['g', '완료'] : ['', '대기'];
    const s4 = DEMO_SCHEMA ? ['', '안 함'] : lp ? ['g', '완료'] : ['', '대기'];
    const s5 = DEMO_SCHEMA ? ['', '안 함'] : ['g', '완료'];
    return [['g', '① 서버', '완료'], [lp ? 'g' : 'a', '② 노트북', lp ? '완료' : '대기'], [s3[0], '③ 임시확인', s3[1]], [s4[0], '④ 원본반영', s4[1]], [s5[0], '⑤ 백업', s5[1]]];
  }
  const l = laptop();
  return [[SERVER === 'ok' ? 'g' : 'r', '① 서버', SERVER === 'ok' ? '완료' : '끊김'], [l === 'on' ? 'g' : l === 'off' ? 'a' : '', '② 노트북', l === 'on' ? '연결됨' : l === 'off' ? '대기' : '확인 불가'], ...putFlow(), ['', '⑤ 백업', '노트북에서']];   // 백업 결과는 노트북만 앎(서버에 안 알림)
}
const putStops = () => D.puts.filter(x => ['확인 필요', '실패'].includes(x.status) && D.jobs.some(j => j.id === x.job_id));
function putFlow() {   // ③④는 장부 넣기 기록으로만 정함. 모르는 것은 정상이라고 안 적음(설계 36)
  const two = (c3, t3, c4, t4) => [[c3, '③ 임시확인', t3], [c4, '④ 원본반영', t4]], has = (...s) => D.puts.some(x => s.includes(x.status)), on = putModes(), test = !on.includes('실제');
  if (SERVER !== 'ok' || D.putsBad) return two('', '확인 불가', '', '확인 불가');
  if (!on.length) return two('', '꺼짐', '', '꺼짐');
  const n = putStops().length, no = test ? '안 함(시험)' : '대기';
  if (n) return two('r', `멈춤 ${n}건`, '', '안 함');
  if (has('교체중')) return two('g', '완료', 'a', '넣는 중');
  if (has('처리중')) return two('a', '확인 중', '', no);
  if (has('대기')) return two('a', '기다림', '', no);
  if (has('생산 대기')) return two('a', '생산 대기', '', no);
  if (test) return has('사본만') ? two('g', '완료', '', no) : two('', '없음', '', no);
  return has('들어감') ? two('g', '완료', 'g', '완료') : two('', '없음', '', '없음');
}
// 업무비서 앱으로 이동(설계 50). 새 창으로 열어야 설치된 앱이 받고, 여기 적던 것도 남음
const BISEO_URL = 'https://caterjuni9048-cell.github.io/ai-biseo-release/';
const biseoLink = () => `<a class="bt" id="homeBiseo" href="${BISEO_URL}" target="_blank" rel="noopener">${icon('biseo')}AI비서업무</a>`;   // 모바일은 홈, 컴퓨터용은 위 줄
const tdl = (at, text, w) => `<button class="tdl${w ? ' warn' : ''}" ${at}><span>${text}</span><span class="ar" aria-hidden="true">›</span></button>`;   // '확인할 것' 한 줄. 누르면 그 자리로
function pendHome() {
  const n = k => askOn() ? 0 : PV_CHK[k][1](D.jobs).length, m = n('miss'), p = n('pick'), s = putStops();
  return !m && !p && !s.length ? '' : `<div id="homepend">${s.length ? tdl(`data-a="gojob" data-j="${esc(s[0].job_id)}"`, `장부에 넣다가 멈춘 출고 ${s.length}건`) : ''}${m ? tdl('data-a="chkgo" data-v="miss"', `빈 칸이 있는 출고 ${m}건`) : ''}${p ? tdl('data-a="chkgo" data-v="pick"', `공장·종류를 안 고른 출고 ${p}건`) : ''}</div>`;
}
function todoCard() {   // 흩어져 있던 알림을 하나로(설계 45). 없으면 안 보임
  wdCalc(); const h = needHome() + chgHome() + fixHome() + pendHome() + stockHome() + (askOn() ? '' : waitHome()) + dayHome() + npHome() + jnHome() + frHome() + plHome() + ceHome();
  const n = todoCount(h), more = !LAY && n > 3;   // 모바일은 셋까지만 보이고 나머지는 접음(todoFold)
  return h ? `<div class="cd todo" id="todo"><b>확인할 것 <span class="mono">${n}</span></b>${h}${more ? `<button class="tdl tdmore" data-a="todoall" aria-expanded="${TODO_ALL}"><span>${TODO_ALL ? '접기 ▴' : `${n - 3}개 더 보기 ▾`}</span></button>` : ''}</div>` : '';
}
const todoCount = h => (h.match(/class="(tdl|dyi)[ "]/g) || []).length;
function todoFold() { if (LAY || TODO_ALL) return; const e = $('todo'); if (e) [...e.querySelectorAll('.tdl:not(.tdmore),.dyi')].forEach((x, i) => { x.hidden = i > 2; }); }
function renderHome() {
  const P = todoOf(nowJobs()), late = pendingOf(nowJobs()).length - P.length, at = j => j.load_date || j.arrive_date || '9999', first = [...P].sort((a, b) => at(a).localeCompare(at(b)))[0];
  const d = new Date(), wd = '일월화수목금토'[d.getDay()];
  const made = D.slips.filter(x => x.status === '만들어짐').length;
  const lp = laptop(), stop = DEMO ? 0 : putStops().length;
  let hint = DEMO && DEMO_SCHEMA ? `<div class="stop" role="status">장부 구조가 바뀌어 ③에서 멈췄어요. 기존 장부 파일은 그대로 두었어요.</div>`
    : stop && SERVER === 'ok' ? `<div class="stop" role="status">장부 넣기가 멈춘 건 ${stop}건 · 장부는 그대로예요. 진행 업무 탭의 그 건에서 까닭을 볼 수 있어요.</div>`
    : lp === 'off' ? `<div class="warn">노트북이 꺼져 있어 대기 중이에요. 켜지면 임시 사본 확인 후 이어서 반영해요.</div>`
    : lp === 'unknown' ? `<div class="warn">서버에 연결되지 않아 노트북 상태를 확인할 수 없어요.</div>`
    : `<div class="good">③에서 문제가 있으면 기존 장부는 그대로 두고 빨간 멈춤으로 알려요.</div>`;
  const badge = DEMO ? '<span class="chip ex">시험 미리보기</span>' : putModes().length && !putModes().includes('실제') ? '<span class="chip ex">시험 모드</span>' : '';
  const inst = INSTALL_EVT && !standalone() ? `<div class="good newbar"><span style="flex:1">휴대폰에 앱으로 설치할 수 있어요</span><button class="bt bp sm" data-a="install">설치</button></div>` : '';
  const t = kstToday(), on = n => D.jobs.filter(j => j.load_date === addDay(t, n)), today = on(0), here = D.jobs.filter(j => j.arrive_date === t), todo = todoCard(), nTodo = todoCount(todo) - (todo.includes('tdmore') ? 1 : 0);
  const sum = `<div class="lb" id="homeSum">처리할 출고가 <span class="mono">${P.length}</span>건 있어요</div>${late ? `<div class="lb" id="homePast">도착이 지난 건 ${late}건은 진행 업무 탭에 그대로 있어요.</div>` : ''}`;
  const flow = `<div class="line" id="flow">${flowNodes().map(([c, n, s]) => `<div class="nd ${c}"><i></i><span>${n}</span><span>${s}</span></div>`).join('')}</div>${hint}`;
  const kpis = `<div class="kpi"><div class="cd"><span class="lb">출고증 만들어짐</span><b class="mono">${made}건</b></div>
  <div class="cd"><span class="lb">${DEMO ? '구조 경고' : '장부에 넣음'}</span>${DEMO ? `<b class="mono" style="color:${DEMO_SCHEMA ? 'var(--rd)' : 'inherit'}">${DEMO_SCHEMA ? 1 : 0}건</b>` : D.putsBad ? '<b style="font-size:16px">확인 불가</b>' : `<b class="mono" id="kpiput">${D.puts.filter(x => x.status === '들어감').length}건</b>`}</div></div>`;
  const next = today.length ? today : first ? P.filter(j => at(j) === at(first)).sort((a, b) => (b === first) - (a === first)) : [], [fc, ft] = DEMO && DEMO_SCHEMA ? ['rd', '멈춤'] : SERVER === 'err' ? ['rd', '서버 끊김'] : stop ? ['rd', `${stop}건 멈춤`] : lp === 'off' ? ['am', '노트북 꺼짐'] : lp === 'unknown' ? ['', '확인 불가'] : ['ok', '멈춘 것 없음'];
  const bookBox = `<details class="cd" id="flowbox" ${(FLOWO ?? fc === 'rd') ? 'open' : ''}><summary><b>${LAY ? '엑셀 장부' : '장부 반영'}</b><span class="chip ${fc}">${ft}</span></summary>${LAY ? bookLine() : ''}<div class="top">${badge}</div>${flow}${LAY ? '' : kpis}${treeCard()}</details>`;
  if (LAY) return `${demoBar()}${inst}${alHome()}${firstLine()}${mkHome()}${dashKpi(P, today, here, nTodo)}<div class="hd">${weekBoard()}<div class="col">${homeTable(hdName(hdDay()), hdDay(), hdOn(hdDay()))}${late ? `<div class="lb" id="homePast">도착이 지난 건 ${late}건은 진행 업무에 그대로 있어요.</div>` : ''}${homeStock()}${importLine()}</div>
    <div class="col hds"><div id="bzhome">${bzHome()}</div>${todo || '<div class="cd"><b>확인할 것</b><div class="lb">지금은 없어요.</div></div>'}${weekTons()}${bookBox}</div></div>`;
  return `${demoBar()}${inst}${alHome()}
  <div class="cd"><div class="top"><span class="lb">${d.getMonth() + 1}/${d.getDate()}(${wd})</span>${SERVER === 'err' ? '<span class="chip rd">서버 확인 필요</span>' : ''}</div>
  <div class="big" id="homeDay">오늘 상차 <span class="mono">${today.length}</span>건 · 도착 <span class="mono">${here.length}</span>건</div>${sum}
  <div class="btns">${importBtn('bp')}${biseoLink()}</div>${importLine()}</div>
  <div id="bzhome">${bzHome()}</div>${mkHome()}${todo}
  ${next.length ? `<div class="cd" id="homenext"><div class="top"><b>${today.length ? '오늘 상차할 건' : '먼저 처리할 출고'}</b>${today.length ? '' : `<span class="lb">${first.load_date ? '상차 ' + Ship.md(first.load_date) : '상차일 미정'}</span>`}<button class="bt sm" style="margin-left:auto" data-a="tab" data-v="pending">모두 보기 ›</button></div>
  ${next.slice(0, 3).map(j => `<button class="tdl" data-a="gojob" data-j="${esc(j.id)}"><span><b>${esc(jobName(j))}</b><br><span class="lb">${itemLines(j)}${(j.items || []).length > 1 ? '' : ' · '}${esc(j.factory || '공장 미정')}</span></span>${homeChip(j)}</button>`).join('')}${next.length > 3 ? `<div class="lb">그 밖에 ${next.length - 3}건</div>` : ''}</div>` : '<div class="cd">처리할 출고 건이 없어요.</div>'}
  ${bookBox}`;
}
document.addEventListener('toggle', e => { if (e.target.id === 'flowbox') FLOWO = e.target.open; }, true);
const itemLines = j => (j.items || []).length ? j.items.map(x => `<span class="iln">${esc(qtyName(x))}</span>`).join('') : '품목 없음';   // 줄이지 않고 품목마다 한 줄
const homeChip = j => { const [c, t] = chgOf(j) ? CHG_CHIP : aiOf(j) ? AI_CHIP : pvMiss(j) ? ['am', `빈 칸 ${Ship.missing(j).length}`] : slipChip(j); return `<span class="chip ${c}">${esc(t)}</span>`; };
function homeTable(name, day, list) {   // 컴퓨터용 홈: 그날 상차 표. 줄을 누르면 그 건
  const key = j => `${j.factory || ''}|${j.ship_type || ''}`, chip = ([c, t], cut) => `<span class="chip ${c}">${esc(t.replace(cut, ''))}</span>`;
  const row = j => `<tr data-a="gojob" data-j="${esc(j.id)}" tabindex="0" role="button" aria-label="${esc(jobName(j))} 열기"><td class="wrap"><b>${esc(jobName(j))}</b></td><td class="wrap">${itemLines(j)}</td><td>${esc(j.factory || '미정')}${j.ship_type ? ' · ' + esc(j.ship_type) : ''}</td><td>${HD.by === 'load_date' ? '' : `${j.load_date ? mdOf(j.load_date) : '미정'} → `}${j.arrive_date ? mdOf(j.arrive_date) : '미정'} ${j.arrive_time ? esc(j.arrive_time) : '<span class="da">시간 없음</span>'}</td><td>${carChip(j, '배차 ')}</td><td>${chgOf(j) ? chip(CHG_CHIP, '') + ' ' : ''}${aiOf(j) ? chip(AI_CHIP, '') + ' ' : ''}${pvMiss(j) ? chip(['am', `빈 칸 ${Ship.missing(j).length}`], '') + ' ' : ''}${chip(slipChip(j), '출고증 ')}</td><td>${chip(putChip(j) || ['', '아직'], '장부 ')}</td></tr>`;
  return `<div class="cd" id="hdtbl"><div class="top"><b>${name} ${HD.by === 'load_date' ? '상차' : '도착'}</b><span class="lb">${name === Ship.md(day) ? '' : Ship.md(day) + ' · '}${list.length}건${list.length ? ' · 줄을 누르면 그 건이 열려요' : ''}</span>${day === kstToday() ? '' : '<button class="fc" style="margin-left:auto" data-a="hdtoday">오늘로</button>'}</div>${list.length ? `<div class="tblw"><table class="tbl hm"><thead><tr><th>현장</th><th>제품</th><th>공장</th><th>${HD.by === 'load_date' ? '도착' : '상차 → 도착'}</th><th>배차</th><th>출고증</th><th>엑셀 장부</th></tr></thead><tbody>${list.slice().sort((a, b) => key(a).localeCompare(key(b), 'ko')).map(row).join('')}</tbody></table></div>` : `<div class="lb">${name} ${HD.by === 'load_date' ? '상차' : '도착'} 건이 없어요.</div>`}</div>`;
}
// ---- 컴퓨터용 홈 대시보드 + 왼쪽 달력(설계 67). null = 늘 오늘(자정이 지나도 따라감) ----
const HD0 = () => ({ day: null, wk: null, by: 'load_date' });
let HD = HD0(), MC = null;   // HD 홈에서 고른 날·보는 주·기준, MC 왼쪽 달력이 보는 달(null = 고른 날의 달)
const DASH_MAX = 6, FAC_TONE = { 당진: 'f1', 공주: 'f2' }, facTone = f => FAC_TONE[f] || 'f0';
const hdDay = () => HD.day || kstToday(), hdWk = () => HD.wk || weekOf(hdDay()), hdOn = d => D.jobs.filter(j => j[HD.by] === d), hdLo = () => DAY_MIN;
const hdName = d => ({ [kstToday()]: '오늘', [addDay(kstToday(), 1)]: '내일', [addDay(kstToday(), -1)]: '어제' })[d] || Ship.md(d);
const tonSum = l => Math.round(l.flatMap(j => j.items || []).filter(i => i.unit === '톤').reduce((a, i) => a + (Number(i.qty) || 0), 0) * 1000) / 1000, tonsText = n => `${n.toLocaleString('ko-KR')}톤`;
const dashFacs = () => Object.keys(Ship.CFG.FACTORY || {}), facCount = l => dashFacs().map(f => `${f} ${l.filter(j => j.factory === f).length}`).concat(l.some(j => !dashFacs().includes(j.factory)) ? [`미정 ${l.filter(j => !dashFacs().includes(j.factory)).length}`] : []).join(' · ');
const makeOn = () => D.daysBad || dayMode() !== '끔', madeOn = d => D.days.filter(x => x.kind === '생산' && x.status !== '취소' && dyIs(x, d));
function madeSum(l) {   // 단위마다 더함. 톤 먼저
  const m = new Map(); l.forEach(x => m.set(x.unit, (m.get(x.unit) || 0) + (Number(x.qty) || 0)));
  return [...m].sort((a, b) => (b[0] === '톤') - (a[0] === '톤')).map(([u, n]) => `${(Math.round(n * 1000) / 1000).toLocaleString('ko-KR')}${u}`);
}
function dashKpi(P, today, here, nTodo) {
  const k = (at, l, v, s, c = '') => `<button class="kt ${c}" ${at}><span class="l">${l}</span><span class="g" aria-hidden="true">›</span><b>${v}</b><span class="s">${s}</span></button>`, m = D.daysBad ? [] : madeOn(kstToday()), t = madeSum(m), no = SERVER === 'err' && !D.jobs.length, n = l => no ? '확인 불가' : l.length + '건';
  return `<div class="kpi">${k('data-a="chkgo" data-v="todo"', '처리할 출고', n(P), facCount(P))}${k('data-a="hdgo" data-v="load_date"', '오늘 상차', n(today), today.length ? `${tonsText(tonSum(today))} · ${facCount(today)}` : '오늘은 없어요')}${k('data-a="hdgo" data-v="arrive_date"', '오늘 도착', n(here), here.length ? `${tonsText(tonSum(here))} · ${facCount(here)}` : '오늘은 없어요')}${makeOn() ? k('data-a="ingo" data-v="make"', '오늘 생산', D.daysBad ? '확인 불가' : t[0] || '0건', D.daysBad ? '생산 기록을 못 읽었어요' : m.length ? [...t.slice(1), `적은 것 ${m.length}줄`].join(' · ') : '아직 적은 것이 없어요') : ''}${carKpi(k, no)}${k(`data-a="hdtodo" ${nTodo ? '' : 'disabled'}`, '확인할 것', nTodo + '가지', nTodo ? '누르면 목록으로' : '지금은 없어요', nTodo ? 'am' : '')}</div>`;
}
// ---- 배차 상태(설계 77): 업무비서 tasks 를 읽기만. 뜻은 업무비서의 배차확인 불(carLamp)과 같게. 컴퓨터용 홈에서만 보임 ----
// checks 1 = 배차문자 보냄, 2 = 이 대수로 끝(그때 차 목록) · dispatch.state 완료|재확인(취소 문자 옴)|떼기 · cars[].ok_at = 차가 맞다고 누름
const carKey = c => c && c.plate ? String(c.plate) : c && c.driver ? '기사:' + c.driver : '';
function carNeed(p) {   // 톤 합계 ÷ 27 올림. 업무비서와 같은 식
  const t = [...String(p || '').matchAll(/(\d+(?:\.\d+)?)\s*톤(?!\s*(?:카고|윙|탑|트럭|차|추레라))/g)].map(x => +x[1]).filter(x => x > 0 && x < 500);
  return t.length ? Math.min(30, Math.max(1, Math.ceil(t.reduce((a, b) => a + b, 0) / 27))) : 1;
}
function carRead(t) {   // 업무 한 줄 → 상태만. 기사 이름·전화·차량번호는 여기서 버림
  const d = t.dispatch && typeof t.dispatch === 'object' ? t.dispatch : {}, ck = t.checks || {}, k1 = ck['1'], k2 = ck['2'], on2 = !!k2 && k2.on === true, re = d.state === '재확인';
  const cs = re || d.state === '완료' ? (Array.isArray(d.cars) && d.cars.length ? d.cars : [d]).filter(carKey) : [];
  const old = d.by === '준' || on2 && k2.by !== 'auto' && String(k2.at || '') >= String(d.set_at || ''), okN = cs.filter(c => +d.v === 2 ? !!c.ok_at : old).length, need = Math.max(carNeed(t.product), cs.length);
  const fin = on2 && Array.isArray(k2.cars) && k2.cars.map(String).sort().join('|') === cs.map(carKey).sort().join('|'), hand = !cs.length && on2 && !Array.isArray(k2.cars);
  const sent = k => ck[k] && ck[k].on === true ? ck[k].at || '-' : '';
  return { id: t.id, cat: t.category || '', msg: { o: sent('o'), d: sent('1'), f: sent('f') }, off: t.status !== '정상', gone: !!t.hidden_at, done: !!t.done, day: t.task_date || '', n: cs.length, okN, need, asked: !!k1 && k1.on === true ? k1.at || '-' : '', st: re ? '다시' : hand || cs.length && okN === cs.length && (okN >= need || fin) ? '확정' : cs.length ? '확인' : '' };
}
let CARSEQ = 0;
async function loadCars() {   // 폰도 읽음(진행 단계, 설계 121). 못 읽은 건은 '확인 불가'이고 전 값은 안 남김
  const q = ++CARSEQ, ids = [...new Set(D.jobs.map(j => j.task_id).filter(Boolean))]; let r;
  try { r = ids.length ? await API.cars(ids) : { rows: [], bad: [] }; } catch (e) { r = { rows: [], bad: ids }; }
  if (q === CARSEQ) D.cars = { by: Object.fromEntries(r.rows.map(t => [t.id, carRead(t)])), bad: r.bad };
}
const CAR_ACT = ['다시', '전', '확인', '요청'];   // 할 일의 차례
function carOf(j) {   // {k 갈래, c 색, t 짧은 말, why 까닭}
  const R = (k, c, t, why) => ({ k, c, t, why: why || '' });
  if (!j.task_id) return R('모름', '', '배차 모름', '업무비서 업무와 이어지지 않은 건이에요');
  if (!D.cars || D.cars.bad.includes(j.task_id)) return R('불가', '', '배차 확인 불가', '업무비서 배차를 못 읽었어요');
  const x = D.cars.by[j.task_id], past = !!j.load_date && j.load_date < kstToday();
  if (!x || x.gone) return R('모름', '', '배차 모름', '업무비서에서 이 업무를 찾지 못했어요');
  if (x.off) return R('취소', 'rd', '업무 취소', '업무비서에서 취소된 업무예요');
  const live = !past && !x.done, act = (k, c, t, why) => live ? R(k, c, t, why) : R('지남', '', t, why);
  if (x.st === '다시') return act('다시', 'rd', '배차 다시', '배차가 안 된다는 문자가 왔어요');
  if (x.st && x.day && j.load_date && x.day !== j.load_date) return act('확인', 'am', '배차 날짜 확인', `업무비서는 ${Ship.md(x.day)}, 여기는 ${Ship.md(j.load_date)} 상차예요`);
  if (x.st === '확정') return R('확정', 'ok', `배차 확정${x.n > 1 ? ` ${x.n}대` : ''}`);
  if (x.st === '확인') return x.okN < x.n ? act('확인', 'am', live ? '차 확인 필요' : '차 확인 안 함', '붙은 차가 맞는지 업무비서에서 확인해 주세요') : act('확인', 'am', `배차 ${x.n}/${x.need}대`, `톤수로는 ${x.need}대인데 ${x.n}대만 붙었어요`);
  if (!live) return R('지남', '', '차 기록 없음', '업무비서에 붙은 차가 없어요');
  return x.asked ? R('요청', 'vi', '배차 요청함', `${Date.parse(x.asked) ? tm(x.asked) + '에 ' : ''}요청하고 아직 답이 없어요`) : R('전', 'am', '배차 전', '배차 문자를 아직 안 보냈어요');
}
// ---- 출고 진행 6단계(설계 121): 업무비서 출고 카드의 확인 불(lampList)과 같은 차례·같은 말. 보기만 하고 누르면 업무비서의 그 업무가 열림. 업무비서가 규칙을 바꾸면 여기도 바꿀 것 ----
const STEP_NM = [['o', '출고확인', '문자'], ['d', '배차', '문자'], ['slip', '출고증', ''], ['f', '공장출고', '문자'], ['car', '배차', '확인'], ['done', '출고', '완료']];
const stepAt = v => { if (!Date.parse(v)) return ''; const a = new Date(Date.parse(v) + 9 * 36e5).toISOString(); return (a.slice(0, 10) === kstToday() ? a.slice(11, 16) : mdOf(a.slice(0, 10))) + ' '; };
function stepSlip(j, done) {   // 출고증은 장부앱 기록이 기준(업무비서도 이 기록을 읽어 보임)
  if (D.outsErr) return ['q', '확인 불가']; const c = chgOf(j), s = slipSt(j);
  if (s === '전부터') return ['off', '기록 없음']; if (c && c.hold) return done ? ['off', '미발송'] : ['wait', '확인 필요'];
  if (s === '보냄') { const o = outsOf(j).filter(x => SENT.test(x.how)).at(-1); return ['on', `${stepAt(o && o.created_at)}발송`]; }
  return done ? ['off', '미발송'] : s === '바뀜' ? ['wait', '다시 발송'] : ['go', '미발송'];
}
function stepsOf(j) {   // [{k, nm, nm2, st: on 끝남|wait 봐야 함|go 할 차례|off 아직|q 모름, t 작은 글}] 여섯. 업무비서에 단계가 없는 건은 null
  if (!j.task_id) return null; const bad = !D.cars || D.cars.bad.includes(j.task_id), x = bad ? null : D.cars.by[j.task_id];
  if (!bad && (!x || x.gone || x.off || x.cat && !['출고', '배차'].includes(x.cat))) return null;
  const q = ['q', '확인 불가'], m = k => bad ? q : x.msg[k] ? ['on', `${stepAt(x.msg[k])}발송`] : [x.done ? 'off' : 'go', '미발송'];
  const car = bad ? q : x.st === '확정' ? ['on', x.n > 1 ? `${x.n}대 확인` : '확인 완료'] : x.st === '다시' ? [x.done ? 'off' : 'wait', '다시 확인'] : x.st === '확인' ? x.done ? ['off', '확인 안 함'] : ['wait', x.need > 1 ? `${x.okN}/${x.need} 확인` : '확인 필요'] : ['off', x.done ? '차 기록 없음' : '배차 대기'];
  const L = [m('o'), m('d'), stepSlip(j, !!x && x.done), m('f'), car, bad ? q : x.done ? ['on', '완료'] : ['off', '출고 전']];
  return STEP_NM.map(([k, nm, nm2], i) => ({ k, nm, nm2, st: L[i][0], t: L[i][1] }));
}
const STEP_SAY = { on: '끝남', wait: '확인 필요', go: '아직', off: '아직', q: '확인 불가' };
const stepIn = (x, i) => `<i aria-hidden="true">${x.st === 'on' ? '✓' : x.st === 'q' ? '?' : i + 1}</i><em>${x.nm}${x.nm2 ? `<wbr>${x.nm2}` : ''}</em><small>${esc(x.t)}</small>`;
function stepRow(j) {   // 목록 카드: 현장명 줄 오른쪽 끝의 작은 점 6개(준 1/1 21:59). 이름·날짜는 점에 마우스를 올리거나 펼친 건에서
  const l = stepsOf(j), nm = x => `${x.nm}${x.nm2} ${esc(x.t)}`; if (!l) return '';
  return `<span class="sgx" role="img" aria-label="진행 ${l.filter(x => x.st === 'on').length}/6. ${l.map(nm).join(', ')}">${l.map(x => `<i class="${x.st}" data-st="${x.k}" title="${nm(x)}">${{ on: '✓', wait: '!', q: '?' }[x.st] || ''}</i>`).join('')}</span>`;
}
function stepBox(j) {   // 펼친 건: 누를 수 있는 여섯 칸
  const l = stepsOf(j); if (!l) return ''; const n = l.filter(x => x.st === 'on').length, left = l.filter(x => x.st !== 'on'), no = l.every(x => x.st === 'q' || x.k === 'slip'), url = BISEO_URL + '#p=' + encodeURIComponent(j.task_id);
  return `<div class="stb" id="stepbox"><div class="sth2"><b>진행 단계</b><span class="lb">${no ? '업무비서를 못 읽어서 지금은 알 수 없어요' : n === 6 ? '6단계 모두 끝났어요' : `6단계 중 ${n}단계 끝 · 남은 것 ${left.map(x => x.nm + x.nm2).join(', ')}`}</span></div>
  <div class="stps big">${l.map((x, i) => x.k === 'slip' ? `<button class="st1 ${x.st}" data-a="pvslip" data-j="${esc(j.id)}" data-st="slip" aria-label="${x.nm} ${esc(x.t)}. 아래 출고증 칸으로">${stepIn(x, i)}</button>` : `<a class="st1 ${x.st}" href="${url}" target="_blank" rel="noopener" data-st="${x.k}" aria-label="${x.nm}${x.nm2} ${esc(x.t)}. 업무비서에서 열기">${stepIn(x, i)}</a>`).join('')}</div>
  <div class="lb">누르면 업무비서의 이 업무가 열려요. 거기서 끝내면 여기도 저절로 ✓가 돼요.</div></div>`;
}
const carChip = (j, cut) => { const x = carOf(j); return `<span class="chip ${x.c}" data-car="${x.k}" title="${esc(x.why)}">${esc(cut && x.k !== '전' ? x.t.replace(cut, '') : x.t)}</span>`; };
// 상차가 오늘 이후인 것. '완료'(출고증 보냄 + 장부 들어감)여도 배차가 안 됐으면 셈: 완료는 배차를 안 보기 때문
const carAhead = l => todoOf(l).filter(j => j.load_date && j.load_date >= kstToday()), carTodo = l => carAhead(l).filter(j => CAR_ACT.includes(carOf(j).k));
function carKpi(k, no) {
  const l = carAhead(nowJobs()).map(j => carOf(j).k), n = (...w) => l.filter(x => w.includes(x)).length, a = n('전', '다시'), rest = [['답 없음', n('요청')], ['차 확인', n('확인')], ['확인 불가', n('불가')]].filter(x => x[1]).map(x => x.join(' '));
  const none = no || l.length > 0 && n('불가') === l.length, any = a + n('요청', '확인') > 0;
  return k(`data-a="chkgo" data-v="car" ${any ? '' : 'disabled'}`, '배차 전', none ? '확인 불가' : a + '건', none ? '업무비서 배차를 못 읽었어요' : rest.join(' · ') || (a ? '배차 문자를 보내야 해요' : '남은 배차가 없어요'), a ? 'am' : '');
}
function firstJobs(jobs) {   // 할 일 {l: 상차일 → 갈래 → 도착 시간 차례, note: 못 읽은 것}. 홈의 맨 위 줄과 대시보드가 함께 씀
  const SL = { '안 보냄': '출고증을 아직 안 보냈어요', 바뀜: '보낸 출고증과 지금 내용이 달라요', '받아 둠': '출고증을 보낸 기록이 없어요' }, A = carAhead(jobs), bad = A.some(j => carOf(j).k === '불가');
  const l = A.map(j => { const x = carOf(j), i = CAR_ACT.indexOf(x.k), s = i < 0 && x.k !== '취소' && !D.outsErr && SL[slipSt(j)]; return i >= 0 ? { j, r: i, t: x.t, c: x.c, w: x.why } : s ? { j, r: 9, t: '출고증 보내기', c: 'am', w: s } : null; }).filter(Boolean)
    .sort((a, b) => a.j.load_date.localeCompare(b.j.load_date) || a.r - b.r || (a.j.arrive_date || '9').localeCompare(b.j.arrive_date || '9') || arriveMin(a.j) - arriveMin(b.j));
  return { l, note: [bad ? '배차는 확인 불가' : '', D.outsErr ? '출고증은 확인 불가' : ''].filter(Boolean).join(' · ') };
}
function firstLine() {   // 맨 위 한 줄: 할 일의 맨 앞 건
  if (SERVER === 'err' && !D.jobs.length) return '';
  const { l, note } = firstJobs(nowJobs()), f = l[0];
  if (!f) return `<div class="cd fst" id="first"><b>지금 먼저 할 일</b><span class="lb">${note || '지금 급한 일은 없어요.'}</span></div>`;
  return `<button class="cd fst on" id="first" data-a="gojob" data-j="${esc(f.j.id)}"><b>지금 먼저 할 일</b><span class="chip ${f.c}">${esc(f.t)}</span><span class="fw"><b>${hdName(f.j.load_date)} 상차 · ${esc(jobName(f.j))}</b><span class="lb">${esc(f.w)}</span></span><span class="lb">${[l.length > 1 ? `그 밖에 ${l.length - 1}건` : '', note].filter(Boolean).join(' · ')}</span><span class="ar" aria-hidden="true">›</span></button>`;
}
function arriveMin(j) { const m = /(오전|오후)?\s*(\d{1,2})\s*(?:시|:)\s*(\d{1,2})?/.exec(j.arrive_time || ''); return m ? (+m[2] % 12 + (m[1] === '오후' || !m[1] && +m[2] >= 12 ? 12 : 0)) * 60 + (+m[3] || 0) : 9999; }
function weekBoard() {
  const w = hdWk(), t = kstToday(), sel = hdDay(), wd = HD.by === 'load_date' ? '상차' : '도착', this1 = w === weekOf(t), lo = hdLo();
  const cell = (j) => `<button class="wj ${facTone(j.factory)}${jobDone(j) ? ' done' : ''}" data-a="gojob" data-j="${esc(j.id)}" title="${esc(jobName(j))}"><b>${esc(jobName(j))}</b>${itemLines(j)}<span class="cs">${jobDone(j) ? '<span class="chip dn">✓ 완료</span>' : ''}${carChip(j)}</span><em>${esc(j.factory || '공장 미정')} · ${HD.by === 'load_date' ? `${j.arrive_date ? mdOf(j.arrive_date) : '미정'} ${esc(j.arrive_time || '시간 없음')} 도착` : `${j.load_date ? mdOf(j.load_date) : '미정'} 상차 · ${esc(j.arrive_time || '시간 없음')}`}</em></button>`;
  const days = [0, 1, 2, 3, 4, 5, 6].map(i => { const d = addDay(w, i), l = hdOn(d).sort((a, b) => `${a.factory || ''}`.localeCompare(`${b.factory || ''}`, 'ko')), n = tonSum(l);
    return `<div class="wd${d === t ? ' td' : ''}${d === sel ? ' on' : ''}${i === 0 ? ' u' : i === 6 ? ' s' : ''}"><button class="wh" data-a="hdday" data-v="${d}" aria-pressed="${d === sel}" aria-label="${Ship.md(d)} ${wd} ${l.length}건 표로 보기"><b>${d.slice(8) === '01' ? mdOf(d) : +d.slice(8)}</b><span>${'일월화수목금토'[i]}${d === t ? ' · 오늘' : ''}</span>${l.length ? `<span class="n">${l.length}건${n ? ` ${tonsText(n)}` : ''}</span>` : ''}</button>${l.slice(0, DASH_MAX).map(cell).join('')}${l.length > DASH_MAX ? `<button class="wm" data-a="hdday" data-v="${d}">+${l.length - DASH_MAX}건 더</button>` : ''}</div>`; }).join('');
  return `<div class="cd" id="wboard"><div class="top"><b>${this1 ? '이번 주 ' : ''}${wd}</b><span class="lb">${mdOf(w)} ~ ${mdOf(addDay(w, 6))} · 날짜를 누르면 아래 표가 바뀌어요</span><span class="wbr">${dashFacs().map(f => `<span class="lg ${facTone(f)}">${esc(f)}</span>`).join('')}<span class="pvs" role="group" aria-label="날짜 기준">${[['load_date', '상차일'], ['arrive_date', '도착일']].map(([k, l]) => `<button data-a="hdby" data-v="${k}" class="${HD.by === k ? 'on' : ''}" aria-pressed="${HD.by === k}">${l}</button>`).join('')}</span>${this1 ? '' : '<button class="fc" data-a="hdtoday">이번 주</button>'}<button class="pvn" data-a="hdwk" data-v="-1" aria-label="이전 주" ${addDay(w, -1) < lo ? 'disabled' : ''}>◀</button><button class="pvn" data-a="hdwk" data-v="1" aria-label="다음 주">▶</button></span></div>
  <div class="wb">${days}</div>${farLine()}</div>`;
}
// ---- 홈 재고(설계 78): 생산일보 재고에서 아직 안 적힌 출고를 뺀 '남을 양'. 컴퓨터용 홈에서만, 읽기만. 셈은 stockleft.js ----
const HS = { key: '', r: null }, hsSee = () => LAY && (TAB === 'home' || edSee()), hsOn = () => hsSee() && !!window.StockLeft && !!window.BookRead && (DEMO || !!uid) && SERVER !== 'err' && document.visibilityState !== 'hidden';
const hsTags = () => [['a', 'a2'], ...(book2() ? [['b', 'b2']] : [])];
const hsBook = tag => { const { b } = skFind(tag), m = BX.bk[tag]; return b && b.has && m && m.s && m.key === bxKey(b) ? m : null; };   // 지금 저장된 장부를 읽은 것만. 옛것으로는 셈하지 않음
function hsBag(p, l) { const k = (Ship.CFG.SLIP || {}).kg_per_bag || {}; return [p, ...l].map(n => Number(k[n])).find(n => n > 0) || null; }
function hsCalc() {   // 못 읽었으면 null. 같은 자료면 앞의 답
  if (NM.st !== 'ok' || !window.StockLeft) return null; const ms = hsTags().map(([c, t]) => [c, hsBook(t)]); if (!ms.some(x => x[1])) return null;
  const jobs = nowJobs().filter(j => !/^시험/.test(String(j.company || '').trim()) && carOf(j).k !== '취소').map(j => ({ id: j.id, company: j.company, factory: j.factory, load_date: j.load_date, arrive_date: j.arrive_date, items: (j.items || []).map(x => x.book_name ? { ...x, product: x.book_name } : x), put: D.puts.some(x => x.job_id === j.id && x.status === '들어감' && x.mode === '실제') }));
  const key = JSON.stringify([kstToday(), NF.g, ms.map(x => x[1] && x[1].key), jobs]); if (HS.key === key) return HS.r;
  try { HS.r = StockLeft.calc({ books: Object.fromEntries(ms.map(([c, m]) => [c, m && { s: m.s, rows: s => bxRows(m, s) }])), jobs, names: NM.names, aliases: NM.aliases, cos: { a: putCfg().companies || [], b: (book2() || {}).name || '' }, today: kstToday(), bagKg: hsBag }); } catch (e) { HS.r = { err: (e && e.message) || String(e) }; }
  HS.key = key; return HS.r;
}
const hsShort = () => { const r = LAY && hsCalc(); return r && r.rows ? Object.values(r.rows).flat().filter(x => x.short) : []; };
function stockHome() { const n = hsShort().length; return n ? tdl('data-a="hsgo"', `남을 재고가 모자란 제품 ${n}개`) : ''; }
const hsLive = x => !!(x.now || x.go || x.late || x.ask);
// 재고 줄(hsCalc().rows.a·b)을 제품마다 하나로: {dry: [{k, name, at: {공장: [줄]}, etc: [칸이 없는 공장의 줄]}], wet: [줄]}. 차례는 재고표 그대로, 재고도 출고도 없는 줄은 뺌
function hsGroup(rows, F = dashFacs()) {
  const on = rows.filter(hsLive), by = new Map(); on.filter(x => x.k[0] === 'd').forEach(x => { if (!by.has(x.k)) by.set(x.k, { k: x.k, name: x.name, at: Object.fromEntries(F.map(f => [f, []])), etc: [] }); const g = by.get(x.k); (F.includes(x.f) ? g.at[x.f] : g.etc).push(x); });
  return { dry: [...by.values()], wet: on.filter(x => x.k[0] === 'w') };
}
function hsTable(c, tag, R) {
  const { b } = skFind(tag), m = hsBook(tag), any = BX.bk[tag], nm = (bxCos().find(x => x[0] === c) || ['', ''])[1], re = '<button class="bt sm" data-a="hsre">다시</button>', bad = w => `<div class="warn hsb" role="alert"><span><b>생산일보를 못 읽음</b> · ${esc(w)}</span>${re}</div>`;
  let st = '', t = '';
  if (!SK.list && (SK.err || SERVER === 'err')) st = bad(SK.err || '서버에 연결되지 않았어요'); else if (!SK.list) st = '<div class="lb">생산일보를 읽는 중…</div>'; else if (!b) st = bad('노트북이 이 회사 생산일보를 아직 안 올렸어요'); else if (!b.has) st = bad(b.why || '엑셀 파일이 아직 안 올라왔어요');
  else if (!m) st = any && any.err && any.bad === bxKey(b) ? bad(any.err) : '<div class="lb">생산일보를 읽는 중…</div>';
  else {
    if (SK.err) st = '<div class="lb">새로 저장했는지 확인하지 못했어요. 조금 뒤 다시 봐요.</div>';
    const rs = R && R.rows ? R.rows[c] : [...m.s.dry.flatMap(d => d.fs.map(f => ({ k: 'd:' + d.name, name: d.name, f: f.f, sheet: f.sheet, u: '톤', now: f.v / 1000 }))), ...m.s.wet.filter(w => !w.src).map(w => ({ k: 'w:' + w.name, name: w.name, f: '', u: w.u, now: w.v }))], left = !!(R && R.rows), F = dashFacs(), { dry, wet } = hsGroup(rs, F);
    // 칸 하나: 큰 숫자 = 남을 양(셈하지 못했으면 지금 재고). 줄어든 까닭은 있을 때만 아래에. small = 당진·공주가 아닌 공장(제품 이름 아래)
    const why = x => left && (x.go || x.late) ? [`재고 ${bxN(x.now)}`, x.go ? `나갈 것 ${bxN(x.go)}` : '', x.late ? `<em>장부에 없는 출고 ${bxN(x.late)}</em>` : ''].filter(Boolean).join(' · ') : '';
    const seat = (x, small) => `<button class="hc${small ? ' s' : ''}" data-a="hsrow" data-v="${esc(x.k)}" data-c="${c}" data-s="${esc(x.sheet || '')}" title="생산일보 줄 보기">${small ? esc(x.f || '공장 없음') + ' ' : ''}${left || small ? '' : '<span class="hn">재고 </span>'}<b class="${x.short ? 'hx' : left ? '' : 'hn'}">${bxN(left ? x.left : x.now)}<i>${x.u}</i></b>${x.short ? ' <span class="chip rd">부족</span>' : ''}${x.ask ? ` <span class="chip am">확인 필요 ${bxN(x.ask)}${x.u}</span>` : ''}${why(x) ? `<span class="hy">${why(x)}</span>` : ''}</button>`;
    const row = g => `<tr><td class="wrap"><b>${esc(g.name)}</b>${g.etc.map(x => seat(x, true)).join('')}</td>${F.map(f => `<td>${g.at[f].map(x => seat(x)).join('') || '<span class="hn">-</span>'}</td>`).join('')}</tr>`;
    t = dry.length + wet.length ? `<table class="tbl hs"><thead><tr><th>제품</th>${F.map(f => `<th><span class="hf ${facTone(f)}">${esc(f)}</span></th>`).join('')}</tr></thead><tbody>${dry.map(row).join('')}${wet.length ? `<tr class="hw"><td colspan="${F.length + 1}">액상 · 공장 구분 없음</td></tr>${wet.map(x => `<tr><td class="wrap"><b>${esc(x.name)}</b></td><td colspan="${F.length}">${seat(x)}</td></tr>`).join('')}` : ''}</tbody></table>` : '<div class="lb">재고가 있는 제품이 없어요.</div>';
    const both = m.s.wet.filter(w => w.src).map(w => w.name); if (both.length) t += `<div class="lb">${esc(both.join(', '))}: ${esc((bxCos().find(x => x[0] !== c) || ['', '다른 회사'])[1])} 재고와 함께 써서 그쪽에 있어요.</div>`;
    const odd = m.s.dry.filter(d => d.odd).map(d => d.name); if (odd.length) t += `<div class="lb da">공장을 더한 값과 합계 칸이 다른 제품: ${esc(odd.join(', '))}</div>`;
  }
  return `<section class="hsc" data-c="${c}" aria-label="${esc(nm)} 재고"><div class="top"><b>${esc(nm)}</b><span class="lb">${b && b.file_at ? `${tm(b.file_at)}에 저장한 장부${t ? ` · 큰 숫자 = ${R && R.rows ? '남을 양' : '지금 재고'}` : ''}` : ''}</span></div>${st ? `<div role="status">${st}</div>` : ''}${t}</section>`;
}
function hsList(R) {
  const g = (l, name, note, cls) => l.length ? `<div class="hsl"><b class="${cls}">${name} ${l.length}</b> <span class="lb">${note}</span>${l.map(e => { const j = D.jobs.find(x => String(x.id) === String(e.j)) || {}; return `<button class="tdl" data-a="gojob" data-j="${esc(e.j)}"><span><b>${esc(e.t)}</b> · ${esc(jobName(j))} <span class="lb">${e.day ? mdOf(e.day) + ' 도착' : '도착일 없음'}${j.factory ? ' · ' + esc(j.factory) : ''} · ${esc(e.w)}</span></span><span class="ar" aria-hidden="true">›</span></button>`; }).join('')}</div>` : '';
  return g(R.late, '장부에 없는 출고', '상차가 지났는데 생산일보에 없어서 뺐어요', 'da') + g(R.ask, '확인 필요', '이미 적힌 것일 수 있거나 빈 칸이 있어 빼지 않았어요', 'da') + g(R.lost, '이름을 못 맞춘 것', '어느 재고인지 몰라 빼지 않았어요', 'da');
}
function homeStock() {
  if (!LAY || !window.StockLeft || !window.BookRead) return ''; if (hsOn()) setTimeout(hsLoad, 0);
  const R = hsCalc(), n = hsShort().length, no = R && R.rows ? R.ask.length + R.lost.length : 0, w = R && R.err ? `남을 양을 셈하지 못했어요 · ${esc(R.err)}` : NM.st === 'err' ? `정식명을 못 읽어 남을 양을 셈하지 못했어요 · ${esc(NM.err)}` : '';
  return `<div class="cd" id="hstk"><div class="top"><b>재고</b>${n ? `<span class="chip rd">부족 ${n}</span>` : ''}${no ? `<span class="chip am" id="hsno">아직 안 뺀 출고 ${no}</span>` : ''}<span class="lb">남을 양 = 지금 재고 - 나갈 것 - 장부에 없는 출고 · 앞으로 생산할 것은 안 더했어요 · 도착이 14일 넘게 지난 출고는 안 봐요${R && R.rows ? ' · 작은 글씨가 없는 칸은 뺄 출고가 없어요' : ''}</span></div>${w ? `<div class="warn hsb"><span>${w}</span><button class="bt sm" data-a="hsre">다시</button></div>` : ''}<div class="hsg">${hsTags().map(([c, t]) => hsTable(c, t, R)).join('')}</div>${R && R.rows ? hsList(R) : ''}</div>`;
}
let HSQ = null;
function hsLoad(age = SK_AGE) {   // 목록은 오래됐을 때만, 엑셀은 저장한 때가 바뀌었을 때만. 한 번에 하나
  if (HSQ || !hsOn()) return HSQ || Promise.resolve();
  return HSQ = (async () => {
    let ch = false; if (SK.busy) { await SK.p; ch = true; } else if (skStale(age)) { await skList(); Object.values(BX.bk).forEach(m => { m.bad = ''; }); ch = true; }
    if (NM.st === 'none' || NM.st === 'loading') { await loadNames(); ch = true; }
    if (SK.list) for (const [, t] of hsTags()) ch = await bkRead(t) || ch;
    return ch;
  })().catch(() => false).then(ch => { HSQ = null; if (ch && hsSee() && !sheetOpen()) hsDraw(); });
}
function hsDraw() {   // 고르던 자리(키보드)는 그대로
  const f = document.activeElement, d = f && f.closest && f.closest('#app') ? { ...f.dataset } : null; render();
  if (d && d.a) { const e = [...document.querySelectorAll(`#app [data-a="${d.a}"]`)].find(x => Object.keys(d).every(k => x.dataset[k] === d[k])); if (e) e.focus({ preventScroll: true }); }
}
function hsClick(a, b) {
  if (a === 'hsre') { SK.at = 0; SK.err = ''; if (NM.st === 'err') NM.st = 'none'; Object.values(BX.bk).forEach(m => { m.bad = m.err = ''; }); hsLoad(); return; }
  if (a === 'hsgo') { const e = $('hstk'); if (!e) return; try { e.scrollIntoView({ block: 'center' }); } catch (x) {} e.classList.remove('hit'); void e.offsetWidth; e.classList.add('hit'); return; }
  if (a === 'hsrow') { const { v, c, s } = b.dataset; Object.assign(BX, { tab: 'make', mk: 'item', co: c, all: false, q: '', open: false }); BX.sel[c] = v; if (s) BX.fac[c + v] = s; go('book'); }
}
function weekTons() {   // 보는 주의 상차 톤수. 말·세트는 톤이 아니라 안 더함
  const w = hdWk(), l = D.jobs.filter(j => j.load_date >= w && j.load_date <= addDay(w, 6)), fs = dashFacs(), v = fs.map(f => [f, tonSum(l.filter(j => j.factory === f))]), no = tonSum(l.filter(j => !fs.includes(j.factory))); if (no) v.push(['미정', no]);
  const mx = Math.max(1, ...v.map(x => x[1]));
  return `<div class="cd" id="wtons"><div class="top"><b>${w === weekOf(kstToday()) ? '이번 주' : `${mdOf(w)} ~ ${mdOf(addDay(w, 6))}`} 출고량</b><span class="lb">상차일 기준 · 모두 ${tonsText(tonSum(l))}</span></div>${v.map(([f, n]) => `<div class="br1 ${facTone(f)}"><span>${esc(f)}</span><u><i style="width:${n / mx * 100}%"></i></u><b class="mono">${tonsText(n)}</b></div>`).join('')}</div>`;
}
function bookLine() {   // 펼치지 않아도 보이는 한 줄
  if (DEMO || BK.st !== 'ok' || !BK.books.length) return ''; const p = primaries(), bad = p.filter(b => b.map_status !== 'CONFIRMED').length;
  return p.length ? `<div class="lb" id="bookline">장부 ${p.length}개 · ${bad ? `확인 필요 ${bad}개` : '모두 확정'}</div>` : '';
}
// 왼쪽 달력: 누르면 무엇이 되는지는 화면마다 다름. {sel 고른 날, lo·hi 누를 수 있는 날, n 칸의 수, note, pick}
function mcMode() {
  const t = kstToday(), k = TAB === 'book' ? BX.tab : '', far = { lo: DAY_MIN, hi: addDay(t, 90) }, end = d => d >= t ? null : d;
  const tally = xs => { const m = new Map(); xs.forEach(d => { if (d) m.set(d, (m.get(d) || 0) + 1); }); return d => m.get(d) || 0; };
  if (['make', 'sum', 'raw'].includes(k) && !D.daysBad) return { sel: DY.date || t, lo: DAY_MIN, hi: t, n: d => madeOn(d).length, note: `${k !== 'make' ? '누르면 그날 생산으로 가요' : BX.mk === 'item' ? '누르면 날짜별로 바꿔 그날을 봐요' : '누르면 그날로 적고 봐요'} · 수는 생산 줄`, pick: d => { if (DY.busy) return true; if (DE && !deCheck().same) { toast('고치던 줄이 있어요. [고치기]를 누르거나 그 줄을 접은 뒤 날짜를 골라 주세요.'); return true; } DE = null; BX.tab = 'make'; BX.mk = 'date'; BX.open = false; Object.assign(DY, { date: d === t ? '' : d, oth: false, day: d === t ? null : d, row: null, off: null, said: null }); DV.day.make = d; DV.end.make = end(d); } };
  if (k === 'real') { const l = RR.d ? RR.d.days : []; return { sel: rrDay() || t, ...far, n: d => (l.find(x => x.day === d) || { rows: [] }).rows.length, note: '누르면 그날 쓴 원료를 봐요 · 수는 생산 줄', pick: d => { RR.day = d; RR.by = '하루'; } }; }
  if (['make', 'sum', 'raw'].includes(k)) return { sel: DV.day.make || t, ...far, n: () => 0, note: '누르면 그날 생산을 봐요', pick: d => { BX.tab = 'make'; BX.mk = 'date'; BX.open = false; DV.day.make = d; DV.end.make = end(d); } };
  if (k === 'in') return { sel: GI.date || t, lo: DAY_MIN, hi: t, n: tally(JN().ins.map(x => String(x.day).slice(0, 10))), note: '누르면 그날 입고로 적어요 · 수는 입고 줄', pick: d => { GI.date = d === t ? '' : d; } };
  if (k === 'out') return { sel: DV.day.out || dvLast('out'), ...far, n: tally(bxCos().flatMap(([co]) => [...new Set((dvState('out', co).rows || []).filter(dvDate).map(q => `${dvDate(q)}|${q.no || `${q.sheet}:${q.r}`}`))].map(x => x.slice(0, 10)))), note: '누르면 그날 출고내역을 봐요 · 수는 장부의 건', pick: d => { DV.day.out = d; DV.end.out = end(d); DV.msg = {}; } };
  if (k === 'fr') { const l = fvBooks(); return { sel: FV.day || fvLast(l), ...far, n: tally(l.flatMap(x => ((x.f && x.f.sheets[FV.tab]) || { rows: [] }).rows.map(fvDate))), note: '누르면 그날 운반비를 봐요 · 수는 장부의 건', pick: d => { Object.assign(FV, { day: d, all: '', end: end(d), msg: '' }); } }; }
  if (k === 'jn') return { sel: JL.day || jlLast(t) || t, ...far, n: tally(JL_FILES.flatMap(([tag]) => [...new Set(jlSheets(tag).flatMap(x => x.days))])), note: '누르면 그날 일지를 봐요 · 수는 원본 일지', pick: d => { JL.day = d; JL.msg = {}; JL.end = end(d); } };
  const jobs = { sel: TAB === 'home' ? hdDay() : t, lo: DAY_MIN, hi: '9999', n: d => D.jobs.filter(j => j.load_date === d).length };
  return TAB === 'home' ? { ...jobs, n: d => hdOn(d).length, note: `누르면 그날 ${HD.by === 'load_date' ? '상차' : '도착'}를 보여요`, pick: d => { HD.day = d === t ? null : d; HD.wk = null; } } : { ...jobs, note: '누르면 진행 업무의 그날 상차로 가요', pick: d => { FILTER = '전체'; go('pending', () => pvGo(d)); return true; } };
}
function miniCal() {
  if (TAB === 'pending' || (!DEMO && !uid)) return '';
  const m = mcMode(), t = kstToday(), mo = MC || m.sel.slice(0, 7), cells = []; let d = weekOf(mo + '-01');
  do { for (let i = 0; i < 7; i++, d = addDay(d, 1)) { const n = m.n(d), off = d < m.lo || d > m.hi; cells.push(`<button class="mcd${d.slice(0, 7) !== mo ? ' out' : ''}${d === t ? ' td' : ''}${d === m.sel ? ' on' : ''}" data-a="mcday" data-v="${d}" aria-pressed="${d === m.sel}" aria-label="${Ship.md(d)}${d === t ? ' 오늘' : ''} ${n}건" ${off ? 'disabled' : ''}>${+d.slice(8)}<i>${n || ''}</i></button>`); } } while (d.slice(0, 7) === mo);
  return `<div class="mcal" id="mcal"><div class="mch"><b>${+mo.slice(0, 4)}년 ${+mo.slice(5)}월</b>${m.sel !== t || mo !== t.slice(0, 7) ? '<button class="t" data-a="mctoday">오늘</button>' : ''}<button data-a="mcmv" data-v="-1" aria-label="이전 달">◀</button><button data-a="mcmv" data-v="1" aria-label="다음 달">▶</button></div><div class="mcg">${['일', '월', '화', '수', '목', '금', '토'].map((x, i) => `<span class="w${i === 6 ? ' s' : i === 0 ? ' u' : ''}">${x}</span>`).join('')}${cells.join('')}</div><div class="mcn">${m.note}</div>${TAB === 'book' ? '' : farLine()}</div>`;
}
function drawCal() {   // 장부를 새로 읽었거나 화면 안에서 날짜를 고른 뒤 달력만 다시. 누른 자리(키보드)는 그대로
  const e = $('mcal'), n = $('tabs'); if (!e) return; const h = miniCal(); if (!h || h === n._cal) return;
  const f = e.contains(document.activeElement) ? { ...document.activeElement.dataset } : null; e.outerHTML = h; n._h = String(n._h || '').replace(n._cal, () => h); n._cal = h;
  if (f) { const b = [...document.querySelectorAll(`#mcal [data-a="${f.a}"]`)].find(x => x.dataset.v === f.v); if (b) b.focus({ preventScroll: true }); }
}
function dashClick(a, b) {
  const v = b.dataset.v, t = kstToday();
  if (a === 'hdgo') { FILTER = '전체'; go('pending', () => { PV.by = v; }); return; }
  if (a === 'hdtodo') { const e = $('todo'), f = e && e.querySelector('.tdl,button'); if (!e) return; try { e.scrollIntoView({ block: 'center' }); } catch (x) {} if (f) f.focus({ preventScroll: true }); e.classList.remove('hit'); void e.offsetWidth; e.classList.add('hit'); return; }
  if (a === 'hdday') { HD.wk = hdWk(); HD.day = v === t ? null : v; if (HD.wk === weekOf(hdDay())) HD.wk = null; MC = null; }
  if (a === 'hdwk') { const w = addDay(hdWk(), 7 * v); HD.wk = w === weekOf(hdDay()) ? null : w; }
  if (a === 'hdby') HD.by = v;
  if (a === 'hdtoday') { HD.day = HD.wk = MC = null; }
  if (a === 'mcmv') { const [y, m] = (MC || mcMode().sel.slice(0, 7)).split('-').map(Number); MC = new Date(Date.UTC(y, m - 1 + +v, 1)).toISOString().slice(0, 7); }
  if (a === 'mcday' || a === 'mctoday') { const m = mcMode(); if (a === 'mctoday' && !['home', 'book'].includes(TAB)) MC = null; else { MC = null; if (m.pick(a === 'mctoday' ? t : v)) return; } }
  render(); const e = document.querySelector(`[data-a="${a}"]${v == null ? '' : `[data-v="${v}"]`}:not([disabled])`); if (e) e.focus({ preventScroll: true });   // 키보드로 이어서 누르게
}
const qtyOf = t => { t = String(t || '').trim(); if (!/^(\d+|\d{1,3}(,\d{3})+)(\.\d+)?$/.test(t)) return null; const n = Number(t.replace(/,/g, '')); return n > 0 && isFinite(n) ? n : null; };
// ---- 자동 입력 묶음(설계 87): [장부] 화면 맨 위 한 줄로 접힘. 확인할 것이 있으면 저절로 펼쳐짐 ----
const FOLD = {};   // 열쇠별 {open, bad 그때의 확인할 것 수}. 접은 뒤 확인할 것이 늘면 다시 펼침
const FOLD_N = { fr: () => foldCount(FR().rows, x => !['들어감', '사본만', '이미 있음'].includes(x.status), frStuck()), pl: () => foldCount(PL().rows, x => !PL_END.includes(x.status), plStuck()), jn: () => foldCount(JN().rows, x => ['확인 필요', '실패', '교체중', '대기'].includes(x.status), jnStuck()) };
const foldCount = (rows, live, bad) => { const n = rows.filter(live).length; return { bad: bad.length, wait: Math.max(0, n - bad.length), done: rows.length - n }; };
const foldOn = (k, bad) => FOLD[k] ? FOLD[k].open || bad > FOLD[k].bad : bad > 0;
const foldText = n => `${n.bad ? `<span class="chip am">확인할 것 ${n.bad}건</span>` : ''}<span class="lb">${[n.wait ? `기다리는 것 ${n.wait}건` : '', n.done ? `끝난 것 ${n.done}건` : ''].filter(Boolean).join(' · ') || (n.bad ? '' : '아직 없어요')}</span>`;
const foldBox = (k, id, name, body) => { const n = FOLD_N[k](); return `<details class="cd fold" id="${id}" data-fold="${k}" ${foldOn(k, n.bad) ? 'open' : ''}><summary><b>${name}</b><span class="fdn">${foldText(n)}</span></summary>${body}</details>`; };
function foldDraw(k) {   // 새로 읽은 뒤 줄 글과, 새로 생긴 확인할 것 때문에 펼칠지만
  const e = document.querySelector(`details[data-fold=${k}]`); if (!e) return; const n = FOLD_N[k](), t = e.querySelector('.fdn'), h = foldText(n), on = foldOn(k, n.bad); if (t._h !== h) { t._h = h; t.innerHTML = h; } if (on && !e.open) e.open = true;
}
document.addEventListener('toggle', e => { const k = e.target.dataset && e.target.dataset.fold; if (!k || !e.target.isConnected) return; const { bad } = FOLD_N[k](); if (e.target.open !== foldOn(k, bad)) FOLD[k] = { open: e.target.open, bad }; }, true);
function drawBar() {   // 새로 읽은 뒤 단추의 확인할 것 수만 바꿈. 누른 자리(키보드)는 그대로
  const e = $('intabs'), h = bxBar(); if (!e || e._h === h) return;
  const f = e.contains(document.activeElement) ? document.activeElement.dataset.v : null; e._h = h; e.innerHTML = h; if (f) { const b = e.querySelector(`[data-v=${f}]`); if (b) b.focus({ preventScroll: true }); }
}
const HF_TABS = [['all', '전체'], ['slip', '출고증'], ['put', '엑셀 장부'], ['bad', '확인 필요'], ['rm', '삭제한 건']];
function histRows() {   // 컴퓨터용 기록: 건마다 한 줄(출고증과 엑셀 장부를 함께)
  const puts = D.puts.filter(x => x.status !== '취소'), slips = D.slips.filter(x => x.status !== '취소'), ids = [...new Set([...slips, ...D.outs, ...D.files, ...puts].map(x => x.job_id))];
  return ids.map(id => {
    const live = D.jobs.find(j => j.id === id), j = live || D.removed.find(y => y.id === id), x = puts.find(p => p.job_id === id), q = (x && x.result) || {}, of = xs => xs.filter(y => y.job_id === id);
    const at = [...of(slips), ...of(D.outs), ...of(D.files), x].map(y => y && (y.updated_at || y.created_at)).filter(Boolean).sort((a, b) => Date.parse(a) - Date.parse(b)).pop() || '', bad = !!x && ['확인 필요', '실패'].includes(x.status);
    const place = bad ? (x.reasons || []).concat(x.look || []).join(' · ') : Object.values(q.rows || {}).map(v => `${v[0]} ${v[1]}행`).join(' · '), own = of(slips).filter(y => y.out_name).map(y => y.out_name)[0], slip = j ? slipChip(j) : own ? ['ok', '출고증 만들어짐'] : ['', '출고증 -'];
    return { id, live, j, x, at, bad: bad || ['am', 'rd'].includes(slip[0]), putBad: bad, slip, slipOn: !!(of(slips).length || of(D.outs).length || of(D.files).length), place, name: j ? jobName(j) : q.no || '목록에서 빠진 건' };
  }).sort((a, b) => (Date.parse(b.at) || 0) - (Date.parse(a.at) || 0));
}
function histTable() {
  const all = histRows(), F = { all: () => true, slip: r => r.slipOn, put: r => r.x, bad: r => r.bad }, nBad = all.filter(F.bad).length, xs = HF === 'rm' ? [] : all.filter(F[HF]);
  const st = r => !r.x ? ['', '아직'] : r.x.status === '들어감' ? ['ok', '장부에 넣음'] : [r.putBad ? 'am' : '', stWord(r.x.status)];
  const btn = r => r.live && r.x && ['들어감', '사본만'].includes(r.x.status) && viewBtn(r.live, r.x) || (r.live ? `<button class="bt sm" data-a="gojob" data-j="${esc(r.id)}">${r.bad ? '확인하기' : '건 보기'}</button>` : '');
  return `<div class="chips full" role="group" aria-label="기록 거르기">${HF_TABS.map(([k, n]) => `<button class="fc ${HF === k ? 'on' : ''}" data-a="hf" data-v="${k}" aria-pressed="${HF === k}">${n}${k === 'bad' && nBad ? ' ' + nBad : k === 'rm' && D.removed.length + waitOf().gone.length ? ' ' + (D.removed.length + waitOf().gone.length) : ''}</button>`).join('')}</div>
  ${HF === 'rm' ? removedCard() + waitGone() || '<div class="cd"><div class="lb">삭제한 건이 없어요.</div></div>' : `<div class="cd" id="histtbl">${D.putsBad ? '<div class="warn">장부에 넣은 기록을 못 읽었어요. 잠시 뒤 다시 열어 주세요.</div>' : ''}${xs.length ? `<div class="tblw"><table class="tbl"><thead><tr><th>시각</th><th>현장</th><th>제품</th><th>출고증</th><th>엑셀 장부</th><th>들어간 자리 · 까닭</th><th></th></tr></thead><tbody>${xs.map(r => { const [c, t] = st(r); return `<tr><td class="lb mono">${r.at ? tm(r.at) : ''}</td><td><b>${esc(r.name)}</b>${r.live ? '' : '<div class="lb">진행 업무 목록에는 없음</div>'}</td><td>${r.j ? itemLines(r.j) : ''}</td><td><span class="chip ${r.slip[0]}">${esc(r.slip[1].replace('출고증 ', ''))}</span></td><td><span class="chip ${c}">${esc(t)}</span></td><td class="lb wrap">${esc(r.place)}</td><td class="r">${btn(r)}</td></tr>`; }).join('')}</tbody></table></div>` : '<div class="lb">기록이 없어요.</div>'}</div>`}`;
}
const histMore = () => DEMO ? '' : `<div class="cd" id="histmore">${FAR.hist > FAR.n ? farLine() : `<div class="lb">최근 ${FAR.n >= 3650 ? '모든' : FAR.n + '일'} 기록이에요.</div>${FAR.hist < 3650 ? `<button class="bt sm" data-a="histmore">더 앞 기록 보기 (${FAR.hist < 60 ? '60일' : FAR.hist < 400 ? '400일' : '모두'})</button>` : ''}`}</div>`;
function renderHistory() {
  const name = t => { if (t.target.startsWith('job:')) { const j = D.jobs.find(x => 'job:' + x.id === t.target); return j ? j.company || '회사 미정' : '건'; } const B = D.batches[t.target.slice(6)]; return B ? `${Ship.md(B.load_date)} ${facName(B.factory)} ${B.ship_type}` : '묶음'; };
  const when = t => t.sent_at || t.copied_at || t.created_at || '';
  const tx = [...D.texts].sort((a, b) => String(when(b)).localeCompare(String(when(a))));
  const st = t => t.status !== '유효' ? `<span class="chip">무효 · ${esc(t.void_reason || '')}</span>` : t.sent_at ? `<span class="chip ok">보냄</span>` : `<span class="chip am">복사만 ${t.copy_count || 0}번</span>`;
  const rows = tx.map(t => `<div class="hl"><span class="mono lb tmw">${when(t) ? tm(when(t)) : ''}</span><span style="flex:1">${esc(t.kind)} · ${esc(name(t))}</span>${st(t)}</div>`).join('');
  const sl = [...D.slips].sort((a, b) => String(b.updated_at || '').localeCompare(String(a.updated_at || ''))).map(x => `<div class="hl"><span class="mono lb tmw">${x.updated_at ? tm(x.updated_at) : ''}</span><span style="flex:1">${esc(x.product || '')} ${x.out_name ? '· ' + esc(x.out_name) : ''}</span><span class="chip ${SLIP_TONE[x.status] || ''}">${esc(x.status)}</span></div>`).join('') || '<div class="lb">아직 출고증 요청이 없어요.</div>';
  const warn = DEMO && DEMO_SCHEMA ? `<div class="stop"><b>장부 구조가 바뀌어 자동 반영을 멈췄어요</b><br>기존 장부 파일은 그대로 두었어요.<br><span style="text-decoration:line-through;color:#71717A">①~② 완료</span> · ③ 임시 사본 확인 멈춤 · ④~⑤ 안 함
  <button class="bt" disabled style="margin-top:8px">자동 반영 다시 켜기 · 구조 확인 전까지 꺼짐</button></div>` : '';
  if (LAY) return `${demoBar()}${warn}${histTable()}${rows ? `<div class="cd"><b>지난 문자 기록 (최근 ${Math.max(PV_BACK, FAR.hist)}일)</b><div class="lb">문자는 이제 업무비서에서 만들어요. 여기는 전에 만든 기록만 보여요.</div>${rows}</div>` : ''}${histMore()}`;
  return `${demoBar()}${warn}${rows ? `<div class="cd"><b>지난 문자 기록 (최근 ${Math.max(PV_BACK, FAR.hist)}일)</b><div class="lb">문자는 이제 업무비서에서 만들어요. 여기는 전에 만든 기록만 보여요.</div>${rows}</div>` : ''}
  ${removedCard()}${waitGone()}<div class="cd"><b>출고증</b>${sl}</div><div class="cd" id="putlog"><b>장부 반영 기록</b>${putLog()}</div>${histMore()}`;
}
function putLog() {
  if (D.putsBad) return '<div class="lb">장부에 넣은 기록을 못 읽었어요. 잠시 뒤 다시 열어 주세요.</div>';
  const xs = D.puts.filter(x => x.status !== '취소').sort((a, b) => String(b.updated_at || '').localeCompare(String(a.updated_at || '')));
  return xs.map(x => { const live = D.jobs.find(j => j.id === x.job_id), j = live || D.removed.find(y => y.id === x.job_id), q = x.result || {}, w = Object.values(q.rows || {}).map(v => `${v[0]} ${v[1]}행`).join(', '), bad = ['확인 필요', '실패'].includes(x.status);
    return `<div class="hl" style="flex-wrap:wrap"><span class="mono lb tmw">${x.updated_at ? tm(x.updated_at) : ''}</span><span style="flex:1;min-width:0">${esc(q.no || (j ? jobName(j) : '목록에서 빠진 건'))}${w ? `<div class="lb">${esc(w)}</div>` : ''}${wkTook(WK_PUT, x.job_id) && x.status === '들어감' ? `<div class="lb">${wkTook(WK_PUT, x.job_id)}</div>` : ''}${(bad && x.reasons || []).map(t => `<div class="lb">${esc(t)}</div>`).join('')}</span><span class="chip ${x.status === '들어감' ? 'ok' : bad ? 'am' : ''}">${esc(x.status === '들어감' ? '장부에 넣음' : stWord(x.status))}</span>${live && x.status === '들어감' && viewBtn(live, x) ? `<div class="hlb">${viewBtn(live, x)}</div>` : ''}</div>`; }).join('') || '<div class="lb">아직 장부에 넣은 것이 없어요.</div>';
}
function autoCard() {   // 엑셀에 저절로 넣는 것들의 지금 상태. 보기만(켜고 끄는 단추 없음)
  const co = (putCfg().companies || []).join(', '), b2 = book2(), W = { 시험: ['am', '시험 · 사본에만'], 실제: ['ok', '실제 · 원본에 넣음'] };
  const L = [[`출고내역${co ? ` (${co})` : ''}`, putCfg().mode, D.putsBad], b2 && [`출고내역·생산일보 (${b2.name})`, b2.mode], [`생산일보${co ? ` (${co})` : ''}`, D.dayMode, D.daysBad], ['넣은 건 고치기·빼기', D.fix.mode, D.fixBad], ['운반비', FR().mode, D.frBad], [plName(), PL().mode, D.plBad], ['일일생산일지·업무일지', JN().mode, D.jnBad]].filter(Boolean);
  return `<div class="cd" id="autocard"><b>엑셀 자동 입력 상태</b>${L.map(([n, m, bad]) => { const [c, w] = bad ? ['', '못 읽음'] : W[m] || ['', '꺼짐']; return `<div class="hl"><span style="flex:1;min-width:0">${esc(n)}</span><span class="chip ${c}">${w}</span></div>`; }).join('')}</div>`;
}
function renderSettingsTab() {
  const C = Ship.CFG, F = C.FACTORY || {}, sl = C.SLIP || {};
  const dev = (D.devices || []).filter(x => !x.revoked_at);
  return `<div class="cd"><b>설정 요약</b>
  <div class="row"><span>공장</span><span>${Object.keys(F).map(k => esc(F[k].name || k)).join(' · ') || '미정'}</span></div>
  <div class="row"><span>출고증</span><span>${sl.enabled ? '켜짐' : '꺼짐'} · ${esc(sl.mode || '시험')} 모드</span></div>
  <div class="row"><span>노트북</span><span>${dev.length ? dev.map(d => `${esc(d.name)} ${d.last_seen ? '마지막 ' + tm(d.last_seen) : '아직 연결 안 됨'}`).join(', ') : '연결된 노트북 없음'}</span></div>
  <div class="row"><span>새 건 자동 알림</span><span id="rtstate">${DEMO ? '시험 (가짜 신호)' : RT === 'on' ? '실시간 연결됨' : RT === 'wait' ? '연결 중' : '실시간 끊김 · 2분마다 확인'}</span></div>
  <button class="bt bp" data-a="settings">설정 고치기</button></div>
  ${autoCard()}
  ${alSet()}
  ${autoSet()}
  ${hpSet()}
  ${bzSet()}
  ${installCard()}
  ${upCard()}
  <div class="cd"><b>장부 안전 규칙</b><div class="lb">새 파일 생성 없음 · 기존 장부 줄 추가만 · 임시 사본 확인 후 반영 · 장부 구조 변경 시 자동 반영 중지(항상 켜짐) · 드라이브 백업 사본은 노트북이 30분마다</div></div>
  ${learnCard()}
  ${namesCard()}
  ${xmCard()}
  ${booksCard()}`;
}
// ---- 정식명(3-1): 보기·찾기·별칭 추가. 별칭 지우기·정식명 고치기는 화면에 없음(PC에서) ----
let NM_P = null;
function loadNames() {
  if (NM_P) return NM_P;
  NM.st = 'loading'; NM.err = '';
  NM_P = (async () => {
    try { const r = await API.names(); NM.names = r.names; NM.aliases = r.aliases; NM.st = 'ok'; NF = { g: NF.g + 1, m: {} }; if (window.SlipMake) { SlipMake.setPrintNames(printPairs()); SlipMake.setSameNames(samePairs()); } }
    catch (e) { NM.st = 'err'; NM.err = (e && e.message) || String(e); }
  })().finally(() => { NM_P = null; });
  return NM_P;
}
/** 출고증에 정식명으로 찍을 말통 이름(설계 28): 준이 연결한 별칭 가운데 앞의 제품 이름이 같고 둘 다 액상 이름인 것만.
    제품이 바뀌어 보이는 연결은 종이에 안 씀 */
function printPairs() {
  const id = new Map(NM.names.map(n => [n.id, n])), wet = (t, b) => WET.test(t.slice(b.length));
  return NM.aliases.map(a => [a, id.get(a.name_id)]).filter(([a, n]) => n && a.approved_by === '준' && n.kind === '제품' && n.status === '확정' && n.auto_input !== false && a.alias !== n.name)
    .filter(([a, n]) => { const b = a.alias.split(/\s/)[0]; return b && n.name.split(/\s/)[0] === b && wet(a.alias, b) && wet(n.name, b); }).map(([a, n]) => [a.alias, n.name]);
}
/** 리파인처럼 이름표로 찾는 양식용(설계 53): 확정된 제품 정식명과 준이 이은 별칭 → 정식명 id */
function samePairs() {
  const ok = new Set(NM.names.filter(n => n.kind === '제품' && n.status === '확정').map(n => n.id));
  return NM.aliases.filter(a => ok.has(a.name_id) && a.approved_by === '준').map(a => [String(a.alias).trim(), a.name_id]).concat(NM.names.filter(n => ok.has(n.id)).map(n => [String(n.name).trim(), n.id]));
}
function nameCounts() {
  const c = { 제품: 0, 업체: 0, 규격: 0 }; let un = 0;
  NM.names.forEach(n => { if (n.kind in c) c[n.kind]++; if (n.status === '미확인') un++; });
  return `제품 ${c.제품} · 업체 ${c.업체} · 규격 ${c.규격} · 미확인 ${un}`;
}
function namesCard() {
  if (!DEMO && !uid) return '';
  if (NM.st === 'none') setTimeout(async () => { if (NM.st !== 'none') return; await loadNames(); if (TAB === 'settings' && !sheetOpen()) render(); }, 0);
  const sum = NM.st === 'ok' ? `<span class="mono" id="nmsum">${nameCounts()}</span>` : NM.st === 'err' ? '<span class="chip rd" id="nmsum">불러오기 실패</span>' : '<span class="lb" id="nmsum">불러오는 중…</span>';
  return `<div class="cd" id="nmcard"><div class="top"><b>정식명</b></div><div class="row"><span>목록</span>${sum}</div>
  <div class="lb">제품·업체·규격은 이 목록의 이름으로 장부에 들어가요. 다르게 적힌 이름은 별칭으로 연결해 주세요.</div>
  <div class="btns">${NM.st === 'err' ? '<button class="bt" data-a="nretry">다시 불러오기</button>' : ''}<button class="bt bp" data-a="names">정식명 보기</button></div></div>`;
}
const NST = { '확정': 'ok', '미확인': 'am' };
function namesList() {
  if (NM.st === 'loading' || NM.st === 'none') return '<div class="lb">불러오는 중…</div>';
  if (NM.st === 'err') return `<div class="warn" role="alert">정식명을 불러오지 못했어요: ${esc(NM.err)}</div><button class="bt" data-a="nretry">다시 불러오기</button>`;
  const q = nkey(NM.q), al = {};
  NM.aliases.forEach(a => { (al[a.name_id] = al[a.name_id] || []).push(a.alias); });
  const hits = NM.names.filter(n => n.kind === NM.kind && (!q || nkey(n.name).includes(q) || (al[n.id] || []).some(a => nkey(a).includes(q))))
    .sort((a, b) => a.name.localeCompare(b.name, 'ko'));
  const rows = hits.slice(0, 50).map(n => {
    const other = (al[n.id] || []).filter(a => a !== n.name);
    const add = NM.adding === n.id ? `<div style="width:100%;margin-top:6px;display:flex;flex-direction:column;gap:6px"><label for="nalias" class="lb">'${esc(n.name)}'의 다른 이름</label><input id="nalias" maxlength="60" autocomplete="off" placeholder="장부·문자에 적힌 그대로">
      <div class="btns"><button class="bt" data-a="nacancel">취소</button><button class="bt bp" data-a="nasave">저장</button></div><div class="lb" id="namsg" role="status"></div></div>` : '';
    return `<div class="hl nmrow" style="flex-wrap:wrap" data-n="${esc(n.id)}"><div style="flex:1;min-width:0"><b>${esc(n.name)}</b> <span class="chip ${NST[n.status] || ''}">${esc(n.status)}</span>${n.category === '부자재' || !n.auto_input ? ' <span class="chip">자동 입력 제외</span>' : ''}
      ${other.length ? `<div class="lb">별칭: ${other.map(esc).join(', ')}</div>` : ''}</div>${NM.adding === n.id ? '' : `<button class="bt sm" data-a="nadd" data-n="${esc(n.id)}">별칭 추가</button>`}${add}</div>`;
  }).join('');
  const more = hits.length > 50 ? `<div class="lb" id="nmore">${hits.length - 50}개 더 있어요 · 더 좁혀 찾아 주세요</div>` : '';
  return `<div class="lb" id="ncount">${NM.kind} <span class="mono">${hits.length}</span>개</div>${rows || '<div class="lb">찾는 이름이 없어요.</div>'}${more}`;
}
function openNames() {
  cur = { names: true }; NM.adding = null;
  $('sh').innerHTML = `<h2 id="shT" style="margin:0;font-size:19px">정식명</h2>
  <div class="chips" role="group" aria-label="종류">${['제품', '업체', '규격'].map(k => `<button class="fc ${NM.kind === k ? 'on' : ''}" data-a="nkind" data-v="${k}" aria-pressed="${NM.kind === k}">${k}</button>`).join('')}</div>
  <label for="nq" class="lb">찾기 (정식명이나 별칭 일부)</label><input id="nq" value="${esc(NM.q)}" autocomplete="off" placeholder="예: 코팅재">
  <div id="nlist">${namesList()}</div>
  <div class="lb">별칭은 추가만 돼요. 잘못 넣은 별칭을 지우거나 정식명을 바꾸는 건 PC에서 해요.</div>
  <div class="btns"><button class="bt" data-a="close">닫기</button></div>`;
  $('sheet').classList.add('on');
}
function drawNames(focus) {
  const el = $('nlist'); if (!el) return; el.innerHTML = namesList();
  if (focus) { const i = $('nalias'); if (i) { i.focus(); if (i.scrollIntoView) i.scrollIntoView({ block: 'center' }); } }
}
// 별칭 넣기(3-1·3-3 같이 씀): 넣기 전 서버 확인. 되면 '', 안 되면 안내 글
async function addAlias(n, t) {
  try {
    const f = await API.nameFind(n.kind, t);
    if (f && f.name_id && !(f.how === '표기' && f.name_id !== n.id)) return f.name_id === n.id ? '이미 이 정식명의 별칭이에요.' : `이미 '${f.name}'의 별칭이에요. 바꾸려면 PC에서 정리해 주세요.`;
    await API.aliasAdd({ kind: n.kind, alias: t, name_id: n.id, approved_by: '준' }); return '';
  } catch (e) {
    return e && e.code === '23505' ? '이미 같은 별칭이 있어요(다른 정식명일 수 있어요). 바꾸려면 PC에서 정리해 주세요.' : '저장 실패: ' + ((e && e.message) || e) + ' · 다시 눌러 주세요.';
  }
}
async function saveAlias() {
  const i = $('nalias'), m = $('namsg'), n = NM.names.find(x => x.id === NM.adding); if (!i || !n || NM.saving) return;
  const t = i.value.trim();
  if (!t) { m.textContent = '다른 이름을 적어 주세요.'; return; }
  if (t.length > 60) { m.textContent = '60자 안으로 적어 주세요.'; return; }
  const btn = document.querySelector('[data-a=nasave]'); NM.saving = true; if (btn) { btn.disabled = true; btn.textContent = '저장 중…'; }
  const stop = text => { NM.saving = false; if (btn) { btn.disabled = false; btn.textContent = '저장'; } m.textContent = text; };
  const r = await addAlias(n, t); if (r) { stop(r); return; }
  NM.saving = false; NM.adding = null; await loadNames(); drawNames();
  toast(`'${n.name}'에 별칭 '${t}'을 추가했어요.`);
}
// ---- 대기 카드 정식명 일치 표시(3-3). 표시만 — 문자·출고증 버튼은 안 막고, 건 글자도 안 바꿈 ----
const nfk = (kind, text) => kind + '\u0001' + text;
const badName = t => !t || /^미확인/.test(t) || !/[가-힣a-z]/i.test(t);   // 정식명에 연결하면 안 되는 이름(빈 칸·미확인·숫자뿐)
function cardNames() {   // 대기 건의 이름(중복 뺌)
  const o = {}; const add = (k, v) => { const t = String(v ?? '').trim(); o[nfk(k, t)] = { kind: k, text: t }; };
  D.jobs.forEach(j => { add('업체', j.company); (j.items || []).forEach(i => { if (!bnOf(i)) add('제품', i.product); }); }); return Object.values(o);
}
function nameState(kind, text) {
  if (badName(text)) return { st: 'bad' };
  const r = NF.m[nfk(kind, text)]; if (r && r.st === 'none' && kind === '제품' && /^철근\s*방청제$|^방청제$/.test(splitMethod(text)[1]) && splitMethod(text)[0] && NM.names.some(n => n.name === '철근방청제' && n.kind === '제품' && n.status === '확정')) return { st: 'ok', name: text, status: '확정' };   // 공법을 붙인 방청제(설계 68)
  if (r) return r;
  return { st: NM.st === 'err' ? 'err' : 'wait' };
}
function markHtml(kind, text) {
  const r = nameState(kind, text), c = (cls, t) => `<span class="chip ${cls}" style="white-space:normal">${t}</span>`;
  if (r.st === 'ok') return r.status === '확정' ? c('ok', '✓ ' + (r.name === text ? '정식명' : esc(r.name))) : c('am', r.status === '사용 안 함' ? '사용 안 하는 이름' : '정식명 미확인');
  if (r.st === 'none') return c('am', '정식명 확인 필요');   // 연결 단추는 맨 위 목록에 이름마다 한 번만(nameLine)
  if (r.st === 'bad') return c('am', '이름부터 고쳐 주세요');
  return `<span class="lb">${r.st === 'err' ? '확인 못 함' : '확인 중'}</span>`;
}
const nmark = (kind, v) => { const t = String(v ?? '').trim(); return `<span class="nmk" data-k="${kind}" data-t="${esc(t)}">${markHtml(kind, t)}</span>`; };
function nameLine() {
  const all = needNames(), L = all.map(x => x.ask ? 'none' : nameState(x.kind, x.text).st), n = k => L.filter(x => x === k).length;
  if (n('err')) return '<div class="warn" role="status">정식명을 확인하지 못했어요. <button class="bt sm" data-a="nfretry">다시 확인</button></div>';
  const t = [n('none') ? `정식명 확인 필요 이름 <b class="mono">${n('none')}</b>개` : '', n('bad') ? `이름부터 고칠 것 <b class="mono">${n('bad')}</b>개` : ''].filter(Boolean).join(' · ');
  const need = all.filter((x, i) => L[i] === 'none'), top = need.slice(0, 8);
  const list = top.map(x => `<div class="hl nmneed" data-k="${x.kind}" data-t="${esc(x.text)}"><div style="flex:1;min-width:0"><span class="lb">${x.kind}</span> <b>${esc(x.text)}</b>${x.wet ? ` ${lidChip(x.wet)}` : ''}</div>${x.wet ? `<button class="bt sm" data-a="bname" data-j="${esc(x.j)}" data-i="${esc(x.i)}" aria-label="${esc(x.text)} ${esc(lidSay(x.wet) || (x.wet.unit === '말' ? '뚜껑색 없음' : ''))} 장부 이름 고르기">고르기</button>` : `<button class="bt sm" data-a="nlink" aria-label="${esc(x.text)} 정식명 연결">연결</button>`}</div>`).join('');
  return t ? `<div class="lb">${t}</div>${list}${need.length > top.length ? `<div class="lb">${need.length - top.length}개 더 있어요 · 연결하면 이어서 나와요</div>` : ''}` : '';
}
function drawMarks() {   // 표시 자리만 바꿈(화면 전체를 다시 그리지 않아 스크롤·입력 유지)
  document.querySelectorAll('#app .nmk').forEach(e => { const h = e.dataset.i ? bnInner(e.dataset) : markHtml(e.dataset.k, e.dataset.t); if (e._h !== h) { e._h = h; e.innerHTML = h; } });
  const l = $('nmline'), h = l && nameLine(); if (l && l._h !== h) { l._h = h; l.innerHTML = h; }
}
let NF_P = null;
function checkNames() {   // 정확히 같은 별칭은 화면에서, 나머지는 이름마다 한 번 서버(ledger_name_find) — 열쇠 규칙은 서버에만 둠
  if ((!DEMO && !uid) || !D.jobs.length) return Promise.resolve();
  if (NF_P) return NF_P;
  NF_P = (async () => {
    for (;;) {
      if (NM.st === 'none' || NM.st === 'loading') { await loadNames(); if (NM.st === 'ok' && D.outs.length && TAB === 'pending' && !sheetOpen()) setTimeout(render, 0); }
      if (NM.st !== 'ok') { drawMarks(); return; }
      const g = NF.g, need = cardNames().filter(x => !badName(x.text) && !NF.m[nfk(x.kind, x.text)]);
      if (!need.length) { drawMarks(); return; }
      const id = new Map(NM.names.map(n => [n.id, n])), ex = new Map();
      NM.aliases.forEach(a => { const n = id.get(a.name_id); if (n) ex.set(nfk(n.kind, a.alias), n); });
      const rest = need.filter(x => { const n = ex.get(nfk(x.kind, x.text)); if (n) NF.m[nfk(x.kind, x.text)] = { st: 'ok', name: n.name, status: n.status }; return !n; });
      drawMarks();
      for (let i = 0; i < rest.length && g === NF.g; i += 5) {
        await Promise.all(rest.slice(i, i + 5).map(async x => {
          let r; try { const f = await API.nameFind(x.kind, x.text); r = f && f.name_id ? { st: 'ok', name: f.name, status: f.status } : { st: 'none' }; } catch (e) { r = { st: 'err' }; }
          if (g === NF.g) NF.m[nfk(x.kind, x.text)] = r;   // 그사이 정식명을 다시 읽었으면 옛 답은 버림
        }));
        drawMarks();
      }
    }
  })().finally(() => { NF_P = null; });
  return NF_P;
}
const likeKey = t => nkey(t).replace(/몰탈/g, '모르타르').replace(/[()]/g, '').replace(/용$/, '');   // '비슷함' 순서에만 씀. 고르는 건 사람
function linkHits() {
  const q = nkey(LK.q), me = likeKey(LK.text), al = {};
  NM.aliases.forEach(a => { (al[a.name_id] = al[a.name_id] || []).push(a.alias); });
  const like = n => [n.name].concat(al[n.id] || []).some(x => likeKey(x) === me);
  return NM.names.filter(n => n.kind === LK.kind).map(n => ({ n, like: like(n) }))
    .filter(x => x.like || !q || nkey(x.n.name).includes(q) || (al[x.n.id] || []).some(a => nkey(a).includes(q)))
    .sort((a, b) => b.like - a.like || a.n.name.localeCompare(b.n.name, 'ko'));
}
function linkList() {
  if (NM.st !== 'ok') return '<div class="lb">정식명을 불러오지 못했어요. 닫고 [다시 확인]을 눌러 주세요.</div>';
  const hits = linkHits();
  return `<div class="lb"><span class="mono" id="lcount">${hits.length}</span>개</div>` + (hits.slice(0, 50).map(({ n, like }) => `<div class="hl lkrow" data-n="${esc(n.id)}"><div style="flex:1;min-width:0"><b>${esc(n.name)}</b>${like ? ' <span class="chip vi">비슷함</span>' : ''}${n.status !== '확정' ? ` <span class="chip am">${esc(n.status)}</span>` : ''}${n.category === '부자재' || !n.auto_input ? ' <span class="chip">자동 입력 제외</span>' : ''}</div>${n.status === '확정' ? `<button class="bt sm" data-a="lpick" data-n="${esc(n.id)}">고르기</button>` : ''}</div>`).join('') || '<div class="lb">찾는 이름이 없어요. 글자를 줄여 찾아 주세요.</div>')
    + (hits.length > 50 ? `<div class="lb">${hits.length - 50}개 더 있어요 · 더 좁혀 찾아 주세요</div>` : '');
}
function openLink(kind, text) {
  LK = { kind, text, q: text.split(/[\s(]/)[0], pick: null, saving: false }; cur = { link: true };
  if (NM.st === 'ok' && !linkHits().length) LK.q = '';   // 첫 낱말로 하나도 없으면 전체 목록부터
  $('sh').innerHTML = `<h2 id="shT" style="margin:0;font-size:19px">이름 연결</h2><div class="row"><span>${kind}</span><b id="lkname">${esc(text)}</b></div>
  <div class="lb">어느 정식명인지 골라 주세요. 건에 적힌 글자는 안 바뀌고, 장부에 넣을 때 고른 정식명을 써요.</div><div id="lbody"></div><div class="btns"><button class="bt" data-a="close">닫기</button></div>`;
  $('sheet').classList.add('on'); drawLink();
}
function drawLink() {
  const el = $('lbody'); if (!el || !LK) return; const n = LK.pick && NM.names.find(x => x.id === LK.pick);
  el.innerHTML = n ? `<div class="warn">'<b>${esc(LK.text)}</b>' → '<b>${esc(n.name)}</b>' 으로 연결할까요?<br>앱에서는 되돌릴 수 없어요(지우기는 PC에서).</div>
    <div class="btns" style="margin-top:10px"><button class="bt" data-a="lback">취소</button><button class="bt bp" data-a="lsave">연결</button></div><div class="lb" id="lmsg2" role="status"></div>`
    : `<div style="display:flex;flex-direction:column;gap:6px"><label for="lq" class="lb">찾기 (정식명이나 별칭 일부)</label><input id="lq" value="${esc(LK.q)}" autocomplete="off"></div><div id="llist">${linkList()}</div>`;
}
async function saveLink() {
  const L = LK, n = L && NM.names.find(x => x.id === L.pick); if (!n || L.saving) return;
  if (L.text.length > 60) { $('lmsg2').textContent = '60자가 넘는 이름은 PC에서 연결해 주세요.'; return; }
  L.saving = true; document.querySelectorAll('[data-a=lsave],[data-a=lback]').forEach(b => { b.disabled = true; });
  const r = await addAlias(n, L.text), open = LK === L && cur && cur.link;
  L.saving = false;
  if (r.startsWith('저장 실패')) { if (open) { drawLink(); $('lmsg2').textContent = r; } else toast(r); return; }
  await loadNames();   // 성공이든 '이미 있음'이든 서버 목록으로 다시 맞춤
  if (open) closeSheet(); else if (TAB === 'pending') checkNames();
  toast(r || `'${L.text}'을(를) '${n.name}'에 연결했어요.`);
}
// ---- 액상(말·세트)은 색·무지마다 장부 이름을 고름(설계 109·116, 서버 058·061). 글자가 정식명과 같아도 저절로 안 정함. 출고증 글자(product)는 안 바꿈 ----
const isWet = x => x.unit === '말' || x.unit === '세트', bnOf = x => (isWet(x) && x.book_name) || null, bare = x => x.label === '무지', bnAsk = (j, x) => isWet(x) && !!x.id && !x.book_name && x.book_ask === true && !in2(j);   // bnAsk: 준이 골라야 하는 품목
const lidChip = x => (x.lid_color ? `<span class="chip">${esc(x.lid_color)}뚜껑</span>` : x.unit === '말' ? '<span class="chip am">뚜껑색 없음</span>' : '') + (bare(x) ? ' <span class="chip">무지</span>' : ''), lidSay = x => [x.lid_color ? x.lid_color + '뚜껑' : '', bare(x) ? '무지' : ''].filter(Boolean).join(' ');
function needNames() {   // 맨 위 '정식명 확인 필요' 줄. 액상은 이름·색·무지마다 한 줄, 나머지는 이름마다
  const o = new Map(), add = (k, v) => { if (!o.has(k)) o.set(k, v); };
  nowJobs().forEach(j => { const c = String(j.company ?? '').trim(); add(nfk('업체', c), { kind: '업체', text: c }); (j.items || []).forEach(x => { if (bnOf(x)) return; const t = String(x.product ?? '').trim();
    if (isWet(x) && x.id && !badName(t)) add(nfk('제품', `${nkey(t)}\u0001${lidSay(x)}\u0001${bnAsk(j, x)}`), { kind: '제품', text: t, wet: x, ask: bnAsk(j, x), j: j.id, i: x.id }); else add(nfk('제품', t), { kind: '제품', text: t }); }); });
  return [...o.values()];
}
function bnInner(d) {   // 액상 품목의 표시 + 고르기 단추
  const btn = t => ` <button class="bt sm" data-a="bname" data-j="${esc(d.j)}" data-i="${esc(d.i)}" aria-label="${esc(d.t)} 장부 이름 ${t}">${t}</button>`;
  if (d.b) return `<span class="chip ok" style="white-space:normal">✓ 장부 이름: ${esc(d.b)}</span>${btn('바꾸기')}`;
  if (d.q) return `<span class="chip am" style="white-space:normal">장부 이름을 골라 주세요</span>${btn('장부 이름 고르기')}`;
  return markHtml('제품', d.t) + (badName(d.t) ? '' : btn(nameState('제품', d.t).st === 'ok' ? '바꾸기' : '장부 이름 고르기'));
}
function itemMark(j, x) {
  if (!isWet(x) || !x.id) return nmark('제품', x.product); const d = { t: String(x.product ?? '').trim(), j: String(j.id), i: String(x.id), b: bnOf(x) || '', q: bnAsk(j, x) && !badName(String(x.product ?? '').trim()) ? '1' : '' };
  return `<span class="nmk" data-k="제품" data-t="${esc(d.t)}" data-j="${esc(d.j)}" data-i="${esc(d.i)}" data-b="${esc(d.b)}" data-q="${d.q}">${bnInner(d)}</span>`;
}
const LID_OF = [[/황|노랑|노란/, '황색'], [/청|파랑|파란/, '청색'], [/녹|연두/, '녹색'], [/회/, '회색'], [/적|레드|빨/, '적색'], [/백|흰/, '백색']], lidOf = t => (LID_OF.find(x => x[0].test(t)) || [])[1] || '';
const bnUse = n => n.kind === '제품' && n.status === '확정' && n.auto_input && n.category !== '부자재', numOf = t => (/\((#[^()\s]+)\)|(#[^()\s]+)/.exec(t) || []).slice(1).find(Boolean) || '';
function lidNums(lid) {   // 그 색의 번호. 정식명 표의 '#번호 …(색)'에서만 읽음
  return !lid ? [] : [...new Set(NM.names.filter(bnUse).filter(n => numOf(n.name) && [...n.name.matchAll(/\(([^()#]+)\)/g)].some(m => lidOf(m[1]) === lid)).map(n => numOf(n.name)))];
}
const bnKind = t => /프라이머/.test(t) ? 'p' : /코팅|코트/.test(t) ? 'c' : /방청/.test(t) ? 'r' : '', bnBrand = t => String(t).replace(/\([^)]*\)|#\S+/g, ' ').replace(/구체강화|코트|코팅[제재]?|프라이머|철근|방청제?|모르타르|몰탈|지대|말통|액상/g, ' ').replace(/\s+/g, ' ').trim();
function bnGroups() {   // {eq: 글자로 찾은 이름, rec: 색에 맞는 이름, make: 아직 없는 이름 제안, same: 같은 상표(같은 종류 먼저), kin: 다른 방청제, hits: 찾기}
  const B = BN, q = nkey(B.q), U = NM.names.filter(bnUse).sort((a, b) => a.name.localeCompare(b.name, 'ko')), nums = lidNums(B.x.lid_color), br = bnBrand(B.x.product), k = bnKind(B.x.product);
  const mine = n => br && nkey(bnBrand(n.name)) === nkey(br), fit = n => nums.includes(numOf(n.name)) && bnKind(n.name) === k && (br ? mine(n) : !bnBrand(n.name));
  const f = nameState('제품', String(B.x.product ?? '').trim()), eq = f.st === 'ok' ? U.filter(n => n.name === f.name) : [], rec = U.filter(n => fit(n) && !eq.includes(n)), make = [];
  if (br && k === 'c') nums.forEach(c => { const t = `${br} 코트(${c})`; if (!rec.concat(eq).some(n => numOf(n.name) === c) && U.some(n => n.name.endsWith(` 코트(${c})`)) && !NM.names.some(n => nkey(n.name) === nkey(t))) make.push(t); });
  const al = {}; if (q) NM.aliases.forEach(a => { (al[a.name_id] = al[a.name_id] || []).push(a.alias); });
  const used = n => eq.includes(n) || rec.includes(n), far = n => bnKind(n.name) === k ? 0 : bnKind(n.name) ? 1 : 2, same = U.filter(n => mine(n) && !used(n)).sort((a, b) => far(a) - far(b));   // 같은 종류, 다른 액상, 가루 차례
  return { eq, rec, make, same, kin: k === 'r' ? U.filter(n => bnKind(n.name) === 'r' && !used(n) && !same.includes(n)) : [], hits: q ? U.filter(n => nkey(n.name).includes(q) || (al[n.id] || []).some(a => nkey(a).includes(q))) : U };
}
function bnList() {
  if (NM.st !== 'ok') return `<div class="lb">${NM.st === 'err' ? '정식명을 불러오지 못했어요. 닫고 다시 열어 주세요.' : '정식명을 불러오는 중…'}</div>`;
  const B = BN, G = bnGroups(), was = bnOf(B.x), t = B.q.trim().replace(/\s+/g, ' ');
  const row = (name, chip, isNew) => `<div class="hl bnrow"><div style="flex:1;min-width:0"><b>${esc(name)}</b>${chip || ''}</div>${name === was ? '<span class="chip ok">지금 이름</span>' : `<button class="bt sm${chip ? ' bp' : ''}" data-a="bnpick" data-n="${esc(name)}"${isNew ? ' data-new="1"' : ''} aria-label="${esc(name)} 고르기">고르기</button>`}</div>`;
  const sec = (h, l) => l.length ? `<div class="lb" style="margin-top:10px"><b>${h}</b></div>${l.join('')}` : '', nw = ' <span class="chip am">새 이름</span>', fitc = ` <span class="chip vi">${esc(B.x.lid_color || '')}에 맞음</span>`;
  const more = l => l.length > 50 ? `<div class="lb">${l.length - 50}개 더 있어요 · 더 좁혀 찾아 주세요</div>` : '';
  if (t) {
    const same = NM.names.some(n => n.kind === '제품' && nkey(n.name) === nkey(t)), okNew = !same && !badName(t) && t.length <= 60;
    return sec(`찾은 이름 ${G.hits.length}개`, G.hits.slice(0, 50).map(n => row(n.name))) + more(G.hits) + (okNew ? sec('목록에 없는 이름', [`<div class="hl bnrow"><div style="flex:1;min-width:0"><b>${esc(t)}</b>${nw}<div class="lb">${numOf(t) ? '정식명에 새로 넣고 써요.' : '정식명에 새로 넣고 써요. #번호가 없으면 생산일보 어느 시트인지 몰라 멈출 수 있어요.'}</div></div><button class="bt sm" data-a="bnpick" data-n="${esc(t)}" data-new="1">이 이름 그대로 쓰기</button></div>`]) : G.hits.length ? '' : '<div class="lb">쓸 수 있는 이름이 없어요. 글자를 바꿔 찾아 주세요.</div>');
  }
  const top = sec('글자로 찾은 이름', G.eq.map(n => row(n.name))) + sec(B.x.lid_color ? `${esc(B.x.lid_color)}뚜껑에 맞는 이름` : '', [...G.rec.map(n => row(n.name, fitc)), ...G.make.map(n => row(n, nw, true))]) + sec('같은 상표', G.same.map(n => row(n.name))) + sec('방청제', G.kin.map(n => row(n.name)));
  return top ? `${top}<div class="lb" style="margin-top:10px">여기 없으면 위 칸에 이름을 적어 찾거나, 적은 그대로 쓸 수 있어요.</div>` : sec(`모든 이름 ${G.hits.length}개`, G.hits.slice(0, 50).map(n => row(n.name))) + more(G.hits);
}
function openBook(j, x, say) {
  BN = { j: String(j.id), x: { ...x }, q: '', saving: false }; cur = { bname: true }; const was = bnOf(x), lid = lidSay(x), mem = !!x.lid_color || x.unit === '세트';
  $('sh').innerHTML = `<h2 id="shT" style="margin:0;font-size:19px">장부 이름 고르기</h2><div class="row"><span>제품</span><b id="bnwhat">${esc(x.product)} ${x.qty}${esc(x.unit)} ${lidChip(x)}</b></div><div class="lb">${esc(jobName(j))}</div>
  <div class="lb">엑셀 장부에 적을 이름이에요. 출고증에 찍히는 제품명은 그대로예요. 다시 고를 수 있어요.${D.puts.some(p => p.job_id === j.id && p.status === '들어감') ? ' <b>이미 엑셀에 넣은 건이라, 바꾸면 엑셀에 적힌 이름을 고치는 일로 이어져요.</b>' : ''}</div>
  ${was ? `<div class="hl"><div style="flex:1;min-width:0"><span class="lb">지금</span> <b>${esc(was)}</b></div><button class="bt sm" data-a="bnpick" data-n="">고른 것 지우기</button></div>` : ''}
  ${mem ? `<label class="bnk"><input type="checkbox" id="bnkeep" checked> <span><b>${esc([x.product, lid].filter(Boolean).join(' · '))}</b> 품목은 다음에도 이 이름으로</span></label>` : '<div class="warn">뚜껑색이 비어 있어 이 건에만 쓰여요. 색마다 기억하려면 [수정]에서 뚜껑색을 먼저 골라 주세요.</div>'}
  <div style="display:flex;flex-direction:column;gap:6px"><label for="bnq" class="lb">찾거나 새로 적기</label><input id="bnq" maxlength="60" autocomplete="off" placeholder="예: 코트"></div><div id="bnlist">${bnList()}</div>
  <div class="sbar"><div class="lb" id="shMsg" role="status"></div><div class="btns"><button class="bt" data-a="close">닫기</button></div></div>`;
  $('sheet').classList.add('on'); $('sh').scrollTop = 0; if (say) shSay(say);
  if (NM.st !== 'ok') loadNames().then(() => { const e = $('bnlist'); if (e && cur && cur.bname) e.innerHTML = bnList(); });
}
const askLeft = j => (j.items || []).find(x => bnAsk(j, x));   // 아직 안 고른 액상 하나
const bnFind = (jid, iid) => { const j = D.jobs.find(x => String(x.id) === String(jid)), x = j && (j.items || []).find(y => String(y.id) === String(iid)); return x ? [j, x] : null; };
async function saveBook(name, isNew) {
  const B = BN, me = cur; if (!B || B.saving || !me || !me.bname) return; const k = $('bnkeep'), keep = !!(k && k.checked), lid = lidSay(B.x), j0 = D.jobs.find(y => String(y.id) === B.j), p0 = j0 && putOf(j0); let r;
  B.saving = true; shLock(true); $('bnq').disabled = true; if (k) k.disabled = true; shSay('저장 중…');
  const open = () => cur === me;
  try { r = await API.bookName({ id: B.x.id, name, isNew, keep, product: B.x.product, lid: B.x.lid_color, label: B.x.label, was: bnOf(B.x) }); } catch (e) {
    const t = String((e && e.message) || e); B.saving = false; if (!open()) { toast('저장하지 못했어요: ' + t); return; }
    if (!/그 사이|품목이 없|건이 없/.test(t)) { shLock(false); $('bnq').disabled = false; if (k) k.disabled = false; shSay('저장하지 못했어요: ' + t); return; }
    await refresh(); if (!open()) return; const f = bnFind(B.j, B.x.id);   // 새로 읽어 한 번만 다시 엶. 저절로 다시 저장하지 않음
    if (!f || !isWet(f[1])) { closeSheet(); toast('이 품목이 바뀌었거나 빠졌어요. 목록을 새로 읽었어요.'); return; }
    openBook(f[0], f[1], '저장하지 않았어요. 그 사이 이 품목이 바뀌어 새로 불러왔어요. 다시 골라 주세요.'); return;
  }
  B.saving = false; if (isNew) await loadNames(); if (open()) { $('sheet').classList.remove('on'); cur = null; } await refresh();
  const more = r && r.n ? ` 같은 이름·같은 색 다른 품목 ${r.n}개도 같이 바꿨어요.` : '';
  const j = D.jobs.find(y => String(y.id) === B.j), stuck = name && p0 && p0.status === '확인 필요' && (p0.reasons || []).some(t => t.includes('장부 이름을 아직 안 고름')) && j && !askLeft(j); let again = '';
  if (stuck) { await act(() => API.putAsk(j.id, [])); if (!msg) again = ' 장부에 넣기도 다시 걸었어요.'; }   // 이름 때문에 멈춘 건은 이어서
  toast(name ? `${B.x.product}${lid ? ` · ${lid}` : ''} → ${(r && r.name) || name}.${more}${again}` : '고른 장부 이름을 지웠어요.');
}
// ---- 장부 지도(3-2): 보기만. 확정·고치기는 PC 넣기 스크립트로(준만) ----
let BK_P = null, BKM_P = null;
function loadBooks() {
  if (BK_P) return BK_P;
  BK.st = 'loading'; BK.err = '';
  BK_P = (async () => {
    try { const old = Object.fromEntries(BK.books.map(b => [b.id, b.updated_at])); BK.books = await API.books(); BK.st = 'ok';
      BK.books.forEach(b => { if (b.id in old && old[b.id] !== b.updated_at) { delete BK.maps[b.id]; delete BK.mapErr[b.id]; } });   // 바뀐 장부만 지도 다시 읽기
    }
    catch (e) { BK.st = 'err'; BK.err = (e && e.message) || String(e); }
  })().finally(() => { BK_P = null; });
  return BK_P;
}
function loadMaps(q) {   // q = {primary:true} 또는 {id}
  if (q.primary && BKM_P) return BKM_P;
  if (q.primary) { BK.pst = 'loading'; BK.perr = ''; } else { delete BK.mapErr[q.id]; }
  const p = (async () => {
    try { (await API.bookMaps(q)).forEach(r => { BK.maps[r.id] = r.map; }); if (q.primary) BK.pst = 'ok'; else if (!(q.id in BK.maps)) BK.mapErr[q.id] = '지도가 없어요'; }
    catch (e) { const m = (e && e.message) || String(e); if (q.primary) { BK.pst = 'err'; BK.perr = m; } else BK.mapErr[q.id] = m; }
  })();
  if (q.primary) BKM_P = p.finally(() => { BKM_P = null; });
  return p;
}
const BST = { CONFIRMED: ['확정', 'ok'], DRAFT: ['초안', ''], STALE: ['바뀜 · 다시 확인 필요', 'am'] };
const bchip = b => { const [t, c] = BST[b.map_status] || [b.map_status || '?', '']; return `<span class="chip ${c}">${esc(t)}</span>`; };
const bfolder = b => { const p = String(b.rel_path || '').replace(/\//g, '\\').split('\\'); p.pop(); return p.join('\\'); };
const autoKind = v => v == null || v === '' ? '없음' : String(v).startsWith('가능') ? '가능' : String(v).startsWith('멈춤') ? '멈춤' : String(v).startsWith('쓰지 않음') ? '쓰지 않음' : '기타';
function bookStats(m) {
  if (!m || !Array.isArray(m.sheets)) return null;
  const r = { n: m.sheets.length, 가능: 0, 멈춤: 0, '쓰지 않음': 0, 없음: 0, 기타: 0, warn: 0, hidden: 0, refs: 0 };
  m.sheets.forEach(x => { r[autoKind(x && x.auto_input)]++; if (x && Array.isArray(x.warnings) && x.warnings.length) r.warn++; if (x && x.hidden) r.hidden++; if (x && Number(x.ref_errors) > 0) r.refs++; });
  return r;
}
function statLine(b) {
  if (!(b.id in BK.maps)) return BK.mapErr[b.id] ? `<span class="lb">지도를 못 읽었어요</span>` : b.is_primary && BK.pst === 'err' ? '<span class="lb">지도를 못 읽었어요</span>' : b.is_primary && primaries().length <= PRIMARY_MAX ? '<span class="lb">지도 읽는 중…</span>' : '';
  const t = bookStats(BK.maps[b.id]); if (!t) return '<span class="chip am">지도 모양 확인 필요</span>';
  if (!t.n) return '<span class="chip am">지도가 비었어요 · PC에서 확인</span>';
  return `<span class="lb mono bstat">시트 ${t.n} · 자동 입력 가능 ${t.가능} · 멈춤 ${t.멈춤} · 쓰지 않음 ${t['쓰지 않음']}${t.없음 ? ' · 없음 ' + t.없음 : ''}${t.기타 ? ' · 확인 필요 ' + t.기타 : ''}</span>`;
}
const primaries = () => BK.books.filter(b => b.is_primary).sort((a, b) => a.rel_path.localeCompare(b.rel_path, 'ko'));
const refs = () => BK.books.filter(b => !b.is_primary).sort((a, b) => a.rel_path.localeCompare(b.rel_path, 'ko'));
function bookCounts() {
  const p = primaries(), st = BK.books.filter(b => b.map_status === 'STALE').length;
  return { text: `장부 ${BK.books.length} · 1차 대상 ${p.length}(확정 ${p.filter(b => b.map_status === 'CONFIRMED').length}) · 바뀜 ${st}`, stale: st };
}
function booksCard() {
  if (!DEMO && !uid) return '';
  if (BK.st === 'none') setTimeout(async () => { if (BK.st !== 'none') return; await loadBooks(); if (TAB === 'settings' && !sheetOpen()) render(); }, 0);
  const c = BK.st === 'ok' ? bookCounts() : null;
  const sum = c ? `<span class="mono" id="bksum">${c.text}</span>` : BK.st === 'err' ? '<span class="chip rd" id="bksum">불러오기 실패</span>' : '<span class="lb" id="bksum">불러오는 중…</span>';
  return `<div class="cd" id="bkcard"><div class="top"><b>장부 지도</b></div><div class="row"><span>목록</span>${sum}</div>
  ${c && c.stale ? `<div class="warn" id="bkstale">파일이 바뀐 장부 ${c.stale}개 · 지도를 다시 확인할 때까지 그 장부엔 자동 입력 안 해요</div>` : ''}
  <div class="lb">장부마다 시트·입력 줄·합계 위치를 적어 둔 표예요. 확정(준 확인)된 장부만 자동 입력에 써요.</div>
  <div class="btns">${BK.st === 'err' ? '<button class="bt" data-a="bretry">다시 불러오기</button>' : ''}<button class="bt bp" data-a="books">장부 지도 보기</button></div></div>`;
}
// ---- 노트북의 원본 바로 열기(설계 34): 노트북에 이어 둔 주소(srtnc-ledger:)로 notebook/ledger_open.py 를 부름. 고치고 저장하면 장부 폴더에 그대로 저장됨 ----
const OPEN_HERE = '장부가 있는 노트북에서만 열려요. 엑셀 위쪽에 [편집 사용]이 보이면 눌러야 고칠 수 있어요.';
const openBtn = (kind, rel, t, c = '') => isPhone() || !rel ? '' : `<button class="bt ${c}" data-a="lopen" data-k="${kind}" data-u="srtnc-ledger:${kind}?${esc(encodeURIComponent(rel).replace(/'/g, '%27'))}">${esc(t)}</button>`;
function goLocal(u) { const a = document.createElement('a'); a.href = u; document.body.append(a); a.click(); a.remove(); }
const bookNamed = name => { const xs = primaries().filter(b => b.file_name === name); return xs.length === 1 ? xs[0] : null; };   // 이름이 같은 장부가 둘이면 고르지 않음
const slipOpen = x => x.out_name && x.out_folder != null ? openBtn('slip', [x.out_folder, x.out_name].filter(Boolean).join('\\'), '폴더의 출고증 열기', 'sm') : '';
function bookRow(b) {
  return `<div class="hl bkrow" style="flex-wrap:wrap" data-b="${esc(b.id)}"><div style="flex:1;min-width:0"><b>${esc(b.file_name)}</b> ${bchip(b)}
    <div class="lb">${esc(bfolder(b))}</div>${statLine(b)}</div><button class="bt sm" data-a="bopen" data-b="${esc(b.id)}">시트 보기</button>${openBtn('book', b.rel_path, '장부 열기', 'sm')}</div>`;
}
function booksList() {
  if (BK.st === 'loading' || BK.st === 'none') return '<div class="lb">불러오는 중…</div>';
  if (BK.st === 'err') return `<div class="warn" role="alert">장부 지도를 불러오지 못했어요: ${esc(BK.err)}</div><button class="bt" data-a="bretry">다시 불러오기</button>`;
  if (!BK.books.length) return '<div class="lb">장부 지도가 아직 없어요(PC에서 넣기).</div>';
  if (BK.open) return bookDetail(BK.books.find(b => b.id === BK.open));
  const p = primaries(), r = refs(), c = bookCounts();
  let h = `<div class="lb mono" id="bkcount">${c.text}</div>`;
  if (c.stale) h += `<div class="warn">파일이 바뀐 장부 ${c.stale}개 · 지도를 다시 확인할 때까지 그 장부엔 자동 입력 안 해요</div>`;
  h += `<div class="lb" style="margin-top:8px"><b>1차 대상 ${p.length}</b> · 자동 입력에 쓰는 장부</div>${p.map(bookRow).join('') || '<div class="lb">없음</div>'}`;
  if (BK.pst === 'err') h += `<div class="warn" role="alert">지도를 못 읽었어요: ${esc(BK.perr)}</div><button class="bt" data-a="bmretry">다시</button>`;
  h += `<div class="hl"><div style="flex:1"><b>참고 장부 ${r.length}개</b> <span class="lb">· 자동 입력 안 함</span></div><button class="bt sm" data-a="bref" aria-expanded="${BK.ref}">${BK.ref ? '접기' : '펼치기'}</button></div>`;
  if (BK.ref) {
    const q = nkey(BK.q), hits = r.filter(b => !q || nkey(b.rel_path).includes(q));
    h += `<label for="bq" class="lb">찾기 (파일·폴더 이름 일부)</label><input id="bq" value="${esc(BK.q)}" autocomplete="off" placeholder="예: 운반비"><div id="brlist">${hits.slice(0, 50).map(bookRow).join('') || '<div class="lb">찾는 장부가 없어요.</div>'}
      ${hits.length > 50 ? `<div class="lb" id="bmore">${hits.length - 50}개 더 있어요 · 더 좁혀 찾아 주세요</div>` : ''}</div>`;
  }
  return h;
}
const RCHIP = { 가능: 'ok', 멈춤: 'am', '쓰지 않음': '', 없음: '' };
function bookDetail(b) {
  if (!b) { BK.open = null; return booksList(); }
  const back = '<div class="btns"><button class="bt" data-a="bback">← 목록</button><span></span></div>';
  let h = `${back}<div style="margin-top:8px"><b style="font-size:16px" id="bkname">${esc(b.file_name)}</b> ${bchip(b)}</div><div class="lb">${esc(bfolder(b))}</div>`;
  if (b.confirmed_at) h += `<div class="lb">확정: ${esc(b.confirmed_by || '')} · ${esc(String(b.confirmed_at).slice(0, 10))}</div>`;
  if (b.map_status === 'STALE') h += `<div class="warn">${b.stale_at ? esc(String(b.stale_at).slice(0, 16).replace('T', ' ')) + ' ' : ''}노트북이 이 파일이 바뀐 걸 알려 왔어요. 지도를 다시 확인할 때까지 자동 입력 안 해요.</div>`;
  if (!(b.id in BK.maps)) {
    if (BK.mapErr[b.id]) return h + `<div class="warn" role="alert">지도를 못 읽었어요: ${esc(BK.mapErr[b.id])}</div><button class="bt" data-a="bmretry" data-b="${esc(b.id)}">다시</button>`;
    return h + '<div class="lb">지도 읽는 중…</div>';
  }
  const m = BK.maps[b.id], t = bookStats(m);
  if (!t) return h + '<div class="warn">지도 모양 확인 필요(PC에서 다시 만들어 주세요)</div>' + back;
  if (!t.n) return h + '<div class="warn">지도가 비었어요(시트 0개). PC에서 확인해 주세요.</div>' + back;
  h += `<div class="lb mono" id="bkdstat">시트 ${t.n} · 가능 ${t.가능} · 멈춤 ${t.멈춤} · 쓰지 않음 ${t['쓰지 않음']}${t.없음 ? ' · 없음 ' + t.없음 : ''}${t.기타 ? ' · 확인 필요 ' + t.기타 : ''}${t.hidden ? ' · 숨김 ' + t.hidden : ''}${t.refs ? ' · 깨진 참조 시트 ' + t.refs : ''}</div>`;
  h += m.sheets.map(x => {
    x = x || {}; const k = autoKind(x.auto_input), w = Array.isArray(x.warnings) ? x.warnings : [];
    return `<div class="hl bksh" style="flex-wrap:wrap"><div style="flex:1;min-width:0"><b>${esc(x.sheet || '(이름 없음)')}</b> <span class="chip">${esc(x.role || '확인 필요')}</span> <span class="chip ${k in RCHIP ? RCHIP[k] : 'am'}">${k === '없음' ? '참고' : k === '기타' ? '확인 필요: ' + esc(x.auto_input) : '자동 입력 ' + k}</span>${x.hidden ? ' <span class="chip">숨김</span>' : ''}${Number(x.ref_errors) > 0 ? ` <span class="chip rd">깨진 참조 ${esc(x.ref_errors)}칸</span>` : ''}
      ${w.length ? `<div class="lb">${w.slice(0, 2).map(esc).join(' / ')}${w.length > 2 ? ` 외 ${w.length - 2}개` : ''}</div>` : ''}</div></div>`;
  }).join('');
  return h + back;
}
function openBooks() {
  cur = { books: true }; BK.open = null;
  $('sh').innerHTML = `<h2 id="shT" style="margin:0;font-size:19px">장부 지도</h2>
  <div id="blist">${booksList()}</div>
  <div class="lb">지도 확정·고치기는 PC에서 해요.${isPhone() ? '' : ` [장부 열기]는 노트북 장부 폴더의 원본을 엑셀로 열어요. 고치고 저장하면 그대로 장부에 들어가요. ${OPEN_HERE}`}</div>
  <div class="lb" id="shMsg" role="status"></div>
  <div class="btns"><button class="bt" data-a="brefresh">새로 고침</button><button class="bt" data-a="close">닫기</button></div>`;
  $('sheet').classList.add('on');
}
function drawBooks() { const el = $('blist'); if (el && cur && cur.books) el.innerHTML = booksList(); }
const PRIMARY_MAX = 20;   // 1차 대상이 이보다 많으면 한꺼번에 안 읽고 [시트 보기]로 하나씩
async function booksPrimary() { if (BK.st === 'ok' && BK.pst !== 'ok' && primaries().length && primaries().length <= PRIMARY_MAX) { const p = loadMaps({ primary: true }); drawBooks(); await p; drawBooks(); } }
function treeCard() {
  const real = BK.st === 'ok' && BK.books.length > 0;
  if (!DEMO && !uid) return exampleTree();
  if (BK.st === 'none') setTimeout(async () => { if (BK.st !== 'none') return; await loadBooks(); if (TAB === 'home' && !sheetOpen()) render(); }, 0);
  if (!real) return exampleTree();
  const p = primaries();
  return `<div class="cd" id="treecard"><div class="top"><b>장부 반영 위치</b>${DEMO ? '<span class="chip ex">시험</span>' : ''}<button class="bt sm" style="margin-left:auto" data-a="tree" aria-expanded="${TREE}">${TREE ? '접기' : '열기'}</button></div>
  <div class="tree">${p.map(b => `<div class="treeb">${esc(b.file_name)} ${bchip(b)}${TREE ? `<div class="lb">${esc(bfolder(b))}${b.id in BK.maps && bookStats(BK.maps[b.id]) ? ' · 자동 입력 가능 시트 ' + bookStats(BK.maps[b.id]).가능 : ''}</div>` : ''}</div>`).join('') || '1차 대상 장부가 없어요.'}
  ${TREE ? '<span class="lb">새 파일은 만들지 않아요 · 확정된 장부에만 줄 추가</span>' : ''}</div></div>`;
}
function exampleTree() {
  return `<div class="cd"><div class="top"><b>장부 반영 위치</b><span class="chip ex">예시</span><button class="bt sm" style="margin-left:auto" data-a="tree" aria-expanded="${TREE}">${TREE ? '접기' : '열기'}</button></div>
  <div class="tree">기존 장부.xlsx<br>└ 출고 시트 · 줄 추가 예정<br>└ 생산 시트 · 줄 추가 예정${TREE ? `<br><span class="mono lb">A:날짜 | B:구분 | C:업체 | D:공장 | E:품목 | F:규격 | G:수량</span><br><span class="lb">실제 시트·열·행은 장부 지도를 만든 뒤 확정합니다. 새 파일은 만들지 않습니다.</span>` : ''}</div></div>`;
}
let KO = null, KO_LATE = false;   // 한글을 조합하는 칸. 저절로 새로 읽은 것은 글자가 다 만들어진 뒤에 그림(조합이 안 끊기게)
const koEnd = () => { KO = null; if (KO_LATE) { KO_LATE = false; setTimeout(render, 0); } };
document.addEventListener('compositionstart', e => { KO = e.target; });
for (const ev of ['compositionend', 'focusout']) document.addEventListener(ev, koEnd);
document.addEventListener('input', e => { if (KO && e.isComposing === false) koEnd(); });   // 끝났다는 신호를 안 주는 자판
for (const ev of ['click', 'keydown']) document.addEventListener(ev, e => { if (ev === 'click' || e.key === 'Enter') KO = null; }, true);   // 누르거나 엔터를 치면 미루지 않음: 폰 자판은 낱말이 끝날 때까지 조합 중이라고 함
function render() {
  if (BOARD) { BOARD.draw(); return; }
  if (EMB) { embDraw(); return; }
  if (KO && KO === document.activeElement && KO.closest('#app')) { KO_LATE = true; return; }
  const P = todoOf(nowJobs()), was = JV, y = window.scrollY || 0, scr = LAY ? Object.fromEntries([...document.querySelectorAll('#app .scr')].map(e => [e.dataset.scr, e.scrollTop])) : {};
  const now = !!(WIDE && WIDE.matches); if (now !== LAY) { LAY = now; if (PV) PV.mo = null; if (LAY && !D.cars && SERVER !== 'err' && D.jobs.length) loadCars().then(render); }
  hpTabs(); if (TAB === 'book') bxFix(); const cal = LAY ? miniCal() : '';
  const fxn = askOn() ? (wdCalc(), fixN()) : 0, nh = TABS.filter(x => LAY || x[0] !== 'helper').map(([k, l]) => `<button data-a="tab" data-v="${k}" class="${TAB === k ? 'on' : ''}" ${TAB === k ? 'aria-current="page"' : ''}>${icon(k)}${l}${k === 'pending' ? `<span class="nb mono${fxn ? ' fx' : ''}" id="pbadge"${fxn ? ` aria-label="${P.length + waitN()}건, 고쳐야 할 것 ${fxn}건"` : ''}>${P.length + waitN()}</span>` : k === 'settings' && xmFresh().length ? `<span class="nb mono" aria-label="새 엑셀 ${xmFresh().length}개">${xmFresh().length}</span>` : ''}</button>`).join('') + (LAY ? `${cal}<div class="st">${pill()}</div>` : ''); $('tabs')._cal = cal; if ($('tabs')._h !== nh) { $('tabs')._h = nh; $('tabs').innerHTML = nh; }   // 바뀐 때만 다시 그림: 달력을 키보드로 넘기다 초점이 안 사라지게
  let h = msg ? `<div class="warn" role="status">${esc(msg)}</div>` : '';
  h += upBar();
  const nn = newJobs().length;
  if (nn && TAB === 'pending') { markSeen(); setTimeout(() => toast(`업무비서에서 새로 승인된 출고 ${nn}건이 들어왔어요.`), 0); }
  else if (nn) h += newBar(nn);
  if (DEFER && !sheetOpen()) { DEFER = false; setTimeout(autoImport, 0); }
  else if (DEFER) h += '<div class="lb" id="deferline">열린 창을 닫으면 업무비서 새 승인 건을 확인해요.</div>';
  if (TAB === 'pending') h += (DEMO ? demoBar() : '') + renderPending();
  else if (TAB === 'home') h += renderHome();
  else if (TAB === 'book') h += renderBook();
  else if (TAB === 'close') h += renderClose();
  else if (TAB === 'daily') h += renderDaily();
  else if (TAB === 'history') h += renderHistory();
  else if (TAB === 'helper') h = `<div id="hptop">${h}</div>${hpView()}`;
  else h += renderSettingsTab();
  const f = TAB === 'book' && document.activeElement && /^in_/.test(document.activeElement.id) ? document.activeElement : null, fs = f && f.tagName === 'INPUT' && f.type !== 'date' ? f.selectionStart : null;   // 입력 중 다시 그려도 커서 그대로
  const drop = DY.open; if (TAB === 'helper' && $('hpv')) $('hptop').outerHTML = h.slice(0, h.lastIndexOf('<section id="hpv"')); else $('app').innerHTML = h; DY.open = false; todoFold(); drawHead(); bxDraw(); dvDraw(); xfDraw(); xmDraw(); clDraw(); tlDraw(); hpDraw();
  document.querySelectorAll('#app .scr').forEach(e => { if (scr[e.dataset.scr]) e.scrollTop = scr[e.dataset.scr]; });
  JV = jobView(); if (JV !== was) { if (JV && PV) PV.y = y; try { window.scrollTo(0, JV || TAB !== 'pending' ? 0 : (PV && PV.y) || 0); } catch (e) {} }   // 건을 열면 맨 위로, 목록으로 돌아오면 누르기 전 자리로
  if (f) { const e = $(f.id); if (e) { e.focus({ preventScroll: true }); if (fs != null) e.setSelectionRange(fs, fs); if (drop && f.id === 'in_dprod') dyDrop(true); } }
  if (TAB === 'pending') setTimeout(checkNames, 0);
  farGo(); if (wkWaits().length && WK.next > Date.now() + 15e3) WK.next = 0;   // 방금 새로 걸었으면 바로 읽음
  wkDraw(); histSync();
}
function drawHead() {   // 위 줄과(모바일에서 건 하나를 볼 때) 아래 고정 단추
  const jv = jobView(), l = jv ? pvItems() : [], j = jv && l.find(x => String(x.id) === String(PV.open)), on = DEMO || uid, t = (TABS.find(x => x[0] === TAB) || [])[1] || '', d = kstToday(), c = document.body.classList;
  c.toggle('pc', LAY); c.toggle('jv', !!j); document.body.dataset.tab = TAB;
  const bv = bookView(), hf = hpFull(); $('hback').hidden = !j && !bv && !hf; $('hpfab').hidden = LAY || !on || !hpOn() || TAB === 'helper' || !!j; $('httl').textContent = j ? jobName(j) : hf ? '비서' : bv ? BX.sel[BX.co].slice(2) : LAY ? t : '준의 장부정리'; $('sub').textContent = j ? `${l.length}건 중 ${l.indexOf(j) + 1}번째` : bv ? bxName() : LAY ? Ship.md(d) : hf ? '' : t; $('pill').innerHTML = j || bv || hf || LAY ? '' : pill();
  $('hact').innerHTML = !on ? '' : LAY ? `<button class="bt" data-a="xl">${icon('xl')}엑셀 보기</button>${biseoLink()}${importBtn('bp')}` : `<button class="bt sm" data-a="xl" aria-label="엑셀 장부 보기">${icon('xl')}엑셀</button>`;
  const bs = j ? [...document.querySelectorAll('.pvo [data-a=sview]')] : [], b = bs.length === 1 ? bs[0] : null, bar = $('jobbar'); c.toggle('jb', !!b); bar.hidden = !b; bar.innerHTML = '';
  if (b) { const e = b.cloneNode(false); e.textContent = `${b.textContent.startsWith('고친') ? '고친 출고증' : '출고증'} 보기 · 수정`; bar.append(e); b.hidden = true; }   // 차가 여러 대면 어느 장인지 골라야 해서 카드 안 단추로
}
const AUTO_COL = { 하차지: 'dest_addr', '동 이름': 'dest_addr', '도착 시간': 'arrive_time', 공장: 'factory', '공장(기본)': 'factory', 현장명: 'site_name', '현장명(같은 주소)': 'site_name', 인수자: 'receiver', '인수자(같은 현장)': 'receiver', 전화: 'phone', 종류: 'ship_type' };   // 준이 고친 칸은 '자동' 표시에서 뺌
function card(j, fresh) {
  const s = D.stage[j.id] || '신규';
  const it = (j.items || []).map(x => `<div>${esc(x.product)} ${x.qty}${x.unit}${x.lid_color ? ` <span class="chip">${esc(x.lid_color)}뚜껑</span>` : ''}${x.label === '무지' ? ' (무지)' : ''}${pltTag(j, x)}<div class="nmk1">${itemMark(j, x)}</div></div>`).join('') || '<div>품목 없음</div>';
  const miss = Ship.missing(j), putb = putBox(j);
  const past = arrived(j), auto = (j.auto_filled || []).filter(k => !(j.user_edited || []).includes(AUTO_COL[k]));
  const guess = past ? [] : auto.filter(k => k.includes('(') && !(askOn() && ['공장(기본)', '현장명(같은 주소)', '인수자(같은 현장)'].includes(k))), sure = auto.filter(k => !k.includes('('));   // 괄호 붙은 것 = 원문이 아니라 규칙·다른 건에서 온 값
  const noDong = !past && j.dest_addr && !Ship.hasDong(j.dest_addr), sp = spots(j), R = (fs, name, html) => spRow(sp, fs, name, html);
  return `<section class="cd${fresh ? ' fresh' : ''}" ${fresh ? 'data-fresh="1"' : ''}>
  <div class="top">${fresh ? '<span class="chip nw">신규 승인</span>' : ''}<b>${esc(j.company || '회사 미정')} · ${esc(j.site_name || (j.dest_addr || '하차지 미정').split(' ').slice(0, 2).join(' '))}</b>${nmark('업체', j.company)}</div>
  ${fresh ? `<div class="frk"><span>새로 승인된 건이에요. 내용이 맞으면 확인을 눌러 주세요.</span>${freshBtn(j)}</div>` : ''}${stepBox(j)}${needBox(j)}${chgBox(j)}<div data-bzj="${esc(j.id)}" data-bzk="box">${bzBox(j)}</div>
  ${['company', 'site_name'].filter(f => sp[f]).map(f => R([f], f === 'company' ? '회사' : '현장명', esc(j[f] || '미정'))).join('')}
  ${R(['factory'], '공장', esc(j.factory ? Ship.factoryLabel(j.factory) : '미정'))}
  ${R(['load_date', 'ship_type'], '상차', `${j.load_date ? Ship.md(j.load_date) : '날짜 미정'}${j.ship_type ? ' · ' + esc(j.ship_type) : sp.ship_type ? ' · 종류 미정' : ''}${(D.batches[j.batch_id] || {}).seq > 1 ? ' · 추가' : ''}`)}
  ${R(['arrive_date', 'arrive_time'], '도착', `${j.arrive_date ? Ship.md(j.arrive_date) : '날짜 미정'} ${esc(j.arrive_time || (j.ship_type === '당착' ? '당착' : sp.arrive_time ? '시간 미정' : ''))}`)}
  ${R(['dest_addr'], '하차지', `${esc(j.dest_addr || '미정')}${noDong ? ` <button class="bt sm" data-a="dong" data-j="${esc(j.id)}">동 찾기</button>` : ''}`)}
  ${j.receiver || sp.receiver || sp.phone ? R(['receiver', 'phone'], '인수자', `${esc(j.receiver || '미정')} ${esc(j.phone || '')}`) : ''}
  ${thinBox(j)}
  ${j.note ? `<div class="row"><span>참조</span><span>${hotT(j.note, 'memo')}</span></div>` : ''}
  <div class="items${sp.items ? ` spr ${sp.items.c === 'fix' ? 'spf' : 'spa'}` : ''}">${sp.items ? spTag(sp.items) : ''}${it}</div>
  ${sure.length ? `<div class="lb autof">자동으로 채움: ${sure.map(esc).join(', ')}</div>` : ''}
  ${guess.length ? `<div class="lb autog" style="color:#FDE68A">자동으로 넣었어요 · 맞는지 봐 주세요: ${guess.map(esc).join(', ')}</div>` : ''}
  ${learnLines(j, past)}
  ${past ? '<div class="lb pastj">도착일이 지난 건이에요 · 빈 칸을 안 채워도 돼요</div>' : miss.length ? `<div class="warn">빈 칸: ${miss.map(esc).join(', ')}</div>` : ''}
  ${draftOf(j.id) ? '<div class="lb draft">저장 안 한 수정 내용이 있어요. [수정]을 누르면 이어서 고칠 수 있어요.</div>' : ''}<div class="btns"><button class="bt" data-a="edit" data-j="${esc(j.id)}" style="min-height:48px">수정</button><button class="bt br" data-a="jdel" data-j="${esc(j.id)}" style="min-height:48px">삭제</button></div>
  <div class="stp" id="slipstp"><b class="sth">출고증</b>
  ${(j.items || []).length ? `<div class="fmv">${wetJob(j) ? wetBtn(j) : jobForm(j) ? jobBtn(j) : j.items.map((x, i) => formBtn(j, x, i, j.items.length > 1)).join('') + (noForm(j) ? '<button class="bt sm" data-a="fmpick">양식 파일 넣기</button>' : '')}${outLines(j)}${fileLines(j)}${lapWarn(j)}</div>` : ''}
  <div><button class="bt" data-a="slips" data-j="${esc(j.id)}" style="min-height:48px">${wholeJob(j) || mixed(j) ? '출고증 상태 보기' : '출고증 상태 · 만들기 요청'}</button><div class="bs">${esc(slipSummary(j))}</div></div></div>
  <div class="stp"><b class="sth">엑셀 장부</b>${aiOf(j) && putb ? `<div class="lb">노트북 AI가 발주 원문과 다르게 본 칸이 있어요: ${aiNames(j)}. 위에서 먼저 봐 주세요.</div>` : ''}${putb}<button class="bt sm" data-a="xl" data-j="${esc(j.id)}">${icon('xl')}엑셀 장부 보기</button></div>
  ${DEMO && DEMO_REJECT ? rejectBox(j) : ''}
  </section>`;
}
// ---- 하차지가 덜 적힌 건(설계 48): 알리고, 같은 회사·같은 전화의 지난 건 주소를 권함. 저절로 바꾸지 않음 ----
let PAST = [];
const thinOf = j => arrived(j) || !window.SlipMake ? [] : SlipMake.thinAddr(j.dest_addr, j.site_name);
async function loadPast() { try { PAST = D.jobs.some(j => thinOf(j).length) ? await API.pastJobs() : []; } catch (e) { PAST = []; } }   // 못 읽으면 알림만 보이고 권하는 주소는 안 보임
const pastOf = j => SlipMake.pastAddrs(j, [...new Map(PAST.concat(D.jobs).map(x => [String(x.id), x])).values()]);
function thinBox(j, view) {   // view: 미리보기 창에서 누르면 바꾼 뒤 다시 만들어 보여 줌
  const miss = thinOf(j); if (!miss.length) return '';
  const xs = pastOf(j), b = (x, site, t) => `<button class="bt sm" data-a="adfix" data-j="${esc(j.id)}" data-p="${esc(x.id)}" data-addr="${esc(j.dest_addr)}" data-was="${esc(j.site_name || '')}" data-to="${esc(x.addr)}" ${site ? `data-site="${esc(x.site)}"` : ''} ${view ? 'data-view="1"' : ''}>${t}</button>`;
  return `<div class="warn thin"><b>하차지가 덜 적혀 있어요(빠진 것: ${miss.map(esc).join(', ')}).</b> 이대로 만들면 출고증에도 적힌 만큼만 나와요.
  ${xs.length ? `<div style="margin-top:6px">같은 회사·같은 전화의 지난 주소예요. 맞는 것이 있으면 눌러 주세요.</div>${xs.map(x => `<div class="thinp" style="margin-top:8px"><b>${esc(x.addr)}</b><div>${x.date ? Ship.md(x.date) + ' 도착 건' : ''}${x.site && x.site !== String(j.site_name || '').trim() ? ` · 현장명 ${esc(x.site)}` : ''}</div><div class="btns" style="margin-top:4px">${x.site && x.site !== String(j.site_name || '').trim() ? b(x, true, '주소·현장명 바꾸기') + b(x, false, '주소만 바꾸기') : b(x, false, '이 주소로 바꾸기')}</div></div>`).join('')}` : '[수정]에서 하차지를 마저 적어 주세요.'}</div>`;
}
async function thinFix(b) {   // 누른 뒤 목록을 새로 읽어, 그 사이 바뀌었으면 저장하지 않음
  const id = b.dataset.j, view = b.dataset.view && SV && String(SV.j.id) === String(id) ? { key: SV.key, from: SV.from, okNo: SV.okNo, picks: SV.picks, form: SV.form } : null, me = cur;
  const say = t => { if (view && SV && $('shMsg')) shSay(t); else toast(t); }, back = t => { b.disabled = false; say(t); };
  b.disabled = true; if (view) shSay('저장 중…');
  const patch = b.dataset.fix ? JSON.parse(b.dataset.fix) : { dest_addr: b.dataset.to, ...(b.dataset.site !== undefined ? { site_name: b.dataset.site } : {}) }, base = b.dataset.base ? JSON.parse(b.dataset.base) : { dest_addr: b.dataset.addr, site_name: b.dataset.was };
  try { await API.load(); } catch (e) { back('목록을 새로 못 읽어서 바꾸지 않았어요. 다시 눌러 주세요.'); return; }
  const j = D.jobs.find(x => String(x.id) === String(id)); if (!j) { await lost(); return; }
  if (Object.keys(base).some(k => String(j[k] || '') !== base[k])) { if (cur === me && view) closeSheet(); render(); toast('그 사이 이 건의 내용이 바뀌었어요. 바꾸지 않았어요. 다시 봐 주세요.'); return; }
  await act(() => API.saveJob(j, patch, null, j.version));
  const n = D.jobs.find(x => String(x.id) === String(id));
  if (msg || !n || Object.keys(patch).some(k => n[k] !== patch[k])) { back(msg || '저장을 확인하지 못했어요. 다시 눌러 주세요.'); return; }
  if (view && cur === me) await openSlipView(n, view.key, view.from, view.okNo, view.picks, view.form);
  if (!view && cur === me && me && me.slips) openSlips(n, me.note);
  const what = Object.keys(patch).map(k => ({ dest_addr: '하차지', site_name: '현장명', receiver: '받는 분', phone: '전화', invoice_note: '송장 표기' }[k]));
  toast(`${what.join('와 ')}${/[지기]$/.test(what.at(-1)) || what.at(-1) === '전화' ? '를' : '을'} 바꿨어요. 출고증을 다시 확인해 주세요.`);
}
// ---- 출고증 확인(설계 57): 만들 때 종이에 찍힐 값을 빠진 것·발주 원문과 다른 것으로 한 칸씩 봄(slipcheck.js). 저절로 고치지 않고, 남았으면 내보내기 전에 한 번만 물음 ----
const CK_F = { site: '현장명', addr: '하차지', item: '제품·수량', who: '받는 분', tel: '전화', date: '도착 날짜', time: '도착 시간', src: '발주 원문' };
const CK_ACT = { svtalk: '이대로 보내기', svkakao: '이대로 보내기', svxl: '이대로 보내기', svfax: '이대로 보내기', svcopy: '이대로 복사', svdown: '이대로 받기', sreq: '이대로 만들기', sre: '이대로 만들기' };
const CK_COL = { site: 'site_name', addr: 'dest_addr', name: 'site_name', who: 'receiver', tel: 'phone', inv: 'invoice_note' };
const CK_PASS = new Map(), CK_SRC = new Map();   // 건 → '이대로'를 누른 때의 내용 / 건 → 읽어 온 발주 글 { st: 읽는 중|ok|err, msgs }
const ckOn = () => (((DEMO ? S.settings : SETTINGS) || {}).slip_check || {}).mode !== '끔' && !!window.SlipCheck;
const sentSame = j => !D.outsErr && slipSt(j) === '보냄' && !outStates(j).some(x => x.diff.length);   // 다 보냈고 그 뒤 바뀐 것 없음
const ckOff = j => !ckOn() || (arrived(j) && (j.arrive_date >= kstToday() || sentSame(j)));   // 오늘 이미 도착한 건과, 날짜가 지났고 이미 보낸 건은 안 물음(설계 106)
const ownSite = j => !!jobForm(j) && !!String(j.site_name || '').trim();   // 가로형: 현장명은 준이 정해 붙이는 이름이라 원문·지난 건·AI 와 안 견줌(설계 74)
const ckSee = j => { const s = CK_SRC.get(String(j.id)); return SlipCheck.checkSlip(ownSite(j) ? { ...j, own_site: true } : j, [...new Map(PAST.concat(D.jobs).map(x => [String(x.id), x])).values()], kstToday(), s && s.st === 'ok' ? s.msgs : null); };
const CK_AI = new Map(), ckAiOn = () => (((DEMO ? S.settings : SETTINGS) || {}).slip_check || {}).ai === '켬';   // 건 → 노트북 AI의 답 { st, cells, note, by, at, stop }
// AI가 문제로 본 칸. 이 건의 글로 '다름·빠짐'이라 한 것만 확인할 것에 세고, 헷갈림과 주변 대화에서만 나온 것은 참고로만 보임
const ckAi = j => { const a = ckAiOn() && CK_AI.get(String(j.id)); return a && a.st === '끝' ? (a.cells || []).filter(x => CK_F[x.f] && x.st !== '맞음' && !(x.f === 'site' && ownSite(j))).map(x => ({ ...x, ask: !x.near && x.st !== '헷갈림' })) : []; };
const ckTodo = j => { if (ckOff(j)) return []; const s = CK_SRC.get(String(j.id)), xs = ckSee(j).cells.filter(x => x.st !== '참고').concat(ckAi(j).filter(x => x.ask)); return s && s.st === '읽는 중' ? xs.concat({ f: 'src', st: '헷갈림', why: '발주 원문을 아직 읽는 중이에요.' }) : xs; };
async function ckLoad(j) {   // 창을 열 때마다 새로 읽음. 못 읽어도 나머지 확인과 만들기는 그대로
  if (ckOff(j)) return; const k = String(j.id), me = { st: '읽는 중' }; CK_SRC.set(k, me);
  const draw = () => { const e = $('svck'), now = SV ? SV.j : cur && cur.slips; if (CK_SRC.get(k) === me && e && now && String(now.id) === k) e.outerHTML = ckBox(now, !!SV); }; draw();
  if (ckAiOn()) API.slipAi(j.id).then(x => { CK_AI.set(k, x || {}); draw(); }, () => { CK_AI.delete(k); });   // 곁에서 읽음. 못 읽어도, 늦어도 나머지는 그대로
  const past = PAST.length ? null : API.pastJobs().then(x => { PAST = x; }, () => {});
  try { const [m] = await Promise.race([Promise.all([API.slipFacts(j.id), past]), new Promise((_, no) => setTimeout(() => no(new Error('늦음')), window.__ckMs || 8e3))]); me.msgs = m || []; me.st = 'ok'; } catch (e) { me.st = 'err'; }
  draw();
}
function ckBox(j, view) {   // view: 미리보기에서 누르면 바꾼 뒤 다시 만들어 보여 줌
  if (ckOff(j)) return thinBox(j, view);
  const r = ckSee(j), s = CK_SRC.get(String(j.id)), past = !!(r.cells[0] || {}).past, ai = past ? [] : ckAi(j), bad = [...new Set(r.cells.filter(x => x.st !== '참고').concat(ai.filter(x => x.ask)).map(x => x.f))], n = bad.length, thin = thinBox(j, view);
  const base = JSON.stringify({ dest_addr: j.dest_addr || '', site_name: j.site_name || '', receiver: j.receiver || '', phone: j.phone || '', invoice_note: j.invoice_note || '' });
  const fix = (p, t) => `<button class="bt sm" data-a="adfix" data-j="${esc(j.id)}" data-base="${esc(base)}" data-fix="${esc(JSON.stringify(p))}" ${view ? 'data-view="1"' : ''}>${t}</button>`;
  const btns = x => {
    const f = x.fix; if (!f) return ''; const has = String(j.site_name || '').trim();
    if (f.inv) return `<div class="lb">빠뜨린 것이면 [수정]에서 품목을 더해 주세요. 송장에만 있고 안 나간 것이면 아래를 눌러 주세요. 출고증에는 찍고 장부에는 안 넣어요.</div><div class="btns">${fix({ invoice_note: f.inv }, '송장에만 있음')}</div>`;
    if (x.quote) return `<div class="btns">${fix(Object.fromEntries(Object.entries(f).map(([k, v]) => [CK_COL[k], v])), '원문대로 바꾸기')}</div>`;
    if (f.site) return `<div class="btns">${fix({ site_name: f.site }, '지난 현장명으로 바꾸기')}</div>`;
    return `<div class="lb">나누면 하차지: ${esc(f.addr)}${f.name ? `<br>현장명: ${esc(has || f.name)}` : ''}</div><div class="btns">${has || !f.name ? fix({ dest_addr: f.addr }, '하차지에서 빼기') : fix({ dest_addr: f.addr, site_name: f.name }, '주소와 현장명 나누기')}${has && f.name ? fix({ dest_addr: f.addr, site_name: f.name }, '빼서 현장명으로 쓰기') : ''}</div>`;
  };
  const said = x => x.quote ? `<div class="ckq">${esc(x.from)} ${tm(x.at)}<br>${esc(x.quote)}</div>` : '';
  const row = x => x.f === 'addr' && x.st === '빠짐' && !x.quote && thin ? thin : `<div class="ckr"><div><b>${CK_F[x.f]}</b> <span class="chip ${x.st === '참고' ? '' : 'am'}">${x.st === '헷갈림' ? '확인' : x.st}</span></div>${x.why ? `<div>${esc(x.why)}</div>` : ''}${said(x)}${btns(x)}</div>`;
  const src = past ? '' : !s || s.st === '읽는 중' ? '발주 원문을 읽는 중이에요…' : s.st === 'err' ? '발주 원문을 못 읽어서 빠진 것만 봤어요.' : r.found ? '카톡·문자 발주 글과 견줬어요. 전화나 말로 바뀐 것은 모를 수 있어요.' : '이 건의 카톡·문자 발주 글을 못 찾아서 빠진 것만 봤어요.';
  const wait = !past && (!s || s.st === '읽는 중');
  return `<section class="cd skc${n ? ' am' : ''}" id="svck" tabindex="-1" aria-label="출고증 확인"><div class="top"><b>출고증 확인</b><span class="chip ${n ? 'am' : wait ? '' : 'ok'}" style="margin-left:auto">${n ? `확인할 것 ${n}가지` : wait ? '보는 중' : '걸린 것 없음'}</span></div>
  ${r.cells.map(row).join('')}${r.good.length ? `<details class="more"><summary>원문과 같은 칸 ${r.good.length}개: ${r.good.map(x => CK_F[x.f]).join(', ')}</summary>${r.good.map(x => `<div class="ckr"><b>${CK_F[x.f]}</b>${said(x)}</div>`).join('')}</details>` : ''}${past ? '' : ckAiBox(j, ai)}<div class="lb">${src}${s && s.st === 'err' && !past ? ` <button class="bt sm" data-a="ckre" data-j="${esc(j.id)}">다시 읽기</button>` : ''}</div></section>`;
}
/** 노트북 AI가 미리 본 답(설계 57 12장). 바꾸기 단추는 없음: AI 말로는 안 바꿈 */
function ckAiBox(j, xs) {
  const a = ckAiOn() && CK_AI.get(String(j.id)); if (!a || !a.st || ['끔', '글 없음', '안 봄'].includes(a.st)) return '';
  const off = laptop() === 'off', by = a.by || 'AI', at = t => String(t || '').replace(/^\d{4}-0?(\d+)-0?(\d+) /, '$1/$2 '), again = `<div class="btns"><button class="bt sm" data-a="ckagain" data-j="${esc(j.id)}">다시 보기</button></div>`;
  const WHY = { 로그인: '노트북에서 로그인이 풀렸어요.', 사용량: '요금제 사용량을 다 썼어요.', 시간: '너무 오래 걸려서 멈췄어요.', 모양: '답을 알아볼 수 없었어요.', 없음: '노트북에서 AI 프로그램을 못 찾았어요.' };
  const later = off ? '노트북이 켜지면 봐요.' : '노트북이 5분마다 새로 봐요.';
  // 답에 없는 칸은 '맞음'이 아니라 근거를 못 찾은 것. 현장명이 '동네-6' 같은 관리 번호면 AI에게 안 묻는 칸이라 뺌
  const none = a.st === '끝' ? ['site', 'addr', 'item', 'who', 'date', 'time'].filter(f => !(a.cells || []).some(x => x.f === f) && !(f === 'site' && (ownSite(j) || SlipMake.siteNoOk(j.site_name)))).map(f => CK_F[f]) : [];
  const line = a.st === '끝' ? (xs.length ? '' : `${tm(a.at)}에 원문과 견줬고 다르게 본 것이 없어요.`) : a.st === '보는 중' ? '지금 보고 있어요. 1분쯤 뒤에 다시 열면 보여요.' : a.st === '바뀜' ? `내용이 바뀌어서 다시 봐야 해요. ${later}` : a.st === '못함' ? `못 봤어요. ${WHY[a.note] || '노트북에서 오류가 났어요.'}` : `아직 안 봤어요. ${later}`;
  return `<div class="ckr" id="svai"><div><b>노트북 ${esc(by)}</b>${xs.length ? ` <span class="chip ${xs.some(x => x.ask) ? 'am' : ''}">다르게 본 것 ${xs.length}가지</span>` : ''}</div>${line ? `<div class="lb">${esc(line)}</div>` : ''}${xs.map(x => `<div style="margin-top:8px"><b>${CK_F[x.f]}</b> <span class="chip ${x.ask ? 'am' : ''}">${x.ask ? x.st : '참고'}</span><div>${esc(x.why || (x.st === '빠짐' ? '원문에 있는 내용이 빠진 것 같아요.' : '원문과 다른 것 같아요.'))}</div><div class="ckq">${x.near ? '앞뒤 대화 · ' : ''}${x.mine ? '보낸 글' : '받은 글'} ${esc(at(x.at))}<br>${esc(x.quote)}</div></div>`).join('')}${xs.length ? '<div class="lb">AI가 본 것이라 틀릴 수 있어요. 맞으면 [수정]에서 고쳐 주세요.</div>' : ''}${none.length ? `<div class="lb">글에서 근거를 못 찾은 칸: ${none.join(', ')}</div>` : ''}${a.st === '못함' ? again : ''}</div>`;
}
/** 내보내기·만들기 단추를 눌렀을 때 문제가 남아 있으면 한 번만 물음. true 면 이번 누름은 여기서 끝 */
function ckHold(b) {
  const word = CK_ACT[b.dataset.a], j = SV ? SV.j : cur && cur.slips; if (!word || !j || (!SV && arrived(j))) return false;   // 도착이 지난 건의 만들기 요청은 전부터 따로 물음
  const xs = ckTodo(j), sig = JSON.stringify([xs, j.site_name, j.dest_addr, j.receiver, j.phone, j.arrive_date, j.arrive_time, j.items]), old = $('ckask'), names = [...new Set(xs.map(x => CK_F[x.f]))];
  if (b.dataset.ckgo) {   // 이 누름으로 바로 이어서 함(폰 공유 창은 누른 순간에만 열림). 기록은 기다리지 않음
    CK_PASS.set(String(j.id), sig); if (old) old.remove(); if (names.length) Promise.resolve(API.slipPass(j.id, word, names)).catch(() => {}); return false;
  }
  if (old) old.remove(); if (!xs.length || CK_PASS.get(String(j.id)) === sig) return false;
  const keep = ['a', 'v', 'i'].filter(k => b.dataset[k] !== undefined).map(k => `data-${k}="${esc(b.dataset[k])}"`).join(' ');
  (b.closest('.btns') || b).insertAdjacentHTML('beforebegin', `<div class="warn" id="ckask" role="group" aria-label="내보내기 전 확인"><b>확인할 것이 ${names.length}가지 남았어요: ${names.join(', ')}</b><div class="btns" style="margin-top:8px"><button class="bt bp" data-a="ckfix">고치기</button><button class="bt" ${keep} data-ckgo="1">${word}</button></div></div>`);
  const q = $('ckask'); if (q.scrollIntoView) q.scrollIntoView({ block: 'nearest' }); q.querySelector('button').focus({ preventScroll: true });
  return true;
}
// ---- 고친 것 기억(설계 33): 판단은 서버(SQL 021)가 하고 화면은 보여 주기·답·끄기만 ----
async function loadLearn() { try { D.learn = await API.learnView(); } catch (e) { D.learn = null; } }   // SQL 021 이 없거나 못 읽으면 이 기능만 안 보임
const LEARN_F = { dest_addr: '하차지', site_name: '현장명', receiver: '인수자', phone: '전화', lid_color: '뚜껑색', label: '라벨' };
const learnTo = (a, b) => `${a ? esc(a) : '(빈칸)'} → <b>${esc(b)}</b>`;
function learnLines(j, past) {
  const L = D.learn; if (!L || L.mode !== '씀' || past) return '';
  const now = u => String((u.ref === String(j.id) ? j : (j.items || []).find(x => String(x.id) === u.ref) || {})[u.field] ?? '');
  const us = L.uses.filter(u => u.job_id === j.id && now(u) === u.after), as = L.asks.filter(x => x.job_id === j.id);
  return us.map(u => `<div class="lnuse"><div class="lb">지난번에 고치신 대로 바꿨어요<br>${LEARN_F[u.field] || esc(u.field)}: ${learnTo(u.before, u.after)}</div><button class="bt sm" data-a="lnundo" data-u="${esc(u.id)}">되돌리기</button></div>`).join('')
    + (as.length ? `<div class="lnask" role="group" aria-label="다음에도 이렇게 할지"><b>다음에도 이렇게 바꿀까요?</b>${as.map(x => `<div>${LEARN_F[x.field] || esc(x.field)}: ${learnTo(x.from, x.to)}<div class="lb">쓰는 곳: ${esc(x.where)}</div></div>`).join('')}<div class="btns"><button class="bt" data-a="lnno" data-j="${esc(j.id)}">이번만</button><button class="bt bp" data-a="lnyes" data-j="${esc(j.id)}">다음에도</button></div></div>` : '');
}
let LN_OFF = false;   // 꺼진 기억 펼침
function learnCard() {
  const L = D.learn; if (!L) return '';
  const on = L.rules.filter(x => x.status === '씀'), off = L.rules.filter(x => x.status === '끔');
  const row = x => `<div class="lnrow"><div><div class="lb">${LEARN_F[x.field] || esc(x.field)} · ${esc(x.scope_text)}</div><div>${learnTo(x.from_text, x.to_text)}</div><div class="lb">${x.status === '끔' ? `꺼짐: ${esc(x.off_reason || '')}` : x.used ? `지금까지 ${x.used}건에 씀` : '아직 쓴 적 없음'}</div></div><button class="bt sm" data-a="${x.status === '끔' ? 'lnon' : 'lnoff'}" data-r="${esc(x.id)}">${x.status === '끔' ? '다시 쓰기' : '지우기'}</button></div>`;
  return `<div class="cd" id="lncard"><div class="top"><b>기억한 고침</b><span class="chip" style="margin-left:auto">${{ 씀: '쓰는 중', 기록만: '기록만 하는 중' }[L.mode] || '꺼짐'}</span></div>
  <div class="lb">[수정]에서 고치신 것 가운데 다음에도 같은 것만 기억해요. 수량·날짜·공장·번호는 기억하지 않아요.</div>
  ${on.map(row).join('') || '<div class="lb">아직 기억한 것이 없어요.</div>'}
  ${off.length ? `<button class="bt sm" data-a="lnmore" aria-expanded="${LN_OFF}">꺼진 것 ${off.length}개 ${LN_OFF ? '접기' : '보기'}</button>${LN_OFF ? off.map(row).join('') : ''}` : ''}</div>`;
}
// ---- 장부에 안 들어가면 휴대폰 알림(설계 135). 찾고 보내는 일은 서버(068)가 함. 앱은 켜고 끄기와 목록만 ----
const AL = { ok: false, sub: null, perm: '', busy: '', say: '', all: false, mute: false, no: 'ledger_push_no', on: 'ledger_push_on', late: 20 * 60e3 };   // sub 이 기기의 알림 주소
async function loadAlerts() { if (BOARD || EMB) return; try { D.al = await API.alertList(); } catch (e) { D.al = null; } await alMine(); }   // 068 없음·못 읽음: 전과 같은 화면
const alReg = async () => window.__demoPush || ('serviceWorker' in navigator ? navigator.serviceWorker.getRegistration() : null);
const alKeep = (k, v) => { try { if (v === undefined) return localStorage.getItem(k); if (v) localStorage.setItem(k, v); else localStorage.removeItem(k); } catch (e) {} return null; };
const alDev = () => AL.sub && D.al ? (D.al.devices || []).find(d => d.end === AL.sub.endpoint.slice(-24)) : null, alOn = () => { const d = alDev(); return !!(d && !d.off && AL.perm === 'granted'); };
async function alMine() {
  try {
    const r = await alReg(); AL.ok = !!(r && r.pushManager && window.Notification); AL.perm = window.Notification ? Notification.permission : ''; AL.sub = AL.ok ? await r.pushManager.getSubscription() : null;
    // 켜 둔 기기인데 주소가 바뀌었거나 끊겼으면 조용히 다시 이음. 준이 끈 것(err 없음)은 그대로
    const d = alDev(); if (AL.ok && D.al && D.al.key && AL.perm === 'granted' && alKeep(AL.on) && (!d || d.off && d.err) && !AL.busy) { AL.busy = '잇는 중'; try { await alSub(r, !!(d && d.off)); } finally { AL.busy = ''; } }
  } catch (e) {}
}
const alKey = s => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0)), alB64 = b => btoa(String.fromCharCode(...new Uint8Array(b))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const alName = () => { const u = navigator.userAgent || ''; return /iPhone|iPad/.test(u) ? '아이폰' : /Android/.test(u) ? '휴대폰' : /Windows/.test(u) ? '컴퓨터(윈도우)' : /Mac/.test(u) ? '컴퓨터(맥)' : '이 기기'; };
async function alSub(r, fresh) {
  let s = await r.pushManager.getSubscription(); const k = s && s.options && s.options.applicationServerKey;
  if (s && (fresh || k && alB64(k) !== D.al.key)) { await s.unsubscribe(); s = null; }
  s = s || await r.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: alKey(D.al.key) }); const j = s.toJSON();
  await API.pushOn(s.endpoint, j.keys.p256dh, j.keys.auth, alName()); AL.sub = s; alKeep(AL.on, '1'); alKeep(AL.no, ''); D.al = await API.alertList();
}
const alRows = m => ((D.al && D.al.rows) || []).filter(x => !!x.mute === m);
function alRow(x) {
  const j = x.job_id && D.jobs.find(y => y.id === x.job_id);
  return `<div class="alr"><div><span class="chip ${x.mute ? '' : 'rd'}">${esc(x.place)}</span> <b>${esc(x.title)}</b></div><div>까닭: ${esc(x.why)}</div><div class="ald">할 일: ${esc(x.act)}</div><div class="alb">${j ? `<button class="bt sm bp" data-a="gojob" data-j="${esc(j.id)}">그 건 보기</button>` : ''}<button class="bt sm" data-a="almute" data-v="${esc(x.id)}" data-on="${x.mute ? '' : '1'}" ${AL.busy ? 'disabled' : ''}>${x.mute ? '다시 알리기' : '알고 있어요'}</button><span class="lb">${tm(x.at)}부터</span></div></div>`;
}
function alHome() {   // 홈 맨 위. 없으면 아무것도 안 보임
  const a = D.al; if (!a) return ''; const l = alRows(false), m = alRows(true), dead = a.at && Date.now() - Date.parse(a.at) > AL.late, cut = AL.all ? l : l.slice(0, 3);
  const c = l.length || m.length || dead ? `<div class="cd al ${l.length || dead ? 'hot' : ''}" id="alcard">${l.length || dead ? `<div class="top"><b>장부에서 확인할 것 <span class="mono">${l.length}</span>건</b></div>` : ''}${dead ? `<div class="stop" role="status">장부 점검이 ${tm(a.at)}부터 멈춰 있어요. 그 뒤의 것은 알림이 안 와요. Claude에게 알려 주세요.</div>` : ''}${cut.map(alRow).join('')}${l.length > cut.length ? `<button class="bt sm" data-a="alall">${l.length - cut.length}건 더 보기</button>` : ''}
    ${m.length ? `<button class="almt" data-a="alold" aria-expanded="${AL.mute}">알고 있다고 하신 것 ${m.length}건 ${AL.mute ? '접기 ▴' : '보기 ▾'}</button>${AL.mute ? m.map(alRow).join('') : ''}` : ''}</div>` : '';
  const ask = !LAY && AL.ok && a.key && AL.perm !== 'denied' && !alOn() && !alKeep(AL.no) ? `<div class="good newbar" id="alask"><span style="flex:1 0 100%">장부에 안 들어간 것이 있으면 이 휴대폰으로 알려 드릴까요?</span><button class="bt bp sm" data-a="alon" ${AL.busy ? 'disabled' : ''}>알림 켜기</button><button class="bt sm" data-a="alno">나중에</button></div>` : '';
  return ask + c;
}
function alSet() {   // 설정: 이 기기에서 켜기·끄기·시험, 켠 기기 목록
  const a = D.al; if (!a) return ''; const on = alOn(), me = alDev(), L = (a.devices || []).filter(d => !d.off || d.err), dis = AL.busy ? 'disabled' : '';
  const no = !AL.ok ? '이 화면에서는 알림을 켤 수 없어요. 휴대폰에서 장부앱을 열어 켜 주세요.' : AL.perm === 'denied' ? '이 기기에서 장부앱 알림이 막혀 있어요. 휴대폰은 앱 아이콘을 길게 눌러 [앱 정보] > [알림]을 켜고, 컴퓨터는 주소창 왼쪽 단추에서 알림을 허용한 뒤 다시 열어 주세요.' : !a.key ? '서버가 준비하는 중이에요. 5분쯤 뒤에 다시 열어 주세요.' : '';
  return `<div class="cd" id="alset"><div class="top"><b>장부에 안 들어가면 알림</b><span class="chip ${on ? 'ok' : ''}" style="margin-left:auto">${on ? '이 기기 켜짐' : '이 기기 꺼짐'}</span></div><div class="lb">완료된 출고가 장부에 안 들어갔거나, 확인이 필요해 멈췄거나, 노트북이 꺼져 늦어지면 알려 드려요. 잘 들어간 것은 안 알려요. 밤 10시부터 아침 6시까지는 모았다가 6시에 보내요.</div>
  ${no ? `<div class="warn">${no}</div>` : `<div class="btns">${on ? `<button class="bt bp" data-a="altest" data-v="${esc(me.id)}" ${dis}>시험 알림 보내기</button><button class="bt" data-a="aloff" data-v="${esc(me.id)}" ${dis}>이 기기 끄기</button>` : `<button class="bt bp" style="grid-column:1/-1" data-a="alon" ${dis}>이 기기에서 알림 켜기</button>`}</div>`}<div class="lb" id="alsay" role="status">${esc(AL.say)}</div>
  ${L.map(d => `<div class="aldv"><span><b>${esc(d.name || '기기')}</b>${me && d.id === me.id ? ' (이 기기)' : ''}<br><span class="lb">${d.err ? `<span class="da">${d.off ? '끊겼어요. 그 기기에서 다시 켜 주세요' : '마지막 알림을 못 보냈어요. 다시 보내는 중이에요'}</span>` : d.ok_at ? '마지막으로 보낸 때 ' + tm(d.ok_at) : '아직 보낸 것이 없어요'}</span></span>${d.off || me && d.id === me.id ? '' : `<button class="bt sm" data-a="aloff" data-v="${esc(d.id)}" ${dis}>끄기</button>`}</div>`).join('')}</div>`;
}
async function alClick(a, b) {
  const v = b.dataset.v, draw = t => { AL.say = t; AL.busy = ''; render(); };
  if (a === 'alall') { AL.all = true; render(); return; }
  if (a === 'alold') { AL.mute = !AL.mute; render(); return; }
  if (a === 'alno') { alKeep(AL.no, '1'); render(); toast('알겠어요. [설정]에서 언제든 켤 수 있어요.'); return; }
  if (AL.busy) return; AL.busy = a;
  if (a === 'almute') { try { await API.alertMute(v, !!b.dataset.on); D.al = await API.alertList(); toast(b.dataset.on ? '알겠어요. 이 건은 다시 안 알려 드려요.' : '다시 알려 드릴게요.'); } catch (e) { toast('못 바꿨어요: ' + (e.message || e)); } draw(''); return; }
  if (a === 'alon') {
    try {
      const p = await Notification.requestPermission(); AL.perm = p; if (p !== 'granted') { alKeep(AL.no, p === 'denied' ? '1' : ''); draw(p === 'denied' ? '' : '알림을 허용해야 켤 수 있어요.'); if (p !== 'denied') toast('알림을 허용해야 켤 수 있어요.'); else if (TAB !== 'settings') toast('알림이 막혀 있어요. [설정]에서 푸는 방법을 볼 수 있어요.'); return; }
      const r = await alReg(); if (!r) throw new Error('앱을 완전히 닫았다가 다시 열어 주세요'); await alSub(r, !!(alDev() && alDev().off && alDev().err)); draw('켰어요. [시험 알림 보내기]로 확인해 보세요.'); toast('켰어요. 장부에 안 들어간 것이 있으면 알려 드려요.');
    } catch (e) { const t = '못 켰어요: ' + (e.message || e); draw(t); toast(t); } return;
  }
  if (a === 'aloff') { const mine = AL.sub && alDev() && alDev().id === v; try { await API.pushOff(v); if (mine) { alKeep(AL.on, ''); alKeep(AL.no, '1'); try { await AL.sub.unsubscribe(); } catch (e) {} AL.sub = null; } D.al = await API.alertList(); draw('껐어요.'); } catch (e) { draw('못 껐어요: ' + (e.message || e)); } return; }
  if (a === 'altest') {
    try { const ok = await API.pushTest(v); draw(ok ? '보냈어요. 1분 안에 이 기기에 알림이 떠요.' : '이 기기가 꺼져 있어요. 다시 켜 주세요.'); setTimeout(async () => { await loadAlerts(); if (TAB === 'settings' && !sheetOpen() && !picking()) render(); }, 8000); } catch (e) { draw('못 보냈어요: ' + (e.message || e)); } return;
  }
  AL.busy = '';
}
// ---- 장부에 넣기(설계 29): 노트북이 엑셀 장부 두 곳(월별·총 출고내역)에 적음 ----
async function loadPuts() { await Promise.all([(async () => { try { D.puts = await API.puts(); D.putsBad = false; } catch (e) { D.putsBad = true; } })(), loadAuto(), loadAlerts()]); }   // 못 읽어도(SQL 018 없음 포함) 나머지 화면은 그대로
// ---- 출고 6단계가 모두 끝난 건은 저절로 장부에(설계 128). 거는 일과 판단은 서버(066)가, 앱은 보이기만 ----
async function loadAuto() { if (BOARD) return; try { D.auto = await API.autoList(); } catch (e) { D.auto = null; } }   // 066 없음·못 읽음: 전처럼 손으로 넣는 화면
const autoRow = j => D.auto && D.auto.on ? (D.auto.rows || []).find(x => x.job_id === j.id) : null;
function autoLine(j) {
  const a = D.auto, x = autoRow(j); if (!a || !a.on || !a.since || !j.load_date || j.load_date < a.since) return '';
  if (!x) return stepsOf(j) ? '<div class="lb">출고 6단계가 모두 끝나면 저절로 넣어요.</div>' : '';
  return x.st === '넣기' ? `<div class="lb putok">출고 6단계가 모두 끝나서 저절로 장부에 넣어요</div><div class="lb">${laptop() === 'off' ? '노트북이 켜지면 넣어요' : '노트북이 5분마다 확인해서 넣어요'}</div>`
    : `<div class="warn">출고 6단계는 끝났지만 저절로 안 넣고 기다려요.<div>${esc(x.why || '')}</div></div>`;
}
function autoSet() {   // 설정: 켜고 끄기
  const a = D.auto; if (!a) return '';
  return `<div class="cd" id="autoset"><div class="top"><b>출고가 완료되면 저절로 장부에 넣기</b><span class="chip ${a.on ? 'ok' : ''}" style="margin-left:auto">${a.on ? '켜짐' : '꺼짐'}</span></div><div class="lb">출고확인문자, 배차문자, 출고증, 공장출고문자, 배차확인, 출고완료가 모두 끝난 건을 [장부에 넣기]를 누르지 않아도 넣어요.${a.since ? ` ${Ship.md(a.since)}에 상차한 건부터예요.` : ''} 넣기를 취소한 건과 고칠 것이 남은 건은 저절로 안 넣어요.</div><button class="bt ${a.on ? '' : 'bp'}" data-a="autoon" data-v="${a.on ? '' : '1'}">${a.on ? '끄기' : '켜기'}</button></div>`;
}
const putBusy = () => D.puts.some(x => ['대기', '처리중', '교체중', '생산 대기'].includes(x.status)) || !!(D.auto && D.auto.on && (D.auto.rows || []).some(x => x.st === '넣기')) || fixBusy();
async function pollPuts() {   // 기다리는 건이 있을 때만 상태만 다시 읽음. 창이 열려 있거나 다른 탭이면 안 읽음
  if (!putBusy() || TAB !== 'pending' || sheetOpen() || document.visibilityState === 'hidden') return;
  const was = JSON.stringify([D.puts, D.fix, D.auto]); await loadPuts(); await loadFixes(); if (JSON.stringify([D.puts, D.fix, D.auto]) !== was && !sheetOpen() && !picking()) render();
}
if (!BOARD) setInterval(pollPuts, 30e3);
// ---- 노트북 엑셀 작업의 진행과 걸리는 시간(설계 37): 노트북이 5초마다 알린 것을 읽고, 초는 앱이 셈 ----
let WK = { ok: false, off: 0, checks: [], works: [], next: 0, busy: false };
const WK_PUT = '장부 넣기', WK_MAKE = '출고증 만들기', WK_SAVE = '출고증 저장', WK_DAY = '생산일보 적기', WK_JN = '일지 적기', WK_FIX = '장부 고치기', WK_LOST = 45e3;
const wkNow = () => Date.now() + WK.off;   // 서버 시계(폰 시계가 틀려도 맞게)
const wkRun = w => w.state === '하는 중', wkLive = w => wkRun(w) && wkNow() - Date.parse(w.updated_at) < WK_LOST;
const wkLost = w => wkRun(w) && !wkLive(w) && wkNow() - Date.parse(w.updated_at) < 30 * 60e3 && !([WK_PUT, WK_DAY, WK_FIX].includes(w.kind) && w.jobs.length && !({ [WK_DAY]: D.days, [WK_FIX]: D.fix.rows }[w.kind] || D.puts).some(x => w.jobs.includes(w.kind === WK_DAY ? x.id : x.job_id || x.day_id) && ['처리중', '교체중'].includes(x.status)));   // 끝 소식만 못 온 것은 뺌(건 상태는 따로 확실히 옴)
const wkSec = s => { s = Math.max(0, Math.round(s)); return s < 60 ? `${s}초` : `${Math.floor(s / 60)}분${s % 60 ? ` ${s % 60}초` : ''}`; };
const wkMid = a => { a = a.slice().sort((x, y) => x - y); const n = a.length; return n ? (a[(n - 1) >> 1] + a[n >> 1]) / 2 : null; };
const wkOld = kind => WK.works.filter(w => w.kind === kind && w.state === '끝').slice(0, 10);   // 최근 끝난 것(새것부터)
function wkUnit(kind, k) {   // 그 단계 한 개에 걸린 초(가운데 값). 기록이 없으면 null
  return wkMid(wkOld(kind).map(w => { const n = w.plan.findIndex(p => p.k === k); return n < 0 || w.secs[n] == null ? null : w.secs[n] / Math.max(1, w.plan[n].n); }).filter(x => x != null));
}
function wkNeed(kind, n) {   // n건을 넣는 데 걸릴 초. 기록이 없으면 null
  const last = wkOld(kind)[0]; if (!last) return null;
  return last.plan.reduce((a, p) => a + (wkUnit(kind, p.k) || 0) * (wkMany(kind).includes(p.k) ? n : 1), 0);
}
const wkMany = kind => ({ [WK_PUT]: ['put', 'pic'], [WK_DAY]: ['put', 'pic'], [WK_JN]: ['put', 'pic'], [WK_FIX]: ['put', 'pic'], [WK_MAKE]: ['make'], [WK_SAVE]: ['save'] })[kind] || [];   // 건수만큼 늘어나는 단계
function wkState(w) {   // {sec: 지난 초, left: 남은 초|null, pct, slow, t}
  const add = Math.max(0, (wkNow() - Date.parse(w.updated_at)) / 1000), step = Number(w.step_sec) + add, sec = Math.max(0, (wkNow() - Date.parse(w.started_at)) / 1000);
  const p = w.plan[w.at], n = Math.max(1, p.n), us = w.plan.map(x => wkUnit(w.kind, x.k)), t = p.n > 1 ? `${p.t} ${Math.min(w.i + 1, p.n)}/${p.n}` : p.t;
  if (us.slice(w.at).some(u => u == null)) return { sec, left: null, pct: null, slow: false, t };
  const now = us[w.at] * Math.max(1, n - w.i), rest = us.slice(w.at + 1).reduce((a, u, k) => a + u * Math.max(1, w.plan[w.at + 1 + k].n), 0);
  const left = Math.max(0, now - step) + rest, slow = step > now * 2 + 15;
  return { sec, left: slow ? null : left, pct: Math.min(99, Math.round(100 * sec / Math.max(1, sec + Math.max(1, left)))), slow, t };
}
function wkRunHtml(w, name) {
  const s = wkState(w), T = name ? `<b>${esc(w.kind)}</b> · ` : '';
  if (!wkLive(w)) return `<div>${T}노트북 소식이 끊겼어요 · 켜지면 이어서 해요</div>`;
  const left = s.slow ? `예상보다 오래 걸리고 있어요 · ${wkSec(s.sec)} 지남` : s.left == null ? `처음 재는 작업이라 남은 시간은 아직 몰라요 · ${wkSec(s.sec)} 지남` : s.left < 1.5 ? `${wkSec(s.sec)} 지남 · 거의 끝났어요` : `${wkSec(s.sec)} 지남 · <b>약 ${wkSec(s.left)} 남음</b>`;
  return `<div>${T}${esc(s.t)}</div><div class="wkb${s.pct == null ? ' un' : ''}" role="progressbar" aria-label="${esc(w.kind)} 진행" aria-valuemin="0" aria-valuemax="100"${s.pct == null ? '' : ` aria-valuenow="${s.pct}"`}><i style="width:${s.pct == null ? 100 : s.pct}%"></i></div><div class="lb">${left}</div>`;
}
function wkWaitHtml(kind, n, name) {   // 아직 시작 전. 모르면 ''(부르는 쪽이 원래 글을 보임)
  const c = WK.checks.find(x => x.kind === ([WK_PUT, WK_DAY, WK_FIX].includes(kind) ? WK_PUT : '출고증')), T = name ? `<b>${esc(kind)}</b> ${n}건 · ` : '';
  if (!WK.ok || !c || !c.next_at) return '';
  const wait = (Date.parse(c.next_at) - wkNow()) / 1000, need = wkNeed(kind, n), job = need == null ? '' : ` · 작업 약 ${wkSec(Math.max(1, need))}`;
  const ahead = wait <= 0 && WK.works.find(wkLive); if (ahead) return `<div>${T}앞의 엑셀 작업(${esc(ahead.kind)})이 끝나면 시작해요</div>${job ? `<div class="lb">시작하면 약 ${wkSec(Math.max(1, need))}</div>` : ''}`;
  if (wait < -90) return `<div>${T}노트북이 꺼져 있거나 쉬는 중이에요 · 켜지면 시작해요</div>${job ? `<div class="lb">시작하면 약 ${wkSec(Math.max(1, need))}</div>` : ''}`;
  if (wait <= 0) return `<div>${T}곧 시작해요</div>${job ? `<div class="lb">시작하면 약 ${wkSec(Math.max(1, need))}</div>` : ''}`;
  const d = new Date(Date.parse(c.next_at) - WK.off), at = `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
  return `<div>${T}<b>약 ${wkSec(wait + (need || 0))} 뒤 ${need == null ? '시작해요' : '끝나요'}</b></div><div class="lb">${at} 시작${job}</div>`;
}
const wkOf = (kind, id) => WK.works.find(w => w.kind === kind && w.jobs.includes(id));   // 이 건이 들어 있는 가장 새 작업
const wkTook = (kind, id) => { const w = wkOf(kind, id); return w && w.state === '끝' ? `${wkSec((Date.parse(w.finished_at) - Date.parse(w.started_at)) / 1000)} 걸림${w.jobs.length > 1 ? `(${w.jobs.length}건 함께)` : ''}` : ''; };
const wkWaits = () => [[WK_FIX, wkFixWait()], [WK_PUT, D.puts.filter(x => x.status === '대기').length], [WK_DAY, dayWait()], [WK_MAKE, D.slips.filter(x => x.status === '요청됨').length], [WK_SAVE, D.files.filter(x => x.status === '대기').length]].filter(x => x[1]);
const wkBatch = (kind, n) => Math.min(n, kind === WK_SAVE ? 3 : kind === WK_DAY ? 10 : 5);   // 노트북이 한 번에 하는 건수
function wkCard(id) {   // 대기 탭 카드의 장부 칸. 모르면 ''
  const w = wkOf(WK_PUT, id), x = D.puts.find(y => y.job_id === id); if (!x) return '';
  if (x.status === '대기') { const all = D.puts.filter(y => y.status === '대기').length; return wkWaitHtml(WK_PUT, wkBatch(WK_PUT, all)) + (all > 5 ? `<div class="lb">기다리는 ${all}건을 5건씩 나눠 넣어요</div>` : ''); }
  return w && ['처리중', '교체중'].includes(x.status) && (wkLive(w) || wkLost(w)) ? wkRunHtml(w) : '';
}
function wkSlip(id) {   // 출고증 창: 노트북 만들기·저장을 기다리거나 하는 중일 때. 모르면 ''
  for (const [kind, xs, wait] of [[WK_MAKE, D.slips, '요청됨'], [WK_SAVE, D.files, '대기']]) {
    const mine = xs.filter(x => x.job_id === id), w = wkOf(kind, id);
    if (w && wkLive(w)) return wkRunHtml(w, true);
    if (mine.some(x => x.status === wait)) return wkWaitHtml(kind, wkBatch(kind, xs.filter(x => x.status === wait).length), true);
  }
  return '';
}
function wkStrip() {   // 어느 탭에서나 위쪽 띠. 하는 중 → 방금 끝남 → 기다림 차례로 하나만
  if (!WK.ok || (SERVER !== 'ok' && !DEMO)) return '';
  const live = WK.works.find(wkLive); if (live) return wkRunHtml(live, true);
  const lost = WK.works.find(wkLost); if (lost) return wkRunHtml(lost, true);
  const end = WK.works.find(w => w.finished_at && wkNow() - Date.parse(w.finished_at) < 20e3 && w.state === '끝'), ws = wkWaits();
  if (end) return `<div><b>${esc(end.kind)}</b> 끝났어요 · ${wkSec((Date.parse(end.finished_at) - Date.parse(end.started_at)) / 1000)} 걸림</div>`;
  return ws.length ? wkWaitHtml(ws[0][0], wkBatch(...ws[0]), true) : '';
}
function wkDraw() {
  const el = $('work'), h = wkStrip(); if (el.innerHTML !== h) el.innerHTML = h; el.hidden = !h;
  document.querySelectorAll('[data-wk]').forEach(e => { const t = wkCard(e.dataset.wk); if (t) e.innerHTML = t; });
  document.querySelectorAll('[data-wkd]').forEach(e => { const t = wkDay(e.dataset.wkd); if (t) e.innerHTML = t; });
  document.querySelectorAll('[data-wkf]').forEach(e => { const t = wkFix(e.dataset.wkf); if (t) e.innerHTML = t; });
  document.querySelectorAll('[data-wks]').forEach(e => { const t = wkSlip(e.dataset.wks); if (e.innerHTML !== t) e.innerHTML = t; });
}
async function loadWorks() {
  if (WK.busy) return; WK.busy = true;
  const key = () => WK.works.map(w => w.id + w.state).join(), was = key(), ok = WK.ok;
  try { const t = Date.now(), r = await API.works(); WK.off = Date.parse(r.now) - (t + Date.now()) / 2; WK.checks = r.checks || []; WK.works = r.works || []; WK.ok = true; } catch (e) { WK.ok = false; }   // SQL 022 없음 포함: 원래 글 그대로
  WK.busy = false;
  const live = WK.works.some(wkLive), ws = wkWaits(), near = ws.length && WK.checks.some(c => Math.abs(Date.parse(c.next_at) - wkNow()) < 20e3);
  WK.next = Date.now() + (!WK.ok ? 60e3 : live ? 2.5e3 : near ? 3e3 : ws.length ? 15e3 : 60e3);
  if (ok && WK.ok && key() !== was) await wkChanged();
  wkDraw();
}
async function wkChanged() {   // 작업이 시작되거나 끝났으면 건 상태도 새로. 창이 열려 있거나 입력 중이면 화면은 안 바꿈
  const was = JSON.stringify([D.puts, D.files, D.fix, D.auto]); await loadPuts(); await loadFixes(); await loadFiles(D.jobs.map(j => j.id));
  await Promise.all([loadDays(), loadJournals(true), loadFreights(), loadPlants(), loadMarks(), loadEdits(), loadCells(), loadProducts()]); if (TAB === 'book' && !sheetOpen()) { drawDays(); drawJournals(); drawFreights(); drawPlants(); npDraw(); }
  if (JSON.stringify([D.puts, D.files, D.fix, D.auto]) !== was && !sheetOpen() && !picking() && ['home', 'pending', 'history'].includes(TAB)) render();
}
if (!BOARD) setInterval(() => { if (document.visibilityState === 'hidden' || (!DEMO && !uid)) return; if (Date.now() >= WK.next) loadWorks(); else wkDraw(); }, 1000);
const putOf = j => D.puts.find(x => x.job_id === j.id);
const putCfg = () => Ship.CFG.LEDGER || {};
const book2 = () => putCfg().book2 || null, in2 = j => !!book2() && String(j.company || '').trim().startsWith(book2().name);   // 둘째 장부 묶음(설계 40): 이름·켜짐·제품은 서버 설정에만 있음
const putMode = j => in2(j) ? book2().mode : putCfg().mode, putModes = () => [putCfg().mode, (book2() || {}).mode].filter(m => ['시험', '실제'].includes(m));
const putOn = j => ['시험', '실제'].includes(putMode(j)) && (in2(j) || (putCfg().companies || []).includes(String(j.company || '').trim()));
const viewBtn = (j, x) => x.result && x.result.view ? putBtn(j, 'lview', '장부 미리보기 · 엑셀', 'sm') : '';   // 0.15.0 전에 넣은 건은 자료가 없어 안 보임
const putBtn = (j, a, t, c = '') => `<button class="bt ${c}" data-a="${a}" data-j="${esc(j.id)}">${t}</button>`;
// 고르기(설계 40): 노트북이 못 정한 것(result.ask = [{key, text, options, first}])을 보기로 보여 주고, 다 골라야 넣음. 물음이 바뀌면 고른 것도 버림
let PICK = {};
const picking = () => { const e = document.activeElement; return !!(e && e.dataset && e.dataset.pick); };   // 고르기 목록을 펼친 동안에는 다시 안 그림
const asks = x => { const r = (x && x.result) || {}; return Array.isArray(r.ask) && r.ask.length && r.ask_id ? r.ask : null; };
const pickOf = (id, r) => { const p = PICK[id]; return p && p.ask === r.ask_id ? p.v : {}; }, pickDone = (id, r) => r.ask.every(a => a.options.includes(pickOf(id, r)[a.key]));
function askHtml(id, r, at) {
  const v = pickOf(id, r);
  return `<div class="ask" data-ask="${esc(id)}">${r.ask.map((a, i) => {
    const n = a.first == null ? a.options.length : a.first, top = a.options.slice(0, n), rest = a.options.slice(n), got = v[a.key], k = `ak_${esc(id)}_${i}`;
    return `<div class="askq" role="group" aria-label="${esc(a.text)}"><b>${esc(a.text)}</b>${top.length ? `<div class="chips">${top.map(o => `<button class="fc ${got === o ? 'on' : ''}" data-a="pick" data-p="${esc(id)}" data-q="${i}" data-v="${esc(o)}" aria-pressed="${got === o}">${esc(o)}</button>`).join('')}</div>` : ''}
    ${rest.length ? `<label class="lb" for="${k}">${top.length ? '그 밖의 것' : '고르기'}</label><select id="${k}" data-pick="${esc(id)}" data-q="${i}"><option value="">고르세요</option>${rest.map(o => `<option value="${esc(o)}" ${got === o ? 'selected' : ''}>${esc(o)}</option>`).join('')}</select>` : ''}</div>`; }).join('')}
  <button class="bt bp" data-a="pickgo" ${at} data-p="${esc(id)}" ${pickDone(id, r) ? '' : 'disabled'}>이대로 넣기</button></div>`;
}
function setPick(id, i, val) {   // 고른 것만 바꿔 그림(스크롤·다른 칸은 그대로)
  const d = D.days.find(y => y.id === id), f = D.fix.rows.find(y => y.id === id), x = d || f || D.puts.find(y => y.job_id === id), q = asks(x) && x.result.ask[i]; if (!q) return;
  const v = { ...pickOf(id, x.result) }; if (val) v[q.key] = val; else delete v[q.key]; PICK[id] = { ask: x.result.ask_id, v };
  const at = () => [...document.querySelectorAll('[data-ask]')].find(y => y.dataset.ask === id), e = at(), was = document.activeElement, key = was && e && e.contains(was) ? [was.dataset.a, was.dataset.q, was.dataset.v, was.id] : null; if (!e) return;
  e.outerHTML = askHtml(id, x.result, d ? `data-d="${esc(id)}"` : f ? `data-f="${esc(id)}"` : `data-j="${esc(id)}"`);
  if (key) { const n = [...at().querySelectorAll('button, select')].find(y => key[3] ? y.id === key[3] : y.dataset.a === key[0] && y.dataset.q === key[1] && y.dataset.v === key[2]); if (n) n.focus(); }
}
async function goPick(b) {
  const id = b.dataset.p, d = D.days.find(y => y.id === id), f = D.fix.rows.find(y => y.id === id), x = d || f || D.puts.find(y => y.job_id === id); if (!asks(x) || !pickDone(id, x.result)) { await refresh(); toast('그 사이 물음이 바뀌었어요. 다시 골라 주세요.'); return; }
  b.disabled = true; const r = x.result, v = { ...pickOf(id, r) };
  await act(() => d ? API.dayPick(id, r.ask_id, v) : f ? API.fixPick(id, r.ask_id, v) : API.putPick(id, r.ask_id, v)); if (!msg) { delete PICK[id]; toast('고른 대로 다시 걸었어요.'); }
}
// ---- 출고증을 만들어 보낸 건만 장부에(설계 56). 서버 ledger_slip_state 와 같은 규칙 ----
const SENT = /^(카톡|그림 복사|팩스 넘김|팩스 들어감|밖에서 보냄)/, OUT_OFF = '밖에서 보냄';
// '폴더 못 찾음'으로 멈춘 요청인데 그 뒤 앱 밖에서 보냈으면 끝난 일: 목록·카드에서 뺌. 서버 기록은 그대로, 다시 요청하면 다시 보임(설계 61)
const slipDone = x => x.status === '준 결정 필요' && (x.reasons || []).some(r => String(r).startsWith('폴더 못 찾음')) && D.outs.some(o => o.job_id === x.job_id && o.how === OUT_OFF && Date.parse(o.created_at) > Date.parse(x.updated_at));
let OUT_ASK = '';
function slipSt(j) {   // 전부터 | 안 보냄 | 바뀜 | 받아 둠 | 보냄
  if (j.load_date && j.load_date < (putCfg().slip_since || '2026-12-28')) return '전부터';
  const xs = outsOf(j), its = j.items || [], ks = its.map(keyIn(j)), got = o => o.content.items || [];
  const L = its.map((x, i) => { const o = xs.filter(y => got(y).some(z => z.k === ks[i])).at(-1), c = o && got(o).find(z => z.k === ks[i]); return { o, same: !!o && Number(c.qty) === (Number(x.qty) || 0) && (c.unit || '') === (x.unit || '') && (o.content.date || '') === (j.arrive_date || '') && got(o).every(z => ks.includes(z.k)) }; });
  if (!L.length || L.some(x => !x.o)) return '안 보냄'; if (L.some(x => !x.same)) return '바뀜';
  return L.every(({ o }) => { const r = xs.filter(y => y.item_key === o.item_key && y.rev === o.rev), f = r.filter(y => /^팩스/.test(y.how)).at(-1); return r.some(y => !/^팩스/.test(y.how) && SENT.test(y.how)) || !!f && SENT.test(f.how); }) ? '보냄' : '받아 둠';
}
const slipGate = j => { const c = chgOf(j); if (c && c.hold && !(j.load_date && j.load_date < (putCfg().slip_since || '2026-12-28'))) return '업무 바뀜'; if (D.outsErr) return ''; const s = slipSt(j); return s === '전부터' ? '' : s === '보냄' ? !arrived(j) && outStates(j).some(x => x.diff.length) ? '바뀜' : '' : s; };   // 막는 까닭, 없으면 ''. 기록을 못 읽으면 서버가 판단
function gateBox(j, st, what = '장부에 넣을') {
  if (st === '업무 바뀜') return '<div class="gate"><div class="lb">업무비서에서 이 건이 바뀌었어요. 위에서 바뀐 내용을 정하면 다시 넣을 수 있어요.</div></div>';
  const t = { '안 보냄': `업무비서에서 출고증을 보내면 ${what} 수 있어요.`, '받아 둠': `출고증을 보낸 기록이 없어요. 업무비서에서 보내면 ${what} 수 있어요.`, 바뀜: `보낸 출고증과 지금 내용이 달라요. 업무비서에서 고친 출고증을 다시 보내면 ${what} 수 있어요.` }[st];
  return `<div class="gate"><div class="lb">${t}</div>${OUT_ASK === String(j.id) ? `<div class="warn">지금 내용(${esc(fixItems(j))} · 도착 ${j.arrive_date ? Ship.md(j.arrive_date) : '미정'})으로 출고증을 보내셨나요?</div><div class="btns">${putBtn(j, 'outoff', '발송 완료', 'bp')}${putBtn(j, 'outno', '취소')}</div>` : putBtn(j, 'outask', '출고증 발송 완료 처리', 'sm')}</div>`;
}
/** 출고증 창의 [발송 완료 처리](설계 106): 이미 다른 방법으로 보낸 건을 기록만 남김. 출고일이 지난 건은 맨 위, 아니면 맨 아래. 장부에 이미 넣은 건도 됨 */
const offKeys = j => mixed(j) ? tonsOf(j).map(keyIn(j)) : paperKeys(j);   // 말통이 톤 제품과 한 장에 적히면 그 장만
const offPast = j => !!j.load_date && j.load_date < kstToday();
function offBox(j, ask) {
  const st = D.outsErr || !(j.items || []).length || needHard(j).length ? '' : slipGate(j); if (!st || st === '업무 바뀜') return '';
  const n = offKeys(j).length, all = n > 1 ? ` 출고증 ${n}장을 모두` : '', past = offPast(j), at = `data-j="${esc(j.id)}"`;
  if (ask) return `<div class="warn" id="svoff"><b>지금 내용으로 발송 완료 처리할까요?</b><div>${esc(fixItems(j))} · 도착 ${j.arrive_date ? Ship.md(j.arrive_date) : '미정'}</div><div>${all ? `이 건의${all} 보낸 것으로 기록해요. ` : ''}기록만 남기고 카톡·팩스는 보내지 않아요.</div><div class="btns"><button class="bt bp" data-a="svoffok" ${at}>발송 완료</button><button class="bt" data-a="svoffno" ${at}>취소</button></div></div>`;
  return `<div class="${past ? 'warn' : 'cd'}" id="svoff" style="display:flex;flex-direction:column;gap:8px"><div>${past ? `<b>출고일(${Ship.md(j.load_date)})이 지난 건이에요.</b> ` : ''}${st === '바뀜' ? '고친 내용으로 이미 보냈으면' : '출고증을 다른 방법으로 이미 보냈으면'} 기록만 남길 수 있어요.</div><button class="bt ${past ? 'bp' : ''}" data-a="svoffask" ${at}>발송 완료 처리</button></div>`;
}
const paperSent = (j, key, rev) => { const r = outsOf(j).filter(y => y.item_key === key && y.rev === rev), f = r.filter(y => /^팩스/.test(y.how)).at(-1); return r.some(y => !/^팩스/.test(y.how) && SENT.test(y.how)) || !!f && SENT.test(f.how); };
async function outOff(j) {   // 앱 밖에서 보낸 것도 종이마다 한 줄. 그 뒤 내용이 바뀌면 전처럼 알려 줌
  if (FM.st !== 'ok') { toast('출고증 양식 목록을 아직 못 읽었어요. 잠시 뒤 다시 눌러 주세요.'); return; }
  await loadOuts([j.id]); if (D.outsErr) { toast('보낸 기록을 못 읽었어요. 다시 눌러 주세요.'); return; }
  const its = j.items || [];
  await act(async () => { for (const key of offKeys(j)) { const r = outRev(j, key, paperNow(j, key, its.map(keyIn(j)))); if (paperSent(j, key, r.rev)) continue; await API.outAdd({ job_id: j.id, item_key: key, rev: r.rev, how: OUT_OFF, file_name: '앱 밖에서 보냄', content: r.con }); } });
  OUT_ASK = ''; await loadOuts([j.id]); render(); if (!msg) toast('출고증을 발송 완료로 기록했어요.');
}
// 다 넣은 건은 [장부에 넣기] 단추 자리에 완료 표시(준 1/2 12:56). 누르는 것이 아니라서 두 번 안 들어감. 넣은 뒤 바뀐 건은 완료가 아님
const putDone = (t, c = '') => `<div class="bt putdn ${c}" role="status">${t}</div>`;
function putBox(j) {
  const x = putOf(j), s = x && x.status; if (!(j.items || []).length || (!putOn(j) && !['들어감', '이미 있음'].includes(s) && !fixBox(j.id))) return '';
  const test = putMode(j) === '시험', on = putOn(j), wrap = h => `<div class="fmv putb">${h}</div>`, why = ((x && x.reasons) || []).map(t => `<div class="warn">${esc(t)}</div>`).join('');
  const join = !D.fixBad && dyMode({ book: in2(j) ? book2().name : '' }) === putMode(j), books = `${join ? '생산일보와 ' : ''}월별·${in2(j) ? '업체별' : '총'} 출고내역`, hint = test ? '시험 모드: 사본에만 넣고 원본 장부는 그대로 둬요' : `${books}에 넣어요`;
  const gate = !['처리중', '교체중', '들어감', '이미 있음'].includes(s) && slipGate(j);
  if (gate) return wrap((fixRow(j.id) ? fixBox(j.id) : '') + gateBox(j, gate) + (['대기', '생산 대기'].includes(s) ? putBtn(j, 'lputx', '넣기 취소', 'sm br') : ''));
  if (!x || s === '취소') return wrap((fixRow(j.id) ? fixBox(j.id) : '') + autoLine(j) + ((autoRow(j) || {}).st === '넣기' ? '' : putBtn(j, 'lput', '장부에 넣기')) + `<div class="bs">${hint}</div>`);
  if (s === '대기') return wrap(`<div class="lb">장부에 넣기 기다리는 중</div><div class="wk" data-wk="${esc(j.id)}">${wkCard(j.id) || `<div class="lb">${laptop() === 'off' ? '노트북이 켜지면 넣어요' : '노트북이 5분마다 확인해서 넣어요'}</div>`}</div>${(x.reasons || []).map(t => `<div class="lb">${esc(t)}</div>`).join('')}` + putBtn(j, 'lputx', '넣기 취소', 'sm br'));
  if (s === '처리중' || s === '교체중') return wrap(`<div class="lb">${x.cancel_requested ? '취소하는 중' : '노트북이 장부에 넣는 중'}</div><div class="wk" data-wk="${esc(j.id)}">${wkCard(j.id)}</div>` + (s === '처리중' && !x.cancel_requested ? putBtn(j, 'lputx', '넣기 취소', 'sm br') : ''));
  if (s === '들어감') { const r = x.result || {}, w = Object.values(r.rows || {}).map(v => `${v[0]} ${v[1]}행`).join(', ');
    return wrap(`${x.changed || (fixOn() && fixNeed(j.id)) ? '' : putDone('✓ 장부 넣기 완료')}<div class="lb putok">장부에 넣음${r.no ? ` · ${esc(r.no)}` : ''} · ${tm(x.updated_at)}${wkTook(WK_PUT, j.id) ? ` · ${wkTook(WK_PUT, j.id)}` : ''}</div>${w ? `<div class="lb">${esc(w)}</div>` : ''}${fixOn() ? '' : x.changed ? '<div class="warn putch">장부에 넣은 뒤 이 건의 내용이 바뀌었어요. 장부는 저절로 안 바뀌니 직접 고쳐 주세요.</div>' : ''}${dayOfJob(j)}` + viewBtn(j, x) + fixBox(j.id)); }
  if (s === '생산 대기') return wrap(`<div class="warn putwait">생산이 안 적혀서 기다려요. 장부에는 아직 안 넣었어요.${(x.reasons || []).map(t => `<div>${esc(t)}</div>`).join('')}<div>생산을 적으면 저절로 이어서 넣어요.</div></div><div class="btns"><button class="bt" data-a="ingo" data-v="make">오늘 생산 적기</button>${putBtn(j, 'lputa', '출고내역 먼저 넣기')}</div>` + putBtn(j, 'lputx', '넣기 취소', 'sm br'));
  if (s === '이미 있음') return wrap(putDone('✓ 장부 넣기 완료') + '<div class="lb putok">장부에 이미 적혀 있음(준 확인)</div>' + (on ? putBtn(j, 'lput', '그래도 넣기', 'sm') : ''));
  if (s === '사본만') return wrap(`${putDone('사본에만 넣음 · 원본은 아직', 'cp')}<div class="lb putok">시험: 사본에만 넣었어요(원본 장부는 그대로)${x.result && x.result.no ? ` · ${esc(x.result.no)}` : ''}</div>` + viewBtn(j, x) + putBtn(j, 'lput', test ? '다시 시험' : '장부에 넣기', test ? 'sm' : ''));
  if (s === '확인 필요' && asks(x)) return wrap(`<div class="lb">골라 주면 이어서 넣어요 · 장부는 그대로예요</div>${why}${askHtml(j.id, x.result, `data-j="${esc(j.id)}"`)}` + putBtn(j, 'lputx', '넣기 취소', 'sm br'));
  if (s === '확인 필요' && (x.look || []).length && (x.result || {}).in === '생산일보') return wrap(`<div class="warn putlook">생산일보에 비슷한 줄이 이미 있어서 멈췄어요. 장부는 그대로예요.${x.look.map(t => `<div>· ${esc(t)}</div>`).join('')}</div><div class="btns">${putBtn(j, 'lputy', '그 줄이 맞아요, 출고내역만 넣기')}${putBtn(j, 'lputo', '다른 건이에요, 모두 넣기')}</div>` + putBtn(j, 'lputx', '넣기 취소', 'sm br'));
  if (s === '확인 필요' && (x.look || []).length) return wrap(`<div class="warn putlook">장부에 비슷한 줄이 이미 있어서 멈췄어요.${x.look.map(t => `<div>· ${esc(t)}</div>`).join('')}</div>` + `<div class="btns">${putBtn(j, 'lputm', '이미 적은 줄이에요')}${putBtn(j, 'lputo', '다른 건이에요, 넣기')}</div>`);
  return wrap(`<div class="lb">${s === '실패' ? '장부에 못 넣었어요' : '넣기 전에 확인이 필요해요'} · 장부는 그대로예요</div>${why}` + putBtn(j, 'lput', '다시 넣기'));
}
// ---- 장부에 넣은 건 고치기·빼기(설계 42): 앱에서 고치거나 취소한 건을, 준이 누를 때만 장부에도 반영 ----
const FX0 = () => ({ mode: '끔', need: [], rows: [] }), FX_WAIT = ['대기', '처리중', '교체중'], FX_ASK = ['확인 필요', '실패', '생산 대기', '사본만'];
async function loadFixes() { try { const r = await API.fixes(); D.fix = { mode: r.mode, need: r.need || [], rows: r.rows || [] }; D.fixBad = false; } catch (e) { D.fix = FX0(); D.fixBad = true; } }   // SQL 027 없음 포함: 전처럼 '직접 고쳐 주세요'
const fixOn = () => !D.fixBad && D.fix.mode !== '끔', fixNeed = id => D.fix.need.find(x => x.job_id === id), fixRow = id => D.fix.rows.find(x => x.job_id === id || x.day_id === id);
const fixBusy = () => D.fix.rows.some(x => FX_WAIT.includes(x.status) || x.status === '생산 대기');
const fixItems = s => ((s && s.items) || []).map(i => `${i.product} ${Number(i.qty).toLocaleString('ko-KR')}${i.unit}`).join(', ') || '품목 없음';
const FX_F = [['company', '회사'], ['site_name', '현장'], ['factory', '공장'], ['ship_type', '구분'], ['load_date', '상차일'], ['arrive_date', '도착일'], ['dest_addr', '하차지'], ['receiver', '받는 사람'], ['phone', '전화'], ['invoice_note', '송장 표기']];
function fixDiff(a, b) {   // 바뀐 것만 [[이름, 전, 뒤]]
  const v = (s, k) => { const t = s && s[k]; return t == null || t === '' ? '(빈칸)' : /_date$/.test(k) ? Ship.md(t) : k === 'factory' ? facName(t) : String(t); };
  const out = FX_F.map(([k, n]) => [n, v(a, k), v(b, k)]).filter(x => x[1] !== x[2]), i = [fixItems(a), fixItems(b)]; if (i[0] !== i[1]) out.unshift(['품목', ...i]); return out;
}
const fixDiffHtml = n => { const xs = fixDiff(n.old, n.new); return xs.length ? `<div class="fxd">${xs.map(([k, a, b]) => `<div><span class="lb">${esc(k)}</span> <s>${esc(a)}</s> → <b>${esc(b)}</b></div>`).join('')}</div>` : '<div class="lb">품목 줄 차례나 띄어쓰기만 달라졌어요.</div>'; };
const fxBtn = (at, a, t, c = '') => `<button class="bt ${c}" data-a="${a}" ${at}>${t}</button>`;
function fixState(x, at) {   // 요청한 뒤의 모습. 새 요청 단추는 부르는 쪽이 붙임
  const s = x.status, r = x.result || {}, cut = x.act === '빼기', why = (x.reasons || []).map(t => `<div>${esc(t)}</div>`).join(''), id = esc(x.job_id || x.day_id), drop = fxBtn(at, 'fxx', '요청 취소', 'sm br'), view = r.view ? fxBtn(at, 'fxview', '장부 미리보기 · 엑셀', 'sm') : '';
  const said = (r.did || []).map(t => `<div>· ${esc(t)}</div>`).join(''), kept = (r.kept || []).map(t => `<div>· ${esc(t)}</div>`).join(''), note = (said ? `<div class="lb">${said}</div>` : '') + (kept ? `<div class="warn fxkept">${kept}</div>` : '');
  if (s === '대기') return `<div class="lb">장부${cut ? '에서 빼기' : ' 고치기'} 기다리는 중</div><div class="wk" data-wkf="${id}">${wkFix(id) || `<div class="lb">${laptop() === 'off' ? '노트북이 켜지면 해요' : '노트북이 5분마다 확인해서 해요'}</div>`}</div>${why ? `<div class="lb">${why}</div>` : ''}${drop}`;
  if (s === '처리중' || s === '교체중') return `<div class="lb">${x.cancel_requested ? '취소하는 중' : `노트북이 장부${cut ? '에서 빼는' : '를 고치는'} 중`}</div><div class="wk" data-wkf="${id}">${wkFix(id)}</div>${s === '처리중' && !x.cancel_requested ? drop : ''}`;
  if (s === '들어감') return `<div class="lb putok">${cut ? '장부에서 뺐어요' : '장부도 고쳤어요'}${r.no ? ` · ${esc(r.no)}` : ''} · ${tm(x.updated_at)}</div>${note}${view}`;
  if (s === '사본만') return `<div class="lb putok">시험: 사본에서만 ${cut ? '빼' : '고쳐'} 봤어요(원본 장부는 그대로)</div>${note}${view}${fxBtn(at, 'fxr', '다시 시험', 'sm')}`;
  if (s === '생산 대기') return `<div class="warn">${why}<div>생산을 적으면 저절로 이어서 고쳐요. 장부는 아직 그대로예요.</div></div>${drop}`;
  if (s === '확인 필요' && asks(x)) return `<div class="lb">골라 주면 이어서 고쳐요 · 장부는 그대로예요</div>${askHtml(x.id, r, `data-f="${esc(x.id)}"`)}${drop}`;
  if (s === '확인 필요' && (x.look || []).length) return `<div class="warn putlook">${why || '<div>확인할 칸이 있어요</div>'}${x.look.map(t => `<div>· ${esc(t)}</div>`).join('')}<div>장부는 그대로예요.</div></div><div class="btns">${fxBtn(at, 'fxo', cut ? '그래도 빼기' : '그래도 고치기')}${drop}</div>`;
  return `<div class="warn">${why || '<div>못 했어요</div>'}<div>장부는 그대로예요.</div></div><div class="btns">${fxBtn(at, 'fxr', '다시 해 보기')}${drop}</div>`;
}
function fixBox(id) {   // 장부에 넣은 건이 바뀌었거나 취소됐을 때. 할 것이 없으면 ''
  if (!fixOn()) return '';
  const n = fixNeed(id), x = fixRow(id), at = `data-j="${esc(id)}"`; if (x && FX_WAIT.includes(x.status)) return fixState(x, at);
  if (x && n && FX_ASK.includes(x.status)) return (n.need === '빼기' ? '' : fixDiffHtml(n)) + fixState(x, at) + (x.status === '생산 대기' ? '' : fxBtn(at, 'fxkeep', '장부 그대로 두기', 'sm'));
  if (!n) return x && x.status === '들어감' ? fixState(x, at) : '';
  const cut = n.need === '빼기', j = !cut && D.jobs.find(y => y.id === id), gate = j ? slipGate(j) : '', gone = cut && !D.jobs.some(j => j.id === id), test = D.fix.mode === '시험' ? '<div class="bs">시험 모드: 사본에서만 해 보고 원본 장부는 그대로 둬요</div>' : '';
  return `<div class="warn putch">${gone ? `${n.why === '준 삭제' ? '앱에서 삭제한' : '취소된'} 건인데 장부에는 남아 있어요.` : cut ? '회사가 바뀌었어요. 새 회사는 장부에 넣는 회사가 아니라서 지금 장부에서 빼기만 해요.' : n.need === '옮기기' ? '회사가 바뀌었어요. 지금 장부에서 빼고 새 회사 장부에 이어서 넣어요.' : '장부에 넣은 뒤 이 건의 내용이 바뀌었어요.'}</div>${gone ? '' : fixDiffHtml(n)}
  ${gate ? gateBox(j, gate, '장부도 고칠') : ''}<div class="btns">${gate ? '' : fxBtn(at, 'fxgo', cut ? '장부에서 빼기' : n.need === '옮기기' ? '새 회사 장부로 옮기기' : '장부에도 고치기', 'bp')}${fxBtn(at, 'fxkeep', '장부 그대로 두기')}</div>${test}`;
}
function fixHome() {   // 목록에서 빠져 카드가 없는 건은 홈에서만 볼 수 있음
  if (!fixOn()) return ''; const live = new Set(D.jobs.map(j => j.id)), gone = [...new Set(D.fix.need.map(x => x.job_id).concat(D.fix.rows.filter(x => x.job_id && x.status !== '들어감').map(x => x.job_id)))].filter(id => !live.has(id) && fixBox(id));
  const more = D.fix.need.filter(x => live.has(x.job_id)).length, days = fixDays().length;
  const name = id => { const n = fixNeed(id), j = D.removed.find(y => y.id === id), s = n && n.old; return s ? `<b>${esc(n.no || s.site_name || s.company || '')}</b> <span class="lb">도착 ${s.arrive_date ? Ship.md(s.arrive_date) : '미정'} · ${esc(fixItems(s))}</span>` : `<b>${esc(j ? jobName(j) : '목록에서 빠진 건')}</b>`; };
  return !gone.length && !more && !days ? '' : `<div id="homefix">${gone.length ? `<b>장부에서 뺄 건 ${gone.length}건</b>${gone.map(id => `<div class="dyi" data-fx="${esc(id)}"><div>${name(id)}</div>${fixBox(id)}</div>`).join('')}` : ''}
  ${more ? `${tdl(`data-a="gojob" data-j="${esc(D.fix.need.find(x => live.has(x.job_id)).job_id)}"`, `장부에 넣은 뒤 바뀐 건 ${more}건`)}` : ''}${days ? `${tdl('data-a="ingo" data-v="make"', `생산 줄을 고치다 멈춘 것 ${days}개`)}` : ''}</div>`;
}
const fixDays = () => fixOn() ? D.fix.rows.filter(x => x.day_id && ['확인 필요', '실패'].includes(x.status)) : [];   // 생산 줄을 고치다 멈춘 것
const wkFixWait = () => D.fix.rows.filter(x => x.status === '대기').length;
function wkFix(id) {
  const x = fixRow(id), w = wkOf(WK_FIX, id); if (!x) return ''; if (x.status === '대기') return wkWaitHtml(WK_FIX, wkBatch(WK_FIX, wkFixWait()));
  return w && ['처리중', '교체중'].includes(x.status) && (wkLive(w) || wkLost(w)) ? wkRunHtml(w) : '';
}
async function fixClick(a, b) {
  const d = b.dataset.d, id = b.dataset.j || d, x = fixRow(id), n = fixNeed(id); if (a === 'fxview') { if (x) await openPutView(null, { ...x, fx: true }); return; }
  if (!x && ['fxx', 'fxr', 'fxo'].includes(a)) { await refresh(); return; }
  b.disabled = true;
  await act(() => a === 'fxgo' ? API.fixAsk(id) : a === 'fxkeep' ? API.fixKeep(id) : a === 'fxx' ? API.fixCancel(x.id) : API.fixRetry(x.id, a === 'fxo' ? x.look : []));
  if (!msg) toast(a === 'fxx' ? '요청을 취소했어요. 장부는 그대로예요.' : a === 'fxkeep' ? '장부는 그대로 뒀어요. 이 내용으로는 다시 안 물어요.' : a === 'fxgo' ? (n && n.need === '빼기' ? '장부에서 빼기로 걸었어요.' : '장부도 고치기로 걸었어요.') : '다시 걸었어요.');
}
const fixTitle = x => { const d = x.day_id && D.days.find(y => y.id === x.day_id), n = x.job_id && fixNeed(x.job_id), j = x.job_id && (D.jobs.find(y => y.id === x.job_id) || D.removed.find(y => y.id === x.job_id)); return d ? dayTitle(d) : j ? jobName(j) : n ? fixItems(n.old) : '생산 줄'; };
// 오늘 생산 줄 고치기: 줄 자리에서 바로 적음. 이미 장부에 들어간 줄이면 노트북이 장부를 고침
let DE = null;
const deItems = x => Object.keys(Ship.CFG.FACTORY || {}).flatMap(f => dayItems(f, dyIn2(x) ? book2().name : '').map(([p, u]) => ({ f, p, u })));
function deCheck() {
  const it = DE && DE.items[DE.at], q = qtyOf(String(DE.qty).trim()); if (!it) return { why: '제품을 골라 주세요.' };
  if (!DE.day || DE.day > kstToday() || DE.day < DAY_MIN) return { why: '생산한 날은 오늘까지로 골라 주세요.' }; if (q == null || q * DAY_KG[it.u] > 500000) return { why: '수량은 0보다 큰 숫자로 적어 주세요.' };
  const x = DE.x, row = { day: DE.day, factory: it.f, product: it.p, qty: q, unit: it.u, memo: DE.memo.trim() };
  return row.day === x.day && row.factory === x.factory && row.product === x.product && row.qty === Number(x.qty) && row.unit === x.unit && row.memo === (x.memo || '') ? { why: '바꾼 것이 없어요.', same: true } : { row };
}
const deWhy = r => r.same ? '' : r.why || '';   // 아직 안 바꿨으면 단추만 꺼 둠
function openDayFix(x) { const items = deItems(x); let at = items.findIndex(i => i.f === x.factory && i.p === x.product && i.u === x.unit); if (at < 0) { items.unshift({ f: x.factory, p: x.product, u: x.unit }); at = 0; } DE = { id: x.id, x, items, at, day: x.day, qty: String(Number(x.qty)), memo: x.memo || '', full: false }; }
function dayFixForm(row) {   // row = 적은 것에서 펼친 줄: 지우기까지 함께. 날짜·제품은 누를 때만
  const r = deCheck(), id = esc(DE.id), full = DE.full;
  return `<div id="deform">${full ? `<label for="de_day">생산한 날</label><input id="de_day" type="date" max="${kstToday()}" value="${esc(DE.day)}"><label for="de_item">제품</label><select id="de_item">${DE.items.map((i, k) => `<option value="${k}" ${k === DE.at ? 'selected' : ''}>${esc(facName(i.f))} · ${esc(i.p)}</option>`).join('')}</select>` : ''}
  <div class="des"><label for="de_qty">수량(<span id="de_unit">${esc(DE.items[DE.at].u)}</span>)</label><input id="de_qty" inputmode="decimal" autocomplete="off" class="mono" value="${esc(DE.qty)}"></div><div class="dem"><label for="de_memo">비고</label><input id="de_memo" maxlength="100" autocomplete="off"${hotI(DE.memo)} value="${esc(DE.memo)}"></div></div>
  <div class="lb" id="de_msg" role="status">${deWhy(r)}</div><div class="btns"><button class="bt bp" id="de_ok" data-a="dyfok" data-d="${id}" ${r.row ? '' : 'disabled'}>${DE.x.status === '들어감' ? '장부에도 고치기' : '고치기'}</button>${row ? DY.off === DE.id ? dayBtn(DE.x, 'dyx', '정말 지우기', 'br') : dayBtn(DE.x, 'dyask', '지우기', '') : `<button class="bt" data-a="dyfoff" data-d="${id}">그만두기</button>`}${full ? '' : `<button class="bt frq" data-a="dyfull" data-d="${id}">날짜·제품 바꾸기</button>`}</div>`;
}
function setDayFix(t) {
  if (!DE || !/^de_/.test(t.id || '')) return false;
  if (t.id === 'de_day') DE.day = t.value; else if (t.id === 'de_qty') DE.qty = t.value; else if (t.id === 'de_memo') DE.memo = t.value; else DE.at = +t.value;
  const r = deCheck(); $('de_unit').textContent = DE.items[DE.at].u; $('de_msg').textContent = deWhy(r); $('de_ok').disabled = !r.row; return true;
}
// ---- 생산일보(설계 38): 오늘 생산 적기 + 노트북이 적는 출고·생산 줄의 상태 ----
const DY0 = () => ({ date: '', oth: false, book: '', fac: '', text: '', pick: '', qty: '', open: false, hi: -1, ids: {}, more: false, ship: false, row: null, off: null, said: null, from: null, busy: false, day: null });   // day: 왼쪽 달력으로 거른 날(컴퓨터용)
let DAY_WAIT = 20e3, DY = DY0();   // 생산 입력 한 줄(설계 54): text = 제품 칸 글자, pick = 고른 제품, row = 펼친 줄, said = 방금 적은 줄
const dyIn2 = x => !!x.book && !!book2() && x.book === book2().name, dyMode = x => (dyIn2(x) ? D.dayMode2 : D.dayMode) || '끔';
const dayMode = () => [D.dayMode, D.dayMode2].find(m => m && m !== '끔') || '끔', dayItems = (f, b = DY.book) => npMix(((b ? (book2() || {}).items : putCfg().day_items) || {})[f] || [], f, b);   // day_items: {공장: [[제품, 단위, '더'?], …]} 생산일보에 시트가 있는 것만(서버 설정). '더' = 글자로 찾을 때 뒤로
const newId = () => window.crypto && crypto.randomUUID ? crypto.randomUUID() : 'xxxxxxxx-xxxx-4xxx-8xxx-xxxxxxxxxxxx'.replace(/x/g, () => (Math.random() * 16 | 0).toString(16));
const DAY_KG = { 톤: 1000, 말: 20, 세트: 20, 포: 20 }, DAY_ST = ['확인 필요', '실패', '생산 대기', '교체중', '처리중', '대기'];
const kgText = kg => kg >= 1000 ? `${kg / 1000}톤` : `${kg}kg`;
async function loadDays() { try { const r = await API.days(); D.days = r.rows || []; D.daysAt = Date.now(); D.dayMode = r.mode; D.dayMode2 = book2() ? r.mode2 : null; D.daysBad = false; } catch (e) { D.daysBad = true; } }   // SQL 023 없음 포함: 나머지 화면은 그대로
const dayStuck = () => D.daysBad ? [] : D.days.filter(x => ['확인 필요', '실패'].includes(x.status)), dayShort = () => D.daysBad ? [] : D.days.filter(x => x.status === '생산 대기');
const dayLate = x => x.wait_since && Date.now() - Date.parse(x.wait_since) > 2 * 864e5;
const dayBusy = () => !D.daysBad && D.days.some(x => dyMode(x) !== '끔' && (['처리중', '교체중'].includes(x.status) || (x.status === '대기' && dayReady(x))));
const dayReady = x => x.kind === '생산' || !x.ready_at || Date.parse(x.ready_at) <= wkNow();
// 제품 찾기: 앞글자, 첫소리(ㄹㅇ), 조합 중인 글자(렝), 한/영을 안 바꾼 것(fp = 레). 한글을 두벌식 글쇠로 바꿔 견줌
const K_CHO = 'r R s e E f a q Q t T d w W c z x v g'.split(' '), K_JUNG = 'k o i O j p u P h hk ho hl y n nj np nl b m ml l'.split(' '), K_JONG = ' r R rt s sw sg e f fr fa fq ft fx fv fg a q qt t T d w c z x v g'.split(' ');
const K_JA = Object.fromEntries([...'ㄱㄲㄳㄴㄵㄶㄷㄸㄹㄺㄻㄼㄽㄾㄿㅀㅁㅂㅃㅄㅅㅆㅇㅈㅉㅊㅋㅌㅍㅎ'].map((c, i) => [c, 'r R rt s sw sg e E f fr fa fq ft fx fv fg a q Q qt t T d w W c z x v g'.split(' ')[i]]).concat(K_JUNG.map((k, i) => [String.fromCharCode(0x314F + i), k])));
const hanAt = c => { const n = c.charCodeAt(0) - 0xAC00; return n >= 0 && n < 11172 ? n : -1; };
const hanKeys = (t, cho) => [...t].map(c => { const n = hanAt(c); return n < 0 ? K_JA[c] || c : K_CHO[n / 588 | 0] + (cho ? '' : K_JUNG[(n % 588) / 28 | 0] + K_JONG[n % 28]); }).join('').toLowerCase();
function nameRank(p, text) {   // 0 이름 첫머리, 1 낱말 첫머리, 2·3 글쇠로 견준 것, 4 가운데 글자, 9 아님
  const q = text.replace(/\s/g, '').toLowerCase(), k = hanKeys(q), cho = /^[ㄱ-ㅎ]+$/.test(q), at = [0]; let best = 9; if (!q) return 0;
  [...p].forEach((c, i) => { if (' (#-'.includes(c)) at.push(i + 1); });
  at.forEach((i, n) => { const t = p.slice(i).replace(/\s/g, ''); best = Math.min(best, (t.toLowerCase().startsWith(q) ? 0 : hanKeys(t).startsWith(k) || (cho && hanKeys(t, true).startsWith(k)) ? 2 : 9) + (n ? 1 : 0)); });
  return best > 3 ? ((q.length > 1 || hanAt(q) >= 0) && p.replace(/\s/g, '').toLowerCase().includes(q) ? 4 : 9) : best;
}
function dyAll() {   // 켜진 장부·공장의 제품 모두. 차례 = 서버 설정의 차례 = 재고 총괄표의 차례(설계 72)
  return dayBooks().flatMap(([b]) => dayFacs(b).flatMap(f => dayItems(f, b).map(([p, u, more], i) => ({ b, f, p, u, i, more: more ? 1 : 0 }))));
}
function dyFind(text = DY.text) {   // 고른 곳 것만. 거기 없으면 다른 곳 것(away)
  let l = dyAll().map(x => ({ ...x, r: nameRank(x.p, text) })).filter(x => x.r < 9); if (text.trim()) l.sort((x, y) => x.r - y.r || x.more - y.more);   // 같은 등급은 총괄표 차례 그대로
  if (/[a-z0-9]/i.test(text) && l.some(x => x.r < 2)) l = l.filter(x => x.r < 2 || x.r === 4);   // 영문이 그대로 맞으면 한/영 안 바꾼 것으로는 안 봄
  const here = l.filter(x => x.b === DY.book && x.f === DY.fac); return here.length || !text.trim() ? { l: here } : { l, away: l.length > 0 };
}
function dayRow1() {   // 적은 칸 → 넣을 줄. 같은 내용을 다시 보내면 같은 번호(두 번 안 들어감)
  const day = DY.date || kstToday(), t = DY.qty.trim(), n = t ? qtyOf(t) : null, it = DY.pick && dayItems(DY.fac).find(x => x[0] === DY.pick);
  if (day > kstToday() || day < DAY_MIN) return { why: '생산한 날은 오늘까지에서 골라 주세요.' };
  if (t && n == null) return { why: '수량은 0보다 큰 숫자로 적어 주세요.', bad: true };
  if (!it) return { why: t ? '제품을 목록에서 골라 주세요.' : '' }; if (!t) return { why: '' };
  if (n * DAY_KG[it[1]] > 500000) return { why: '수량이 너무 커요. 다시 봐 주세요.', bad: true };
  const row = { day, factory: DY.fac, product: it[0], qty: n, unit: it[1], memo: '', ...(DY.book ? { book: DY.book } : {}) }, k = JSON.stringify(row);
  return { row: { id: DY.ids[k] = DY.ids[k] || newId(), ...row }, k };
}
function dayLineHtml() {   // 한 줄 아래의 안내. 없으면 ''
  const { row: x, why } = dayRow1(); if (!x) return why ? `<div class="warn">${why}</div>` : '';
  const same = D.days.filter(y => y.kind === '생산' && y.status !== '취소' && y.day === x.day && dyIn2(y) === !!DY.book && y.factory === x.factory && y.product === x.product);
  return `${farDay(x.day)}${x.qty * DAY_KG[x.unit] > 100000 ? '<div class="warn">100톤이 넘어요. 수량이 맞는지 봐 주세요.</div>' : ''}${same.length ? `<div class="warn">이날 ${esc(x.product)} ${same.map(y => Number(y.qty).toLocaleString('ko-KR') + esc(y.unit)).join(', ')}을 이미 적었어요. 더 만든 것이면 그대로 적으세요.</div>` : ''}`;
}
const dayBooks = () => [['', (putCfg().companies || [])[0] || '기본', D.dayMode], [book2() ? book2().name : '', book2() ? book2().name : '', D.dayMode2]].filter(([b, n, m], i) => m && m !== '끔' && (!i || b) && dayFacs(b).length);
const dayFacs = b => Object.keys(Ship.CFG.FACTORY || {}).filter(f => dayItems(f, b).length);
const bookShort = n => n.replace(/(이앤씨|건설|건업)$/, '') || n;
const dyPlace = (b, f) => { const x = dayBooks(), n = (x.find(y => y[0] === b) || [])[1]; return x.length > 1 && n ? `${bookShort(n)} · ${facName(f)}` : facName(f); };
const dyDay = () => DY.oth ? 'other' : !DY.date || DY.date === kstToday() ? 'today' : DY.date === addDay(kstToday(), -1) ? 'yest' : 'other';   // 오늘 = 빈 값(자정이 지나면 새 오늘)
function dySane() {   // 고른 장부·공장이 설정에 없으면 첫째로
  const books = dayBooks(); if (books.length && !books.some(x => x[0] === DY.book)) DY.book = books[0][0];
  const facs = dayFacs(DY.book); if (facs.length && !facs.includes(DY.fac)) DY.fac = facs[0]; if (DY.pick && !dayItems(DY.fac).some(x => x[0] === DY.pick)) { DY.pick = ''; DY.text = ''; } return books;
}
function dayForm() {
  if (dayMode() === '끔') return '<div class="lb" id="dyoff">생산일보 자동 입력이 아직 꺼져 있어요.</div>';
  const books = dySane(); if (!books.length) return '<div class="lb">설정에 생산 제품 목록이 아직 없어요.</div>';
  const facs = dayFacs(DY.book), r = dayRow1(), dn = dyDay(), today = kstToday(), yest = addDay(today, -1), calDay = LAY && dn === 'other' && !DY.oth;   // 달력에서 고른 날은 날짜 칸 없이 그날 이름만
  const seg = (a, id, name, l, cur) => l.length < 2 ? '' : `<div class="dys" id="${id}" role="group" aria-label="${name}">${l.map(([v, t]) => `<button data-a="${a}" data-v="${esc(v)}" class="${v === cur ? 'on' : ''}" aria-pressed="${v === cur}">${esc(t)}</button>`).join('')}</div>`;
  return `${twLink()}<div id="dyform" data-day="${today}" ${DY.busy ? 'inert' : ''}><div class="dyt">${seg('dybook', 'dybooks', '회사', books.map(x => [x[0], bookShort(x[1])]), DY.book)}${seg('dyfac', 'dyfacs', '공장', facs.map(f => [f, facName(f)]), DY.fac)}<select id="in_dday" aria-label="생산한 날" class="${dn === 'today' ? '' : 'am'}">${[['today', `오늘 ${Ship.md(today)}`], ['yest', `어제 ${Ship.md(yest)}`], ...(calDay ? [['cal', Ship.md(DY.date)]] : []), ['other', '다른 날']].map(([v, t]) => `<option value="${v}" ${v === (calDay ? 'cal' : dn) ? 'selected' : ''}>${t}</option>`).join('')}</select>${dn === 'other' && !calDay ? `<input id="in_ddate" type="date" aria-label="생산한 날 고르기" max="${today}" value="${esc(DY.date || today)}">` : ''}</div>
  <div class="dyl"><div class="dyp"><input id="in_dprod" class="${DY.pick ? 'on' : ''}" role="combobox" aria-label="제품" aria-autocomplete="list" aria-controls="dydrop" aria-expanded="false" autocomplete="off" autocapitalize="off" spellcheck="false" enterkeyhint="next" placeholder="제품 앞글자 (레, v)" value="${esc(DY.text)}"><span class="ar" aria-hidden="true">▾</span><div id="dydrop" role="listbox" aria-label="제품 고르기" hidden></div></div>
  <div class="dyq"><input id="in_dqty" aria-label="수량" inputmode="decimal" enterkeyhint="done" autocomplete="off" placeholder="수량" value="${esc(DY.qty)}"><span id="dyunit">${esc(dyUnit())}</span></div><button class="bt bp" id="dysave" data-a="dysave" ${dayCan() ? '' : 'disabled'}>${DY.busy ? '적는 중' : '적기'}</button></div>
  <div id="dyline" role="status">${dayLineHtml()}</div></div>${npForm()}`;
}
const dyUnit = () => ((DY.pick && dayItems(DY.fac).find(x => x[0] === DY.pick)) || [])[1] || '톤';
const dayCan = () => !!dayRow1().row && !twGone();
function dyPaint() {   // 적는 대로 아래 안내와 단추만 바꿈
  const r = dayRow1(); $('dyline').innerHTML = dayLineHtml(); $('dysave').disabled = !dayCan(); $('dyunit').textContent = dyUnit(); $('in_dqty').classList.toggle('bad', !!r.bad); $('in_dprod').classList.toggle('on', !!DY.pick); if (DY.pick) MX.on = 'draft'; else if (MX.on === 'draft') MX.on = 'auto'; mxDraw();
}
function dyDrop(open) {   // 제품 목록 펼치기·접기
  const e = $('dydrop'), box = $('in_dprod'); if (!e || !box) return; DY.open = open; const f = open ? dyFind() : { l: [] };
  e.hidden = !open; box.setAttribute('aria-expanded', String(!!open)); box.removeAttribute('aria-activedescendant'); if (!open) { e.innerHTML = ''; return; }
  const nw = open ? npOffer() : ''; DY.hi = Math.min(DY.hi, f.l.length - (nw ? 0 : 1)); if (DY.hi >= 0) box.setAttribute('aria-activedescendant', 'dyo' + DY.hi);
  e.innerHTML = (!f.l.length ? '<div class="dyn0" role="presentation">맞는 제품이 없어요</div>' : f.away ? '<div class="dyn0" role="presentation">고른 공장에는 없어요. 다른 곳에 있는 제품이에요.</div>' : '') + f.l.map((x, i) => `<div class="dyo ${i === DY.hi ? 'on' : ''}" id="dyo${i}" role="option" aria-selected="${i === DY.hi}" data-a="dypick" data-b="${esc(x.b)}" data-f="${esc(x.f)}" data-v="${esc(x.p)}"><b>${esc(x.p)}</b>${f.away ? `<span>${esc(dyPlace(x.b, x.f))}</span>` : ''}</div>`).join('') + (nw ? `<div class="dyo npn ${DY.hi === f.l.length ? 'on' : ''}" id="dyo${f.l.length}" role="option" aria-selected="${DY.hi === f.l.length}" data-a="npnew"><b>＋ '${esc(nw)}' 새 제품으로 넣기</b></div>` : '');
  const o = $('dyo' + DY.hi); if (o) { if (o.offsetTop < e.scrollTop) e.scrollTop = o.offsetTop; else if (o.offsetTop + o.offsetHeight > e.scrollTop + e.clientHeight) e.scrollTop = o.offsetTop + o.offsetHeight - e.clientHeight; }
}
const dyStart = () => { const f = DY.text.trim() ? dyFind() : null; return f && f.l.length && !f.away ? 0 : -1; };   // 미리 골라 둘 줄. 다른 곳 제품은 직접 골라야 함(공장이 말없이 안 바뀌게)
function dyPick(b, f, p) { Object.assign(DY, { book: b, fac: f, pick: p, text: p, open: false, hi: -1, said: null }); MX.on = 'draft'; MX.touch = Date.now(); render(); const q = $('in_dqty'); if (q) { q.focus(); q.select(); } }
function setDay(e) {   // 적는 대로 기억
  const t = e.target; if (!t || setDayFix(t)) return;
  if (t.id === 'in_dday') { DY.day = MC = null; DY.oth = t.value === 'other'; if (!DY.oth) DY.date = t.value === 'yest' ? addDay(kstToday(), -1) : ''; render(); if (DY.oth && $('in_ddate')) $('in_ddate').focus(); return; }
  if (t.id === 'in_ddate') DY.date = t.value; else if (t.id === 'in_dqty') DY.qty = t.value; else if (t.id === 'in_dprod') { DY.text = t.value; DY.pick = ''; DY.hi = dyStart(); dyDrop(true); } else return;
  dyPaint();
}
let DY_IME = 0;   // 한글 조합 중에 누른 엔터. 브라우저가 조합 뒤에 엔터를 한 번 더 주면 그것을, 안 주면 잠깐 뒤에 한 번 처리
function dyEnter() {
  const l = DY.open && DY.hi >= 0 ? dyFind().l : [], x = l[DY.hi]; if (x) dyPick(x.b, x.f, x.p); else if (DY.open && DY.hi >= 0 && DY.hi === l.length && npOffer()) npStart(); else if (DY.pick) { const q = $('in_dqty'); q.focus(); q.select(); }
}
document.addEventListener('keydown', e => {
  const t = e.target, id = t && t.id; if (id !== 'in_dprod' && id !== 'in_dqty') return; const ime = e.isComposing || e.keyCode === 229;
  if (e.key === 'Enter') {
    if (id === 'in_dqty') { if (ime) return; e.preventDefault(); if (!e.repeat && !DY.busy) $('dysave').click(); return; }
    clearTimeout(DY_IME); if (ime) { DY_IME = setTimeout(() => { if (document.activeElement === $('in_dprod')) dyEnter(); }, 80); return; }
    e.preventDefault(); if (!e.repeat) dyEnter(); return;
  }
  if (id !== 'in_dprod' || ime) return;
  if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); const n = dyFind().l.length + (npOffer() ? 1 : 0); DY.hi = !DY.open ? 0 : Math.max(0, Math.min(n - 1, DY.hi + (e.key === 'ArrowDown' ? 1 : -1))); dyDrop(true); }
  else if (e.key === 'Escape' && DY.open) dyDrop(false);
});
document.addEventListener('mousedown', e => { if (e.target.closest && e.target.closest('#dydrop')) e.preventDefault(); });   // 목록을 눌러도 제품 칸이 안 닫히게
document.addEventListener('focusout', e => { if (e.target && e.target.id === 'in_dprod' && DY.open && document.contains(e.target)) dyDrop(false); });
document.addEventListener('click', e => { if (!e.target || e.target.id !== 'in_dprod' || DY.busy) return; if (DY.pick) { DY.pick = ''; DY.text = ''; e.target.value = ''; dyPaint(); } DY.hi = dyStart(); dyDrop(true); });   // 고른 뒤 다시 누르면 새로 고름
const dayTitle = x => x.kind === '생산' ? `${Ship.md(x.day)} 생산 · ${facName(x.factory)} ${x.product} ${Number(x.qty).toLocaleString('ko-KR')}${x.unit}` : `${Ship.md(x.day)} 출고 · ${x.no || '번호 없음'} · ${(x.items || []).map(i => `${i.product} ${Number(i.qty)}${i.unit}`).join(', ')}`;
const dayBtn = (x, a, t, c = 'sm') => `<button class="bt ${c}" data-a="${a}" data-d="${esc(x.id)}">${t}</button>`;
const dyRun = x => ['처리중', '교체중'].includes(x.status);
const dayWhen = x => wkDay(x.id) || (dyRun(x) ? '노트북이 적는 중' : dyMode(x) === '끔' ? '꺼져 있어서 기다려요' : dayReady(x) ? '노트북이 5분마다 확인해서 적어요' : `상차일(${Ship.md(new Date(Date.parse(x.ready_at) + 9 * 3600e3).toISOString().slice(0, 10))}) 저녁 6시가 지나면 적어요`);
function dayWhat(x) {   // [글, 색, 버튼]
  const s = x.status, r = x.result || {}, why = (x.reasons || []).map(t => `<div>${esc(t)}</div>`).join(''), made = x.kind === '생산', edit = made && !D.fixBad && !['처리중', '교체중'].includes(s) ? dayBtn(x, 'dyfix', '고치기') : '', off = edit + (DY.off === x.id ? dayBtn(x, 'dyx', made ? '정말 지우기' : '정말 빼기', 'sm br') : dayBtn(x, 'dyask', made ? '지우기' : '빼기'));
  if (DE && DE.id === x.id && !dyEasy(x)) return [dayFixForm(), '', ''];
  if (s === '대기') return [(dayReady(x) ? '' : `<div>${dayWhen(x)}</div>`) + why, '', off];   // 시작 시간은 목록 맨 위에 한 번만(설계 54)
  if (dyRun(x)) return [x.cancel_requested ? '빼는 중' : '', '', s === '처리중' && !x.cancel_requested ? off : ''];
  if (s === '생산 대기') { const sh = dyIn2(x) ? [] : Object.entries(r.short || {}); return [(sh.length ? sh.map(([k, v]) => `<div>${esc(k)}: 재고가 <b>${kgText(v)}</b> 모자라요</div>`).join('') : why) + '<div>생산을 적으면 저절로 이어서 적어요.</div>' + (dayLate(x) ? '<div>이틀 넘게 기다리고 있어요.</div>' : ''), dayLate(x) ? 'warn' : '', off]; }
  if (s === '확인 필요' && asks(x)) return [why + '<div>골라 주면 이어서 적어요. 생산일보는 그대로예요.</div>' + askHtml(x.id, r, `data-d="${esc(x.id)}"`), 'warn', off];
  if (s === '확인 필요' && (x.look || []).length) return ['<div>비슷한 줄이 이미 있어서 멈췄어요.</div>' + x.look.map(t => `<div>· ${esc(t)}</div>`).join(''), 'warn', dayBtn(x, 'dym', '그 줄이 맞아요') + dayBtn(x, 'dyo', '다른 건이에요, 적기') + off];
  if (s === '확인 필요' && /내용이 바뀜/.test(why)) return [why + '<div>출고내역 장부는 안 바뀌었어요.</div>', 'warn', dayBtn(x, 'dyi', '장부에 넣은 내용 그대로 적기') + off];
  if (s === '확인 필요' || s === '실패') return [why + '<div>생산일보는 그대로예요.</div>', 'warn', dayBtn(x, 'dyr', '다시 해 보기') + off];
  if (s === '취소') return ['뺐어요. 생산일보에는 안 적혀요.', '', dayBtn(x, 'dyr', '다시 넣기')];
  if (s === '이미 있음') return ['생산일보에 이미 적혀 있어요', '', ''];
  const at = (r.lines || []).map(l => `${esc(l.sheet)} ${l.row}행${l.stock == null ? '' : ` · 재고 ${l.unit && l.unit !== 'kg' ? `${Number(l.stock).toLocaleString('ko-KR')}${esc(l.unit)}` : kgText(l.stock)}`}`).join('<br>');
  return [`${s === '사본만' ? '시험: 사본에만 적음' : '생산일보에 적음'}${at ? `<br>${at}` : ''}`, '', (r.view ? dayBtn(x, 'dyview', '사본 · 엑셀 받기') : '') + (s === '사본만' ? dayBtn(x, 'dyr', '다시 적기') + (made ? off : '') : '') + (s === '들어감' && made && fixOn() && !fxLive(x.id) ? off : '')];
}
const fxLive = id => { const f = fixRow(id); return !!f && FX_WAIT.concat(FX_ASK).includes(f.status); };
function dayFixHtml(x) {   // 장부에 들어간 생산 줄을 고치는 중이면 그 상태
  const f = x.kind === '생산' && x.status === '들어감' && fixRow(x.id); if (!f) return ''; const r = f.new_row;
  return `<div class="fxday">${f.status !== '들어감' && r ? `<div class="lb">고칠 내용: <b>${esc(dayTitle({ ...r, kind: '생산' }))}</b>${r.memo ? ` · ${hotT(r.memo)}` : ''}</div>` : ''}${fixState(f, `data-d="${esc(x.id)}"`)}</div>`;
}
const fxAsk = x => fixDays().some(f => f.day_id === x.id), fxNow = x => { const f = x.kind === '생산' && x.status === '들어감' && fixOn() && fixRow(x.id); return !!f && FX_WAIT.concat('생산 대기', '확인 필요', '실패').includes(f.status); };   // 들어간 줄을 고치는 중이거나 고치다 멈춤
const dyNeed = x => ['확인 필요', '실패'].includes(x.status) || fxAsk(x), dyPin = x => dyNeed(x) || x.status === '생산 대기' || fxNow(x);   // 접으면 안 되는 줄
const dyEasy = x => x.kind === '생산' && !D.fixBad && !x.cancel_requested && !dyPin(x) && (['대기', '사본만'].includes(x.status) || (x.status === '들어감' && fixOn()));   // 펼치면 바로 고치는 줄
const dyQty = x => `${Number(x.qty).toLocaleString('ko-KR')}${x.unit}`, dyGoods = x => (x.items || []).map(i => `${i.product} ${Number(i.qty)}${i.unit}`).join(', '), dyIs = (x, d) => String(x.day).slice(0, 10) === d;
const dyOpen = x => DY.row === x.id;
function dayRow(x, day) {   // 한 줄. 누르면 고치는 칸이나 상태
  const made = x.kind === '생산', s = x.status, open = dyOpen(x), tag = x.cancel_requested ? '빼는 중' : s === '대기' ? (dayReady(x) ? '' : '상차 뒤') : stWord(s), test = dyMode(x) === '시험' && s === '대기', see = s === '취소' ? '' : dayBtn(x, 'mxsee', '엑셀 미리보기로');
  const tbl = LAY && day, where = [!tbl && (day || !dyIs(x, kstToday())) ? Ship.md(x.day) : '', made ? dyPlace(dyIn2(x) ? x.book : '', x.factory) : `출고 · ${x.no || '번호 없음'}`].filter(Boolean).map(esc).concat(x.memo ? hotT(x.memo) : []).join(' · ');
  const head = `<button class="dyh" data-a="dyopen" data-d="${esc(x.id)}" aria-expanded="${open}">${tbl ? `<span class="dyd">${Ship.md(x.day)}</span>` : ''}<span class="dyw"><b>${esc(made ? x.product : dyGoods(x))}</b><span class="lb">${where}</span></span>${tag || test ? `<span class="chip ${s === '들어감' ? 'ok' : ''}">${esc(tag || '시험')}</span>` : ''}${made ? `<b class="dyn">${esc(dyQty(x))}</b>` : ''}</button>`;
  if (!open) return `<div class="dyr2 ${DY.said === x.id ? 'nw' : ''}" data-day="${esc(x.id)}">${head}</div>`;
  const easy = dyEasy(x) && DE && DE.id === x.id, w = dayWhat(x), t = w[0], b = easy ? (x.result || {}).view ? dayBtn(x, 'dyview', '사본 · 엑셀 받기') : '' : w[2];
  return `<div class="dyr2 on" data-day="${esc(x.id)}">${head}<div class="dyb">${t ? `<div class="${w[1] || 'lb'}">${t}</div>` : ''}${b || see ? `<div class="chips">${see}${b}</div>` : ''}${easy ? dayFixForm(true) : ''}${dayFixHtml(x)}</div></div>`;
}
function dayAsk1(x) {   // 확인할 줄: 늘 펼쳐 둠
  const made = x.kind === '생산', [t, c, b] = dayWhat(x), f = fxNow(x) && !dyNeed(x);
  return `<div class="dyk ${dyNeed(x) ? 'am' : ''}" data-day="${esc(x.id)}"><div class="top"><b>${esc(made ? `${x.product} ${dyQty(x)}` : dyGoods(x))}</b><span class="chip ${f ? '' : 'am'}">${esc(fxAsk(x) ? '확인 필요' : f ? '고치는 중' : stWord(x.status))}</span></div><div class="lb">${esc([Ship.md(x.day), made ? `생산 · ${dyPlace(dyIn2(x) ? x.book : '', x.factory)}` : `출고 · ${x.no || '번호 없음'}`].filter(Boolean).join(' · '))}${x.memo ? ` · ${hotT(x.memo)}` : ''}</div>${t ? `<div class="${c === 'warn' ? 'dykw' : c || 'lb'}">${t}</div>` : ''}<div class="chips">${dayBtn(x, 'mxsee', '엑셀 미리보기로')}${b}</div>${dayFixHtml(x)}</div>`;
}
function dayList() {
  const at = x => dyNeed(x) ? (x.status === '실패' ? 1 : 0) : 2, late = (a, b) => b.day.localeCompare(a.day) || String(b.updated_at).localeCompare(String(a.updated_at)), today = kstToday(), upd = x => x.updated_at && new Date(Date.parse(x.updated_at) + 9 * 3600e3).toISOString().slice(0, 10) === today;
  const need = D.days.filter(dyPin).sort((a, b) => at(a) - at(b) || a.day.localeCompare(b.day)), rest = D.days.filter(x => !dyPin(x)), live = x => DAY_ST.includes(x.status);
  const now = rest.filter(x => x.kind === '생산' && x.status !== '취소' && (live(x) || dyIs(x, today) || upd(x))).map((x, i) => [x, i]).sort(([a, i], [b, j]) => (b.id === DY.said) - (a.id === DY.said) || live(b) - live(a) || b.day.localeCompare(a.day) || j - i).map(x => x[0]);   // 방금 적은 것부터
  const ships = rest.filter(x => x.kind !== '생산' && live(x)).sort((a, b) => a.day.localeCompare(b.day)), old = rest.filter(x => !now.includes(x) && !ships.includes(x)).sort(late), ready = rest.filter(x => x.status === '대기' && dayReady(x));
  const when = [rest.find(dyRun), ready.find(x => dyMode(x) !== '끔'), ready.find(x => dyMode(x) === '끔')].filter(Boolean);   // 시작·진행 시간은 한 번씩만
  const fold = (a, on, t, l) => l.length ? `<button class="dyf" data-a="${a}" aria-expanded="${on}">${t} <span aria-hidden="true">${on ? '▴' : '▾'}</span></button>${on ? l.map(x => dayRow(x, true)).join('') : ''}` : '';
  if (LAY) return dayList2(need, now, ships, old, when, fold);
  return `${need.length ? `<div id="dyneed">${need.map(dayAsk1).join('')}</div>` : ''}<div id="dyhead"><b>${now.length ? `적은 것 ${now.length}` : '오늘 적은 것이 없어요'}</b>${when.map(x => `<div class="wk" data-wkd="${esc(x.id)}">${dayWhen(x)}</div>`).join('')}</div>
  ${now.map(x => dayRow(x)).join('')}<div class="dyfs">${fold('dyship', DY.ship, `기다리는 출고 ${ships.length}건`, ships)}${fold('dymore', DY.more, `지난 기록 ${old.length}건`, old)}</div>`;
}
const OLD_MAX = 12;
function dayList2(need, now, ships, old, when, fold) {   // 컴퓨터용(설계 67): 왼쪽 = 적은 것·확인할 줄·기다리는 출고, 오른쪽 = 지난 기록
  const d = DY.day, L = need.concat(now, ships), here = d ? L.filter(x => dyIs(x, d)).length : 0, r = d ? old.filter(x => dyIs(x, d)) : old, show = DY.more ? r : r.slice(0, OLD_MAX), rest = r.length - OLD_MAX;
  return `<div class="col"><div class="cd"><div id="dyhead"><b>${now.length ? `적은 것 ${now.length}` : '오늘 적은 것이 없어요'}</b>${when.map(x => `<div class="wk" data-wkd="${esc(x.id)}">${dayWhen(x)}</div>`).join('')}</div>${now.map(x => dayRow(x)).join('')}</div>
  ${need.length ? `<div class="cd dynb"><b class="da">확인할 줄 ${need.length}</b><div id="dyneed">${need.map(dayAsk1).join('')}</div></div>` : ''}${ships.length ? `<div class="cd dyfs">${fold('dyship', DY.ship, `기다리는 출고 ${ships.length}건`, ships)}</div>` : ''}</div>
  <div class="cd" id="dyold"><div class="top"><b>${d ? `${Ship.md(d)} 기록 ${r.length}` : `지난 기록 ${r.length}`}</b><span class="lb">${here ? `이날 것 ${here}줄은 왼쪽에 있어요` : d ? '' : '왼쪽 달력에서 날짜를 누르면 그날 것만'}</span>${d ? '<button class="fc" style="margin-left:auto" data-a="dyall">모두 보기</button>' : ''}</div>
  <div>${show.map(x => dayRow(x, true)).join('') || `<div class="lb">${d ? '이날은 다른 기록이 없어요.' : '아직 지난 기록이 없어요.'}</div>`}</div>${rest > 0 ? `<button class="dyf" data-a="dymore" aria-expanded="${DY.more}">${DY.more ? '접기' : `${rest}건 더 보기`} <span aria-hidden="true">${DY.more ? '▴' : '▾'}</span></button>` : ''}</div>`;
}
// ---- 새 제품 넣기 + 엑셀 원본이 바뀐 곳(설계 93). 서버 049가 없으면 전처럼 아무것도 안 보임 ----
const NPD0 = () => ({ mode: '끔', rows: [], edits: [], ok: false }), npd = () => D.np || NPD0(), npOn = () => ['시험', '실제'].includes(npd().mode);
const NP_WAIT = ['대기', '교체중'], NP_UNIT = ['톤', '말', '세트'], NP_MAX = 8;
let NP = null, NK = null, NPM = {};   // NP = 새 제품 넣는 칸, NK = '앱에서 쓰기' 칸, NPM = 더 펼친 바뀐 곳
async function loadProducts() { try { const r = await API.products(); D.np = { mode: r.mode || '끔', rows: r.rows || [], edits: r.edits || [], ok: true }; } catch (e) { D.np = { ...npd(), ...(/ledger_product_list|PGRST202|schema cache/.test(String((e && e.message) || e)) ? NPD0() : {}) }; } }   // 잠깐 못 읽으면 전에 읽은 것 그대로
const npB = x => book2() && x.book === book2().name ? x.book : '', npBusy = () => npOn() && npd().rows.some(x => NP_WAIT.includes(x.status));
const npKey = t => String(t || '').normalize('NFC').toUpperCase().replace(/몰탈/g, '모르타르').replace(/벽체용/g, '벽체').replace(/바닥용/g, '바닥').replace(/모르타르/g, '').replace(/[-_\s]/g, ''), npTail = / ?(모르타르|몰탈)$/;
const npName = t => String(t || '').replace(/[\u0000-\u001f]+/g, ' ').replace(/\s+/g, ' ').trim();
function npMix(l, f, b) {   // 서버 설정의 제품 목록 + 앱에서 넣은 새 제품. 톤은 톤 제품들 끝, 말·세트는 맨 끝(= 총괄표 차례)
  const add = npd().rows.filter(x => x.factory === f && npB(x) === (b || '') && (x.status === '들어감' || (NP_WAIT.includes(x.status) && npd().mode === '실제')) && !l.some(y => npKey(y[0]) === npKey(x.name) && y[1] === x.unit)); if (!add.length) return l;
  const i = l.findIndex(y => y[1] !== '톤'), at = i < 0 ? l.length : i, pair = x => [x.name, x.unit]; return [...l.slice(0, at), ...add.filter(x => x.unit === '톤').map(pair), ...l.slice(at), ...add.filter(x => x.unit !== '톤').map(pair)];
}
const npOffer = () => { const t = npName(DY.text), k = npKey(t); return npOn() && !DY.pick && k.length > 1 && !dyAll().some(x => x.b === DY.book && x.f === DY.fac && npKey(x.p) === k) ? t : ''; };   // 목록 끝의 '새 제품으로 넣기'
function npFar(a, b) { let p = [...Array(b.length + 1).keys()]; for (let i = 1; i <= a.length; i++) { const q = [i]; for (let j = 1; j <= b.length; j++) q[j] = Math.min(p[j] + 1, q[j - 1] + 1, p[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); p = q; } return p[b.length]; }   // 몇 글자 다른지
function npLike(name, b, f) {   // 비슷한 이름: 같은 것(0) → 한 글자 차이(1) → 한쪽에 다 들어 있음(2). 같은 공장 것 먼저
  const k = npKey(name), seen = new Set(); if (k.length < 2) return [];
  return dyAll().map(x => { const o = npKey(x.p), here = x.b === b && x.f === f; return { ...x, here, r: o === k ? 0 : Math.min(o.length, k.length) > 2 && npFar(o, k) < 2 ? 1 : o.length > 1 && (o.startsWith(k) || k.startsWith(o)) ? 2 : 9 }; })
    .filter(x => x.r < 9 && (x.here || x.r < 2)).sort((x, y) => x.r - y.r || y.here - x.here).filter(x => { const id = [x.b, x.f, x.p].join('|'); return !seen.has(id) && seen.add(id); }).slice(0, 4);
}
const npMort = b => { const l = dyAll().filter(x => x.b === b && x.u === '톤'); return l.length > 0 && l.filter(x => npTail.test(x.p)).length * 2 > l.length; };   // 그 회사 톤 제품은 이름 끝이 대개 '모르타르'
function npStart() { const t = npOffer(); if (!t || DY.busy) return; const u = DY.fac === npWet() && /프라이머|코팅|방청|방지제|강화제|#\s*\d/.test(t) ? '말' : '톤'; NP = { name: t, typed: t, book: DY.book, fac: DY.fac, unit: u, bag: 'num', bags: '', sure: false, err: '', busy: false }; npTidy(); dyDrop(false); render(); const e = $('np_name'); if (e) { e.focus({ preventScroll: true }); if (e.scrollIntoView) e.scrollIntoView({ block: 'center' }); } }
const npDay = () => DY.date && DY.date <= kstToday() && DY.date >= DAY_MIN ? DY.date : kstToday();   // 시트의 첫 날 = 지금 적으려는 생산 날짜
const npWet = () => '당진';   // 말·세트 시트는 생산일보에 이 공장 것만 있음
function npTidy() { if (NP.name === NP.typed || NP.name === NP.typed + ' 모르타르') NP.name = NP.unit === '톤' && npMort(NP.book) && !npTail.test(NP.typed) ? NP.typed + ' 모르타르' : NP.typed; if (NP.unit !== '톤') NP.fac = npWet(); }   // 이름을 손대지 않았을 때만 '모르타르'를 붙이거나 뗌
function npWhy() {   // 못 만드는 까닭. 없으면 ''
  const n = npName(NP.name), like = npLike(n, NP.book, NP.fac), dup = npd().rows.find(x => npB(x) === NP.book && x.factory === NP.fac && npKey(x.name) === npKey(n));
  if (npKey(n).length < 1) return '제품 이름을 적어 주세요.'; if (n.length > 24) return '이름은 24자까지 적을 수 있어요.'; if (/[[\]:*?/\\=＝]|^['+@-]|'$/.test(n)) return '이름에 [ ] : * ? / \\ = 는 쓸 수 없어요(엑셀 시트 이름).';
  if (dup) return `이미 있어요: ${dup.name} · ${dup.status === '들어감' ? '엑셀에 들어감' : '넣는 중이거나 확인을 기다림'}`; if (like.some(x => x.here && !x.r)) return '이 공장에 이미 있는 제품이에요. 위에서 그 이름을 눌러 주세요.'; if (like.length && !NP.sure) return '비슷한 제품이 있어요. 그 제품인지 먼저 봐 주세요.';
  if (NP.unit === '톤' && NP.bag === 'num' && (!/^\d{1,7}$/.test(NP.bags.replace(/,/g, '').trim()) || +NP.bags.replace(/,/g, '') > 1000000)) return NP.bags.trim() ? '지대 장수는 숫자로 적어 주세요.' : '들어온 지대 장수를 적어 주세요.'; return '';
}
function npSay() {   // 비슷한 이름, 엑셀에 생길 것, 못 만드는 까닭
  const n = npName(NP.name), like = npLike(n, NP.book, NP.fac), same = like.some(x => x.here && !x.r), why = npWhy(), bag = NP.unit !== '톤' ? '' : NP.bag === 'none' ? ', 지대 줄은 안 만듦' : `, 지대 ${NP.bag === 'zero' ? '0' : (+NP.bags.replace(/,/g, '') || 0).toLocaleString('ko-KR')}장`;
  const ask = like.length && !NP.sure ? `<div class="warn" id="nplike"><b>이 제품 아닌가요?</b><div class="chips">${like.map(x => `<button class="bt sm" data-a="dypick" data-b="${esc(x.b)}" data-f="${esc(x.f)}" data-v="${esc(x.p)}">${esc(x.p)}${x.here ? '' : ` · ${esc(dyPlace(x.b, x.f))}`}</button>`).join('')}${same ? '' : '<button class="bt sm" data-a="npsure">아니에요, 새 제품이에요</button>'}</div></div>` : '';
  const sheet = `<div class="npw"><b>${npd().mode === '시험' ? '시험이라 엑셀 사본에만 이렇게 만들어요' : '엑셀 생산일보에 이렇게 들어가요'}</b><div>· 새 제품 시트 (${esc(facName(NP.fac))} · ${esc(n.replace(npTail, '') || '이름')}, 시작 ${Ship.md(npDay())}, 재고 0${bag})</div><div>· 재고총괄 표에 새 줄${NP.unit === '톤' && NP.bag !== 'none' ? ', 지대 표에도 새 줄' : ''}</div><div>· 앱 제품 목록에도 바로 보여요</div></div>`;
  return `${ask}${ask ? '' : sheet}${NP.err ? `<div class="warn">${esc(NP.err)}</div>` : why && !ask ? `<div class="lb">${esc(why)}</div>` : ''}`;
}
function npForm() {
  if (!NP) return ''; const seg = (a, name, l, cur) => `<div class="chips" role="group" aria-label="${name}">${l.map(([v, t, off]) => `<button class="fc ${v === cur ? 'on' : ''}" data-a="${a}" data-v="${esc(v)}" aria-pressed="${v === cur}" ${off ? 'disabled' : ''}>${esc(t)}</button>`).join('')}</div>`, row = (t, h) => `<div class="npr"><span>${t}</span><div>${h}</div></div>`, books = dayBooks(), wet = NP.unit !== '톤';
  return `<section id="npform" aria-label="새 제품 넣기" ${NP.busy ? 'inert' : ''}><h4>새 제품 넣기</h4>${row('<label for="np_name">이름</label>', `<input id="np_name" data-np="name" maxlength="40" autocomplete="off" value="${esc(NP.name)}">`)}
  ${books.length > 1 ? row('회사', seg('npbook', '회사', books.map(x => [x[0], bookShort(x[1])]), NP.book)) : ''}${row('공장', seg('npfac', '공장', Object.keys(Ship.CFG.FACTORY || {}).map(f => [f, facName(f), wet && f !== npWet()]), NP.fac))}${row('단위', seg('npunit', '단위', NP_UNIT.map(u => [u, u]), NP.unit))}
  ${wet ? '' : row('지대', seg('npbag', '지대', [['num', '들어온 장수'], ['zero', '0장에서 시작'], ['none', '지대 표 없음']], NP.bag) + (NP.bag === 'num' ? `<div class="npb"><input id="np_bags" data-np="bags" inputmode="numeric" autocomplete="off" aria-label="들어온 지대 장수" placeholder="예: 5,000" value="${esc(NP.bags)}"><span>장</span></div>` : ''))}
  <div id="npsay" role="status">${npSay()}</div><div class="insv"><button class="bt bp" id="npgo" data-a="npgo" ${npWhy() ? 'disabled' : ''}>${NP.busy ? '만드는 중' : '새 제품 만들기'}</button><button class="bt" data-a="npoff">그만두기</button></div><div class="lb">만들고 나면 이 제품이 골라진 채로 돌아와 수량만 적으면 돼요.</div></section>`;
}
const npFill = () => { const e = $('npsay'); if (!e) return; e.innerHTML = npSay(); $('npgo').disabled = !!npWhy(); };
document.addEventListener('input', e => { const t = e.target, k = t && t.dataset && t.dataset.np; if (!k) return; if (k === 'kname') { if (NK) NK.name = t.value; return; } if (!NP || NP.busy) return; NP[k] = t.value; NP.err = ''; if (k === 'name') NP.sure = false; npFill(); });
function npRows() {   // 넣는 중이거나 봐야 할 새 제품. 들어간 것은 그날만
  if (!npd().ok) return ''; const today = kstToday(), day = t => t ? new Date(Date.parse(t) + 9 * 3600e3).toISOString().slice(0, 10) : '', l = npd().rows.filter(x => x.status !== '들어감' ? npOn() : !x.by_hand && day(x.done_at) === today); if (!l.length) return '';
  return `<div id="npneed" role="status">${l.map(x => {
    const s = x.status, bad = ['확인 필요', '실패'].includes(s), why = (x.reasons || []).map(t => `<div>${esc(t)}</div>`).join(''), btn = (a, t) => `<button class="bt sm" data-a="${a}" data-d="${esc(x.id)}">${t}</button>`, sheet = (x.result || {}).sheet;
    const t = s === '들어감' ? `엑셀에 <b>${esc(sheet || '')}</b> 시트와 총괄표 줄이 생겼어요.` : s === '사본만' ? '시험이라 사본에만 만들었어요. 원본 엑셀에는 아직 없어요.' : s === '교체중' ? '노트북이 엑셀에 만드는 중이에요.' : s === '대기' ? why || (npd().mode === '실제' ? '노트북이 5분마다 확인해서 엑셀에 만들어요. 생산은 지금 적어도 돼요.' : '시험이라 노트북이 사본에만 만들어 봐요.') : why + '<div>엑셀 원본은 그대로예요.</div>';
    return `<div class="dyk ${bad ? 'am' : ''}" data-np-id="${esc(x.id)}"><div class="top"><b>새 제품 ${esc(x.name)}</b><span class="chip ${s === '들어감' ? 'ok' : bad ? 'am' : ''}">${esc(stWord(s))}</span></div><div class="lb">${esc(dyPlace(npB(x), x.factory))} · ${esc(x.unit)}${x.bags == null ? '' : ` · 지대 ${Number(x.bags).toLocaleString('ko-KR')}장`}</div><div class="${bad ? 'dykw' : 'lb'}">${t}</div>${s === '교체중' || s === '들어감' ? '' : `<div class="chips">${s === '대기' ? '' : btn('npagain', '다시 해 보기')}${btn('npstop', s === '사본만' ? '이 줄 치우기' : '넣지 않기')}</div>`}</div>`;
  }).join('')}</div>`;
}
// 엑셀 원본이 바뀐 곳: 장부마다 한 묶음. 확인했음을 누르면 사라짐
const npNew = () => npd().edits.filter(x => !x.seen_at), npCount = () => npNew().reduce((a, x) => a + Math.max(x.total || 0, x.items.length), 0), npUsed = (e, i) => npd().rows.find(x => x.book === e.book && (x.result || {}).sheet === i.sheet);
function npEdits() {
  const g = new Map(); npNew().forEach(e => g.set(e.book, [...(g.get(e.book) || []), e])); if (!g.size) return '';
  const val = (v, w) => v === '' || v == null ? '(빈칸)' : esc(v) + (w !== undefined && String(w) !== String(v) ? ` (값 ${esc(w === '' ? '빈칸' : w)})` : '');
  const line = (e, i, n) => {
    const at = i.cell ? `${i.sheet} ${i.cell}` : i.row ? `${i.sheet} ${i.row}행` : i.sheet; let t = '', b = '';
    if (i.kind === '고친 칸') t = `<s>${val(i.was, i.was_v)}</s> → ${val(i.now, i.now_v)}`; else if (i.kind === '이름 바뀜') t = `전 이름: ${esc(i.was)}`; else if (i.kind === '새 시트' && i.product) {
      const u = npUsed(e, i), st = i.stock || [], on = NK && NK.id === e.id && NK.i === n; t = [i.title, i.factory && facName(i.factory), i.unit].filter(Boolean).map(esc).join(' · ') + (st.length ? ` · 재고총괄 ${esc(st.join(', '))}에 이어져 있음` : ' · 재고총괄에는 아직 줄이 없어요');
      b = u ? '<span class="lb">앱에서 쓰는 중</span>' : npOn() && !on ? `<button class="bt sm bp" data-a="npuse" data-d="${esc(e.id)}" data-i="${n}">앱에서 쓰기</button>` : ''; if (on && !u) t += `<div class="npk"><input id="nk_name" data-np="kname" aria-label="앱에서 쓸 이름" maxlength="40" autocomplete="off" value="${esc(NK.name)}"><div class="chips" role="group" aria-label="단위">${NP_UNIT.map(v => `<button class="fc ${v === NK.unit ? 'on' : ''}" data-a="npkunit" data-v="${v}" aria-pressed="${v === NK.unit}" ${v !== '톤' && i.factory !== npWet() ? 'disabled' : ''}>${v}</button>`).join('')}</div>${NK.err ? `<div class="warn">${esc(NK.err)}</div>` : ''}<div class="chips"><button class="bt sm bp" data-a="npkgo">이 이름으로 쓰기</button><button class="bt sm" data-a="npkoff">그만두기</button></div></div>`;
    } else t = esc(i.text || '');
    return `<div class="npl"><span class="k ${/^새/.test(i.kind) ? 'n' : ''}">${esc(i.kind)}</span><div>${at ? `<b>${esc(at)}</b>` : ''}${t ? `<div class="lb">${t}</div>` : ''}</div>${b}</div>`;
  };
  return [...g].map(([book, es]) => {
    const all = es.flatMap(e => e.items.map((i, n) => [e, i, n])), open = NPM[book], show = open ? all : all.slice(0, NP_MAX), more = es.reduce((a, e) => a + Math.max(0, (e.total || 0) - e.items.length), 0), hold = npOn() && all.some(([, i]) => i.sheet === '재고총괄' && ['새 줄', '뺀 줄'].includes(i.kind)); let last = null;
    return `<section class="cd npc" aria-label="엑셀 원본이 바뀐 곳"><div class="pvt"><b>엑셀 원본이 바뀌었어요</b><span class="lb">${esc(bookShort(book))} 생산일보 · 앱이 적은 것 말고 ${(all.length + more).toLocaleString('ko-KR')}곳</span></div>${show.map(([e, i, n]) => { const h = last === e.id ? '' : `<div class="lb npt">${e.saved_at ? tm(e.saved_at) + '에 저장된 것' : '저장 시각 미확인'}</div>`; last = e.id; return h + line(e, i, n); }).join('')}
    ${all.length > NP_MAX ? `<button class="dyf" data-a="npmore" data-v="${esc(book)}" aria-expanded="${!!open}">${open ? '접기 ▴' : `${all.length - NP_MAX}곳 더 보기 ▾`}</button>` : ''}${more ? `<div class="lb">너무 많아서 나머지 ${more.toLocaleString('ko-KR')}곳은 목록에 없어요. 엑셀에서 봐 주세요.</div>` : ''}${hold ? '<div class="lb">재고총괄의 줄이 바뀌어서, 확인했음을 누를 때까지 이 장부에는 새 제품을 안 넣고 기다려요.</div>' : ''}
    <div class="chips"><button class="bt" data-a="npseen" data-v="${esc(es.map(e => e.id).join(','))}">모두 확인했음</button><button class="bt" data-a="npsee" data-v="${esc(book)}" data-s="${esc((all.find(([, i]) => i.sheet && i.kind !== '없어진 시트') || [0, {}])[1].sheet || '')}">엑셀 미리보기</button></div></section>`;
  }).join('');
}
const npHome = () => { const n = npCount(), k = npOn() ? npd().rows.filter(x => ['확인 필요', '실패'].includes(x.status)).length : 0, at = 'data-a="ingo" data-v="make"'; return !n && !k ? '' : `<div id="homenp">${k ? tdl(at, `새 제품 넣기에서 확인할 것 ${k}건`) : ''}${n ? tdl(at, `엑셀 원본이 바뀐 곳 ${n.toLocaleString('ko-KR')}곳`) : ''}</div>`; };
function npDraw() {   // 적는 칸은 안 건드림
  const put = (id, h) => { const e = $(id); if (e && !e.contains(document.activeElement) && e.innerHTML !== h) e.innerHTML = h; }; put('nprows', npRows()); put('npedits', npEdits());
}
async function npClick(a, b) {
  if (NP && NP.busy) return; const v = b.dataset.v, again = id => { render(); const e = id && document.querySelector(id); if (e) e.focus({ preventScroll: true }); };
  if (a === 'npnew') { npStart(); return; }
  if (a === 'npoff') { NP = null; again('#in_dprod'); return; }
  if (a === 'npsure') { NP.sure = true; npFill(); const e = $(NP.unit === '톤' && NP.bag === 'num' && !NP.bags ? 'np_bags' : 'npgo'); if (e) e.focus({ preventScroll: true }); return; }
  if (['npbook', 'npfac', 'npunit', 'npbag'].includes(a)) { NP[{ npbook: 'book', npfac: 'fac', npunit: 'unit', npbag: 'bag' }[a]] = v; NP.err = ''; if (a === 'npbook' || a === 'npfac') NP.sure = false; npTidy(); again(a === 'npbag' && v === 'num' ? '#np_bags' : `[data-a=${a}][aria-pressed=true]`); return; }
  if (a === 'npgo') {
    if (npWhy()) { npFill(); return; } const p = { book: NP.book, factory: NP.fac, name: npName(NP.name), unit: NP.unit, bags: NP.unit !== '톤' || NP.bag === 'none' ? null : NP.bag === 'zero' ? 0 : +NP.bags.replace(/,/g, ''), day: npDay() }; NP.busy = true; render();
    const has = () => npd().rows.some(x => npB(x) === p.book && x.factory === p.factory && npName(x.name) === p.name && x.unit === p.unit);
    try { await Promise.race([API.productPut(p), new Promise((_, no) => setTimeout(() => no(new Error('답이 늦어요. 다시 눌러 주세요. 두 번 만들어지지 않아요.')), DAY_WAIT))]); await loadProducts(); }
    catch (e) { await Promise.race([loadProducts(), new Promise(r => setTimeout(r, DAY_WAIT / 2))]); if (!has()) { if (NP) { NP.busy = false; NP.err = '못 만들었어요: ' + ((e && e.message) || e); } render(); return; } }   // 답이 끊겨도 서버에 들어갔으면 된 것
    NP = null; if (npd().mode !== '실제') { Object.assign(DY, { text: '', pick: '' }); render(); toast(`새 제품 '${p.name}' 걸어 둠 · 시험이라 사본에만 만들어요`); return; } toast(`새 제품 '${p.name}' 걸어 둠 · 수량을 적어 주세요`); dyPick(p.book, p.factory, p.name); return;
  }
  if (a === 'npmore') { NPM[v] = !NPM[v]; npRe(); return; }
  if (a === 'npuse') { const e = npd().edits.find(x => x.id === b.dataset.d), i = e && e.items[+b.dataset.i]; if (!i) return; NK = { id: e.id, i: +b.dataset.i, name: npTitle(i), unit: NP_UNIT.includes(i.unit) ? i.unit : '톤', err: '' }; npRe(); const f = $('nk_name'); if (f) f.focus({ preventScroll: true }); return; }
  if (a === 'npkunit') { NK.unit = v; npRe(); return; }
  if (a === 'npkoff') { NK = null; npRe(); return; }
  if (a === 'npsee') { const n2 = book2() && v === book2().name, x = skAll((n2 ? 'b' : 'a') + '2')[0]; await openXl({ rel: x ? x.rel : undefined, sheet: b.dataset.s || undefined }); return; }
  b.disabled = true; const id = b.dataset.d;
  try {
    if (a === 'npkgo') { const k = NK; await API.productKnow(k.id, k.i, { name: npName(k.name), unit: k.unit }); NK = null; toast(`앱 제품 목록에 넣었어요: ${npName(k.name)}`); }
    else if (a === 'npseen') { await API.bookSeen(v.split(',')); NK = null; toast('확인한 것으로 적었어요.'); }
    else if (a === 'npagain') { await API.productRetry(id); toast('다시 걸었어요.'); }
    else if (a === 'npstop') { if (DY.off !== 'np' + id && NP_WAIT.concat('확인 필요', '실패').includes((npd().rows.find(x => x.id === id) || {}).status)) { DY.off = 'np' + id; b.disabled = false; b.textContent = '정말 넣지 않기'; b.classList.add('br'); return; } DY.off = null; await API.productCancel(id); toast('뺐어요. 엑셀 원본에는 안 들어가요.'); }
  } catch (e) { const t = (e && e.message) || String(e); if (a === 'npkgo' && NK) NK.err = '못 넣었어요: ' + t; else toast('못 했어요: ' + t); }
  await loadProducts(); render();
}
const npRe = () => { const e = $('npedits'); if (e) e.innerHTML = npEdits(); };
const npTitle = i => npName(String(i.title || i.sheet || '').replace(/^[^-]{0,12}(공장|\))\s*-\s*/, '').replace(/^(당진|공주)\s*-\s*/, '').replace(/_[^_]*$/, '')) || npName(i.sheet);   // 시트 제목에서 제품 이름만
function dayCard() {
  if (D.daysBad) return '<div class="cd" id="daycard"><b>오늘 생산</b><div class="lb">생산일보 상태를 못 읽었어요. 잠시 뒤 다시 열어 주세요.</div>' + mxGoBar() + dvBox() + mxBox() + '</div>';
  return `<div class="cd" id="daycard" role="group" aria-label="생산 적기">${dayForm()}<div id="nprows">${npRows()}</div>${mxGoBar()}${dvBox()}${mxBox()}<div id="daylist">${dayList()}</div></div>`;
}
const dayHome = () => { const n = dayShort().length, k = dayStuck().length, at = 'data-a="ingo" data-v="make"'; return !n && !k ? '' : `<div id="homeday">${k ? tdl(at, `생산일보에 적기 전에 확인할 줄 ${k}건`) : ''}${n ? tdl(at, `생산이 안 적혀서 기다리는 출고 ${n}건${dayShort().some(dayLate) ? ' · 이틀 넘음' : ''}`, dayShort().some(dayLate)) : ''}</div>`; };
const dayOfJob = j => { const x = D.daysBad ? null : D.days.find(y => y.job_id === j.id); return x && dyMode(x) !== '끔' ? `<div class="lb dyj">생산일보: ${x.status === '들어감' ? '적음' : x.status === '대기' && !dayReady(x) ? '상차일 저녁 6시 뒤에 적음' : esc(stWord(x.status))}</div>` : ''; };
function drawDays(force) {
  if ($('dvbox') && dvKind() === 'make') dvDraw(); mxDraw();
  const e = $('daylist'); if (e && (force || !DE)) { const f = e.contains(document.activeElement) ? { ...document.activeElement.dataset } : {}; e.innerHTML = dayList(); const b = f.a && [...e.querySelectorAll(`[data-a="${f.a}"]`)].find(x => x.dataset.d === f.d); if (b) b.focus({ preventScroll: true }); }   // 누르던 자리(키보드)는 그대로
  drawBar();
}   // 줄을 고치는 중이면 안 건드림
async function pollDays() { if (TAB !== 'book' || !$('daylist') || !(dayBusy() || dayShort().length || fixBusy() || npBusy() || mxDue()) || sheetOpen() || document.visibilityState === 'hidden') return; await loadDays(); await loadFixes(); if (npBusy()) await loadProducts(); if (!picking()) { drawDays(); npDraw(); } else mxDraw(); }   // 적는 칸은 안 건드림
if (!BOARD) setInterval(pollDays, 30e3);
function wkDay(id) {   // 생산일보 줄 하나의 진행. 모르면 ''
  const x = D.days.find(y => y.id === id), w = wkOf(WK_DAY, id); if (!x || dyMode(x) === '끔') return '';
  if (x.status === '대기') return dayReady(x) ? wkWaitHtml(WK_DAY, wkBatch(WK_DAY, dayWait())) : '';
  return w && ['처리중', '교체중'].includes(x.status) && (wkLive(w) || wkLost(w)) ? wkRunHtml(w) : '';
}
const dayWait = () => D.daysBad ? 0 : D.days.filter(x => dyMode(x) !== '끔' && x.status === '대기' && dayReady(x)).length;
async function dayClick(a, b) {
  if (DY.busy && ['dybook', 'dyfac', 'dypick', 'dysave'].includes(a)) return;   // 보내는 동안에는 적는 칸을 잠금
  if (a === 'dybook' || a === 'dyfac') {   // 거기에도 같은 이름·단위로 있는 제품이면 고른 것이 남고, 아니면 비움
    const v = b.dataset.v, p = DY.pick, u = dyUnit(); if (a === 'dybook') DY.book = v; else DY.fac = v; DY.said = null; dySane(); if (DY.pick && dyUnit() !== u) DY.pick = DY.text = ''; render(); const e = p && !DY.pick ? $('in_dprod') : document.querySelector(`[data-a=${a}][aria-pressed=true]`); if (e) e.focus({ preventScroll: true }); return; }
  if (a === 'dypick') { dyPick(b.dataset.b, b.dataset.f, b.dataset.v); return; }
  if (a === 'dymore' || a === 'dyship') { const k = a === 'dymore' ? 'more' : 'ship'; DY[k] = !DY[k]; drawDays(true); return; }
  if (a === 'dyall') { DY.day = null; drawDays(true); return; }
  if (a === 'dyopen') { const id = b.dataset.d, x = D.days.find(y => y.id === id), on = DY.row !== id; DY.row = on ? id : null; DY.off = DY.said = null; DE = null; if (on && x && dyEasy(x)) openDayFix(x); if (on && x) mxGo({ id }); drawDays(true); return; }
  if (a === 'dyask') { DY.off = b.dataset.d; drawDays(true); const e = document.querySelector('#daylist [data-a=dyx]'); if (e) e.focus({ preventScroll: true }); return; }
  if (a === 'dyfull') { if (DE) DE.full = true; drawDays(true); const e = $('de_day'); if (e) e.focus({ preventScroll: true }); return; }
  if (a === 'dysave') {
    if ($('dyform').dataset.day !== kstToday()) { render(); toast('날짜가 바뀌었어요. 날짜를 보고 다시 적기를 눌러 주세요.'); return; }   // 화면을 켜 둔 채 자정이 지남
    const { row: r, k } = dayRow1(); if (!r || twGone()) return; const from = DY.from && !DY.from.done ? DY.from : null;
    DY.busy = true; b.disabled = true; b.textContent = '적는 중'; $('dyform').setAttribute('inert', '');
    await act(async () => {
      try {   // 답이 없거나 끊겨도 잠긴 채로 안 남음. 서버에 들어갔는지 줄 번호로 확인하고, 안 들어갔을 때만 다시 누르게 함(같은 번호라 두 번 안 들어감)
        await Promise.race([from ? API.taskDays(from.id, [r]) : API.dayAdd([r]), new Promise((_, no) => setTimeout(() => no(new Error('답이 늦어요. 다시 눌러 주세요. 두 번 적히지 않아요.')), DAY_WAIT))]);
      } catch (e) { await Promise.race([loadDays(), new Promise(r => setTimeout(r, DAY_WAIT / 2))]); DY.busy = false; if (D.daysBad || !D.days.some(x => x.id === r.id)) { render(); toast('저장 실패: ' + (e.message || e)); throw e; } } finally { DY.busy = false; }   // 다시 읽기가 늦어도 칸부터 풀어 줌
      delete DY.ids[k]; Object.assign(DY, { text: '', pick: '', qty: '', hi: -1, said: r.id, row: null, off: null }); DE = null; MX.mine.add(r.id); MX.on = 'row'; MX.t = { id: r.id }; MX.touch = Date.now(); if (from) DY.from = { ...from, done: true };
    });
    if (!msg) toast(`${r.product} ${dyQty(r)}을 적었어요.`); const e = !sheetOpen() && $(msg ? 'in_dqty' : 'in_dprod'); if (e) e.focus({ preventScroll: true }); return;
  }
  const x = D.days.find(y => y.id === b.dataset.d); if (!x) { await refresh(); return; }
  if (a === 'dyview') { await openPutView(null, x); return; }
  if (a === 'dyfix') { openDayFix(x); drawDays(true); const q = $('de_qty'); if (q) q.focus(); return; }
  if (a === 'dyfoff') { DE = null; DY.off = null; drawDays(true); return; }
  if (a === 'dyfok') { const r = deCheck(); if (!r.row) return; b.disabled = true; const was = DE, open = DY.row; DE = null; DY.row = null; await act(() => API.fixDay(x.id, r.row)); if (msg) { DE = was; DY.row = open; drawDays(true); } else toast(x.status === '들어감' ? '노트북이 생산일보도 고쳐요.' : '고쳤어요.'); return; }
  b.disabled = true; DY.off = null; if (a === 'dyx') { DE = null; DY.row = null; }
  await act(() => a === 'dyx' ? (x.status === '들어감' ? API.fixDay(x.id, null) : API.dayCancel(x.id)) : a === 'dym' ? API.dayMark(x.id) : API.dayAsk(x.id, a === 'dyo' ? x.look : [], a === 'dyi'));
  if (!msg) toast(a === 'dyx' ? (x.status === '들어감' ? '노트북이 생산일보에서 지워요.' : '뺐어요.') : a === 'dym' ? '이미 적은 것으로 표시했어요.' : '다시 걸었어요.');
}
// ---- 일일생산일지·일일업무일지(설계 39): 오늘 입고 적기 + 노트북이 적은 날짜별 일지의 상태 ----
const GI_UNIT = ['톤', '장', '말', '세트', '포', 'kg', '톤백', 'box'], JN = () => D.jn || { mode: '끔', ins: [], rows: [] }, GI0 = () => ({ date: '', fac: '', kind: '', item: '', qty: '', unit: '', maker: '', memo: '', own: false, ids: {}, off: null, more: false, all: false, id: null, at: null, ask: null, keep: null });
// 입고 여섯 칸(설계 88). 품목·업체·공장은 서버 설정 in_items([품목, 단위, 업체, 규격, 종류, 공장들, 더])에만 있음
const IN_KIND = [['액상', '프라이머·코팅재', /코팅재|코팅제|프라이머|방청제|방지제|구체강화제|액상/], ['지대', '공장별', /지대/], ['원료', '석고·수지', /석고|CSA|수지|실리카|FMC|PP\s*\d|원료|시멘트/i], ['비닐', '튜브·상부·하부', /비닐/], ['바탕조정재', '', /바탕조정/], ['기타', '그 밖의 것', /$/]];
let GI = GI0(), IV = { mon: '', all: false, open: {} };   // IV = 목록에서 보는 달·전체, 펼친 [다른 지대]
async function loadJournals(slow) {   // SQL 024 없음 포함: 나머지 화면은 그대로
  const q = slow && D.inq && !D.inq.bad && Date.now() - D.inq.at < 240e3 ? null : loadInTasks();   // 30초마다 부를 때는 4분에 한 번만(서버가 덜 바쁘게)
  try { let r = await API.journals(); await q; if (inq().on && Object.keys(inq().from).some(id => !(r.ins || []).some(x => x.id === id))) r = await API.journals(); D.jn = { mode: r.mode, since: r.since, ins: r.ins || [], rows: r.rows || [] }; D.jnBad = false; } catch (e) { D.jnBad = true; }   // 방금 업무비서에서 적힌 줄이 있으면 한 번 더 읽음
}
const jnOn = () => !D.jnBad && JN().mode !== '끔', jnLate = x => ['대기', '교체중'].includes(x.status) && Date.parse(x.updated_at || x.day) < Date.now() - 864e5, jnStuck = () => jnOn() ? JN().rows.filter(x => ['확인 필요', '실패'].includes(x.status) || jnLate(x)) : [];   // 기다린 지 하루가 지나도 못 적은 것도 알림(일지 날짜가 아니라 누른 때부터, 설계 124)
// 업무비서 입고(설계 89): 서버가 저절로 적고, 물을 것만 돌려줌
const inq = () => D.inq || { on: false, asks: [], from: {} };
async function loadInTasks() { try { const r = await API.inTasks(); D.inq = { on: !!r.on, asks: r.asks || [], from: r.from || {}, at: Date.now() }; } catch (e) { D.inq = { on: false, asks: [], from: {}, bad: !/ledger_in_tasks_list|PGRST202|schema cache/.test(String((e && e.message) || e)), at: 0 }; } }   // SQL 046 전이면 조용히 없음
const inqN = () => jnOn() ? inq().asks.filter(x => x.ask !== '예정').length : 0;
const inSet = () => (putCfg().in_items || []).map(([n, u, m, , k, f, more]) => ({ n, u, m: m || '', k: IN_KIND.some(x => x[0] === k) ? k : inGuess(n), f: String(f || '').split(',').map(x => x.trim()).filter(Boolean), more: more === '더' }));
const inGuess = n => IN_KIND.find(x => x[2].test(String(n)))[0], inKind = x => x.kind || (inSet().find(y => y.n === x.item) || {}).k || inGuess(x.item);
const inWho = n => (String(n).match(/\(([^()]*)\)\s*$/) || [])[1] || '';   // 바탕조정재(○○)의 ○○
function inKnown() {   // 고르기 단추: 서버 설정과 최근 적은 것
  const out = inSet().filter((x, i, l) => l.findIndex(y => y.n === x.n) === i), seen = new Set(out.map(x => x.n));
  for (const x of JN().ins) if (!seen.has(x.item)) { seen.add(x.item); out.push({ n: x.item, u: x.unit, m: x.maker || '', k: inKind(x), f: [], more: false }); }
  return out;
}
const inKd = () => GI.kind = GI.kind || (IN_KIND.find(x => inKnown().some(y => y.k === x[0])) || IN_KIND[5])[0];
const inOrig = () => GI.id && JN().ins.find(x => x.id === GI.id);
function inRow() {   // 적은 칸 → {row} 또는 {why}. 같은 내용을 다시 보내면 같은 번호(두 번 안 들어감)
  const day = GI.date || kstToday(), q = qtyOf(String(GI.qty).trim()), item = GI.item.trim(), o = inOrig();
  if (day > kstToday() || day < DAY_MIN) return { why: '들어온 날은 오늘까지에서 골라 주세요.' };
  if (!item && !String(GI.qty).trim()) return { why: '' }; if (!item) return { why: '들어온 것을 골라 주세요.' }; if (!GI.fac) return { why: '어느 공장에 들어왔는지 골라 주세요.' };
  if (q == null || q > 1e7) return { why: GI.ask && !String(GI.qty).trim() ? '업무비서에 수량이 없어요. 들어온 수량을 적어 주세요.' : '수량은 0보다 큰 숫자로 적어 주세요.' }; if (!GI_UNIT.includes(GI.unit)) return { why: '단위를 골라 주세요.' };
  const row = { day, factory: GI.fac, item, maker: GI.maker.trim(), qty: q, unit: GI.unit, memo: GI.memo.trim(), kind: inKd() }; if (GI.id) return { row: { id: GI.id, ...row }, same: !!o && Object.keys(row).every(k => k === 'kind' ? inKind(o) === row.kind : k === 'qty' ? Number(o.qty) === q : (o[k] || '') === row[k]) };
  const k = JSON.stringify(row); return { row: { id: GI.ids[k] = GI.ids[k] || newId(), ...row } };
}
const inQty = x => x.qty == null ? '수량 없음' : `${Number(x.qty).toLocaleString('ko-KR')}${x.unit || ''}`, inText = x => `${Ship.md(x.day)} ${x.factory ? facName(x.factory) : '공장 모름'} · ${x.item} ${inQty(x)}${x.maker ? ` · ${x.maker}` : ''}`;
function inHint() {   // 보이기만 함(지대및액상입고대장: 5,000장 = 1PLT, 1말 = 20kg / 생산일보: 20kg = 1포)
  const q = qtyOf(String(GI.qty).trim()), k = inKd(), r = (v, u) => `${(Math.round(v * 100) / 100).toLocaleString('ko-KR')}${u}`; if (!q) return '';
  return k === '지대' && GI.unit === '장' ? r(q / 5000, ' PLT') : k === '액상' && GI.unit === '말' ? r(q * 20, 'kg') : k === '바탕조정재' && GI.unit === 'kg' ? r(q / 20, '포') : '';
}
function inLineHtml() {
  const { row, why, same } = inRow(), o = inOrig(), was = o ? `<div class="lb">지금 적힌 것: ${esc(inText(o))}${o.memo ? ` · ${hotT(o.memo)}` : ''}</div>` : ''; if (!row) return was + (why ? `<div class="warn">${esc(why)}</div>` : '<div class="lb">위에서 고르고 수량을 적어 주세요.</div>');
  if (GI.id && !o) return '<div class="warn">그 사이 지워진 입고예요. [그만두기]를 눌러 주세요.</div>'; if (same) return was + '<div class="lb">고칠 곳을 바꾸면 저장할 수 있어요.</div>';
  const dup = !GI.id && JN().ins.some(x => x.day === row.day && x.factory === row.factory && x.item === row.item), h = inHint();
  return `${was}<div class="good" id="insum">${esc(inText(row))}${h ? ` <small>(${esc(h)})</small>` : ''}</div>${dup ? '<div class="warn">이날 이미 적은 줄이 아래에 있어요. 더 들어온 것이면 그대로 적으세요.</div>' : ''}${farDay(row.day)}${JN().since && row.day < JN().since ? `<div class="warn">${Ship.md(JN().since)} 전의 일지는 저절로 안 바뀌어요. 일지는 [장부] &gt; 일지의 [칸 고치기]로 고치세요.</div>` : ''}`;
}
const inFacC = f => `f${Object.keys(Ship.CFG.FACTORY || {}).indexOf(f) + 1}`, inCan = () => { const r = inRow(); return !!r.row && !r.same && !(GI.id && !inOrig()); };
function inPicks() {   // 고른 종류의 품목 단추
  const k = inKd(), facs = Object.keys(Ship.CFG.FACTORY || {}), all = inKnown().map((x, i) => ({ ...x, i })).filter(x => x.k === k), own = `<button class="fc dash ${GI.own ? 'on' : ''}" data-a="inown" aria-pressed="${GI.own}">직접 적기</button>`;
  const btn = (x, f, t) => { const on = !GI.own && GI.item === x.n && (!f || GI.fac === f); return `<button class="fc ${on ? 'on' : ''}" data-a="inpick" data-v="${x.i}" ${f ? `data-f="${esc(f)}"` : ''} aria-pressed="${on}">${esc(t || x.n)}</button>`; };
  if (k === '지대') return `<div class="inb">${facs.map(f => {
    const l = all.filter(x => !x.f.length || x.f.includes(f)), more = l.filter(x => x.more), open = IV.open[f] || more.some(x => x.n === GI.item && GI.fac === f), t = x => x.n.replace(/\s*지대(?=\(|$)/, '');
    return `<div class="inx ${inFacC(f)}" role="group" aria-label="${esc(facName(f))} 지대"><b>${esc(facName(f))}<small>${facName(f) === f ? '' : esc(f)}</small></b><div class="chips">${l.filter(x => !x.more || open).map(x => btn(x, f, t(x))).join('')}${more.length ? `<button class="fc dash" data-a="inopen" data-f="${esc(f)}" aria-expanded="${!!open}">다른 지대 ${open ? '▴' : '▾'}</button>` : ''}</div></div>`;
  }).join('')}</div><div class="chips">${own}</div>`;
  if (k === '바탕조정재' && all.length) return `<div class="inb">${all.map(x => { const w = inWho(x.n), z = w && inLast(x.n, w); return `<div class="inx" role="group" aria-label="${esc(w || x.n)}"><b>${esc(w || x.n)}</b><div class="chips">${btn(x)}</div>${z ? `<div class="lb">마지막 입고 ${Ship.md(z.day)} · ${z.q.toLocaleString('ko-KR')}kg (${(z.q / 20).toLocaleString('ko-KR')}포)</div>` : ''}</div>`; }).join('')}</div><div class="chips">${own}</div>`;
  return all.length ? `<div class="chips" role="group" aria-label="들어온 것 고르기">${all.map(x => btn(x)).join('')}${k === '기타' ? '' : own}</div>` : '';
}
const inBook = w => { const b = book2(); return b && b.name.startsWith(w) ? 'b2' : String((putCfg().companies || [])[0] || '').startsWith(w) ? 'a2' : ''; };
function inLast(item, w) {   // 바탕조정재의 마지막 입고: 앱에 적은 것과 생산일보(읽어 둔 것) 가운데 늦은 날. 못 읽으면 앱 것만
  const l = JN().ins.filter(x => x.item === item && x.unit === 'kg').map(x => ({ day: x.day, q: Number(x.qty) })), m = BX.bk[inBook(w)];
  if (m && m.book) for (const n of m.book.names.filter(x => /바탕조정재/.test(x))) for (const r of (bxRows(m, n) || { rows: [] }).rows) if (r.day && r.i > 0) l.push({ day: r.day, q: r.i });
  return l.sort((a, b) => a.day < b.day ? 1 : -1)[0] || null;
}
async function inLastLoad() {   // 바탕조정재 칸을 열 때만 생산일보를 읽음(이미 읽었으면 그대로)
  if (!window.BookRead) return; try { if (!SK.list) await skList(); for (const t of new Set(inKnown().filter(x => x.k === '바탕조정재').map(x => inBook(inWho(x.n))).filter(Boolean))) await bkRead(t); } catch (e) { return; } if ($('inpicks') && inKd() === '바탕조정재') $('inpicks').innerHTML = inPicks();
}
function inForm() {
  const facs = Object.keys(Ship.CFG.FACTORY || {}), k = inKd(), name = GI.own || k === '기타' || (GI.item && !inKnown().some(x => x.k === k && x.n === GI.item)); if (!facs.includes(GI.fac)) GI.fac = GI.ask || GI.id ? '' : facs[0] || '';
  const f = (k, l, more, hide) => `<div class="fm" ${hide ? 'hidden' : ''}><label for="in_i${k}">${l}</label><input id="in_i${k}" data-in="${k}" autocomplete="off" value="${esc(GI[k])}" ${more}></div>`, sub = x => x[0] !== '바탕조정재' ? x[1] : inKnown().filter(y => y.k === x[0]).map(y => inWho(y.n)).filter(Boolean).join(' / ') || '회사별';
  const facRow = k === '지대' && !GI.own && !(GI.item && name) ? '<div class="lb">공장 칸 안의 지대를 누르면 공장까지 함께 골라져요.</div>' : `<div class="chips" role="group" aria-label="들어온 공장">${facs.map(x => `<button class="fc ${GI.fac === x ? 'on' : ''}" data-a="infac" data-v="${esc(x)}" aria-pressed="${GI.fac === x}">${esc(facName(x))}</button>`).join('')}</div>`;
  return `${GI.ask ? `<div class="lb" id="infrom">업무비서에 적힌 것: ${esc(GI.ask.src)}</div>` : ''}<div class="ink" role="group" aria-label="입고 종류">${IN_KIND.map(x => `<button class="${k === x[0] ? 'on' : ''}" data-a="inkind" data-v="${x[0]}" aria-pressed="${k === x[0]}">${['바탕조정재', '기타'].includes(x[0]) ? x[0] : x[0] + ' 입고'}<small>${esc(sub(x))}</small></button>`).join('')}</div>
  <div class="in22"><div class="fm"><label for="in_idate">들어온 날</label><input id="in_idate" data-in="date" type="date" max="${kstToday()}" value="${esc(GI.date || kstToday())}"></div>${facRow}</div>
  <div id="inpicks">${inPicks()}</div>${f('item', '들어온 것', 'maxlength="80" placeholder="들어온 것의 이름"', !name)}
  <div class="in22"><div class="fm"><label for="in_iqty">수량</label><div class="inq"><input id="in_iqty" data-in="qty" inputmode="decimal" autocomplete="off" class="mono" value="${esc(GI.qty)}"><select id="in_iunit" data-in="unit" aria-label="단위"><option value="">단위</option>${GI_UNIT.map(u => `<option ${GI.unit === u ? 'selected' : ''}>${u}</option>`).join('')}</select></div></div>
  ${f('maker', '업체', 'maxlength="60" placeholder="모르면 비워 두세요"')}</div>${f('memo', '비고', 'maxlength="100" placeholder="없으면 비워 두세요"')}
  <div id="inline" role="status">${inLineHtml()}</div><div class="insv"><button class="bt bp" id="insave" data-a="insave" ${inCan() ? '' : 'disabled'}>${GI.id ? '고친 내용 저장' : '입고 적기'}</button>${GI.id || GI.ask ? '<button class="bt" data-a="inquit">그만두기</button>' : ''}</div>`;
}
function setIn(e) { const t = e.target, k = t && t.dataset && t.dataset.in; if (!k) return; GI[k] = t.value; $('inline').innerHTML = inLineHtml(); $('insave').disabled = !inCan(); if (k === 'iitem' || k === 'item') xfDraw(); }
function inAsks() {   // 업무비서에서 온 입고 가운데 준이 볼 것
  if (inq().bad) return '<div class="cd" id="inasks"><b>업무비서에서 온 입고</b><div class="lb">업무비서 입고를 못 읽었어요. 아래에 적는 것은 그대로 됩니다.</div></div>'; const l = inq().asks; if (!l.length) return '';
  const b = (x, a, t, c = '') => `<button class="bt sm ${c}" data-a="${a}" data-d="${esc(x.task)}" data-k="${esc(x.key)}" data-v="${esc(t)}">${esc(t)}</button>`, day = x => (x.now || x.base || {}).day, what = v => v ? `${esc(v.item)} <b>${esc(inQty(v))}</b>` : '';
  const row = x => {
    const n = x.now || {}, m = x.mine || {}, dup = x.ask === '새것' && x.in_id;
    const t = x.ask === '예정' ? `<div class="lb">들어올 예정 · ${n.factory ? esc(facName(n.factory)) : '공장 모름'}</div>` : x.ask === '새것' ? `<div class="lb">${n.factory ? esc(facName(n.factory)) : '공장 모름'}${x.src && x.src !== x.raw ? ` · 원문: ${esc(x.src)}` : ''}</div>${dup ? `<div class="inw">이미 적은 ${esc(inText(m))} 과 같은 것 같아요.</div>` : (x.why || []).length ? `<div class="inw">${esc(x.why.filter(t => t !== '수량 없음' || x.why.length > 1).join(' · ') || '수량을 적어 주세요')}</div>` : ''}`
      : x.ask === '다름' ? `<div class="inw">업무비서가 바뀌었는데 앱에서도 고친 줄이에요.</div><div class="lb">업무비서: ${esc(inText({ ...m, ...n, maker: '' }))}<br>앱: ${esc(inText(m))}</div>` : x.ask === '지운 것' ? `<div class="inw">앱에서 지운 입고인데 업무비서 내용이 바뀌었어요.</div><div class="lb">업무비서: ${esc(inText({ ...m, ...n, maker: '' }))}</div>` : `<div class="inw">업무비서에서 취소되거나 빠졌는데, 앱에서 고친 줄이라 그대로 뒀어요.</div><div class="lb">앱: ${esc(inText(m))}</div>`;
    const bs = x.ask === '새것' ? (dup ? b(x, 'inans', '같은 것', 'bp') + b(x, 'intake', '따로 적기') : b(x, 'intake', '적기', 'bp')) + b(x, 'inans', '안 적기') : x.ask === '예정' ? '' : b(x, 'inans', '업무비서대로', 'bp') + b(x, 'inans', '앱 그대로');
    return `<div class="inaq ${x.ask === '예정' ? 'lat' : ''}" data-ask="${esc(x.ask)}"><span class="dt">${Ship.md(day(x))}</span><div>${what(x.ask === '새것' || x.ask === '예정' ? n : m)}${t}</div><div class="chips">${bs}</div></div>`;
  };
  const n = inqN(); return `<div class="cd" id="inasks"><div class="pvt"><b>업무비서에서 온 입고</b><span class="lb">${n ? `확인할 것 ${n}개` : '들어올 예정'}</span></div>${l.filter(x => x.ask !== '예정').concat(l.filter(x => x.ask === '예정')).map(row).join('')}</div>`;
}
const inMin = () => { const d = addDay(kstToday(), -399), m = d.slice(0, 7); return d.slice(8) === '01' ? m : monOf(m, 1); }, monOf = (m, n) => { const [y, k] = m.split('-').map(Number), t = y * 12 + k - 1 + n; return `${Math.floor(t / 12)}-${String(t % 12 + 1).padStart(2, '0')}`; };   // 서버가 주는 400일 안에서 온전한 달만
function inList() {
  const k = inKd(), xs = JN().ins; if (!xs.length) return LAY ? '<b>적은 입고</b><div class="lb">아직 없어요.</div>' : '';
  const l0 = IV.all ? xs : xs.filter(x => inKind(x) === k), now = kstToday().slice(0, 7), mon = IV.mon || (l0.reduce((a, x) => x.day > a ? x.day : a, '') || now).slice(0, 7), l = l0.filter(x => x.day.slice(0, 7) === mon), sum = new Map();
  if (!IV.all) for (const x of l) { const n = k === '지대' ? facName(x.factory) : k === '바탕조정재' ? inWho(x.item) || x.item : x.item, id = n + '|' + x.unit, o = sum.get(id) || { n, u: x.unit, q: 0, c: k === '지대' ? inFacC(x.factory) : '' }; o.q += Number(x.qty); sum.set(id, o); }
  const from = x => x.id in inq().from ? `<span class="chip">${inq().from[x.id] ? '업무비서 · 고침' : '업무비서'}</span>` : '', bt = x => `<span class="inbt"><button class="bt sm" data-a="inedit" data-d="${esc(x.id)}" ${GI.id === x.id ? 'disabled' : ''}>${GI.id === x.id ? '고치는 중' : '고치기'}</button><button class="bt sm ${GI.off === x.id ? 'br' : ''}" data-a="${GI.off === x.id ? 'indrop' : 'inask'}" data-d="${esc(x.id)}">${GI.off === x.id ? '정말 지우기' : '지우기'}</button></span>`;
  const fac = x => `<span class="inf ${inFacC(x.factory)}">${esc(facName(x.factory))}</span>`, md = x => `${+x.day.slice(5, 7)}/${+x.day.slice(8)}`;
  const rows = LAY ? `<table class="intb"><thead><tr><th>날짜</th><th>공장</th><th>들어온 것</th><th class="n">수량</th><th class="mk">업체</th><th></th></tr></thead><tbody>${l.map(x => `<tr data-in-id="${esc(x.id)}" class="${GI.id === x.id ? 'on' : ''}"><td>${md(x)}</td><td>${fac(x)}</td><td><b>${esc(x.item)}</b> ${from(x)}${x.maker ? `<div class="lb mks">${esc(x.maker)}</div>` : ''}${x.memo ? `<div class="lb">${hotT(x.memo)}</div>` : ''}</td><td class="n">${esc(inQty(x))}</td><td class="mk">${esc(x.maker || '')}</td><td class="n">${bt(x)}</td></tr>`).join('')}</tbody></table>`
    : l.map(x => `<div class="dyi" data-in-id="${esc(x.id)}"><div class="inr"><b>${esc(x.item)} ${esc(inQty(x))}</b>${from(x)}</div><div class="lb">${md(x)} · ${fac(x)}${x.maker ? ` · ${esc(x.maker)}` : ''}${x.memo ? ` · ${hotT(x.memo)}` : ''}</div><div class="chips">${bt(x)}</div></div>`).join('');
  const tot = [...sum.values()].sort((a, b) => a.c < b.c ? -1 : a.c > b.c ? 1 : 0);
  return `<div class="inh"><b>${+mon.slice(5)}월 ${IV.all ? '모든' : esc(k)} 입고</b><span class="lb">${l.length}줄</span><span class="inm"><button class="bt sm" data-a="inmon" data-v="${monOf(mon, -1)}" aria-label="앞 달" ${mon <= inMin() ? 'disabled' : ''}>◀</button><button class="bt sm" data-a="inmon" data-v="${monOf(mon, 1)}" aria-label="다음 달" ${mon >= now ? 'disabled' : ''}>▶</button></span><span class="chips" role="group" aria-label="보기"><button class="fc ${IV.all ? '' : 'on'}" data-a="inall" data-v="" aria-pressed="${!IV.all}">${esc(k)}</button><button class="fc ${IV.all ? 'on' : ''}" data-a="inall" data-v="1" aria-pressed="${IV.all}">전체</button></span></div>
  ${sum.size ? `<div class="ints">${tot.map(o => `<div class="${o.c}"><small>${esc(o.n)}</small><b>${o.q.toLocaleString('ko-KR')}${esc(o.u)}</b></div>`).join('')}</div>` : ''}${l.length ? rows : '<div class="lb">이달에 적은 것이 없어요.</div>'}`;
}
const jnTitle = x => `일일${x.file} ${x.sheet}`;
function jnRow(x) {
  const s = x.status, bad = ['확인 필요', '실패'].includes(s) || jnLate(x), why = (x.reasons || []).map(t => `<div>${esc(t)}</div>`).join('');
  const t = jnLate(x) ? '기다린 지 하루가 지나도 못 적었어요. 노트북에서 그 엑셀이 열려 있는지 봐 주세요.' : s === '대기' ? '노트북이 5분마다 확인해서 적어요' : s === '교체중' ? '노트북이 적는 중' : s === '이미 있음' ? '이미 있는 시트라 그대로 뒀어요' : s === '사본만' ? '시험: 사본에만 적었어요' : s === '들어감' ? `일지에 적었어요 · ${tm(x.updated_at)}` : '일지는 그대로예요.';
  const b = (x.view && ['들어감', '사본만'].includes(s) ? dayBtn(x, 'jnview', '미리보기 · 엑셀') : '') + (['확인 필요', '실패', '사본만', '대기', '이미 있음'].includes(s) || s === '들어감' && JN().mode === '실제' ? dayBtn(x, 'jnr', '다시 해 보기') : '') + jnEdit(x);
  return `<div class="dyi${bad ? ' bad' : ''}" data-jn="${esc(x.id)}"><div class="top"><b>${esc(jnTitle(x))}</b><span class="chip ${['들어감', '이미 있음'].includes(s) ? 'ok' : bad ? 'am' : ''}" style="margin-left:auto">${esc(s === '들어감' ? '적음' : stWord(s))}</span></div><div class="${bad ? 'warn' : 'lb'}">${bad ? why + t : t + why}</div>${b ? `<div class="chips">${b}</div>` : ''}</div>`;
}
function jnList() {
  const xs = JN().rows, live = xs.filter(x => ['확인 필요', '실패', '교체중', '대기'].includes(x.status)), done = xs.filter(x => !live.includes(x)), show = GI.all ? done : done.slice(0, 2);
  return `${JN().mode === '시험' ? '<div class="lb">시험 모드: 사본에만 적고 원본 일지는 그대로 둬요.</div>' : ''}${live.concat(show).map(jnRow).join('') || '<div class="lb">아직 자동으로 적은 일지가 없어요. 업무비서에서 출고가 모두 완료되면 바로, 나머지는 오후 5시에 적어요.</div>'}${done.length > 2 ? `<button class="bt sm" data-a="jnmore" aria-expanded="${GI.all}">${GI.all ? '접기' : `끝난 것 ${done.length}개 모두 보기`}</button>` : ''}`;
}
function inCard() {
  if (mpView()) { setTimeout(() => { mpDraw(); mpLoad(); }, 0); return mpBox(); }
  if (D.jnBad && vcView()) { setTimeout(() => vcLoad(), 0); return vcBox(); }
  if (D.jnBad) return '<div class="cd" id="incard"><b>오늘 입고</b><div class="lb">입고 적은 것을 못 읽었어요. 잠시 뒤 다시 열어 주세요.</div></div>';
  const t = GI.id ? '입고 고치기' : GI.ask ? '업무비서 입고 적기' : '입고 적기';
  if (vcView()) { setTimeout(() => vcLoad(), 0); return vcBox(); }
  return !jnOn() ? '' : `<div class="in0">${cmpCard()}<div id="inbox">${inAsks()}</div>${LAY ? `<div class="in2" id="incard"><div class="cd ${GI.id || GI.ask ? 'edt' : ''}"><b>${t}</b>${inForm()}</div><div class="cd" id="inlist">${inList()}</div></div>` : `<div class="cd ${GI.id || GI.ask ? 'edt' : ''}" id="incard"><b>${t}</b>${inForm()}<div id="inlist">${inList()}</div></div>`}</div>`;
}
function jnCard() {
  if (D.jnBad) return '<div class="cd" id="jncard"><b>일일생산일지 · 일일업무일지</b><div class="lb">일지 상태를 못 읽었어요. 잠시 뒤 다시 열어 주세요.</div></div>';
  return !jnOn() ? '' : foldBox('jn', 'jncard', '일지 자동 입력', `<div id="jnlist">${jnList()}</div>`);
}
const jnHome = () => { const n = jnStuck().length; return n ? `<div id="homejn">${tdl('data-a="ingo" data-v="jn"', `일지에서 확인할 것 ${n}건`)}</div>` : ''; };
function drawJournals() { if ($('inbox')) $('inbox').innerHTML = inAsks(); if ($('inlist')) $('inlist').innerHTML = inList(); if ($('jnlist')) $('jnlist').innerHTML = jnList(); foldDraw('jn'); drawBar(); }   // 적는 칸은 안 건드림
const inHold = o => { const k = GI.id || GI.ask ? GI.keep : { ...GI, off: null }; GI = { ...GI0(), all: GI.all, ...o, keep: k }; render(); const t = $('incard'); if (t && t.scrollIntoView) t.scrollIntoView({ block: 'start' }); const q = $('in_iqty'); if (q && (o.ask || LAY)) q.focus({ preventScroll: true }); };   // 적던 것은 간직했다가 되살림
const inBack = () => { GI = GI.keep ? { ...GI.keep, all: GI.all } : { ...GI0(), fac: GI.fac, kind: GI.kind, date: GI.date, all: GI.all }; };
async function jnClick(a, b) {
  if (a === 'infac') { GI.fac = b.dataset.v; render(); return; }
  if (a === 'inkind') { const k = b.dataset.v; if (k !== inKd()) { if (!GI.id && !GI.ask) Object.assign(GI, { item: '', unit: '', maker: '' }); Object.assign(GI, { kind: k, own: false }); IV.mon = ''; } render(); if (k === '바탕조정재') inLastLoad(); return; }
  if (a === 'inpick') { const x = inKnown()[+b.dataset.v], f = b.dataset.f || (x.f.length === 1 ? x.f[0] : ''); Object.assign(GI, { item: x.n, unit: GI_UNIT.includes(x.u) ? x.u : '', maker: x.m, own: false }); if (f) GI.fac = f; render(); const q = $('in_iqty'); if (q) q.focus(); return; }
  if (a === 'inown') { GI.own = !GI.own; if (GI.own) GI.item = ''; render(); const q = $('in_iitem'); if (q && GI.own) q.focus(); return; }
  if (a === 'inopen') { IV.open[b.dataset.f] = !IV.open[b.dataset.f]; $('inpicks').innerHTML = inPicks(); return; }
  if (a === 'inmon') { IV.mon = b.dataset.v; drawJournals(); return; } if (a === 'inall') { IV.all = !!b.dataset.v; IV.mon = ''; drawJournals(); return; }
  if (a === 'jnmore') { GI.all = !GI.all; drawJournals(); return; }
  if (a === 'inask') { GI.off = b.dataset.d; drawJournals(); return; }
  if (a === 'inedit') { const x = JN().ins.find(y => y.id === b.dataset.d); if (!x) { await refresh(); return; } inHold({ id: x.id, at: x.at, date: x.day, fac: x.factory, kind: inKind(x), item: x.item, qty: Number(x.qty).toLocaleString('ko-KR', { maximumFractionDigits: 6 }), unit: x.unit, maker: x.maker || '', memo: x.memo || '' }); return; }
  if (a === 'inquit') { inBack(); render(); return; }
  if (a === 'intake' || a === 'inans') {
    const x = inq().asks.find(y => y.task === b.dataset.d && y.key === b.dataset.k); if (!x) { await refresh(); return; } const n = x.now || {}, s = inSet().find(y => y.n === n.item);
    if (a === 'intake') { inHold({ ask: { task: x.task, key: x.key, look: x.look, src: x.src || x.raw }, date: n.day > kstToday() ? '' : n.day, fac: n.factory || '', kind: (s && s.k) || x.kind || '', item: n.item || '', qty: n.qty == null ? '' : Number(n.qty).toLocaleString('ko-KR', { maximumFractionDigits: 6 }), unit: n.unit || (s && s.u) || '', maker: (s && s.m) || x.maker || '', own: !s }); return; }
    b.disabled = true; await act(() => API.inTask(x.task, x.key, b.dataset.v, x.look, null)); if (!msg) toast({ '안 적기': '안 적기로 했어요.', '같은 것': '이미 적은 것과 이었어요.', '업무비서대로': '업무비서대로 했어요.', '앱 그대로': '앱에 적은 대로 뒀어요.' }[b.dataset.v] || '했어요.'); return;
  }
  if (a === 'insave') {
    const { row } = inRow(); if (!row || !inCan()) return; b.disabled = true; b.textContent = '적는 중…'; const me = GI, ed = me.id, q = me.ask;
    await act(async () => { if (ed) await API.inEdit(ed, row, me.at); else if (q) await API.inTask(q.task, q.key, '적기', q.look, row); else await API.inAdd([row]); if (GI === me) { if (ed || q) inBack(); else GI = { ...GI0(), all: GI.all, fac: GI.fac, date: GI.date, kind: GI.kind }; } IV.mon = ''; });
    if (msg && GI === me) { const o = ed && JN().ins.find(x => x.id === ed), z = q && inq().asks.find(x => x.task === q.task && x.key === q.key); if (o) GI.at = o.at; if (z) GI.ask = { ...q, look: z.look, src: z.src || z.raw }; render(); }   // 그 사이 바뀐 것은 새 내용을 보이고, 다시 누르면 저장됨
    if (!msg) toast(ed ? '고쳤어요. 일지에도 저절로 맞춰져요.' : '입고를 적었어요. 일지에 저절로 들어가요.'); return;
  }
  if (a === 'indrop') { b.disabled = true; GI.off = null; const id = b.dataset.d; await act(async () => { await API.inDrop(id); if (GI.id === id) inBack(); }); if (!msg) toast('지웠어요.'); return; }
  const x = JN().rows.find(y => y.id === b.dataset.d); if (!x) { await refresh(); return; }
  if (a === 'jnview') { await openPutView(null, x); return; }
  b.disabled = true; await act(() => API.journalAsk(x.id)); if (!msg) toast('다시 걸었어요.');
}
// ---- 운반비(설계 41): 배차된 건을 노트북이 월별 운반비 장부에 적음. 금액은 안 적음 ----
const FR = () => D.fr || { mode: '끔', rows: [] }, GF0 = () => ({ id: null, no: '', tons: '', sub: '' }), FR_BAD = ['확인 필요', '실패'];
let GF = GF0(), FR_ALL = false;
async function loadFreights() { try { const r = await API.freights(); D.fr = { mode: r.mode, since: r.since, rows: r.rows || [] }; D.frBad = false; } catch (e) { D.frBad = true; } }   // SQL 026 없음 포함: 나머지 화면은 그대로
const frOn = () => !D.frBad && FR().mode !== '끔', frStuck = () => frOn() ? FR().rows.filter(x => FR_BAD.includes(frSt(x))) : [];
const frCar = x => x.car && x.car.no ? [x.car] : ((x.cars || {}).state === '완료' && (x.cars.cars || []).filter(c => /\d{4}\s*$/.test(c.plate || '')).map(c => ({ no: c.plate, tons: c.tons }))) || [];
const frSt = x => x.slip === false && !['들어감', '사본만', '이미 있음', '교체중'].includes(x.status) ? '출고증 기다림' : x.status && x.status !== '대기' ? x.status : !frCar(x).length ? '배차 기다림' : '적을 차례';
const frTitle = x => `${Ship.md(x.load_date)} ${x.company || '회사 미정'} · ${x.no || (/^\S+-\d+$/.test(x.site_name || '') ? x.site_name : (x.dest_addr || '하차지 미정').split(' ').slice(0, 2).join(' '))}`;
const frPast = x => x.load_date < kstToday(), frWaitSt = x => !x.cars || frPast(x) ? '배차 기다림' : x.cars.asked ? '차량 답 기다림' : '배차 전';   // 배차 전인 건은 여기서 적을 것이 없음(설계 41 11절). x.cars 가 없으면 업무비서에 없는 건
const frTons = t => /^\d+(\.\d+)?$/.test(t) ? t + '톤' : t;
function frCheck() {   // 적은 차량 → {car} 또는 {why}
  const no = GF.no.replace(/\s/g, ''), tons = GF.tons.trim(), sub = GF.sub.trim();
  if (no && !/\d{4}$/.test(no)) return { why: '차량번호는 끝 네 자리 숫자까지 적어 주세요.' }; if (tons && !/^\d+(\.\d+)?\s*(톤|축)?$/.test(tons)) return { why: '톤수는 25, 5, 3.5, 5축처럼 적어 주세요.' };
  return { car: { no, tons, sub } };
}
function frForm(x) {
  const c = frCheck(), f = (k, l, ph, more) => `<div class="fm"><label for="fr_${k}">${l}</label><input id="fr_${k}" data-fr="${k}" autocomplete="off" value="${esc(GF[k])}" placeholder="${ph}" ${more}></div>`;
  return `<div id="frform">${f('no', '차량번호', '예: 12가3456 또는 3456', 'maxlength="20"')}${f('tons', '차 톤수', '예: 25, 5, 3.5, 5축', 'maxlength="10"')}${f('sub', '세부 업체', '모르면 비워 두세요', 'maxlength="20"')}
  <div id="frmsg" role="status">${c.why ? `<div class="warn">${esc(c.why)}</div>` : '<div class="lb">모두 비우고 저장하면 업무비서 배차를 그대로 써요.</div>'}</div><div class="chips"><button class="bt sm bp" id="frsave" data-a="frsave" data-d="${esc(x.id)}" ${c.why ? 'disabled' : ''}>저장</button><button class="bt sm" data-a="froff">취소</button></div></div>`;
}
function setFreight(e) { const t = e.target, k = t && t.dataset && t.dataset.fr; if (!k) return; GF[k] = t.value; const c = frCheck(); $('frmsg').innerHTML = c.why ? `<div class="warn">${esc(c.why)}</div>` : ''; $('frsave').disabled = !c.car; }
function frRow(x) {
  const s = frSt(x), bad = FR_BAD.includes(s), wait = s === '배차 기다림', cars = frCar(x), out = (x.cars || {}).out || [], pick = bad && cars.length > 1, mine = !!(x.car && x.car.no), why = (x.reasons || []).map(t => `<div>${esc(t)}</div>`).join('');
  const t = wait ? !x.cars ? '업무비서에 없는 건이라 차량을 적어 주셔야 운반비에 적어요' : frPast(x) ? '상차일이 지났는데 업무비서에 차량이 없어요. 업무비서에 넣으면 저절로 적어요' : `${x.cars.asked ? '업무비서에서 배차를 요청했어요. ' : ''}업무비서에 차량이 정해지면 저절로 적어요. 여기서 적을 것은 없어요`
    : s === '출고증 기다림' ? '업무비서에서 출고증을 보내면 저절로 적어요' : s === '적을 차례' ? '노트북이 5분마다 확인해서 적어요. 송장번호가 아직 없으면 상차일 오후 5시까지 기다려요' : s === '교체중' ? '노트북이 적는 중' : s === '이미 있음' ? '이미 적혀 있어서 그대로 뒀어요' : s === '사본만' ? '시험: 사본에만 적었어요' : s === '들어감' ? `운반비 장부에 적었어요 · ${tm(x.updated_at)}` : '';
  const big = bad || wait && (!x.cars || frPast(x)), form = GF.id === x.id;   // 차량 칸은 꼭 필요한 건에만 단추로
  const b = (x.view && ['들어감', '사본만'].includes(s) ? dayBtn(x, 'frview', '미리보기 · 엑셀') : '') + (pick ? cars.map(c => `<button class="bt sm bp" data-a="frpick" data-d="${esc(x.id)}" data-n="${esc(c.no)}">${esc(c.no)}</button>`).join('') : '')
    + (big && !form ? dayBtn(x, 'frcar', cars.length ? pick ? '다른 차' : '차량 고치기' : '차량 적기') : '') + (['확인 필요', '실패', '사본만', '이미 있음'].includes(s) ? dayBtn(x, 'frr', '다시 해 보기') : '') + (!big && !form && s !== '출고증 기다림' && !(wait && x.cars) ? dayBtn(x, 'frcar', '차량이 달라요', 'sm frq') : '');
  return `<div class="dyi${bad ? ' bad' : ''}" data-frid="${esc(x.id)}"><div class="top"><b>${esc(frTitle(x))}</b><span class="chip ${['들어감', '이미 있음'].includes(s) ? 'ok' : bad ? 'am' : ''}" style="margin-left:auto">${esc(s === '들어감' ? '적음' : wait ? frWaitSt(x) : stWord(s))}</span></div>
  ${cars.length ? `<div class="lb">차량 ${cars.map(c => esc(c.no + (c.tons ? ` · ${frTons(c.tons)}` : ''))).join(', ')} (${mine ? '앱에서 적음' : '업무비서 배차'})</div>` : ''}${out.length && !mine ? `<div class="lb">${esc(out.join(', '))}은(는) 다른 건의 차로 보여 뺐어요</div>` : ''}<div class="${bad ? 'warn' : 'lb'}">${bad ? why : t + why}</div>${b ? `<div class="chips">${b}</div>` : ''}${form ? frForm(x) : ''}</div>`;
}
function frList() {
  const xs = FR().rows, live = xs.filter(x => !['들어감', '사본만', '이미 있음'].includes(x.status)).sort((a, b) => FR_BAD.includes(b.status) - FR_BAD.includes(a.status)), done = xs.filter(x => !live.includes(x)), show = FR_ALL ? done : done.slice(0, 3);
  return `${FR().mode === '시험' ? '<div class="lb">시험 모드: 사본에만 적고 원본 장부는 그대로 둬요.</div>' : ''}<div class="lb">공급가액은 비워 둬요. ${edOn() ? '월말에 아래 표의 공급가액 칸을 눌러 적으면 돼요.' : '월말에 엑셀에서 적어 주세요.'}</div>${live.concat(show).map(frRow).join('') || '<div class="lb">아직 운반비에 적을 건이 없어요.</div>'}${done.length > 3 ? `<button class="bt sm" data-a="frmore" aria-expanded="${FR_ALL}">${FR_ALL ? '접기' : `끝난 것 ${done.length}개 모두 보기`}</button>` : ''}`;
}
function frCard() {
  if (D.frBad) return '<div class="cd" id="frcard"><b>운반비</b><div class="lb">운반비 상태를 못 읽었어요. 잠시 뒤 다시 열어 주세요.</div></div>';
  return !frOn() ? '' : foldBox('fr', 'frcard', '운반비 자동 입력 · 차량', `<div id="frlist">${frList()}</div>`);
}
const frHome = () => { const n = frStuck().length; return n ? `<div id="homefr">${tdl('data-a="ingo" data-v="fr"', `운반비에서 확인할 것 ${n}건`)}</div>` : ''; };
function drawFreights() { if (GF.id && !D.frBad && !FR().rows.some(y => y.id === GF.id)) GF = GF0(); if ($('frlist') && !GF.id) $('frlist').innerHTML = frList(); foldDraw('fr'); drawBar(); }   // 차량을 적는 중이면 안 건드림
const frSave = async (x, car) => { await API.freightCar(x.id, car); if (FR_BAD.includes(x.status)) await API.freightAsk(x.id); };   // 물었던 건은 다시 걸어야 '적을 차례'가 됨
async function frClick(a, b) {
  if (a === 'frmore') { FR_ALL = !FR_ALL; $('frlist').innerHTML = frList(); return; }
  if (a === 'froff') { GF = GF0(); drawFreights(); return; }
  const x = FR().rows.find(y => y.id === b.dataset.d); if (!x) { GF = GF0(); await refresh(); return; }
  if (a === 'frview') { await openPutView(null, { ...x, fr: true }); return; }
  if (a === 'frpick') { const c = frCar(x).find(y => y.no === b.dataset.n); if (!c) return; b.disabled = true; await act(() => frSave(x, { no: c.no, tons: c.tons || '', sub: (x.car || {}).sub || '' })); if (!msg) toast('이 차로 정했어요. 노트북이 운반비에 적어요.'); return; }
  if (a === 'frcar') { const c = frCar(x)[0] || {}; GF = { id: x.id, no: c.no || '', tons: c.tons || '', sub: (x.car || {}).sub || '' }; $('frlist').innerHTML = frList(); foldDraw('fr'); const q = $('fr_no'); if (q) q.focus(); return; }
  if (a === 'frsave') {
    const c = frCheck(); if (!c.car) return; b.disabled = true; b.textContent = '저장 중…';
    await act(async () => { await frSave(x, c.car); GF = GF0(); }); if (!msg) toast('차량을 적었어요. 노트북이 운반비에 적어요.'); return;
  }
  b.disabled = true; await act(() => API.freightAsk(x.id)); if (!msg) toast('다시 걸었어요.');
}
// ---- 공장 출고내역(설계 44): 회사 출고내역에 들어간 그 공장 출고를 노트북이 공장 장부에 이어서 적음. 고치기·빼기도 따라감 ----
const PL = () => D.pl || { mode: '끔', rows: [] }, PL_FAC = '공주', PL_BAD = ['확인 필요', '실패'], PL_END = ['들어감', '이미 있음', '뺌', '사본만'];
let PL_ALL = false;
async function loadPlants() { try { const r = await API.plants(); D.pl = { mode: r.mode, since: r.since, rows: r.rows || [] }; D.plBad = false; } catch (e) { D.plBad = true; } }   // SQL 028 없음 포함: 나머지 화면은 그대로
const plOn = () => !D.plBad && PL().mode !== '끔', plStuck = () => plOn() ? PL().rows.filter(x => PL_BAD.includes(x.status)) : [];
const plName = () => `${facName(PL_FAC)} 출고내역`, plTitle = frTitle, plDid = x => x.act === 'cut' ? '장부에서 뺐' : x.act === 'fix' ? '장부를 고쳤' : '장부에 적었';
function plRow(x) {
  const s = x.status || '대기', bad = PL_BAD.includes(s), look = x.look || [], own = !!x.own, why = (x.reasons || []).map(t => `<div>${esc(t)}</div>`).join('');
  const t = s === '대기' ? '노트북이 5분마다 확인해서 적어요' : s === '교체중' ? '노트북이 적는 중' : s === '이미 있음' ? '장부에 직접 적은 줄이 있어서 그대로 뒀어요' : s === '사본만' ? `시험: 사본에만 해 봤어요` : `${plDid(x)}어요 · ${tm(x.updated_at)}`;
  const b = (x.view && ['들어감', '사본만', '뺌'].includes(s) ? dayBtn(x, 'plview', '미리보기 · 엑셀') : '') + (s === '확인 필요' && look.length ? dayBtn(x, 'plok', own ? '그래도 고치기' : '다른 건이니 넣기') : '')
    + (bad ? dayBtn(x, 'plmark', own ? '장부에서 직접 고쳤어요' : look.length ? '그 줄이 맞아요' : '직접 처리했어요') : '') + (bad || s === '사본만' ? dayBtn(x, 'plr', '다시 해 보기') : '');
  return `<div class="dyi${bad ? ' bad' : ''}" data-plid="${esc(x.id)}"><div class="top"><b>${esc(plTitle(x))}</b><span class="chip ${['들어감', '이미 있음', '뺌'].includes(s) ? 'ok' : bad ? 'am' : ''}" style="margin-left:auto">${esc(s === '들어감' ? '적음' : s === '대기' ? '적을 차례' : stWord(s))}</span></div>
  <div class="lb">${esc(jobItems(x))}${x.arrive_date ? ` · 도착 ${Ship.md(x.arrive_date)}` : ''}</div><div class="${bad ? 'warn' : 'lb'}">${bad ? '' : t}${why}${look.map(l => `<div>· ${esc(l)}</div>`).join('')}</div>${b ? `<div class="chips">${b}</div>` : ''}</div>`;
}
function plList() {
  const xs = PL().rows, live = xs.filter(x => !PL_END.includes(x.status)).sort((a, b) => PL_BAD.includes(b.status) - PL_BAD.includes(a.status)), done = xs.filter(x => !live.includes(x)), show = PL_ALL ? done : done.slice(0, 3);
  return `${PL().mode === '시험' ? '<div class="lb">시험 모드: 사본에만 적고 원본 장부는 그대로 둬요.</div>' : ''}<div class="lb">회사 출고내역에 들어간 건을 저절로 이어서 적어요. 장부에서 고치거나 빼면 여기도 따라가요.</div>${live.concat(show).map(plRow).join('') || '<div class="lb">아직 적을 건이 없어요.</div>'}${done.length > 3 ? `<button class="bt sm" data-a="plmore" aria-expanded="${PL_ALL}">${PL_ALL ? '접기' : `끝난 것 ${done.length}개 모두 보기`}</button>` : ''}`;
}
function plCard() {
  if (D.plBad) return `<div class="cd" id="plcard"><b>${esc(plName())}</b><div class="lb">상태를 못 읽었어요. 잠시 뒤 다시 열어 주세요.</div></div>`;
  return !plOn() ? '' : foldBox('pl', 'plcard', `${esc(plName())} 자동 입력`, `<div id="pllist">${plList()}</div>`);
}
const plHome = () => { const n = plStuck().length; return n ? `<div id="homepl">${tdl('data-a="ingo" data-v="pl"', `${esc(plName())}에서 확인할 것 ${n}건`)}</div>` : ''; };
function drawPlants() { if ($('pllist')) $('pllist').innerHTML = plList(); foldDraw('pl'); drawBar(); }
async function plClick(a, b) {
  if (a === 'plmore') { PL_ALL = !PL_ALL; drawPlants(); return; }
  const x = PL().rows.find(y => y.id === b.dataset.d); if (!x) { await refresh(); return; }
  if (a === 'plview') { await openPutView(null, { ...x, pl: true }); return; }
  b.disabled = true; await act(() => a === 'plok' ? API.plantOk(x.id, x.look) : a === 'plmark' ? API.plantMark(x.id) : API.plantAsk(x.id)); if (!msg) toast(a === 'plmark' ? '장부의 줄을 그대로 둬요.' : '다시 걸었어요. 노트북이 이어서 해요.');
}
// ---- 장부 미리보기·엑셀(설계 32): 노트북이 넣은 직후 엑셀 화면에서 읽어 올린 글자를 그대로 그림 ----
let LV = null, LV_N = 0;
const LV_NAME = { 월별: '월별 출고내역', 총출고: '총 출고내역', 현장: '현장 시트', 업체별: '업체별 출고내역', 생산일지: '일일생산일지', 업무일지: '일일업무일지' };
function putTable(p) {   // {sheet, title, cols:[[열, 너비]], rows:[{r, new, t, bg}], merge:[[r1,c1,r2,c2]]}
  const cs = p.cols.map(c => [...c[0]].reduce((n, x) => n * 26 + x.charCodeAt(0) - 64, 0)), rs = p.rows.map(x => x.r), skip = new Set(), span = {};
  for (const [r1, c1, r2, c2] of p.merge || []) {   // 보이는 줄·열만 세어 합침
    const R = rs.filter(r => r >= r1 && r <= r2), C = cs.filter(c => c >= c1 && c <= c2); if (!R.length || !C.length) continue;
    R.forEach(r => C.forEach(c => skip.add(r + ',' + c))); skip.delete(R[0] + ',' + C[0]); span[R[0] + ',' + C[0]] = ` rowspan="${R.length}" colspan="${C.length}"`;
  }
  const num = t => /^[-(]?[\d,.]+\)?$/.test(t), hex = b => /^[0-9a-f]{6}$/.test(b || '') ? ` style="background:#${b}"` : '';
  const line = (x, i) => { const g = i > 1 && x.r > rs[i - 1] + 1; return `<tr class="${i ? x.new ? 'lvnew' : '' : 'lvhd'}${g ? ' lvgap' : ''}"><th>${x.r}</th>${cs.map((c, k) => { const id = x.r + ',' + c, t = x.t[k] || ''; return skip.has(id) ? '' : `<td${span[id] || ''}${num(t) || (x.red || []).includes(k) ? ` class="${[num(t) ? 'n' : '', (x.red || []).includes(k) ? 'xred' : ''].filter(Boolean).join(' ')}"` : ''}${x.new && i ? '' : hex((x.bg || [])[k])}>${esc(t)}</td>`; }).join('')}</tr>`; };
  return `<div class="lvbox" tabindex="0"><table class="lvt"><colgroup><col style="width:34px">${p.cols.map(c => `<col style="width:${Math.min(320, Math.max(28, Math.round(c[1] * 1.33)))}px">`).join('')}</colgroup><tbody>${p.rows.map(line).join('')}</tbody></table></div>`;
}
const lvFile = (name, at) => { const d = new Date(at), z = n => String(n).padStart(2, '0'); return name.replace(/\.xlsx$/, '') + `_사본_넣은직후_${z(d.getMonth() + 1)}${z(d.getDate())}_${z(d.getHours())}${z(d.getMinutes())}.xlsx`; };
function drawPutView(body) {
  const j = LV.j, d = LV.d, x = d || putOf(j) || {}, r = x.result || {};
  $('sh').innerHTML = `${fsHead('장부 미리보기')}
  <div class="lb">${esc(d ? d.fx ? fixTitle(d) : d.fr ? frTitle(d) : d.pl ? plTitle(d) : d.file ? jnTitle(d) : dayTitle(d) : jobName(j))}${r.no && !d ? ` · ${esc(r.no)}` : ''} · ${x.status === '사본만' ? '시험: 사본에만 해 봄' : d ? d.fx ? d.act === '빼기' ? '장부에서 뺌' : '장부를 고침' : d.fr ? '운반비 장부에 적음' : d.pl ? `${plDid(d)}음` : d.file ? '일지에 적음' : '생산일보에 적음' : '장부에 넣음'}</div>
  ${body}
  <div class="btns"><button class="bt" data-a="close">닫기</button></div><div class="lb" id="shMsg" role="status"></div>`;
  $('sheet').classList.add('on');
}
async function openPutView(j, d, full) {   // d: 생산일보 줄이면 그 줄
  const n = ++LV_N, x = d || putOf(j), who = d || j; cur = { putview: who }; LV = { n, j, d }; fsSet(full ? 'direct' : ''); drawPutView('<div class="lb" id="lvwait">불러오는 중…</div>');
  const mine = () => LV && LV.n === n && cur && cur.putview === who;
  try {
    const v = await (d ? d.fx ? API.fixView(d.id) : d.fr ? API.freightView(d.id) : d.pl ? API.plantView(d.id) : d.file ? API.journalView(d.id) : API.dayView(d.id) : API.putView(j.id)); if (!mine()) return;
    if (!v) { drawPutView('<div class="warn" id="lverr">노트북이 아직 올리는 중이에요. 5분쯤 뒤에 다시 눌러 주세요. 장부에는 이미 들어갔어요.</div>'); return; }
    if (!isPhone() && BK.st !== 'ok') { await loadBooks(); if (!mine()) return; }   // 원본 자리를 알아야 [장부 열기]가 나옴. 못 읽으면 사본만
    LV.files = v.files || []; const opens = LV.files.map(f => { const b = bookNamed(f.name); return b ? openBtn('book', b.rel_path, '장부 열기 · ' + f.name.replace(/\.xlsx$/, '')) : ''; }).join(''); LV.at = (x && x.updated_at) || v.at;
    drawPutView(`${goBar('lvxl', Object.values(v.view || {}).map(p => p.sheet + ' 시트'), '넣은 모습')}
    ${opens ? `<div class="lvh"><b>장부를 고치려면</b></div><div class="lb">장부 폴더의 원본이 엑셀로 열려요. 고치고 저장한 뒤 닫으면 그대로 장부에 들어가요. ${OPEN_HERE}</div>${opens}` : isPhone() ? '' : '<div class="lb" id="lvnoopen">장부 자리를 못 읽어서 [장부 열기]를 못 보여요. 잠시 뒤 다시 열어 보거나, 설정의 [장부 지도 보기]에서 열어 주세요.</div>'}
    <div class="lvh"><b>지금 장부</b></div>${LV.files.map(f => `<button class="bt sm" data-a="xl" data-n="${esc(f.name)}">${icon('xl')}엑셀로 보기 · ${esc(f.name.replace(/\.xlsx$/, ''))}</button>`).join('')}
    <div class="lvh"><b>사본</b></div><div class="lb">넣은 직후의 모습이에요. 사본은 고쳐도 장부에 안 들어가요.${isPhone() ? ' 장부는 노트북에서 고쳐 주세요.' : ''}</div>
    ${LV.files.map((f, i) => f.here ? `<button class="bt sm" data-a="lvget" data-v="${i}">사본 받기 · ${esc(f.name.replace(/\.xlsx$/, ''))}</button>` : `<div class="lb lvold">${esc(f.name)}: 앱 보관 기간이 지났어요. 노트북의 _장부입력\\보냄 폴더에 있어요.</div>`).join('')}
    ${isPhone() ? '<div class="lb">받은 엑셀은 폰의 파일 앱(다운로드)에 있어요. 카톡으로 보내려면 거기서 공유하세요.</div>' : ''}
    <div class="lvh" id="lvxl"><b>넣은 모습</b></div><div class="lb">${d && (d.fx && d.act === '빼기' || d.pl && d.act === 'cut') ? '줄을 뺀 자리의 모습이에요.' : d && (d.fx || d.pl && d.act === 'fix') ? '노란 줄이 고친 줄이에요.' : d && d.file ? '이번에 적은 시트예요.' : '노란 줄이 이번에 넣은 줄이에요.'} 넣은 직후의 모습이라, 그 뒤에 장부를 고쳤으면 지금 장부와 다를 수 있어요. 표는 옆으로 밀어서 보세요.</div>
    ${Object.entries(v.view || {}).map(([k, p]) => `<div class="lvh"><b>${esc(LV_NAME[k] || k)}</b> <span class="lb">${esc(p.sheet)}${p.title && k === '현장' ? ` · ${esc(p.title)}` : ''}</span></div>${putTable(p)}`).join('')}`);
  } catch (e) { if (mine()) drawPutView(`<div class="warn" id="lverr">미리보기를 못 불러왔어요 · ${esc((e && e.message) || e)}</div>`); }
}
// ---- 전체 보기(설계 119): 미리보기가 든 창을 창 가득. 내용은 안 다시 그리고 CSS 로 미리보기만 남김. FS: '' 창 크기 · 'up' 창에서 키움(줄이면 창으로) · 'direct' 화면에서 바로 엶(닫으면 화면으로) ----
let FS = '', FSZ = 1, FS_BACK = null;
const FS_AT = '#sh>:is(.lvbox,.vcx,.rpp,#svimg,#xlpic)', FS_Z = [.6, .8, 1, 1.25, 1.5, 2, 2.6, 3.4, 4.5];
const fsWord = () => FS === 'up' ? '줄이기' : FS ? '닫기' : '전체 보기';
const fsBtn = () => EMB ? '' : `<button class="bt sm fsb" data-a="fs">${fsWord()}</button>`;   // 업무비서 창 안에서는 틀 크기를 못 바꿈
const fsHead = (t, px = 19) => `<div class="top fsh"><h2 id="shT" style="margin:0;font-size:${px}px;flex:1;min-width:0;overflow-wrap:anywhere">${t}</h2>${EMB ? '' : '<span class="xlz fsz" role="group" aria-label="크기"><button class="pvn" data-a="fsz" data-v="-1" aria-label="작게">−</button><button class="fc" data-a="fsz" data-v="0">처음 크기</button><button class="pvn" data-a="fsz" data-v="1" aria-label="크게">+</button></span>'}${fsBtn()}</div>`;
const fullBtn = (a, v = '', on = true, t = '전체 보기') => `<button class="bt" data-a="${a}" data-v="${esc(v)}" ${on ? '' : 'disabled'}>${t}</button>`;
function fsSet(v) {
  if (EMB) v = ''; const was = FS; FS = v; FSZ = 1; $('sh').style.removeProperty('--fz'); $('sheet').classList.toggle('full', !!v); if (was === v) return;
  document.querySelectorAll('#sh [data-a=fs]').forEach(b => { b.textContent = fsWord(); }); if (XV && XV.book) { XV.fw = 'auto'; xlTabs(); xlRe(XV); } else if (v) $('sh').scrollTop = 0;
}
function fsZoom(v) { const i = FS_Z.indexOf(FSZ); FSZ = v ? FS_Z[Math.max(0, Math.min(FS_Z.length - 1, i + v))] : 1; $('sh').style.setProperty('--fz', FSZ); }
function fsClick() { if (FS === 'direct') closeSheet(); else fsSet(FS ? '' : 'up'); }
const fsCheck = () => { if (FS === 'up' && !document.querySelector(FS_AT)) fsSet(''); };   // 미리보기가 없는 화면으로 바뀌면 창 크기로
function fsFrom(b) { FS_BACK = b && b.dataset && b.dataset.a ? { a: b.dataset.a, v: b.dataset.v } : null; }
function fsHome() { const f = FS_BACK; FS_BACK = null; if (!f) return; const e = [...document.querySelectorAll(`#app [data-a="${f.a}"]`)].find(x => x.dataset.v === f.v && !x.disabled); if (e) e.focus({ preventScroll: true }); }   // 누르던 단추로
// ---- 엑셀 장부 늘 보기(설계 52): 노트북이 실제 엑셀에서 뽑아 올린 PDF를 그림으로 보임 + 지금 원본과 같은 엑셀 파일 받기 ----
let XV = null, XV_N = 0, PDFJS = null;
const XL_ZOOM = [1, 1.5, 2.2, 3, 4], XL_PAGES = 12, XL_PX = 12e6;   // XL_PAGES 는 화면에 박힌 그림·그림 복사에만. 창에서는 모든 쪽(설계 119)
const xlName = b => b.name.replace(/\.xlsx$/, ''), xlFolder = b => b.rel.split('\\').slice(1, -1).join(' › ');
const sha256 = async raw => [...new Uint8Array(await crypto.subtle.digest('SHA-256', raw))].map(c => c.toString(16).padStart(2, '0')).join('');
const xlMine = (me, k) => XV === me && cur && cur.xl && (k == null || me.k === k);
function xlDrop() { if (XS && XS.at === 'xl') xsDrop(); if (!XV) return; XV.k++; xlFree(XV); XV.tasks.forEach(t => t.cancel()); if (XV.doc) XV.doc.destroy(); XV = null; }
async function openXl(want) {   // want {j 건 | name 파일 이름 | rel 장부 자리, sheet}. 그 장부를 못 찾으면 목록
  if (!DEMO && !uid) return;
  xlDrop(); svDrop(); LV = null; cur = { xl: true }; const full = !!(want && want.full); fsSet(full ? 'direct' : '');
  const me = XV = { n: ++XV_N, k: 0, list: null, err: '', book: null, sheet: null, zoom: LAY ? 0 : 2, doc: null, tasks: [], got: {}, pg: [], fw: 'auto', map: !!(want && want.map) }; drawShots(); $('sheet').classList.add('on'); $('sh').scrollTop = 0;
  if (!isPhone() && BK.st !== 'ok') loadBooks();   // [장부 열기]에 쓰는 자리
  await xlLoad(me); if (!xlMine(me)) return; if (full && !me.list) fsSet(''); if (!me.list || !want) return;
  let b, sheet;
  if (want.rel) { b = me.list.filter(x => x.rel === want.rel); sheet = want.sheet; }
  else if (want.name) { b = me.list.filter(x => x.name === want.name); if (b.length > 1) b = b.filter(x => x.tag !== 'x'); }
  else { const x = putOf(want.j), row = x && x.result && (x.result.rows || {})['월별']; b = me.list.filter(y => y.tag === (in2(want.j) ? 'b0' : 'a0')); sheet = row && row[0]; if (b.length > 1) { const own = b.filter(y => y.sheets.some(s => s.sheet === sheet)); b = own.length ? own : b.sort((p, q) => skWhen(q) - skWhen(p)).slice(0, 1); } if (!putOn(want.j) && !x) b = []; }   // 해마다 새 파일인 장부(둘째 회사 월별)는 그 시트가 있는 해의 것
  if (b.length === 1) { me.at = want.at || 0; xlOpen(want.v && want.v[0] === '@' ? want.v : b[0].rel, sheet); } else if (full) fsSet('');   // 못 찾으면 목록은 창 크기로
}
async function xlLoad(me) {
  me.err = '';
  try { const mt = xmLoad(), l = await API.shotList(); await mt; me.list = l; } catch (e) { me.err = /PGRST202|could not find/i.test(`${e && e.code} ${e && e.message}`) ? '서버에 엑셀 보기가 아직 안 들어갔어요.' : '장부 목록을 못 불러왔어요: ' + ((e && e.message) || e); }
  if (xlMine(me)) drawShots();
}
function drawShots() {
  const me = XV, b = me.book, sh = $('sh');
  const close = '<div class="lb" id="shMsg" role="status"></div><div class="btns"><button class="bt" data-a="close">닫기</button></div>';
  if (!b) {
    const chip = x => { if (x.ghost) return ['am', '아직 못 봄']; const n = x.sheets.filter(s => s.key).length; return !n ? x.sheets.some(s => !s.why) || !x.sheets.length ? ['', '그림 뽑는 중'] : ['am', '그림 없음'] : x.sheets.some(s => !s.fresh && !s.why) ? ['', '새로 뽑는 중'] : null; };
    sh.innerHTML = `<h2 id="shT" style="margin:0;font-size:19px">엑셀 장부 보기</h2>
    ${me.err ? `<div class="warn" role="alert">${esc(me.err)}</div><button class="bt" data-a="xlre">다시 불러오기</button>` : !me.list ? '<div class="lb">불러오는 중…</div>' : !me.list.length ? '<div class="lb" id="xlnone">노트북이 아직 장부를 안 올렸어요. 노트북이 켜져 있으면 5분마다 올려요.</div>' : `<div class="lb">노트북의 실제 엑셀을 그대로 보여요. 장부를 저장하고 닫으면 몇 분 뒤 새 모습으로 바뀌어요.</div>
    <div id="xllist">${xcAll(me.list).map(g => `<div class="xlg" role="group" aria-label="${esc(g.n)}"><h3>${esc(g.n)}</h3>${g.kinds.flatMap(y => y.books.map(x => [y, x])).map(([y, x]) => { const c = chip(x); return `<button class="pkrow" data-a="xlopen" data-v="${esc(x.v)}" ${x.ghost ? 'disabled' : ''}><b>${esc(y.k === 'f' ? xcWhen(x) : y.n + (y.books.length > 1 ? ' · ' + xcWhen(x) : ''))}</b>${c ? ` <span class="chip ${c[0]}">${c[1]}</span>` : ''}<span class="lb" style="display:block;overflow-wrap:anywhere">${g.g === 'z' ? esc(xlFolder(x)) : `파일 ${esc(xlName(x))}`}${x.file_at ? ` · ${tm(x.file_at)} 저장` : ''}</span></button>`; }).join('')}</div>`).join('')}</div>`}${close}`;
    return;
  }
  sh.innerHTML = `<div class="top fsh">${FS === 'direct' ? '' : `<button class="bt sm xlbk" data-a="xlback">${me.map ? '‹ 매칭 지도' : '‹ 장부 목록'}</button>`}<h2 id="shT" style="margin:0;font-size:18px;flex:1;min-width:0;overflow-wrap:anywhere">${esc(xcLabel(me.list, b, me.v))}</h2>${fsBtn()}</div>
  <div class="lb">파일 ${esc(xlName(b))} · ${b.file_at ? `${tm(b.file_at)}에 저장한 장부예요.` : ''} ${ceOn() && b.has ? '[칸 고치기]를 누르면 여기서 고칠 수 있어요.' : '보기만 해요. 고치는 것은 노트북 엑셀에서 해요.'}</div>
  <div class="xlb">${b.has ? ceBtn('cexl') + '<button class="bt bp" data-a="xlget">다운로드</button>' : ''}${openBtn('book', b.rel, '노트북 엑셀로 열기')}${b.has ? '<button class="bt" data-a="xlsend" aria-expanded="false">카톡 보내기</button>' + (xsRoom() ? `<button class="bt" data-a="xlroom" aria-expanded="false">'${esc(xsRoom())}' 방으로 보내기</button>` : '') : ''}<span class="cpb">${cpBtns('xlcp', b, b.sheets.find(s => s.sheet === me.sheet))}</span><button class="bt" data-a="close">닫기</button></div><div id="xlsend"></div>
  <div class="lb">${b.has ? '받은 파일은 지금 장부와 같은 사본이에요. 고쳐도 장부에는 안 들어가요.' : esc(b.why || '엑셀 파일이 아직 안 올라왔어요.')}${isPhone() ? '' : ' [노트북 엑셀로 열기]는 ' + OPEN_HERE}</div><div class="lb" id="shMsg" role="status"></div>
  <div class="xlbar"><select id="xlsheet" aria-label="시트 고르기">${b.sheets.map(s => `<option value="${esc(s.sheet)}" ${s.sheet === me.sheet ? 'selected' : ''}>${esc(s.sheet)}</option>`).join('')}</select><span class="xlz" role="group" aria-label="크기"><button class="pvn" data-a="xlz" data-v="-1" aria-label="작게">−</button><button class="fc" data-a="xlz" data-v="0">너비 맞춤</button><button class="fc fso" data-a="xlz" data-v="p">한 쪽씩</button><button class="pvn" data-a="xlz" data-v="1" aria-label="크게">+</button></span>${b.has ? ceBtn('cexl').replace('bt ceb', 'bt sm ceb fso') : ''}</div>
  <div id="xlst" role="status"></div><div id="xlpic" class="xlpic" tabindex="0" aria-label="엑셀 그림"></div><div id="xltabs" role="group" aria-label="시트"></div>`; xlTabs();
}
function xlTabs() {   // 전체 보기 맨 아래: 엑셀처럼 시트 이름 줄
  const e = $('xltabs'), me = XV; if (!e || !me || !me.book) return; const l = FS ? me.book.sheets : [];
  if (e.children.length !== l.length) e.innerHTML = l.map(s => `<button data-a="xltab" data-v="${esc(s.sheet)}">${esc(s.sheet)}</button>`).join('');
  for (const b of e.children) { const on = b.dataset.v === me.sheet; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); if (on) e.scrollLeft = Math.max(0, b.offsetLeft - e.offsetLeft - (e.clientWidth - b.offsetWidth) / 2); }
}
function xlOpen(rel, sheet) {
  const me = XV, at = rel[0] === '@' ? (xcSlot(xcAll(me.list), rel) || {}).rel : rel, b = me.list.find(x => x.rel === at); if (!b) return;   // rel 은 장부 자리나 바꾼 단추의 값(@자리)
  me.v = rel; me.book = b; const s = b.sheets.find(x => x.sheet === sheet) || b.sheets.find(x => x.on && x.key) || b.sheets.find(x => x.key) || b.sheets[0]; me.sheet = s ? s.sheet : null; if (sheet && me.sheet !== sheet) me.at = 0; drawShots(); $('sh').scrollTop = 0; return xlPic();
}
function xlBack() { if (XV.map) { fsSet(''); xmMap(); return; } if (XS && XS.at === 'xl') xsDrop(); XV.k++; XV.tasks.forEach(t => t.cancel()); XV.tasks = []; if (XV.doc) { XV.doc.destroy(); XV.doc = null; } XV.pg = []; XV.book = null; fsSet(''); drawShots(); }
function xlSheet(v) { if (!XV || !XV.book) return; XV.sheet = v; XV.at = 0; const o = $('xlsheet'); if (o && o.value !== v) o.value = v; xlTabs(); const c = document.querySelector('#sh .cpb'); if (c) c.innerHTML = cpBtns('xlcp', XV.book, XV.book.sheets.find(s => s.sheet === v)); shSay(''); return xlPic(); }
const pdfjs = () => PDFJS = PDFJS || (window.__pdfjs ? Promise.resolve(window.__pdfjs) : import('./vendor/pdf.min.js').then(m => { m.GlobalWorkerOptions.workerSrc = new URL('vendor/pdf.worker.min.js', location.href).href; return m; })).catch(() => { PDFJS = null; throw new Error('그림 보는 프로그램을 못 받았어요. 인터넷을 확인해 주세요'); });   // 처음 볼 때만 읽음
async function xlPic() {
  const me = XV, k = ++me.k, s = me.book.sheets.find(x => x.sheet === me.sheet), st = $('xlst'), pic = $('xlpic');
  me.tasks.forEach(t => t.cancel()); me.tasks = []; if (me.doc) { me.doc.destroy(); me.doc = null; } xlFree(me); pic.innerHTML = '';
  if (!s) { st.innerHTML = '<div class="lb">보이는 시트가 없어요.</div>'; return; }
  if (!s.key) { st.innerHTML = `<div class="${s.why ? 'warn' : 'lb'}">${s.why ? `이 시트는 그림이 없어요: ${esc(s.why)}` : '노트북이 이 시트의 그림을 뽑는 중이에요. 몇 분 뒤 다시 열어 주세요.'}${me.book.has ? ' 엑셀 파일은 받을 수 있어요.' : ''}</div>`; return; }
  const note = s.fresh ? '' : `<div class="warn">${s.why ? `새 그림을 못 뽑았어요: ${esc(s.why)}` : '장부가 바뀌어서 새 그림을 뽑는 중이에요.'} 아래는 앞서 뽑은 그림이에요${s.at ? `(${tm(s.at)})` : ''}.</div>`;
  st.innerHTML = note + '<div class="lb">그림을 불러오는 중…</div>';
  try {
    const [lib, raw] = await Promise.all([pdfjs(), me.got[s.key] || API.shotGet(me.book.rel, s.key).then(r => { if (!r || !r.data) throw new Error('그 사이 새 그림으로 바뀌었어요'); return me.got[s.key] = unb64(r.data); })]); if (!xlMine(me, k)) return;
    const doc = await lib.getDocument({ data: raw.slice(), isEvalSupported: false }).promise; if (!xlMine(me, k)) { doc.destroy(); return; }
    me.doc = doc; st.innerHTML = note; await xlDraw(me, k);
  } catch (e) { if (xlMine(me, k)) st.innerHTML = `${note}<div class="warn" role="alert">그림을 못 불러왔어요: ${esc((e && e.message) || e)}</div><button class="bt sm" data-a="xlagain">다시</button>`; }
}
// 그리기(설계 119): 모든 쪽의 자리를 먼저 잡고 보이는 둘레만 그림. 멀어진 쪽은 메모리를 돌려줌
const xlBox = () => { const p = $('xlpic'); return { p, w: p.clientWidth || 360, h: p.clientHeight || 600 }; };
const xlFree = me => { for (const p of me.pg) if (p.c) { p.c.width = p.c.height = 0; p.c = null; } me.pg = []; };
function xlW(me) {   // 쪽 너비(화면 점)
  const { w, h } = xlBox(); if (!FS) return w * XL_ZOOM[me.zoom]; const a = me.pg[0], one = Math.min(w, h * a.w / a.h);
  return me.fw === 'p' ? one : me.fw === 'w' ? w : me.fw === 'auto' ? LAY ? Math.max(one, Math.min(w, a.h > a.w ? 1600 : w)) : w : me.fw;
}
function xlFit(me) {
  me.w = xlW(me); me.all = 0; $('xlpic').style.setProperty('--w', me.w + 'px');
  for (const p of me.pg) { p.y = me.all; p.ph = p.h * me.w / p.w; me.all += p.ph; p.el.style.height = p.ph + 'px'; if (p.c) { p.c.style.width = me.w + 'px'; p.c.style.height = p.ph + 'px'; } }   // 다시 그릴 때까지 앞 그림을 늘려 보임
}
async function xlDraw(me, k) {
  const N = me.doc.numPages, P = []; for (let i = 0; i < N; i += 20) { P.push(...await Promise.all(Array.from({ length: Math.min(20, N - i) }, (_, j) => me.doc.getPage(i + j + 1)))); if (!xlMine(me, k)) return; }
  const box = document.createElement('div'), { p: pic, h } = xlBox(); box.className = 'xlbx';
  me.pg = P.map(page => { const v = page.getViewport({ scale: 1 }), el = document.createElement('div'); el.className = 'xlp'; box.append(el); return { page, w: v.width, h: v.height, el, c: null, at: 0, bad: 0 }; });
  pic.innerHTML = ''; pic.append(box); xlFit(me); pic.scrollLeft = 0; pic.scrollTop = me.at ? Math.max(0, me.at * me.all - h * .5) : 0;   // at = 그 줄이 시트의 어디쯤인지(0~1)
  pic.onscroll = () => { if (!me.tick) { me.tick = true; requestAnimationFrame(() => { me.tick = false; if (xlMine(me) && me.doc) xlSee(me, me.k); }); } }; await xlSee(me, k);
}
function xlNext(me) {   // 보이는 쪽은 위부터, 그다음 위아래 한 화면. 두 화면 넘게 떨어진 것은 돌려줌
  const { p: pic, h } = xlBox(), a = pic.scrollTop, z = a + h, gap = p => p.y > z ? p.y - z : p.y + p.ph < a ? a - p.y - p.ph : 0; let best = null, d = 1 / 0;
  for (const p of me.pg) { const g = gap(p); if (g > h * 2) { if (p.c) { p.c.remove(); p.c.width = p.c.height = 0; p.c = null; p.at = 0; } continue; } if (g <= h && p.at !== me.w && p.bad !== me.w && g < d) { d = g; best = p; } }
  return best;
}
async function xlSee(me, k) {
  if (me.run === k) return; me.run = k;   // 그리는 중이면 그 일이 다음 쪽을 고를 때 새 자리를 봄
  try { for (let p; xlMine(me, k) && (p = xlNext(me));) await xlOne(me, k, p); } finally { if (me.run === k) me.run = 0; }
}
async function xlOne(me, k, p) {   // 확대는 화면을 늘리지 않고 다시 그려 글자가 안 번짐. 폰이 못 그리는 크기를 넘지 않게
  const w = me.w, sc = w / p.w * Math.min(window.devicePixelRatio || 1, 2, Math.sqrt(XL_PX / (w * p.ph))), vp = p.page.getViewport({ scale: sc }), c = document.createElement('canvas');
  c.width = Math.max(1, Math.floor(vp.width)); c.height = Math.max(1, Math.floor(vp.height)); c.style.width = w + 'px'; c.style.height = p.ph + 'px'; let t;
  try { t = p.page.render({ canvasContext: c.getContext('2d'), viewport: vp }); me.tasks.push(t); await t.promise; if (!xlMine(me, k)) { c.width = c.height = 0; return; } if (p.c) p.c.width = p.c.height = 0; p.el.replaceChildren(c); p.c = c; p.at = w; }
  catch (e) { c.width = c.height = 0; if (!xlMine(me, k) || (e && e.name === 'RenderingCancelledException')) return; p.bad = w; p.el.innerHTML = '<div class="lb">이 쪽을 못 그렸어요. <button class="bt sm" data-a="xlagain">다시</button></div>'; if (p.c) { p.c.width = p.c.height = 0; p.c = null; } }
  finally { me.tasks = me.tasks.filter(x => x !== t); }
}
function xlRe(me) {   // 크기가 바뀜: 보던 가운데를 지키고 다시 그림
  if (!me.doc || !me.pg.length || !$('xlpic')) return; const { p: pic, w, h } = xlBox(), y = (pic.scrollTop + h / 2) / (me.all || 1), x = (pic.scrollLeft + w / 2) / (me.w || 1), top = !pic.scrollTop;
  me.tasks.forEach(t => t.cancel()); me.tasks = []; const k = ++me.k; xlFit(me); const b = xlBox(); pic.scrollTop = top ? 0 : Math.max(0, y * me.all - b.h / 2); pic.scrollLeft = Math.max(0, x * me.w - b.w / 2); return xlSee(me, k);
}
let XL_RS = 0;
window.addEventListener('resize', () => { clearTimeout(XL_RS); XL_RS = setTimeout(() => { if (XV && xlMine(XV) && XV.pg.length && Math.abs(xlW(XV) - XV.w) > 1) xlRe(XV); }, 120); });   // 창 크기·폰 방향
async function bookFile(b) {   // 서버에 올라온 지금 장부와 같은 엑셀 파일. 이름에 저장한 때를 넣음
  const r = await API.shotGet(b.rel, null); if (!r || !r.data) throw new Error('엑셀 파일이 아직 안 올라왔어요');
  const raw = unb64(r.data); if (r.sha && window.crypto && crypto.subtle && await sha256(raw) !== r.sha) throw new Error('받는 중에 깨졌어요. 다시 눌러 주세요');
  const d = new Date(r.file_at || b.file_at || Date.now()), z = n => String(n).padStart(2, '0');
  return new File([raw], `${xlName(b)}_사본_${z(d.getMonth() + 1)}${z(d.getDate())}_${z(d.getHours())}${z(d.getMinutes())}.xlsx`, { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
}
async function bookGet(btn, b, say) {
  btn.disabled = true; say('엑셀을 받는 중…');
  try { const f = await bookFile(b); saveFile(f); say(`받았어요: ${f.name}${isPhone() ? ' · 폰의 파일 앱(다운로드)에서 누르면 열려요.' : ''}`); }
  catch (e) { say('엑셀을 못 받았어요 · ' + ((e && e.message) || e)); } finally { btn.disabled = false; }
}
// ---- 거래처 월별 비교(설계 95): 거래처가 보낸 월별 엑셀과 우리 입고를 견줌. 읽기만 함. 업체 이름·품목 짝은 서버 설정 ledger.maker_cmp 에만. 서버 051·설정이 없으면 안 보임 ----
const VC_MAX = 5242880, VC_SRC = { d0: '일지', d1: '업무일지', i0: '입고대장', i1: '원료총괄표', app: '앱 입고' };
const VC = { open: false, list: null, at: 0, err: '', no: false, ym: '', file: '', drop: false, over: false, up: '', say: [], note: '', busy: false, key: '', bad: '', res: null, miss: [], last: '', got: new Map(), rows: new Map(), refs: [], hide: '', n: 0 };
const vcCfg = () => { const c = putCfg().maker_cmp, t = c ? JSON.stringify(c) : ''; if (VC.raw !== t) { VC.raw = t; VC.cfg = window.MakerCmp && window.XlsRead ? MakerCmp.setup(c) : null; VC.res = null; VC.key = ''; } return VC.cfg; };
const vcOn = () => (DEMO || !!uid) && !VC.no && !!vcCfg(), vcView = () => TAB === 'book' && BX.tab === 'in' && VC.open && !(MP.on && mpOn()) && vcOn(), vcSrc = t => VC_SRC[t] || `${bookShort((t[0] === 'b' ? (book2() || {}).name : (putCfg().companies || [])[0]) || '')} 생산일보`.trim();
const vcName = f => f.name.replace(/\.xlsx?$/i, ''), vcYm = m => `${m.slice(0, 4)}년 ${+m.slice(5)}월`, vcMd = d => `${+d.slice(5, 7)}/${+d.slice(8)}`, vcErr = e => (e && e.message) || String(e);
const vcUse = () => { const m = new Map(); for (const f of VC.list || []) for (const y of f.months) if (!m.has(y)) m.set(y, f); return m; };   // 달 → 그 달이 든 가장 나중에 올린 파일
async function vcList() {
  VC.at = Date.now(); try { VC.list = await API.makerFiles() || []; VC.err = ''; } catch (e) { if (/PGRST202|could not find|does not exist/i.test(`${e && e.code} ${vcErr(e)}`)) VC.no = true; else VC.err = vcErr(e); }
  if (VC.list && !VC.list.some(f => f.id === VC.file)) VC.file = (VC.list[0] || {}).id || ''; vcDraw();
}
async function vcBook(f) {   // 올려 둔 명세 하나. 받은 것이 올린 것과 같은지 지문으로 확인
  if (VC.got.has(f.id + f.sha)) return VC.got.get(f.id + f.sha); const r = await API.makerGet(f.id); if (!r || !r.data) throw new Error('올린 파일을 못 찾았어요'); const raw = unb64(r.data); if (window.crypto && crypto.subtle && await sha256(raw) !== f.sha) throw new Error('받는 중에 깨졌어요. 다시 눌러 주세요');
  const o = { raw, book: await vcRead(raw) }; VC.got.set(f.id + f.sha, o); while (VC.got.size > 6) VC.got.delete(VC.got.keys().next().value); return o;
}
const vcRead = async raw => { if (XlsRead.isXls(raw)) return XlsRead.book(raw); if (raw[0] === 0x50 && raw[1] === 0x4B) { let z; try { z = await SlipMake.unzip(raw); } catch (e) { throw new Error('엑셀 파일을 읽지 못했어요'); } return XlRead.book(z); } throw new Error('엑셀 파일이 아니에요(.xls 나 .xlsx 만 돼요)'); };
const vcRest = () => new Promise(r => setTimeout(r, 0));
async function vcOurs(yms, cfg) {   // 우리 장부에서 필요한 달만. 저장한 때가 바뀐 장부만 다시 읽음 → {ours, other, last, miss, no 일지를 못 읽은 까닭}
  if (!SK.list || skStale(SK_AGE)) await (SK.busy && SK.p ? SK.p : skList()); if (!SK.list) throw new Error('장부 목록을 못 불러왔어요 · ' + SK.err);
  const a = monOf(yms[0], -1), z = monOf(yms.at(-1), 1), near = d => d.slice(0, 7) >= a && d.slice(0, 7) <= z, need = new Map([['d0', null], ['d1', null]]), miss = [], out = { d0: [], d1: [] }, tab = new Map(); let last = '';
  for (const i of cfg.items) for (const [t, s] of i.at) need.set(t, (need.get(t) || new Set()).add(s));
  for (const [tag, want] of need) {
    const all = skAll(tag), l = all.filter(b => b.has && (want || b.sheets.some(s => DayBook.journalDays(s.sheet).some(near)))); if (!l.length) { miss.push([tag, all.length && !all.some(b => b.has) ? '파일이 아직 안 올라옴' : want ? '장부가 아직 없음' : '그 달 시트가 없음']); continue; }
    for (const b of l) {
      const k = [b.rel, b.file_at, want ? '' : a + z].join('|'); let r = VC.rows.get(k);
      if (!r) try {
        const x = await xlBook(b); await vcRest(); r = { rows: [], tab: new Map(), last: '', gone: [] }; let n = 0;
        if (want) for (const i of cfg.items) for (const [t, s, m] of i.at) { if (t !== tag) continue; const nm = x.names.find(y => MakerCmp.sq(y) === s); if (!nm) { r.gone.push(s); continue; } r.tab.set(i.n + '|' + s, MakerCmp.table(x, nm, m, i)); if (++n % 4 === 0) await vcRest(); }
        else for (const s of x.names) { const d = DayBook.journalDays(s).filter(near); if (!d.length) continue; if (d.at(-1) > r.last) r.last = d.at(-1); r.rows.push(...(tag === 'd0' ? MakerCmp.journalSheet : MakerCmp.workSheet)(x, s, cfg)); if (++n % 12 === 0) await vcRest(); }
        for (const o of VC.rows.keys()) if (o.startsWith(b.rel + '|')) VC.rows.delete(o); VC.rows.set(k, r);
      } catch (e) { miss.push([tag, vcErr(e)]); continue; }
      if (r.gone.length && b === l[0]) miss.push([tag, `'${r.gone.join("', '")}' 시트를 못 찾음`]); if (tag === 'd0' && r.last > last) last = r.last; if (!want) out[tag].push(...r.rows.map(x => ({ ...x, rel: b.rel }))); for (const [id, v] of r.tab) tab.set(id + '|' + b.rel, { tag, rel: b.rel, rows: v });
    }
  }
  const d1 = MakerCmp.workLast(out.d1), other = new Map(cfg.items.map(i => [i.n, [{ src: 'd1', rows: d1.filter(x => x.item === i) }, ...[...new Set(i.at.map(x => x[0]))].map(t => ({ src: t, rows: [...tab].filter(([id, v]) => v.tag === t && id.startsWith(i.n + '|')).flatMap(([, v]) => v.rows.map(x => ({ ...x, rel: v.rel }))) }))]]));
  const no = miss.find(x => x[0] === 'd0'); return { ours: MakerCmp.joinIn(out.d0, D.jnBad ? [] : MakerCmp.appIn(JN().ins, cfg)), other, last, miss: miss.filter(x => x !== no), no: no && no[1] };
}
async function vcLoad(force) {   // 비교 화면이 열려 있을 때만. 명세·우리 장부·앱 입고가 바뀌었을 때만 다시 견줌
  if (!vcView() || VC.busy) return; const cfg = vcCfg(); VC.busy = true; vcDraw();
  try {
    if (!VC.list || force) await vcList(); if (!VC.list || VC.no) return; const use = vcUse(), yms = [...use.keys()].sort(); if (!yms.length) { VC.res = null; VC.key = ''; VC.bad = ''; return; } if (!yms.includes(VC.ym)) VC.ym = yms.at(-1);
    if (!SK.list || skStale(SK_AGE)) await (SK.busy && SK.p ? SK.p : skList());
    const key = JSON.stringify([yms.map(y => use.get(y).id), (SK.list || []).map(b => b.file_at), JN().ins.map(x => [x.id, x.day, x.item, x.qty, x.unit, x.maker, x.gone])]); if (key === VC.key && !force) return; VC.bad = '';
    const months = []; for (const f of new Set(use.values())) { const b = await vcBook(f); months.push(...MakerCmp.read(b.book, cfg).filter(m => use.get(m.ym) === f)); await vcRest(); } months.sort((a, b) => a.ym < b.ym ? -1 : 1);
    const o = await vcOurs(yms, cfg); VC.miss = o.miss; VC.last = o.last; if (o.no) throw new Error(`일일생산일지를 못 읽어서 견줄 수 없어요 · ${o.no}`);
    VC.res = MakerCmp.compare(months, o.ours, o.other, o.last, cfg); VC.key = key;
  } catch (e) { VC.bad = vcErr(e); VC.res = null; VC.key = ''; } finally { VC.busy = false; vcDraw(); }
}
async function vcPut(files) {   // ＋로 고른 것이나 끌어 놓은 것. 하나씩 읽어 확인한 뒤에만 올림
  const cfg = vcCfg(), l = [...files].slice(0, 12); if (!cfg || !l.length || VC.up) return; VC.say = []; VC.over = false; let ok = '', ms = [];
  for (const f of l) {
    VC.up = f.name; vcDraw(); const bad = t => VC.say.push(['am', `${f.name}: ${t}`]);
    try {
      if (!/\.xlsx?$/i.test(f.name)) { bad('엑셀 파일이 아니에요(.xls 나 .xlsx 만 돼요)'); continue; } if (f.size > VC_MAX) { bad('파일이 너무 커요(5MB까지)'); continue; }
      const raw = new Uint8Array(await f.arrayBuffer()), m = MakerCmp.read(await vcRead(raw), cfg), lines = m.reduce((n, x) => n + x.lines.length, 0); if (!lines) { bad('명세 줄이 하나도 없어요'); continue; } if (!m.some(x => x.lines.some(y => y.item))) { bad('아는 품목이 하나도 없어요. 다른 업체 파일이 아닌지 봐 주세요'); continue; }
      const r = await API.makerPut({ name: f.name.normalize('NFC').replace(/[\\/:*?"<>|\u0000-\u001f]/g, '_').slice(-200), sha: await sha256(raw), data: b64(raw), months: m.map(x => x.ym) }); ok = r.id; ms = m.map(x => x.ym); VC.say.push(['ok', `${f.name}: ${r.had ? '이미 올린 파일이라 그대로 써요' : '올렸어요'} · ${m.length > 1 ? `${vcYm(m[0].ym)}부터 ${vcYm(m.at(-1).ym)}까지` : vcYm(m[0].ym)} ${lines}줄`]);
    } catch (e) { bad(vcErr(e)); }
  }
  VC.up = ''; if (ok) { VC.file = ok; VC.ym = ms.at(-1); VC.drop = VC.say.some(x => x[0] === 'am'); while (VC.busy) await new Promise(r => setTimeout(r, 50)); await vcLoad(true); } else vcDraw();
}
// 화면
const vcQ = (kg, it) => { const q = kg / it.kg; return bxN(Math.round(q * 1000) / 1000) + it.u; }, vcQ2 = (kg, it) => `${vcQ(kg, it)}${it.u === 'kg' ? '' : `<small>${bxN(kg)}kg</small>`}`, vcSign = (d, it) => !d ? '0' : (d > 0 ? '+' : '−') + vcQ(Math.abs(d), it);
const vcTag = s => `<span class="vct ${{ 맞음: 'g', '일지 확인': 'b', '날짜 확인': 'b', '수량 다름': 'a' }[s] || 'r'}">${s === '거래처에 없음' ? esc(vcCfg().short) + '에 없음' : s}</span>`, vcTone = r => { const n = r.cells.filter(MakerCmp.isBad).length, k = r.cells.filter(c => c.st !== '맞음' && !MakerCmp.isBad(c)).length; return n ? [`${n}건`, 'a'] : k ? [`확인 ${k}`, 'b'] : r.odd.length || r.plain.length ? ['봐 주세요', 'a'] : ['맞음', 'g']; };
const vcRef = x => { if (!x || !x.rel) return ''; VC.refs.push({ rel: x.rel, sheet: x.sheet }); return `<button class="bt sm" data-a="vcsee" data-i="${VC.refs.length - 1}">${esc(vcSrc(x.src))} 보기</button>`; };
function vcLine(p, c) {   // 줄 하나가 어떻게 다른지
  const it = c.item, me = esc(vcCfg().short), a = p.j[0], x = p.o[0], day = l => [...new Set(l.map(y => vcMd(y.day)))].join('·'), q = l => l.length > 1 ? `${vcQ(l.reduce((t, y) => t + y.kg, 0), it)}(${l.map(y => vcQ(y.kg, it)).join('+')})` : l[0].kg == null ? '수량 모름' : vcQ(l[0].kg, it), src = l => [...new Set(l.map(y => vcSrc(y.src)))].join('·');
  if (p.ok) return `<div>${day(p.j)} ${me} ${q(p.j)} · 우리 ${q(p.o)}</div>`; const d = `<b>${day(a ? p.j : p.o)}</b> `, jn = x && esc(vcSrc(x.src)), note = x && /확인\s*필요|실수량/.test(x.note || '') ? `<div class="lb">${jn} 비고: ${esc(x.note)}</div>` : '', from = x || p.a[0];
  const t = p.st === '날짜 확인' ? `${me}·우리 모두 ${q(p.j)}인데 날짜가 ${p.far}일 달라요 (우리 ${day(p.o)})` : p.st === '일지 확인' ? a ? `${me} ${q(p.j)}, ${esc(src(p.a))}도 ${q(p.j)}. ${x ? `${jn}에는 ${q(p.o)}로 적힘` : '일지에는 빠짐'}` : `${jn}에만 ${q(p.o)}. ${me}에도 다른 장부에도 없어 두 번 적힌 것인지 봐 주세요`
    : p.st === '수량 다름' ? `${me} ${q(p.j)} · 우리 ${q(p.o)} (${esc([...new Set([vcSrc(x.src), ...p.b.map(y => vcSrc(y.src))])].join('·'))})${p.a.length ? `. ${esc(src(p.a))}에는 ${q(p.j)}` : ''}` : p.st === '우리 기록 없음' ? `${me} ${q(p.j)} · ${p.wait ? `${esc(vcSrc(p.wait.src))}에 '입고 예정'만 있음` : p.late ? `일지가 ${vcMd(VC.last)}까지만 적힘` : '우리 장부에 없음'}` : `우리 ${q(p.o)} (${esc([...new Set([vcSrc(x.src), ...p.b.map(y => vcSrc(y.src))])].join('·'))}) · ${me}에 없음`;
  return `<div>${d}${t}${note} ${vcRef(x && x.rel ? x : from && from.rel ? from : p.wait)}</div>`;
}
function vcWhy(c) { const l = c.lines, bad = l.filter(p => !p.ok); if (!bad.length) return `<div class="lb">${[...new Set(l.flatMap(p => p.j.map(x => vcMd(x.day))))].join(' · ')}</div>`; return [...bad, ...l.filter(p => p.ok)].map(p => vcLine(p, c)).join('') + (c.won ? `<div class="lb">우리 수량이 맞다면 ${bxN(Math.abs(Math.round(c.won)))}원 ${c.won > 0 ? '많이' : '적게'} 청구됨 (부가세 별도)</div>` : ''); }
function vcTable(r) {
  const me = esc(vcCfg().short), ord = ['수량 다름', '우리 기록 없음', '거래처에 없음', '날짜 확인', '일지 확인', '맞음'], l = [...r.cells].sort((a, b) => ord.indexOf(a.st) - ord.indexOf(b.st)), nm = c => c.name && c.name !== c.item.n ? `<small>${me} 이름: ${esc(c.name)}</small>` : '', df = c => `<span class="${Math.abs(c.maker - c.our) > .01 ? 'vcd' : ''}">${vcSign(c.maker - c.our, c.item)}</span>`;
  if (LAY) return `<div class="tblw"><table class="intb vcb"><thead><tr><th>품목</th><th class="n">${me}이 보낸 양</th><th class="n">우리 입고</th><th class="n">차이</th><th>결과</th><th>어디가 다른지</th></tr></thead><tbody>${l.map(c => `<tr data-vc="${esc(c.item.n)}"><td><b>${esc(c.item.n)}</b>${nm(c)}</td><td class="n">${vcQ2(c.maker, c.item)}</td><td class="n">${vcQ2(c.our, c.item)}</td><td class="n">${df(c)}</td><td>${vcTag(c.st)}</td><td class="vcw">${vcWhy(c)}</td></tr>`).join('')}</tbody></table></div>`;
  const good = l.filter(c => c.st === '맞음'); return l.filter(c => c.st !== '맞음').map(c => `<div class="vcc" data-vc="${esc(c.item.n)}"><div class="vch"><b>${esc(c.item.n)}</b>${vcTag(c.st)}</div><div class="vcv"><span><small>${me}</small>${vcQ(c.maker, c.item)}</span><span><small>우리</small>${vcQ(c.our, c.item)}</span><span><small>차이</small>${df(c)}</span></div><div class="vcw">${vcWhy(c)}</div></div>`).join('') + (good.length ? `<div class="vcc"><div>${vcTag('맞음')}</div>${good.map(c => `<div class="vcg"><span>${esc(c.item.n)}</span><b>${vcQ(c.maker, c.item)}</b></div>`).join('')}</div>` : '');
}
function vcMonths() {
  const use = vcUse(), yr = VC.ym.slice(0, 4), yrs = [...new Set([...use.keys()].map(y => y.slice(0, 4)))].sort(), R = VC.res; if (!yr) return '';
  return `${yrs.length > 1 ? `<div class="chips" role="group" aria-label="해 고르기">${yrs.map(y => `<button class="fc ${y === yr ? 'on' : ''}" data-a="vcyr" data-v="${y}" aria-pressed="${y === yr}">${y}년</button>`).join('')}</div>` : ''}<div class="vcm" role="group" aria-label="${yr}년 달 고르기">${[...Array(12)].map((_, i) => { const y = `${yr}-${String(i + 1).padStart(2, '0')}`, r = R && R.get(y), t = !use.has(y) ? ['없음', 'n'] : r ? vcTone(r) : ['…', 'n']; return `<button data-a="vcmon" data-v="${y}" class="${y === VC.ym ? 'on' : ''}" aria-pressed="${y === VC.ym}" ${use.has(y) ? '' : 'disabled'}>${i + 1}월<small class="${t[1]}">${t[0]}</small></button>`; }).join('')}</div>`;
}
function vcDrop() {
  if (!VC.drop) return ''; const say = VC.say.map(([c, t]) => `<div class="${c === 'ok' ? 'good' : 'warn'}">${esc(t)}</div>`).join('');
  return `<div class="vcz ${VC.over ? 'ov' : ''}" id="vcz">${VC.up ? `<b>${esc(VC.up)}</b><div class="lb" role="status">읽고 올리는 중…</div>` : `<button class="vcp" data-a="vcpick" aria-label="파일 고르기">＋</button><b>${isPhone() ? '＋를 눌러 엑셀 파일을 고르세요' : '＋를 눌러 고르거나, 파일을 여기로 끌어다 놓으세요'}</b><div class="lb">${esc(vcCfg().short)}에서 온 월별 엑셀(.xls, .xlsx). 여러 개도 돼요.</div>`}</div>${say ? `<div role="status" class="vcs">${say}</div>` : ''}`;
}
function vcHtml() {
  VC.refs = []; const cfg = vcCfg(), me = esc(cfg.short), r = VC.res && VC.res.get(VC.ym), none = VC.list && !VC.list.length, n = s => r.cells.filter(c => s.includes(c.st)).length, box = (c, t, v) => `<div class="${c}"><small>${t}</small><b>${v}</b></div>`;
  const body = VC.err ? `<div class="warn">올린 파일 목록을 못 불러왔어요 · ${esc(VC.err)} <button class="bt sm" data-a="vcre">다시</button></div>` : none ? `<div class="lb">아직 올린 파일이 없어요. [${me} 엑셀 올리기]로 월별 엑셀을 올리면 우리 입고와 견줘요.</div>` : VC.bad ? `${vcMonths()}<div class="warn" role="alert">${esc(VC.bad)} <button class="bt sm" data-a="vcre">다시</button></div>` : !r ? `${VC.list ? vcMonths() : ''}<div class="lb" role="status">우리 장부를 읽고 견주는 중…</div>`
    : `${vcMonths()}<div class="vck">${box('g', '맞음', n(['맞음']) + '품목')}${box('a', '수량 다름', n(['수량 다름']) + '품목')}${box('r', '한쪽에만 있음', n(['우리 기록 없음', '거래처에 없음']) + '품목')}${box('b', '일지 확인', n(['일지 확인', '날짜 확인']) + '품목')}${box('', `${+VC.ym.slice(5)}월 ${me} 청구(부가세 별도)`, bxN(Math.round(r.amt)) + '원')}</div>
    ${VC.miss.length ? `<div class="warn">못 본 장부가 있어요. 그 장부에만 있는 입고는 '우리 기록 없음'으로 나올 수 있어요: ${VC.miss.map(([t, w]) => esc(`${vcSrc(t)}(${w})`)).join(', ')}</div>` : ''}${r.odd.length ? `<div class="warn">${me} 파일에서 봐 주세요: ${r.odd.map(esc).join(' / ')}</div>` : ''}${r.plain.length ? `<div class="warn">짝을 모르는 품목이라 못 견줬어요: ${r.plain.map(x => esc(`${x.name} ${x.kg == null ? '' : bxN(x.kg) + (x.ours ? '' : 'kg')}${x.ours ? '(우리 일지)' : ''}`)).join(', ')}</div>` : ''}
    ${vcTable(r)}${r.skipped.length ? `<div class="lb">견주지 않은 줄: ${r.skipped.map(x => esc(`${vcMd(x.day)} ${x.name}`)).join(', ')}</div>` : ''}<div class="lb">${esc(vcName(vcUse().get(VC.ym) || { name: '' }))} 파일과 ${vcMd(VC.last)}까지 적힌 일일생산일지를 견줬어요. 일지가 다르거나 없으면 생산일보·업무일지·입고대장·원료총괄표에서 찾은 것을 함께 보여 줘요. 보기만 하고 장부는 안 고쳐요.</div>`;
  return `<div class="inh">${cmpHead(`${me} 월별 비교`)}<span class="chips"><button class="bt sm" data-a="vcback">입고 적기로</button><button class="bt sm bp" data-a="vcup" aria-expanded="${VC.drop}">${me} 엑셀 올리기</button></span></div>${vcDrop()}${body}`;
}
const vcBox = () => `<section class="cd in0" id="vcv" aria-label="월별 비교">${vcHtml()}</section>`;
function vcBar() { return `<section class="cd xf2" id="vcx" aria-label="거래처 엑셀">${vcBarHtml()}</section>`; }
function vcBarHtml() {
  const l = VC.list || [], f = l.find(x => x.id === VC.file) || l[0], me = esc(vcCfg().short); if (!f) return `<div class="xfr"><b>${me} 엑셀</b><span class="lb">${VC.list ? '올린 파일이 없어요' : '불러오는 중…'}</span></div>`;
  return `<div class="xfr"><b>${me} 엑셀</b>${l.length > 1 ? `<select class="xfs" id="vcsel" aria-label="${me} 엑셀 고르기">${l.map(x => `<option value="${esc(x.id)}" ${x === f ? 'selected' : ''}>${esc(vcName(x))} (${tm(x.at)})</option>`).join('')}</select>` : `<span class="xfn">${esc(vcName(f))}</span>`}<span class="lb">${tm(f.at)} 올림 · ${xfSize(f.size)}</span><div class="xfb"><button class="bt" data-a="vcprev">미리보기</button><button class="bt" data-a="vcget">다운로드</button><button class="bt" data-a="vcsend">카톡 보내기</button><button class="bt ${VC.hide === f.id ? 'br' : ''}" data-a="vchide">${VC.hide === f.id ? '정말 빼기' : '이 파일 빼기'}</button></div></div><div class="lb" role="status" ${VC.note ? '' : 'hidden'}>${esc(VC.note)}</div>`;
}
const vcCard = () => { if (!VC.list && !VC.at) setTimeout(() => vcList(), 0); const f = (VC.list || [])[0]; return `<div class="cd vce" id="vce"><div><b>${esc(vcCfg().short)} 월별 비교</b><div class="lb">${esc(vcCfg().short)}에서 보낸 월별 엑셀과 우리 입고를 견줘요${f ? ` · 마지막 파일 ${esc(vcName(f))}` : ''}</div></div><button class="bt bp" data-a="vcopen">비교 보기</button></div>`; };
function vcDraw() {   // 바뀐 데만. 누르던 자리는 그대로
  const put = (id, h) => { const e = $(id); if (!e || e._h === h) return; const a = document.activeElement, f = e.contains(a) ? { ...a.dataset, id: a.id } : null; e._h = h; e.innerHTML = h; if (f) { const x = f.id ? $(f.id) : f.a && [...e.querySelectorAll(`[data-a="${f.a}"]`)].find(y => y.dataset.v === f.v && y.dataset.i === f.i); if (x) x.focus({ preventScroll: true }); } };
  if (!vcOn()) { if ($('vcv') || $('vce')) render(); return; } if ($('vcv')) { put('vcv', vcHtml()); put('vcx', vcBarHtml()); } else if ($('vce') && VC.list) { const f = VC.list[0], e = $('vce').querySelector('.lb'); if (e && f) e.textContent = `${vcCfg().short}에서 보낸 월별 엑셀과 우리 입고를 견줘요 · 마지막 파일 ${vcName(f)}`; }
}
const vcNote = t => { VC.note = t; vcDraw(); }, vcShut = () => { const m = MP.on; VC.open = MP.on = false; VC.drop = MP.drop = false; VC.say = []; MP.say = []; VC.hide = MP.hide = ''; VC.note = MP.note = ''; render(); const e = document.querySelector(m ? '[data-a=mpopen]' : '[data-a=vcopen]'); if (e) e.focus({ preventScroll: true }); };
const vcFile = (f, o) => new File([o.raw], f.name, { type: /x$/i.test(f.name) ? 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' : 'application/vnd.ms-excel' });
let VP = null;   // 거래처 엑셀 미리보기 창
function vcShow() {
  const v = VP, t = (() => { try { const c = v.book.cells(v.sheet); let n = 1; for (const x of c.cells.values()) if (x.k && x.r > n) n = x.r; return XlRead.table(v.book, v.sheet, { rows: Array.from({ length: Math.min(n, 3000) }, (_, i) => i + 1).filter(r => !c.hideR.has(r)) }); } catch (e) { return null; } })();
  $('sh').innerHTML = `${fsHead(esc(vcName(v.f)), 18)}<div class="lb">올린 엑셀을 그대로 읽어 보여요. 보기만 해요.</div><div class="btns"><button class="bt bp" data-a="vcget">다운로드</button><button class="bt" data-a="close">닫기</button></div><div class="lb" id="shMsg" role="status"></div><div class="xlbar"><select id="vcsh" aria-label="시트 고르기">${v.book.names.map(n => `<option ${n === v.sheet ? 'selected' : ''}>${esc(n)}</option>`).join('')}</select></div><div class="vcx" tabindex="0" aria-label="엑셀 표">${t ? t.html : '<div style="padding:12px">빈 시트예요.</div>'}</div>`; $('sh').scrollTop = 0;
}
async function vcClick(a, b) {
  const f = (VC.list || []).find(x => x.id === VC.file) || (VC.list || [])[0], v = b.dataset.v; if (a !== 'vchide' && VC.hide) { VC.hide = ''; vcDraw(); }
  if (a === 'vcopen') { VC.open = true; MP.on = false; VC.drop = !!VC.list && !VC.list.length; render(); try { window.scrollTo(0, 0); } catch (e) {} const e = document.querySelector('[data-a=vcback]'); if (e) e.focus({ preventScroll: true }); await vcLoad(); if (VC.list && !VC.list.length && !VC.drop) { VC.drop = true; vcDraw(); } return; }
  if (a === 'vcback') { vcShut(); return; } if (a === 'vcup') { VC.drop = !VC.drop; VC.say = []; vcDraw(); const e = document.querySelector('.vcp'); if (e) e.focus({ preventScroll: true }); return; }
  if (a === 'vcpick') { if (!VC.up) $('vcFile').click(); return; } if (a === 'vcre') { VC.err = VC.bad = ''; SK.at = 0; await vcLoad(true); return; }
  if (a === 'vcmon') { VC.ym = v; const u = vcUse().get(v); if (u) VC.file = u.id; vcDraw(); return; } if (a === 'vcyr') { const l = [...vcUse().keys()].filter(y => y.startsWith(v)).sort(); VC.ym = l.at(-1); const u = vcUse().get(VC.ym); if (u) VC.file = u.id; vcDraw(); return; }
  if (a === 'vcsee') { const x = VC.refs[+b.dataset.i]; if (x) await openXl(x); return; } if (!f) return;
  if (a === 'vchide') { if (VC.hide !== f.id) { VC.hide = f.id; vcDraw(); return; } VC.hide = ''; try { await API.makerHide(f.id); VC.key = ''; VC.res = null; VC.note = `'${vcName(f)}'을 뺐어요. 같은 파일을 다시 올리면 되살아나요.`; } catch (e) { VC.note = '못 뺐어요: ' + vcErr(e); } await vcLoad(true); return; }
  const say = sheetOpen() ? shSay : vcNote; b.disabled = true;
  try {
    say('파일을 받는 중…'); const o = await vcBook(f), file = vcFile(f, o);
    if (a === 'vcprev') { vcNote(''); xlDrop(); svDrop(); LV = null; cur = { vc: true }; VP = { f, book: o.book, sheet: o.book.names.find(n => MakerCmp.ymOf(n) === VC.ym) || o.book.names[0] }; vcShow(); $('sheet').classList.add('on'); }
    else if (a === 'vcget') { saveFile(file); say(`받았어요: ${file.name}`); }
    else if (a === 'vcsend') { if (isPhone() && canSend(file)) { say(''); try { await navigator.share({ files: [file] }); } catch (e) { if (e && e.name !== 'AbortError') say('보내기 창을 못 열었어요. [다운로드]로 받아 카톡에서 보내 주세요.'); } } else say(isPhone() ? '[다운로드]한 뒤 폰의 파일 앱에서 이 파일을 카톡으로 공유하세요.' : '[다운로드]로 받은 파일을 카톡 대화창에 끌어다 놓으세요.'); }
  } catch (e) { say('못 했어요: ' + vcErr(e)); } finally { b.disabled = false; }
}
document.addEventListener('change', e => { const t = e.target; if (!t) return; if (t.id === 'vcFile') { const l = [...t.files]; t.value = ''; if (l.length) vcPut(l); } else if (t.id === 'vcsel') { VC.file = t.value; VC.hide = ''; VC.note = ''; vcDraw(); } else if (t.id === 'vcsh' && VP) { VP.sheet = t.value; vcShow(); const s = $('vcsh'); if (s) s.focus(); } });
// 끌어 놓기: 비교 화면이면 어디에 놓아도 받음. 막지 않으면 브라우저가 화면을 그 파일로 바꿔 버림
const vcHas = e => !!(e.dataTransfer && [...(e.dataTransfer.types || [])].includes('Files'));
for (const ev of ['dragenter', 'dragover']) window.addEventListener(ev, e => { if (!vcView() || sheetOpen() || !vcHas(e)) return; e.preventDefault(); e.dataTransfer.dropEffect = VC.up ? 'none' : 'copy'; if (!VC.over && !VC.up) { VC.over = true; VC.drop = true; vcDraw(); } });
window.addEventListener('dragleave', e => { if (VC.over && !e.relatedTarget) { VC.over = false; vcDraw(); } });
window.addEventListener('drop', e => { if (!vcHas(e) || !vcView()) return; e.preventDefault(); if (sheetOpen()) return; VC.over = false; VC.drop = true; const l = [...e.dataTransfer.files]; if (l.length) vcPut(l); else { VC.say = [['am', '파일을 못 받았어요. ＋를 눌러 골라 주세요.']]; vcDraw(); } });
// ---- 공장 월말 PDF(설계 97): [원재료총괄] > 당진 원료. PDF를 브라우저에서 읽어 서버에 올리면 노트북이 생산일보와 견주고, 맞으면 원료총괄표에 사용량을 적음. 업체 이름은 서버 설정 ledger.raw.short 에만 ----
const RP = { list: null, mode: '끔', at: 0, err: '', no: false, ym: '', drop: false, over: false, up: '', say: [], busy: false, note: '', tab: false, p: null }, RP_TONE = { '들어감': 'g', '이미 있음': 'g', '사본만': 'b', '대기': 'b', '교체중': 'b', '안 적기': 'n', '확인 필요': 'a', '실패': 'r' }, RP_SAY = { '들어감': '장부에 적음', '이미 있음': '장부와 같음', '사본만': '사본에만 적음', '대기': '견주는 중', '교체중': '적는 중', '안 적기': '안 적음', '실패': '못 함' };
const rpOn = () => (DEMO || !!uid) && !RP.no && !!window.RawPdf && RP.mode !== '끔', rpView = () => TAB === 'book' && BX.tab === 'raw' && SM.raw === 'i1' && rpOn(), rpWho = () => String((putCfg().raw || {}).short || '공장').slice(0, 20), rpYm = m => String(m).slice(0, 7), rpKg = v => v == null ? '' : bxN(Math.round(v * 10) / 10);
function rpList() {
  if (RP.p) return RP.p; RP.at = Date.now();
  return RP.p = (async () => { try { const r = await API.rawList() || {}; RP.mode = r.mode || '끔'; RP.list = r.rows || []; RP.err = ''; } catch (e) { if (/PGRST202|could not find|does not exist/i.test(`${e && e.code} ${vcErr(e)}`)) RP.no = true; else RP.err = vcErr(e); } RP.p = null; if (RP.list && !RP.list.some(x => rpYm(x.month) === RP.ym)) RP.ym = RP.list[0] ? rpYm(RP.list[0].month) : ''; rpDraw(); })();
}
const rpStale = () => !RP.no && Date.now() - RP.at > ((RP.list || []).some(x => ['대기', '교체중'].includes(x.status)) ? 25e3 : 120e3);
const rpRead = async raw => RawPdf.read(await pdfText(raw));   // 읽은 값은 줄·세로 합계가 맞을 때만 나옴
async function pdfText(raw) {   // PDF의 글자와 자리
  if (String.fromCharCode(...raw.slice(0, 5)) !== '%PDF-') throw new Error('PDF 파일이 아니에요'); const lib = await pdfjs(); let doc; try { doc = await lib.getDocument({ data: raw.slice(), isEvalSupported: false }).promise; } catch (e) { throw new Error(/password/i.test(vcErr(e)) ? '암호가 걸린 PDF예요' : 'PDF를 열지 못했어요'); }
  try { const out = []; for (let p = 1; p <= Math.min(doc.numPages, 10); p++) { const t = await (await doc.getPage(p)).getTextContent(); for (const i of t.items) if (i.str && i.str.trim()) out.push({ p, x: i.transform[4], y: i.transform[5], w: i.width, s: i.str }); } return out; } finally { doc.destroy(); }
}
async function rpPut(files) {
  const l = [...files].slice(0, 12); if (!l.length || RP.up) return; RP.say = []; RP.over = false; let ok = '';
  for (const f of l) {
    RP.up = f.name; rpDraw(); const bad = t => RP.say.push(['am', `${f.name}: ${t}`]);
    try {
      if (!/\.pdf$/i.test(f.name)) { bad('PDF 파일이 아니에요'); continue; } if (f.size > VC_MAX) { bad('파일이 너무 커요(5MB까지)'); continue; }
      const raw = new Uint8Array(await f.arrayBuffer()), { month, notes, ...parsed } = await rpRead(raw);
      await API.rawPut({ name: f.name.normalize('NFC').replace(/[\\/:*?"<>|\u0000-\u001f]/g, '_').slice(-200), sha: await sha256(raw), data: b64(raw), month: month + '-01', parsed }); ok = month; RP.say.push(['ok', `${f.name}: ${vcYm(month)} PDF를 올렸어요. 노트북이 생산일보와 견줘요(보통 5분).`], ...notes.map(t => ['am', t]));
    } catch (e) { bad(vcErr(e)); }
  }
  RP.up = ''; if (ok) { RP.ym = ok; RP.drop = RP.say.some(x => x[0] === 'am'); } if (RP.p) await RP.p; await rpList();
}
function rpTable(x) {
  const r = (x.result && x.result.table) || null, c = (x.result && x.result.count) || null, m = x.parsed.mix || {}, l = r || RawPdf.MATS.map(([k, n]) => ({ k, n, pdf: x.parsed.mats[k].use, stock: x.parsed.mats[k].stock, inp: x.parsed.mats[k].in })), d = y => y.calc == null ? '' : Math.abs(y.pdf - y.calc) < .05 ? '0' : (y.pdf > y.calc ? '+' : '−') + rpKg(Math.abs(y.pdf - y.calc)), inBad = y => y.inb != null && Math.abs(y.inp - y.inb) > .5, used = x.result && x.result.use;
  return `<div class="tblw"><table class="intb rpt"><thead><tr><th>원료</th><th class="n">PDF</th><th class="n">생산으로 계산</th><th class="n">차이</th>${LAY ? '<th class="n">PDF 입고</th><th class="n">장부 입고</th><th class="n">PDF 재고</th>' : ''}</tr></thead><tbody>
  <tr><td><b>배합 횟수</b></td><td class="n">벽체 ${m.벽체 ?? 0}<br>바닥 ${m.바닥 ?? 0}</td><td class="n">${c ? `벽체 ${c.ours[0]}<br>바닥 ${c.ours[1]}` : '…'}</td><td class="n ${c && c.pdf.join() !== c.ours.join() ? 'vcd' : ''}">${c ? c.pdf.join() === c.ours.join() ? '0' : '다름' : ''}</td>${LAY ? '<td></td><td></td><td></td>' : ''}</tr>
  ${l.map(y => `<tr data-rp="${esc(y.k)}"><td><b>${esc(y.n)}</b>${!LAY && inBad(y) ? `<small class="vcd">입고 PDF ${rpKg(y.inp)} · 장부 ${rpKg(y.inb)}</small>` : ''}</td><td class="n">${rpKg(y.pdf)}</td><td class="n">${y.calc == null ? '…' : rpKg(y.calc)}</td><td class="n ${y.off ? 'vcd' : ''}">${d(y)}</td>${LAY ? `<td class="n">${y.inp == null ? '안 봄' : rpKg(y.inp)}</td><td class="n ${inBad(y) ? 'vcd' : ''}">${y.inb == null ? '' : rpKg(y.inb)}</td><td class="n">${rpKg(y.stock)}</td>` : ''}</tr>`).join('')}</tbody></table></div>${used && x.status !== '확인 필요' && x.want && x.want.use ? `<div class="lb">고른 대로 ${x.want.use === '계산' ? '계산' : 'PDF'} 값으로 적었어요.</div>` : ''}`;
}
function rpActs(x) {   // 이 달에 누를 수 있는 것
  const r = x.result || {}, t = r.table || [], sand = r.sand && !(x.want && x.want.sand), c = r.count && r.count.pdf.join() !== r.count.ours.join(), off = c || t.some(y => y.off), lack = t.some(y => y.inb != null && Math.abs(y.inp - y.inb) > .5 && !(y.k === '6호사' && r.sand)), b = (v, n, k = '') => `<button class="bt ${k}" data-a="rpgo" data-v="${v}" ${RP.busy ? 'disabled' : ''}>${n}</button>`;
  if (x.status === '확인 필요' && !r.stuck) return [sand ? b('sand', `PDF의 6호사 입고 ${r.sand}번도 함께 적기`, 'bp') : '', off || lack ? b('PDF', lack && !off ? '그래도 적기' : 'PDF 값으로 적기', sand ? '' : 'bp') : '', off ? b('계산', '계산 값으로 적기') : '', b('again', '다시 견주기'), b('skip', '이 달은 안 적기')].join('');
  if (['확인 필요', '실패', '안 적기'].includes(x.status)) return b('again', '다시 견주기'); return x.status === '사본만' && RP.mode === '실제' ? b('real', '원본 장부에 적기', 'bp') : '';
}
function rpHtml() {
  const who = esc(rpWho()), l = RP.list || [], x = l.find(y => rpYm(y.month) === RP.ym), st = y => `<span class="vct ${RP_TONE[y.status] || 'b'}">${RP_SAY[y.status] || y.status}</span>`, r = (x && x.result) || {}, say = RP.say.map(([c, t]) => `<div class="${c === 'ok' ? 'good' : 'warn'}">${esc(t)}</div>`).join('');
  const need = RP.need && !l.some(y => rpYm(y.month) === RP.need);   // 마감 점검에서 온 '아직 안 올린 달'(설계 118)
  const tab = x && ['g', 'n'].includes(RP_TONE[x.status]) ? RP.tab : null;   // 끝난 달은 접어 둠
  const head = `<div class="inh"><b>${who} 월말 PDF 비교</b><span class="chips"><button class="bt sm bp" data-a="rpup" aria-expanded="${RP.drop}">PDF 올리기</button></span></div>`;
  const drop = !RP.drop ? '' : `${need ? `<div class="spn"><span class="chip need">확인할 곳</span> ${vcYm(RP.need)} PDF를 아직 안 올렸어요. 아래 칸에 올려 주세요.</div>` : ''}<div class="vcz ${RP.over ? 'ov' : ''}${need ? ' spz' : ''}" id="rpz">${RP.up ? `<b>${esc(RP.up)}</b><div class="lb" role="status">읽고 올리는 중…</div>` : `<button class="vcp" data-a="rppick" aria-label="PDF 고르기">＋</button><b>${isPhone() ? '＋를 눌러 PDF를 고르세요' : '＋를 눌러 고르거나, PDF를 여기로 끌어다 놓으세요'}</b><div class="lb">${who}에서 월말에 온 원자재 재고수불현황 PDF.</div>`}</div>${say ? `<div role="status" class="vcs">${say}</div>` : ''}`;
  const why = x && !x.reasons.length ? { '대기': '노트북이 생산일보와 견주는 중이에요(보통 5분).', '교체중': '원료총괄표에 적는 중이에요.', '들어감': `원료 시트 10개에 ${+RP.ym.slice(5)}월 사용량을 적었어요${r.sand && x.want && x.want.sand ? `. 6호사 입고 ${r.sand}번도 함께 적었어요` : ''}.`, '사본만': '시험이라 사본에만 적어 봤어요. 원본 장부는 그대로예요.', '안 적기': '이 달은 장부에 안 적기로 했어요.' }[x.status] : '';
  const body = RP.err ? `<div class="warn">올린 PDF 목록을 못 불러왔어요 · ${esc(RP.err)} <button class="bt sm" data-a="rpre">다시</button></div>` : !l.length ? `<div class="lb">월말에 온 PDF를 올리면 생산일보로 계산한 사용량과 견줘요. 맞으면 원료별 시트에 저절로 적고, 다르면 안 적고 여기서 물어봐요.</div>` : `${l.length > 1 ? `<div class="chips" role="group" aria-label="달 고르기">${l.slice(0, 12).map(y => `<button class="fc ${y === x ? 'on' : ''}" data-a="rpym" data-v="${rpYm(y.month)}" aria-pressed="${y === x}">${vcYm(rpYm(y.month))}</button>`).join('')}</div>` : ''}
    <div class="vch"><b>${vcYm(RP.ym)}</b>${st(x)}</div>${why ? `<div class="lb">${esc(why)}</div>` : ''}${x.reasons.map(t => `<div class="${RP_TONE[x.status] === 'g' ? 'good' : x.status === '대기' ? 'lb' : 'warn'}">${esc(t)}</div>`).join('')}${(r.notes || []).length ? `<div class="lb rpn">${r.notes.map(t => `<div>· ${esc(t)}</div>`).join('')}</div>` : ''}
    <div class="btns rpb">${rpActs(x)}<button class="bt" data-a="rpsee">PDF 보기</button>${tab == null ? '' : `<button class="bt" data-a="rptab" aria-expanded="${!!tab}">${tab ? '비교표 접기' : '비교표 보기'}</button>`}</div>${tab === false ? '' : rpTable(x)}`;
  return `${head}${drop}${body}<div class="lb" role="status" ${RP.note ? '' : 'hidden'}>${esc(RP.note)}</div>`;
}
function rpDraw() {
  const e = $('rpv'); if (!e) return; const on = rpView(); e.hidden = !on; if (!on) return; const h = rpHtml(); if (e._h === h) return; const a = document.activeElement, f = e.contains(a) ? { ...a.dataset } : null; e._h = h; e.innerHTML = h;
  if (f && f.a) { const x = [...e.querySelectorAll(`[data-a="${f.a}"]`)].find(y => y.dataset.v === f.v) || e.querySelector('[data-a=rpup]'); if (x) x.focus({ preventScroll: true }); }
}
async function rpClick(a, b) {
  const x = (RP.list || []).find(y => rpYm(y.month) === RP.ym), v = b.dataset.v;
  if (a === 'rpup') { RP.drop = !RP.drop; RP.say = []; RP.note = ''; rpDraw(); return; } if (a === 'rppick') { if (!RP.up) $('rpFile').click(); return; } if (a === 'rpre') { RP.err = ''; await rpList(); return; } if (a === 'rptab') { RP.tab = !RP.tab; rpDraw(); return; } if (a === 'rpym') { RP.ym = v; RP.note = ''; rpDraw(); return; } if (!x) return;
  if (a === 'rpgo') {
    if (RP.busy) return; const w = x.want || {}, p = v === 'skip' ? { skip: true } : v === 'again' ? {} : v === 'real' ? w : v === 'sand' ? { ...w, sand: true } : { ...w, use: v }; RP.busy = true; RP.note = ''; rpDraw();
    try { await API.rawPick(x.id, x.rev, p); RP.note = v === 'skip' ? '이 달은 안 적어요. [다시 견주기]로 되돌릴 수 있어요.' : '노트북에 맡겼어요. 보통 5분 안에 결과가 나와요.'; } catch (e) { RP.note = '못 했어요: ' + vcErr(e); } RP.busy = false; if (RP.p) await RP.p; await rpList(); return;
  }
  const say = sheetOpen() ? shSay : t => { RP.note = t; rpDraw(); }; b.disabled = true;
  try {
    say('PDF를 받는 중…'); const g = await API.rawGet(x.id); if (!g || !g.data) throw new Error('올린 PDF를 못 찾았어요'); const raw = unb64(g.data); if (window.crypto && crypto.subtle && await sha256(raw) !== x.sha) throw new Error('받는 중에 깨졌어요. 다시 눌러 주세요');
    if (a === 'rpget') { saveFile(new File([raw], x.name, { type: 'application/pdf' })); say(`받았어요: ${x.name}`); return; }
    const doc = await (await pdfjs()).getDocument({ data: raw, isEvalSupported: false }).promise; let c; try { c = await pdfShot(doc, 1600, 8e6); } finally { doc.destroy(); }
    say(''); xlDrop(); svDrop(); LV = null; cur = { rp: true }; $('sh').innerHTML = `${fsHead(esc(x.name.replace(/\.pdf$/i, '')), 18)}<div class="btns"><button class="bt bp" data-a="rpget">다운로드</button><button class="bt" data-a="close">닫기</button></div><div class="lb" id="shMsg" role="status"></div><div class="rpp" tabindex="0" role="group" aria-label="PDF 그림"></div>`; $('sh').querySelector('.rpp').append(c); $('sh').scrollTop = 0; $('sheet').classList.add('on');
  } catch (e) { say('못 했어요: ' + vcErr(e)); } finally { b.disabled = false; }
}
document.addEventListener('change', e => { const t = e.target; if (t && t.id === 'rpFile') { const l = [...t.files]; t.value = ''; if (l.length) rpPut(l); } });
for (const ev of ['dragenter', 'dragover']) window.addEventListener(ev, e => { if (!rpView() || sheetOpen() || !vcHas(e)) return; e.preventDefault(); e.dataTransfer.dropEffect = RP.up ? 'none' : 'copy'; if (!RP.over && !RP.up) { RP.over = true; RP.drop = true; rpDraw(); } });
window.addEventListener('dragleave', e => { if (RP.over && !e.relatedTarget) { RP.over = false; rpDraw(); } });
window.addEventListener('drop', e => { if (!vcHas(e) || !rpView()) return; e.preventDefault(); if (sheetOpen()) return; RP.over = false; RP.drop = true; const l = [...e.dataTransfer.files]; if (l.length) rpPut(l); else { RP.say = [['am', '파일을 못 받았어요. ＋를 눌러 골라 주세요.']]; rpDraw(); } });
setInterval(() => { if (!BOARD && !sheetOpen() && document.visibilityState !== 'hidden' && rpView() && rpStale()) rpList(); }, 30e3);
// ---- 원료 업체 거래명세서 PDF ↔ 공장 월말 자재 PDF(설계 127): 한 원료의 날짜별 입고를 견줌. 보기만 함. 업체 이름은 서버 설정 ledger.maker_pdf 에만. 서버 067·설정이 없으면 안 보임. 공장 쪽은 [원료총괄표]에서 올린 PDF(RP)를 그대로 씀 ----
const MP = { on: false, list: null, at: 0, err: '', no: false, ym: '', drop: false, over: false, up: '', say: [], note: '', busy: false, hide: '', pic: '', pics: new Map(), pn: 0, file: '' };
const mpCfg = () => { const c = putCfg().maker_pdf, t = c ? JSON.stringify(c) : ''; if (MP.raw !== t) { MP.raw = t; MP.cfg = window.MakerPdf ? MakerPdf.setup(c) : null; } return MP.cfg; };
const mpOn = () => (DEMO || !!uid) && !MP.no && !!mpCfg(), mpView = () => TAB === 'book' && BX.tab === 'in' && VC.open && MP.on && mpOn(), mpAll = () => (MP.list || []).filter(f => f.maker === mpCfg().key), mpUse = () => { const m = new Map(); for (const f of mpAll()) if (!m.has(f.month)) m.set(f.month, f); return m; };   // 달 → 그 달 것 가운데 가장 나중에 올린 명세서
const mpRaws = () => new Map((RP.list || []).map(x => [rpYm(x.month), x])), mpPlant = x => { const p = x && x.parsed, t = p && p.mats && p.mats[mpCfg().mat]; return t ? { sand: mpCfg().mat === '6호사' && Array.isArray(p.sand) ? p.sand : [], total: Number(t.in) || 0 } : null; };
const mpYms = () => [...new Set([...mpUse().keys(), ...[...mpRaws()].filter(([, x]) => mpPlant(x)).map(([y]) => y)])].sort(), mpAt = ym => { const f = mpUse().get(ym), b = mpPlant(mpRaws().get(ym)); return f || b ? MakerPdf.compare(f ? f.parsed.lines : null, b, ym) : null; };
const josa = (w, a, b) => { const c = String(w).slice(-1).charCodeAt(0) - 0xAC00; return w + (c >= 0 && c < 11172 && c % 28 ? a : b); };   // 은/는 이/가
const mpTitle = () => `${mpCfg().short}(${mpCfg().label})`, mpName = f => f.name.replace(/\.pdf$/i, ''), mpKg = v => v == null ? '-' : bxN(Math.round(v * 10) / 10), mpSign = v => v == null ? '-' : Math.abs(v) <= .5 ? '0' : (v > 0 ? '+' : '−') + mpKg(Math.abs(v));
const cmpHead = t => !(mpOn() && vcOn()) ? `<b>${t}</b>` : `<b>입고 월별 비교</b><span class="chips" role="group" aria-label="업체 고르기">${[['vcopen', esc(vcCfg().short), !MP.on], ['mpopen', esc(mpTitle()), MP.on]].map(([a, n, on]) => `<button class="fc ${on ? 'on' : ''}" data-a="${a}" aria-pressed="${on}">${n}</button>`).join('')}</span>`;
function cmpCard() {   // 입고 맨 위의 들어가는 칸
  if (!mpOn()) return vcOn() ? vcCard() : ''; if (!MP.at) setTimeout(() => mpList(), 0); if (vcOn() && !VC.list && !VC.at) setTimeout(() => vcList(), 0);
  return `<div class="cd vce" id="mpe"><div><b>입고 월별 비교</b><div class="lb">업체가 보낸 월별 명세서를 견줘요</div></div><span class="chips">${vcOn() ? `<button class="bt" data-a="vcopen">${esc(vcCfg().short)} 비교</button>` : ''}<button class="bt bp" data-a="mpopen">${esc(mpCfg().label)} 비교</button></span></div>`;
}
async function mpList() {
  MP.at = Date.now(); try { MP.list = await API.mpList() || []; MP.err = ''; } catch (e) { if (/PGRST202|could not find|does not exist/i.test(`${e && e.code} ${vcErr(e)}`)) { MP.no = true; if ($('mpe') || $('mpv')) render(); return; } MP.err = vcErr(e); }
  mpDraw();
}
async function mpLoad(force) {   // 비교 화면을 열 때와 1분마다. 공장 쪽 PDF 목록도 함께
  if (!mpView() || MP.busy || !force && MP.list && Date.now() - MP.at < 55e3) return; MP.busy = true; mpDraw(); try { await Promise.all([mpList(), rpList()]); } finally { MP.busy = false; } const l = mpYms(), u = [...mpUse().keys()].sort(); if (!l.includes(MP.ym)) MP.ym = u.at(-1) || l.at(-1) || ''; mpDraw();
}
async function mpPut(files) {   // 하나씩 읽어 셈이 맞을 때만 올림
  const cfg = mpCfg(), l = [...files].slice(0, 12); if (!cfg || !l.length || MP.up) return; MP.say = []; MP.over = false; let ok = '';
  for (const f of l) {
    MP.up = f.name; mpDraw(); const bad = t => MP.say.push(['am', `${f.name}: ${t}`]);
    try {
      if (!/\.pdf$/i.test(f.name)) { bad('PDF 파일이 아니에요'); continue; } if (f.size > VC_MAX) { bad('파일이 너무 커요(5MB까지)'); continue; }
      const raw = new Uint8Array(await f.arrayBuffer()), { month, ...parsed } = MakerPdf.read(await pdfText(raw), cfg), r = await API.mpPut({ maker: cfg.key, name: f.name.normalize('NFC').replace(/[\\/:*?"<>|\u0000-\u001f]/g, '_').slice(-200), sha: await sha256(raw), data: b64(raw), month: month + '-01', parsed });
      ok = month; MP.say.push(['ok', `${f.name}: ${r.had ? '이미 올린 파일이라 그대로 써요' : '올렸어요'} · ${vcYm(month)} ${parsed.lines.length}번 ${mpKg(parsed.total.kg)}kg`]);
    } catch (e) { bad(vcErr(e)); }
  }
  MP.up = ''; if (ok) { MP.ym = ok; MP.file = ''; MP.pic = ''; MP.drop = MP.say.some(x => x[0] === 'am'); while (MP.busy) await new Promise(r => setTimeout(r, 50)); await mpLoad(true); } else mpDraw();
}
// 화면
const MP_TONE = { 맞음: 'g', '날짜 확인': 'b', '수량 다름': 'a', '공장에 없음': 'r', '명세서에 없음': 'r', '반품·정정': 'b' }, mpTag = s => `<span class="vct ${MP_TONE[s] || 'n'}">${esc(s === '공장에 없음' ? rpWho() + '에 없음' : s === '명세서에 없음' ? mpCfg().short + '에 없음' : s === '공장 자료 대기' ? rpWho() + ' 자료 대기' : s)}</span>`;
const mpTone = r => !r ? ['없음', 'n'] : r.wait === '명세서' ? ['명세서 없음', 'n'] : r.wait ? [r.odd ? `확인 ${r.odd}` : '대기', r.odd ? 'a' : 'n'] : r.bad ? [`${r.bad}건`, 'a'] : !r.byDay ? Math.abs(r.diff) <= .5 ? ['합계 맞음', 'g'] : ['합계 다름', 'a'] : r.look || r.odd ? [`확인 ${r.look + r.odd}`, 'b'] : ['맞음', 'g'];
function mpWhy(x, r) {   // 줄마다 볼 것
  const me = mpCfg().short, who = rpWho(), t = [], md = l => l.map(y => `${+MP.ym.slice(5)}/${y.day}`).join('·'), won = r.price && x.diff ? `(약 ${bxN(Math.round(Math.abs(x.diff) * r.price))}원, 부가세 별도)` : '';
  if (x.st === '날짜 확인') t.push(`수량은 같은데 날짜가 ${x.far}일 달라요. ${me} ${md(x.a)}, ${who} ${md(x.b)}`); if (x.st === '수량 다름') t.push(`${josa(me, '이', '가')} ${mpKg(Math.abs(x.diff))}kg ${x.diff > 0 ? '많아요' : '적어요'} ${won}`); if (x.edge) t.push('달이 바뀌는 날이라 앞뒤 달 자료에 있을 수 있어요');
  if (x.a.length > 1 || x.b.length > 1) { const l = x.a.length > 1 ? x.a : x.b; t.push(`${josa(x.a.length > 1 ? me : who, '은', '는')} ${l.map(y => mpKg(y.kg)).join(' + ')}으로 나눠 적음`); } if (x.odd) t.push(`이 달 다른 차는 보통 ${mpKg(r.mid)}kg이에요`); return esc(t.join('. ').trim());
}
function mpTable(r) {
  const me = esc(mpCfg().short), who = esc(rpWho()), m = +MP.ym.slice(5), wait = `<span class="lb">${m}월 자료 대기</span>`, a = x => x.qa == null ? r.wait === '명세서' ? wait : '없음' : mpKg(x.qa), b = x => x.qb == null ? r.wait === '공장' ? wait : x.st === '날짜 없음' ? '<span class="lb">날짜 없음</span>' : x.st === '반품·정정' ? '-' : '없음' : mpKg(x.qb), tags = x => mpTag(x.st) + (x.odd ? ' <span class="vct a">수량 확인</span>' : ''), dc = x => x.diff && Math.abs(x.diff) > .5 ? 'vcd' : '', hot = x => MakerPdf.isBad(x.st) || x.odd;
  if (LAY) return `<div class="tblw"><table class="intb vcb mpt"><thead><tr><th>날짜</th><th class="n">${me} 명세서(kg)</th><th class="n">${who} 월별자재(kg)</th><th class="n">차이</th><th>결과</th><th>확인할 것</th></tr></thead><tbody>${r.rows.map(x => `<tr class="${hot(x) ? 'hot' : ''}" data-mp="${x.day}"><td><b>${m}/${x.day}</b></td><td class="n ${x.odd ? 'vcd' : ''}">${a(x)}</td><td class="n">${b(x)}</td><td class="n ${dc(x)}">${mpSign(x.diff)}</td><td>${tags(x)}</td><td class="vcw">${mpWhy(x, r)}</td></tr>`).join('')}<tr class="sum"><td><b>합계</b></td><td class="n">${mpKg(r.ka)}<small>${r.na ? r.na + '번' : ''}</small></td><td class="n">${mpKg(r.kb)}<small>${r.nb ? r.nb + '번' : ''}</small></td><td class="n ${r.diff && Math.abs(r.diff) > .5 ? 'vcd' : ''}">${mpSign(r.diff)}</td><td></td><td></td></tr></tbody></table></div>`;
  const ok = x => !x.odd && (x.st === '맞음' || !!r.wait && x.st !== '반품·정정'), good = r.rows.filter(ok); return r.rows.filter(x => !ok(x)).map(x => `<div class="vcc" data-mp="${x.day}"><div class="vch"><b>${m}/${x.day}</b><span>${tags(x)}</span></div><div class="vcv"><span><small>${me}</small>${a(x)}</span><span><small>${who}</small>${b(x)}</span><span><small>차이</small><span class="${dc(x)}">${mpSign(x.diff)}</span></span></div>${mpWhy(x, r) ? `<div class="vcw">${mpWhy(x, r)}</div>` : ''}</div>`).join('') + (good.length ? `<div class="vcc"><div>${mpTag(good[0].st)}</div>${good.map(x => `<div class="vcg" data-mp="${x.day}"><span>${m}/${x.day}</span><b>${mpKg(x.qa ?? x.qb)}kg</b></div>`).join('')}</div>` : '') + `<div class="vcc"><div class="vch"><b>합계</b></div><div class="vcv"><span><small>${me}</small>${mpKg(r.ka)}</span><span><small>${who}</small>${mpKg(r.kb)}</span><span><small>차이</small>${mpSign(r.diff)}</span></div></div>`;
}
function mpMonths() {
  const l = mpYms(), yr = MP.ym.slice(0, 4), yrs = [...new Set(l.map(y => y.slice(0, 4)))]; if (!yr) return '';
  return `${yrs.length > 1 ? `<div class="chips" role="group" aria-label="해 고르기">${yrs.map(y => `<button class="fc ${y === yr ? 'on' : ''}" data-a="mpyr" data-v="${y}" aria-pressed="${y === yr}">${y}년</button>`).join('')}</div>` : ''}<div class="vcm" role="group" aria-label="${yr}년 달 고르기">${[...Array(12)].map((_, i) => { const y = `${yr}-${String(i + 1).padStart(2, '0')}`, t = mpTone(mpAt(y)); return `<button data-a="mpmon" data-v="${y}" class="${y === MP.ym ? 'on' : ''}" aria-pressed="${y === MP.ym}" ${l.includes(y) ? '' : 'disabled'}>${i + 1}월<small class="${t[1]}">${t[0]}</small></button>`; }).join('')}</div>`;
}
function mpDropBox() {
  if (!MP.drop) return ''; const say = MP.say.map(([c, t]) => `<div class="${c === 'ok' ? 'good' : 'warn'}">${esc(t)}</div>`).join('');
  return `<div class="vcz ${MP.over ? 'ov' : ''}" id="mpz">${MP.up ? `<b>${esc(MP.up)}</b><div class="lb" role="status">읽고 올리는 중…</div>` : `<button class="vcp" data-a="mppick" aria-label="명세서 PDF 고르기">＋</button><b>${isPhone() ? '＋를 눌러 PDF를 고르세요' : '＋를 눌러 고르거나, PDF를 여기로 끌어다 놓으세요'}</b><div class="lb">${esc(mpCfg().short)}에서 온 월별 거래명세서 PDF. 여러 개도 돼요.</div>`}</div>${say ? `<div role="status" class="vcs">${say}</div>` : ''}`;
}
function mpHtml() {
  const me = esc(mpCfg().short), who = esc(rpWho()), r = MP.ym && mpAt(MP.ym), f = mpUse().get(MP.ym), many = mpAll().filter(x => x.month === MP.ym).length > 1, m = +MP.ym.slice(5), box = (c, t, v) => `<div class="${c}"><small>${t}</small><b>${v}</b></div>`, T = f && f.parsed.total, re = '<button class="bt sm" data-a="mpre">다시</button>';
  const body = MP.err ? `<div class="warn">올린 명세서 목록을 못 불러왔어요 · ${esc(MP.err)} ${re}</div>` : !MP.list ? '<div class="lb" role="status">불러오는 중…</div>' : `${RP.err ? `<div class="warn">${who} PDF 목록을 못 불러와서 아직 못 견줬어요 · ${esc(RP.err)} ${re}</div>` : ''}${!r ? `<div class="lb">아직 올린 명세서가 없어요. [명세서 올리기]로 ${me}에서 온 월별 PDF를 올리면 ${who} 월말 PDF와 날짜별로 견줘요.</div>`
    : `${mpMonths()}<div class="vck">${r.wait ? box('', r.wait === '공장' ? `${who} 자료 대기` : `${me} 명세서 대기`, `${r.rows.length}번`) : box('g', '맞음', r.good + '번')}${r.wait ? '' : box('a', '다르거나 한쪽에만', r.bad + '번')}${box(r.odd + r.look ? 'b' : '', r.wait ? '그중 수량 확인' : '날짜·수량 확인', r.look + r.odd + '번')}${box(r.diff && Math.abs(r.diff) > .5 ? 'a' : '', r.diff == null ? `${m}월 수량` : `${m}월 수량 차이`, (r.diff == null ? mpKg(r.ka ?? r.kb) : mpSign(r.diff)) + 'kg')}${T ? box('', `${m}월 ${me} 청구(부가세 별도)`, bxN(T.won) + '원') : ''}</div>
    ${f && (f.parsed.say || []).length ? `<div class="warn">${me} 명세서에서 봐 주세요: ${f.parsed.say.map(esc).join(' / ')}</div>` : ''}${!r.wait && !r.byDay && r.kb > 0 ? `<div class="warn">${who} PDF에서 날짜별 입고를 못 읽어 월 합계만 견줬어요.</div>` : ''}${mpTable(r)}
    <div class="lb">${r.wait === '공장' ? `${who} ${m}월 PDF는 [원료총괄표]에 올려요. 올리면 여기서 저절로 견줘요.` : r.wait ? `${me} ${m}월 명세서를 올리면 견줘요.` : `${esc(mpName(f))} 파일과 ${who} ${m}월 월말 PDF의 ${esc(mpCfg().label)} 입고를 견줬어요.`}${many ? ' 같은 달 명세서가 여러 개라 가장 나중에 올린 것을 썼어요.' : ''} 보기만 하고 장부는 안 고쳐요.</div>`}`;
  return `<div class="inh">${cmpHead(`${esc(mpTitle())} 월별 비교`)}<span class="chips"><button class="bt sm" data-a="vcback">입고 적기로</button><button class="bt sm bp" data-a="mpup" aria-expanded="${MP.drop}">명세서 올리기</button></span></div>${mpDropBox()}${body}`;
}
const mpCur = () => mpAll().find(x => x.id === MP.file) || mpUse().get(MP.ym) || null;
function mpBarHtml() {
  const l = mpAll(), f = mpCur(), me = esc(mpCfg().short); if (!f) return `<div class="xfr"><b>${me} 명세서</b><span class="lb">${!MP.list ? '불러오는 중…' : l.length ? `${+MP.ym.slice(5)}월 명세서는 아직 없어요` : '올린 파일이 없어요'}</span></div><div class="lb" role="status" ${MP.note ? '' : 'hidden'}>${esc(MP.note)}</div>`;
  return `<div class="xfr"><b>${me} 명세서</b>${l.length > 1 ? `<select class="xfs" id="mpsel" aria-label="명세서 고르기">${l.map(x => `<option value="${esc(x.id)}" ${x === f ? 'selected' : ''}>${esc(mpName(x))} (${tm(x.at)})</option>`).join('')}</select>` : `<span class="xfn">${esc(mpName(f))}</span>`}<span class="lb">${tm(f.at)} 올림 · ${xfSize(f.size)}</span><div class="xfb"><button class="bt" data-a="mpprev" data-v="inv">미리보기</button><button class="bt" data-a="mpget" data-v="inv">다운로드</button><button class="bt" data-a="mpsend" data-v="inv">카톡 보내기</button><button class="bt ${MP.hide === f.id ? 'br' : ''}" data-a="mphide">${MP.hide === f.id ? '정말 빼기' : '이 파일 빼기'}</button></div></div><div class="lb" role="status" ${MP.note ? '' : 'hidden'}>${esc(MP.note)}</div>`;
}
const mpDoc = k => { const x = k === 'raw' ? mpRaws().get(MP.ym) : mpCur(); return x ? { k, x, id: k + x.id + x.sha } : null; };   // 지금 볼 PDF: inv 명세서, raw 공장
function mpPicHtml() {   // 맨 아래: 자료 모습 그대로
  const a = mpDoc('inv'), b = mpDoc('raw'), now = (MP.pic === 'raw' ? b || a : a || b); if (!now) return '';
  return `<div class="inh"><b>자료 모습</b><span class="chips" role="group" aria-label="자료 고르기">${[[a, 'inv', `${mpCfg().short} 명세서`], [b, 'raw', `${rpWho()} 월말 PDF`]].map(([d, k, n]) => `<button class="fc ${d && d === now ? 'on' : ''}" data-a="mppic" data-v="${k}" aria-pressed="${!!d && d === now}" ${d ? '' : 'disabled'}>${esc(n)}${d ? '' : ' 대기'}</button>`).join('')}</span><span class="chips"><button class="bt sm" data-a="mpprev" data-v="${now.k}">크게 보기</button></span></div><div class="rpp" id="mppp" data-id="${esc(now.id)}" role="group" aria-label="PDF 그림"><div style="padding:14px;color:#333">PDF를 불러오는 중…</div></div>`;
}
async function mpPic() {   // 그림은 한 번만 그려 두고, 화면이 다시 그려지면 붙이기만
  const e = $('mppp'); if (!e || e.dataset.on) return; const d = mpDoc(e.dataset.id.slice(0, 3)); if (!d || d.id !== e.dataset.id) return; e.dataset.on = '1'; const n = ++MP.pn;
  try { if (!MP.pics.has(d.id)) { const c = await mpShot(await mpRaw(d)); MP.pics.set(d.id, c); while (MP.pics.size > 4) MP.pics.delete(MP.pics.keys().next().value); } const x = $('mppp'); if (x && x.dataset.id === d.id) { x.textContent = ''; x.append(MP.pics.get(d.id)); } } catch (er) { const x = $('mppp'); if (x && x.dataset.id === d.id && n === MP.pn) x.innerHTML = `<div style="padding:14px;color:#333">그림을 못 불러왔어요 · ${esc(vcErr(er))}</div>`; }
}
async function mpRaw({ k, x }) { const g = await (k === 'raw' ? API.rawGet(x.id) : API.mpGet(x.id)); if (!g || !g.data) throw new Error('올린 PDF를 못 찾았어요'); const raw = unb64(g.data); if (window.crypto && crypto.subtle && await sha256(raw) !== x.sha) throw new Error('받는 중에 깨졌어요. 다시 눌러 주세요'); return raw; }
async function mpShot(raw) { const doc = await (await pdfjs()).getDocument({ data: raw.slice(), isEvalSupported: false }).promise; try { return await pdfShot(doc, 1600, 8e6); } finally { doc.destroy(); } }
const mpBox = () => `<section class="cd in0" id="mpv" aria-label="월별 비교">${mpHtml()}</section><section class="cd in0" id="mpp" aria-label="자료 모습">${mpPicHtml()}</section>`, mpBar = () => `<section class="cd xf2" id="mpx" aria-label="거래명세서">${mpBarHtml()}</section>`;
function mpDraw() {   // 바뀐 데만. 누르던 자리는 그대로
  if (!$('mpv')) return; if (!mpOn()) { render(); return; }
  const put = (id, h) => { const e = $(id); if (!e || e._h === h) return; const a = document.activeElement, f = e.contains(a) ? { ...a.dataset, id: a.id } : null; e._h = h; e.innerHTML = h; if (f) { const x = f.id ? $(f.id) : f.a && [...e.querySelectorAll(`[data-a="${f.a}"]`)].find(y => y.dataset.v === f.v); if (x) x.focus({ preventScroll: true }); } };
  put('mpv', mpHtml()); put('mpx', mpBarHtml()); put('mpp', mpPicHtml()); $('mpp').hidden = !$('mppp'); mpPic();
}
const mpNote = t => { MP.note = t; mpDraw(); };
async function mpClick(a, b) {
  const v = b.dataset.v, f = mpCur(); if (a !== 'mphide' && MP.hide) { MP.hide = ''; mpDraw(); }
  if (a === 'mpopen') { VC.open = true; MP.on = true; MP.drop = !!MP.list && !mpAll().length; render(); try { window.scrollTo(0, 0); } catch (e) {} const e = document.querySelector('[data-a=vcback]'); if (e) e.focus({ preventScroll: true }); await mpLoad(true); if (MP.list && !mpAll().length && !MP.drop) { MP.drop = true; mpDraw(); } return; }
  if (a === 'mpup') { MP.drop = !MP.drop; MP.say = []; mpDraw(); const e = document.querySelector('#mpz .vcp'); if (e) e.focus({ preventScroll: true }); return; } if (a === 'mppick') { if (!MP.up) $('mpFile').click(); return; } if (a === 'mpre') { MP.err = RP.err = ''; await mpLoad(true); return; }
  if (a === 'mpmon' || a === 'mpyr') { MP.ym = a === 'mpmon' ? v : mpYms().filter(y => y.startsWith(v)).at(-1) || MP.ym; MP.file = ''; MP.pic = ''; MP.note = ''; mpDraw(); return; } if (a === 'mppic') { MP.pic = v; mpDraw(); return; }
  if (a === 'mphide') { if (!f) return; if (MP.hide !== f.id) { MP.hide = f.id; mpDraw(); return; } MP.hide = ''; try { await API.mpHide(f.id); MP.file = ''; MP.note = `'${mpName(f)}'을 뺐어요. 같은 파일을 다시 올리면 되살아나요.`; } catch (e) { MP.note = '못 뺐어요: ' + vcErr(e); } await mpLoad(true); return; }
  const d = mpDoc(v); if (!d) return; const say = sheetOpen() ? shSay : mpNote; b.disabled = true;
  try {
    say('PDF를 받는 중…'); const raw = await mpRaw(d), file = new File([raw], d.x.name, { type: 'application/pdf' });
    if (a === 'mpget') { saveFile(file); say(`받았어요: ${file.name}`); }
    else if (a === 'mpsend') { if (isPhone() && canSend(file)) { say(''); try { await navigator.share({ files: [file] }); } catch (e) { if (e && e.name !== 'AbortError') say('보내기 창을 못 열었어요. [다운로드]로 받아 카톡에서 보내 주세요.'); } } else say(isPhone() ? '[다운로드]한 뒤 폰의 파일 앱에서 이 파일을 카톡으로 공유하세요.' : '[다운로드]로 받은 파일을 카톡 대화창에 끌어다 놓으세요.'); }
    else if (a === 'mpprev') { const c = await mpShot(raw); mpNote(''); xlDrop(); svDrop(); LV = null; cur = { mp: true }; $('sh').innerHTML = `${fsHead(esc(d.x.name.replace(/\.pdf$/i, '')), 18)}<div class="btns"><button class="bt bp" data-a="mpget" data-v="${d.k}">다운로드</button><button class="bt" data-a="close">닫기</button></div><div class="lb" id="shMsg" role="status"></div><div class="rpp" tabindex="0" role="group" aria-label="PDF 그림"></div>`; $('sh').querySelector('.rpp').append(c); $('sh').scrollTop = 0; $('sheet').classList.add('on'); }
  } catch (e) { say('못 했어요: ' + vcErr(e)); } finally { b.disabled = false; }
}
document.addEventListener('change', e => { const t = e.target; if (!t) return; if (t.id === 'mpFile') { const l = [...t.files]; t.value = ''; if (l.length) mpPut(l); } else if (t.id === 'mpsel') { const f = mpAll().find(x => x.id === t.value); if (f) { MP.file = f.id; MP.ym = f.month; } MP.hide = MP.note = MP.pic = ''; mpDraw(); } });
for (const ev of ['dragenter', 'dragover']) window.addEventListener(ev, e => { if (!mpView() || sheetOpen() || !vcHas(e)) return; e.preventDefault(); e.dataTransfer.dropEffect = MP.up ? 'none' : 'copy'; if (!MP.over && !MP.up) { MP.over = true; MP.drop = true; mpDraw(); } });
window.addEventListener('dragleave', e => { if (MP.over && !e.relatedTarget) { MP.over = false; mpDraw(); } });
window.addEventListener('drop', e => { if (!vcHas(e) || !mpView()) return; e.preventDefault(); if (sheetOpen()) return; MP.over = false; MP.drop = true; const l = [...e.dataTransfer.files]; if (l.length) mpPut(l); else { MP.say = [['am', '파일을 못 받았어요. ＋를 눌러 골라 주세요.']]; mpDraw(); } });
setInterval(() => { if (!BOARD && !sheetOpen() && !MP.up && document.visibilityState !== 'hidden' && mpView()) mpLoad(); }, 60e3);
// ---- 원본 엑셀 묶음(설계 91): 장부가 있는 화면마다 같은 한 줄. 미리보기·열기·다운로드·카톡 보내기. 새 장부 화면도 xfBar 만 붙임 ----
// [기타]만 모든 엑셀을 고르고(full), 다른 단추는 그 단추의 엑셀만 한 줄로(설계 114)
// xfBar(자리, [{tag, sheet, name}] 또는 그것을 주는 함수, 처음 골라질 tag). sheet = 미리보기에서 처음 보일 시트, name = 아직 안 올라왔을 때 보일 이름
const XF = { at: {}, sel: {}, msg: {} };
const xfBar = (k, items, def) => { XF.at[k] = { items, def }; return `<section class="cd xf${k === 'etc' ? '' : ' xf1'}" data-xf="${k}" aria-label="원본 엑셀">${xfHtml(k)}</section>`; };
// 묶음 › 장부 › 해(설계 98). 파일 이름이 비슷해 헷갈리므로 이름표(tag)로 나눔. 회사 이름은 서버 설정과 올라온 파일 이름에서만
const XC_MANY = 4;   // 해·달이 이보다 많으면 단추 대신 목록
const xcPre = (l, tag, t) => { const b = l.find(x => x.tag === tag), n = b && /^([^_]{1,10})_/.exec(String(b.name || '')); return n ? n[1].trim() : t; };
function xcYm(b) { if (b.when != null) { const w = /(20\d\d)년(?: (\d{1,2})월)?/.exec(b.when); return w ? [+w[1], +(w[2] || 0)] : [0, 0]; } const n = String(b.name || ''), r = String(b.rel || '').split('\\').slice(0, -1).reverse(), f = r.map(x => /(20\d\d)년[_ ]*(\d{1,2})월/.exec(x)).find(Boolean), y = /(20\d\d)/.exec(n) || r.map(x => /^(20\d\d)년/.exec(x)).find(Boolean), m = /(\d{1,2})월/.exec(n); return f ? [+f[1], +f[2]] : [y ? +y[1] : 0, m ? +m[1] : 0]; }
function xcWhen(b) { if (b.when != null) return b.when || '해 표시 없음'; const [y, m] = xcYm(b), w = /^f\d$/.test(b.tag || '') && m; return [y ? y + '년' : '', w ? m + '월' : ''].filter(Boolean).join(' ') || '해 표시 없음'; }
function xcBooks(l, tags) {   // 그 장부의 파일들, 새것 먼저. 옮긴 파일은 서버에 옛 자리도 남으므로 이름이 같으면 하나만
  const at = b => String(b.file_at || ''), home = b => /\\20\d\d년[^\\]*\\[^\\]*$/.test(b.rel || '') ? 1 : 0, one = new Map();
  for (const b of l) if (tags.includes(b.tag)) { const key = (/^f\d$/.test(b.tag) ? xcWhen(b) : b.tag) + '|' + b.name, o = one.get(key); if (!o || at(b) > at(o) || at(b) === at(o) && home(b) > home(o)) one.set(key, b); }
  return [...one.values()].sort((a, b) => { const p = xcYm(a), q = xcYm(b), f = /^f\d$/.test(a.tag); return f ? skWhen(b) - skWhen(a) : q[0] - p[0] || at(b).localeCompare(at(a)); });
}
// 자리(설계 100) = 장부|때. 저절로 이어진 엑셀(auto)을 준이 바꾼 것(pick)으로 갈아 끼움. v = 단추의 값: 바꾼 자리는 '@자리'라 같은 엑셀을 두 자리에 둬도 안 섞임
function xcSlots(l, k, tags) {
  const m = xmMatch(), auto = xcBooks(l, tags), w = b => { const t = xcWhen(b); return t === '해 표시 없음' ? '' : t; }, many = t => auto.filter(b => w(b) === t).length > 1;
  const one = (slot, when, a) => { const p = m[slot], b = p ? l.find(x => x.rel === p.rel) || xmGhost(p.rel, a ? a.tag : tags[0]) : a; return { ...b, v: p ? '@' + slot : a.rel, slot, when, k, auto: a, pick: p || null }; };
  const out = auto.map(a => one(`${k}|${w(a)}` + (many(w(a)) ? '|' + a.name : ''), w(a), a)), has = new Set(out.map(x => x.slot));
  for (const slot of Object.keys(m)) if (slot === k && k[1] === '|') out.push(one(slot, '', null)); else if (slot.startsWith(k + '|') && !has.has(slot)) out.push(one(slot, slot.split('|')[1] || '', null));
  return m && out.some(x => x.pick) ? out.map((x, i) => [x, i]).sort(([a, i], [b, j]) => { const p = xcYm(a), q = xcYm(b); return q[0] - p[0] || q[1] - p[1] || i - j; }).map(x => x[0]) : out;
}
function xcTable(l) {   // [묶음, 이름, [[장부, 이름, 노트북이 붙이는 이름표들]]]
  const cos = bxCos(), name = c => (cos.find(x => x[0] === c) || [0, c === 'a' ? '첫 회사' : '둘째 회사'])[1];
  return [['a', name('a'), [['a2', '생산일보'], ['a0', '월별 출고내역'], ['a1', '총 출고내역']]], ['b', name('b'), [['b2', '생산일보'], ['b0', '월별 출고내역'], ['b1', '업체별 출고내역']]], ['p', xcPre(l, 'p', '공장'), [['p', '출고내역']]], ['f', '운반비', [['f', '월별 운반비', ['f0', 'f1']]]], ['d', '일지', [['d0', '생산일지'], ['d1', '업무일지']]], ['m', '월말결산', [['m0', '월별 종합'], ['m1', name('a') + ' 월별 생산량']]],
    ['i', '원재료', [['i0', '지대·액상 입고대장'], ['i1', '원료총괄표'], ['i2', '비닐 재고'], ['i3', xcPre(l, 'i3', '공주') + ' 원료재고'], ['i4', '수중몰탈 원료재고'], ['i5', '원재료 발주기록'], ['i6', '실제 원료 재고']]],
    ['t', '출고일정·전달표', [['t0', '출고일정'], ['t1', '공주 전달표'], ['t2', '당진 전달표'], ['t3', name('a') + ' 현장별 종합'], ['t4', '일일 기록표']]]];   // 생산일보로 노트북이 만드는 표(설계 123)
}
function xcAll(l, want = []) {   // [{g, n 묶음 이름, kinds: [{k, n 장부 이름, books}]}]. want = 아직 안 올라왔어도 보일 이름표
  const all = xcTable(l).map(([g, n, ks]) => ({ g, n, kinds: ks.map(([k, kn, tags = [k]]) => ({ k, n: kn, books: xcSlots(l, k, tags), miss: tags.some(t => want.includes(t)) })) }));
  const my = Object.keys(xmMatch()).filter(s => s.startsWith('z|')); if (my.length) all.push({ g: 'y', n: '더한 엑셀', kinds: my.map(s => ({ k: s, n: s.slice(2), books: xcSlots(l, s, []) })) });   // 준이 이름을 지은 단추(설계 113)
  const on = all.flatMap(x => x.kinds.flatMap(y => y.books)), seen = new Set(on.map(x => x.rel)), known = new Set(['f0', 'f1', 'x', ...all.flatMap(x => x.kinds.map(y => y.k))]), off = on.filter(x => x.pick && x.auto && !seen.has(x.auto.rel)).map(x => x.auto);
  const odd = [...l.filter(b => !known.has(b.tag) && !seen.has(b.rel)), ...off].map(b => ({ ...b, v: b.rel })); if (odd.length) all.push({ g: 'z', n: '기타', kinds: odd.map(b => ({ k: 'z' + b.rel, n: xlName(b), books: [b] })) });   // 바꾸기 전 엑셀도 여기서 열 수 있게
  return all.map(x => ({ ...x, kinds: x.kinds.filter(y => y.books.length || y.miss) })).filter(x => x.kinds.length);
}
const xcSlot = (cat, v) => cat.flatMap(g => g.kinds.flatMap(k => k.books)).find(b => b.v === v);
function xcLabel(l, b, v) {
  const t = (g, k, x) => [g.n, k.k === 'f' ? '' : k.n, k.books.length > 1 || k.k === 'f' ? xcWhen(x) : ''].filter(Boolean).join(' · '), cat = xcAll(l);
  for (const f of [x => x.v === (v || b.v), x => x.rel === b.rel]) for (const g of cat) for (const k of g.kinds) { const x = k.books.find(f); if (x) return t(g, k, x); }
  for (const g of cat) for (const k of g.kinds) if (k.k === b.tag || k.k === 'f' && /^f\d$/.test(b.tag || '')) return t(g, k, b);
  return xlName(b);
}
function xfNow(k) {   // all = 이 단추의 장부, cat = 고를 수 있는 모든 장부, one = 지금 고른 것. 회사·날짜가 바뀌어 처음 것이 달라지면 그쪽을 따라감
  const x = XF.at[k]; if (!x) return { all: [], cat: [] }; const r = typeof x.items === 'function' ? x.items() : { items: x.items, def: x.def };
  const cat = SK.list ? xcAll(SK.list, r.items.filter(i => i.name && !skAll(i.tag).length).map(i => i.tag)) : [], kd = t => /^f\d$/.test(t) ? 'f' : t, slots = cat.flatMap(g => g.kinds.flatMap(y => y.books)).filter(b => b.slot);
  const put = (i, b) => { const first = !i.rel || i.rel === b.rel, x = slots.find(y => y.auto && y.auto.rel === b.rel), c = x && x.pick ? x : b, sheet = first && i.sheet && (c === b || c.sheets.some(z => z.sheet === i.sheet)) ? i.sheet : undefined; return { v: c === b ? b.rel : x.v, b: c, tag: i.tag, sheet, first }; };   // 바꾼 자리면 그 엑셀로. 그 시트가 없는 엑셀이면 시트는 안 고름
  const all = r.items.flatMap(i => { const l = skAll(i.tag), more = l.length ? [] : slots.filter(b => b.k === kd(i.tag)); return l.length ? l.map(b => put(i, b)) : more.length ? more.map(b => ({ v: b.v, b, tag: i.tag, first: true })) : SK.list && i.name ? [{ v: '!' + i.tag, tag: i.tag, name: i.name }] : []; });
  const first = all.find(y => y.tag === r.def && y.first) || all.find(y => y.tag === r.def) || all[0], key = k + '|' + (first ? first.v : '');
  const v = XF.sel[key], b = v && (xcSlot(cat, v) || (SK.list || []).find(y => y.rel === v));
  return { all, cat, key, one: all.find(y => y.v === v) || (b ? { v, b, tag: b.tag } : first) };
}
function xcAt(cat, one) {   // 지금 고른 것이 든 묶음·장부·파일
  const has = y => one.b ? y.books.some(b => b.v === one.v) : !y.books.length && (y.k === one.tag || y.k === 'f' && /^f/.test(one.tag)), same = y => y.k === one.tag || y.k === 'f' && /^f\d$/.test(one.tag || '');
  const f = t => { for (const g of cat) { const k = g.kinds.find(t); if (k) return { g, k }; } return null; }, x = f(has) || f(same) || { g: cat[0], k: cat[0].kinds[0] };
  return { ...x, b: x.k.books.find(b => b.v === one.v) || (one.b && x.k.books.find(b => b.name === one.b.name && b.tag === one.b.tag)) || null };   // 옛 자리의 것을 보고 있었으면 지금 자리로
}
function xcGo(now, a, v) {   // 누른 단추 → 고를 파일
  const at = xcAt(now.cat, now.one); if (a === 'xfw') return v; const g = a === 'xfg' ? now.cat.find(x => x.g === v) : at.g; if (!g || g === at.g && a === 'xfg') return now.one.v;
  const k = a === 'xfk' ? g.kinds.find(x => x.k === v) : 'ab'.includes(g.g) && 'ab'.includes(at.g.g) && g.kinds.find(x => x.k[1] === at.k.k[1]) || g.kinds[0]; if (!k) return now.one.v; if (!k.books.length) return '!' + (k.k === 'f' ? 'f0' : k.k);
  const mine = now.all.find(y => y.first && y.b && y.sheet !== undefined && k.books.some(b => b.v === y.v)), yr = at.b && at.k.books.length > 1 ? xcYm(at.b)[0] : 0, keep = yr && k.books.find(b => xcYm(b)[0] === yr);   // 보던 해 → 이 단추의 그날 장부 → 가장 새 것
  return (keep || mine || k.books[0]).v;
}
function xcHtml(k, { cat, one }) {
  const at = xcAt(cat, one), btn = (c, a, v, n, on) => `<button class="${c} ${on ? 'on' : ''}" data-a="${a}" data-v="${esc(v)}" aria-pressed="${on}">${esc(n)}</button>`, l = at.k.books, when = l.length < 2 ? '' : l.length > XC_MANY ? `<select class="xfs" data-xfs="${k}" aria-label="언제 장부인지 고르기">${l.map(b => `<option value="${esc(b.v)}" ${b === at.b ? 'selected' : ''}>${esc(xcWhen(b))}</option>`).join('')}</select>` : l.map(b => btn('fc', 'xfw', b.v, xcWhen(b), b === at.b)).join('');
  const kinds = at.k.k === 'f' ? '' : at.g.kinds.map(x => btn('fc', 'xfk', x.k, x.n + (x.books.length ? '' : ' (아직 없음)'), x === at.k)).join('');
  return `<div class="xfc"><b>원본 엑셀</b><div class="dys xfg" role="group" aria-label="원본 엑셀 묶음">${cat.map(x => btn('', 'xfg', x.g, x.n, x === at.g)).join('')}</div></div><div class="xfc xfc2">${kinds ? `<div class="chips" role="group" aria-label="장부 종류">${kinds}</div>` : ''}${when ? `<div class="chips xfw" role="group" aria-label="언제 장부">${when}</div>` : ''}</div>`;
}
function xfMine({ all, cat, one }) {   // 그 단추의 엑셀만: [{v, n}]. 차례는 그 단추가 정한 차례
  const kd = t => /^f\d$/.test(t || '') ? 'f' : t, at = all.map(x => kd(x.tag)), l = cat.flatMap(g => g.kinds.filter(y => at.includes(y.k)).map(y => ({ g, y }))).sort((a, b) => at.indexOf(a.y.k) - at.indexOf(b.y.k));
  const nm = ({ g, y }, b) => [y.k === 'f' ? g.n : ('abp'.includes(g.g) ? g.n + ' ' : '') + y.n, b && (y.k === 'f' || y.books.length > 1) ? xcWhen(b) : ''].filter(Boolean).join(' · '), i = xcAt(cat, one).b;
  return l.flatMap(x => x.y.books.length ? x.y.books.map(b => ({ v: b.v, n: nm(x, b), on: b === i })) : [{ v: (all.find(z => kd(z.tag) === x.y.k) || {}).v, n: nm(x) + ' (아직 없음)', on: !one.b && kd(one.tag) === x.y.k }]);
}
function xfOne(k, now) {
  const l = xfMine(now), on = l.find(x => x.on); return `<b>원본 엑셀</b>${l.length > 1 ? `<select class="xfs" data-xfs="${k}" aria-label="이 단추의 원본 엑셀 고르기">${l.map(x => `<option value="${esc(x.v)}" ${x === on ? 'selected' : ''}>${esc(x.n)}</option>`).join('')}</select>` : `<span class="xfk1">${esc((l[0] || {}).n || '')}</span>`}`;
}
function xfHtml(k) {
  const now = xfNow(k), { cat } = now; if (!now.one || !cat.length) return `<div class="xfr"><b>원본 엑셀</b><span class="lb">${SK.list ? '노트북이 이 장부를 아직 안 올렸어요.' : SK.err ? '장부 목록을 못 불러왔어요 · ' + esc(SK.err) : '장부를 불러오는 중…'}</span>${!SK.list && SK.err ? '<button class="bt sm" data-a="xfre">다시</button>' : ''}</div>`;
  const b = now.one.b, slot = b && xcAt(cat, now.one).b, dis = b && !b.ghost ? '' : 'disabled', on = !!(b && XS && XS.at === k && XS.b.rel === b.rel), room = xsRoom();
  const full = k === 'etc';
  return `${full ? xcHtml(k, now) : ''}<div class="xfr">${full ? '' : xfOne(k, now)}<span class="lb xfn" ${b ? `title="${esc(xlName(b))}"` : ''}>${b ? `파일 <span>${esc(xlName(b))}</span>${b.file_at ? ` · ${tm(b.file_at)} 저장` : ''}${b.has ? ' · ' + xfSize(b.size) : ''}` : '노트북이 이 장부를 아직 안 올렸어요.'}</span>
  <div class="xfb"><button class="bt" data-a="xfsee" ${dis}>미리보기</button><button class="bt" data-a="xffull" ${dis}>전체 보기</button>${ceBtn('cexf', '', !dis && b.has)}${b ? openBtn('book', b.rel, '노트북 엑셀로 열기') : ''}<button class="bt" data-a="xfget" ${b && b.has ? '' : 'disabled'}>다운로드</button><button class="bt" data-a="xfsend" aria-expanded="${on && !XS.only}" ${b && b.has ? '' : 'disabled'}>카톡 보내기</button>${room ? `<button class="bt xfroom" data-a="xfroom" aria-expanded="${on && XS.only}" ${b && b.has ? '' : 'disabled'}>'${esc(room)}' 방으로 보내기</button>` : ''}</div></div>
  ${b && !b.has ? `<div class="warn">${esc(b.why || '엑셀 파일이 아직 안 올라왔어요.')}</div>` : ''}${xmWarn(slot || b)}<div class="lb xfm" role="status" ${XF.msg[k] ? '' : 'hidden'}>${esc(XF.msg[k] || '')}</div>${on ? xsHtml() : ''}`;
}
const xfSize = n => n >= 1e6 ? (n / 1048576).toFixed(1) + 'MB' : Math.max(1, Math.round((n || 0) / 1024)) + 'KB';
function xfDraw() {   // 목록·날짜·회사가 바뀌었을 때. 같으면 안 건드림(누르는 사이 단추가 안 사라지게)
  for (const e of document.querySelectorAll('.xf')) {
    const k = e.dataset.xf, h = xfHtml(k); if (e._h === h) continue; const a = document.activeElement, f = e.contains(a) ? { a: a.dataset.a, v: a.dataset.v, s: a.classList.contains('xfs') } : null;
    e._h = h; e.innerHTML = h; if (f) { const l = f.a ? [...e.querySelectorAll(`[data-a="${f.a}"]`)].filter(y => !y.disabled) : [], x = f.s ? e.querySelector('.xfs') : l.find(y => y.dataset.v === f.v) || l.find(y => y.classList.contains('on')) || l[0]; if (x) x.focus({ preventScroll: true }); }
  }
  if (TAB === 'book' && BX.tab === 'in' && (DEMO || uid) && document.querySelector('.xf') && skStale(SK_AGE)) skList();   // 입고는 장부 목록을 따로 읽는 곳이 없음
}
const xfSay = (k, t) => { XF.msg[k] = t; const e = document.querySelector(`.xf[data-xf="${k}"] .xfm`); if (e) { e.textContent = t; e.hidden = !t; } };
async function xfClick(a, btn) {
  if (a === 'xfre') { SK.err = ''; xfDraw(); await skList(); if ($('bkb')) bxDraw(); if ($('dvbox')) dvDraw(); return; }
  const k = btn.closest('.xf').dataset.xf, now = xfNow(k), { one } = now, b = one && one.b; if (/^xf[gkw]$/.test(a)) { xfPick(k, xcGo(now, a, btn.dataset.v)); return; } if (!b) return;
  if (a === 'xfsee' || a === 'xffull') { fsFrom(btn); if (!b.ghost) await openXl({ full: a === 'xffull', rel: b.rel, v: one.v, sheet: k === 'etc' ? (smAt('z').s || {}).sheet : one.sheet }); }
  else if (a === 'xfget') await bookGet(btn, b, t => xfSay(k, t));
  else if (a === 'xfsend' || a === 'xfroom') { XF.msg[k] = ''; xsTurn(k, b, a === 'xfroom'); }
}
function xfPick(k, v) { XF.sel[xfNow(k).key] = v; XF.msg[k] = ''; if (XS && XS.at === k) xsDrop(); xfDraw(); if (k === 'etc') { SM.sheet = ''; SM.msg = {}; smDraw(); } }
document.addEventListener('change', e => { const t = e.target; if (t && t.dataset && t.dataset.xfs) xfPick(t.dataset.xfs, t.value); });
// ---- 엑셀 매칭 지도(설계 100): 단추 ↔ 실제 엑셀. 바꾸면 '보는' 엑셀만 바뀜. 프로그램이 적는 엑셀과 숫자를 읽는 엑셀은 그대로 ----
const XM = { data: null, err: '', none: false, shut: null, pick: null, ex: null, nw: '' };   // ex {works 엑셀마다 적은 업무, fresh 새 엑셀}, nw 이름을 짓는 새 엑셀   // none = 서버에 055가 아직 없음, pick = 고르는 창 {slot, k, rel, q, add, y, m}
const XM_WRITE = new Set(['a0', 'a1', 'a2', 'b0', 'b1', 'b2', 'p', 'f', 'd0', 'd1', 'i1', 'i6', 'm0', 'm1', 't0', 't1', 't2', 't3', 't4']);   // 노트북 프로그램이 적는 장부
const XM_SAY = { a2: '제품마다 시트가 하나예요. 생산과 출고를 적고 재고가 계산돼요. 해가 바뀌어도 같은 엑셀에 이어 적어요.', a0: '달마다 시트가 하나예요. 그달에 나간 건을 모아요. 해가 바뀌어도 같은 엑셀이에요.', a1: '현장마다 시트가 하나이고 송장번호가 이어져요. 해마다 새 엑셀이에요.',
  b2: '제품마다 시트가 하나예요. 생산과 출고를 적고 재고가 계산돼요. 해가 바뀌어도 같은 엑셀에 이어 적어요.', b0: '달마다 시트가 하나예요. 그달에 나간 건을 모아요. 해마다 새 엑셀이에요.', b1: '업체마다 시트가 하나예요. 해가 바뀌어도 같은 엑셀에 이어 적어요.',
  p: '이 공장에서 나간 건을 날짜순으로 적어요. 해마다 새 엑셀이에요.', f: '그달 운반 건의 차량과 금액을 적어요. 달마다 새 엑셀이에요.', d0: '날마다 만든 것, 나간 것, 들어온 것을 적어요. 해마다 새 엑셀이에요.', d1: '날마다 한 업무를 적어요. 해마다 새 엑셀이에요.',
  m0: '달마다 시트가 하나예요. 생산과 출고를 제품마다 모아요. 해마다 새 엑셀이에요.', m1: '달마다 시트가 하나이고 생산총괄이 있어요. 해마다 새 엑셀이에요.',
  i6: '생산일보의 생산을 날마다 배합대로 계산해 쓴 원료와 남은 재고를 적어요. 노트북이 만들고 고치는 엑셀이에요.',
  i0: '지대와 액상이 들어온 날과 수량이에요.', i1: '원료마다 시트가 하나예요. 들어온 양, 쓴 양, 재고를 적어요.', i2: '비닐 재고예요.', i3: '이 공장의 원료 재고예요.', i4: '수중몰탈 원료 재고예요.', i5: '원재료를 주문한 기록이에요.' };
const xmMatch = () => (XM.data && XM.data.match) || {}, xmFiles = () => (XM.data && XM.data.files) || [];
const xmGone = rel => xmFiles().length > 0 && xmFiles().length < 1000 && !xmFiles().some(f => f.rel === rel);   // 폴더 목록을 알 때만 없다고 말함
function xmGhost(rel, tag) { const f = xmFiles().find(x => x.rel === rel); return { rel, tag, name: rel.split('\\').pop(), has: false, size: f ? f.size : 0, file_at: f ? f.at : null, sheets: [], ghost: true, why: f ? '노트북이 이 엑셀을 올리는 중이에요. 노트북이 켜져 있으면 보통 10분 안에 보여요.' : '이 엑셀이 장부 폴더에 없어요. [매칭 지도]에서 다시 골라 주세요.' }; }
async function xmLoad() {   // 장부 목록을 읽을 때 함께. 못 읽으면 앞서 읽은 짝으로
  try { const d = await API.matches(); XM.data = d && d.match ? d : { files: [], match: {} }; XM.err = ''; XM.none = false; } catch (e) { XM.none = /PGRST202|could not find/i.test(`${e && e.code} ${e && e.message}`); XM.err = XM.none ? '' : (e && e.message) || String(e); if (XM.none) XM.data = null; }
  try { XM.ex = await API.mapExtra(); } catch (e) { if (/PGRST202|could not find/i.test(`${e && e.code} ${e && e.message}`)) XM.ex = null; }   // 서버에 059가 없으면 전처럼
}
const xmFresh = () => (XM.ex && XM.ex.fresh) || [], xmTied = rel => xcAll(SK.list || []).filter(g => g.g !== 'z').flatMap(g => g.kinds.flatMap(k => k.books.filter(b => b.rel === rel).map(b => xmName(g, k, b))));
const xmWorks = rel => [...new Map(((XM.ex && XM.ex.works) || []).filter(w => w.rel === rel).map(w => [w.work, w])).values()];
const xmGo = '<button class="bt sm" data-a="xmgo">매칭 지도</button>', xmFile = r => String(r || '').split('\\').pop().replace(/\.xlsx$/i, ''), xmDir = r => String(r || '').split('\\').slice(1, -1).join(' › ') || '장부 폴더 바로 안';
const xmDiff = x => !!(x && x.pick && x.auto && XM_WRITE.has(x.k) && x.auto.rel !== x.rel);
function xmWarn(x) {   // '원본 엑셀' 칸 아래
  if (!x) return ''; const t = [];
  if (XM.err && !XM.data) t.push('바꿔 둔 짝을 못 읽어서 처음 짝으로 보여요.');
  if (xmDiff(x)) t.push(`보는 엑셀과 프로그램이 적는 엑셀이 달라요. 프로그램은 계속 <b>${esc(xlName(x.auto))}</b>에 적어요.`);
  if (!x.ghost && xmGone(x.rel)) t.push('이 엑셀이 노트북 장부 폴더에 없어요. 이름이 바뀌었거나 옮겨졌을 수 있어요. 마지막으로 올라온 모습이에요.');
  return t.length || x.ghost ? `<div class="${t.length ? 'warn ' : ''}xmw"><span>${t.join('<br>')}</span>${xmGo}</div>` : '';
}
// 설정에는 요약만(설계 111). 표는 장부 지도처럼 창에서
const xmCard = () => '<div class="cd" id="xmsum"></div>';
function xmSum() {
  const t = '<div class="top"><b>엑셀 매칭 지도</b></div>', b = '<div class="btns"><button class="bt bp" data-a="xmgo">엑셀 매칭 지도 보기</button></div>', say = '<div class="lb">[장부]의 단추마다 어느 엑셀이 열리는지 적은 표예요. 틀린 짝은 여기서 바꿔요.</div>';
  if (!SK.list) return `${t}<div class="row"><span>목록</span>${SK.err ? '<span class="chip rd">불러오기 실패</span>' : '<span class="lb">불러오는 중…</span>'}</div>${say}${b}`;
  const c = xmCount(); return `${t}<div class="row"><span>목록</span><span class="mono">단추 ${c.all}${c.n ? ` · 바꾼 짝 ${c.n}` : ''}${c.bad ? ` · 확인할 것 ${c.bad}` : ''}${xmFresh().length ? ` · 새 엑셀 ${xmFresh().length}` : ''}</span></div>${c.bad ? `<div class="warn">엑셀을 확인해야 하는 단추가 ${c.bad}개 있어요.</div>` : XM.err ? '<div class="warn">바꿔 둔 짝을 못 읽었어요.</div>' : ''}${say}${b}`;
}
function xmCount() { const l = xcAll(SK.list).filter(g => g.g !== 'z').flatMap(g => g.kinds.flatMap(k => k.books)); return { all: l.length, n: l.filter(b => b.pick).length, bad: l.filter(b => b.ghost || xmGone(b.rel)).length }; }
function xmMap(t) {   // 지도 창. 고르는 화면·미리보기에서 돌아올 때도 여기로. t = 위에 보일 말
  if (!DEMO && !uid) return; const back = sheetOpen() && !!cur && !!(cur.xm || cur.xl), top = back ? XM.top || 0 : 0; xlDrop(); svDrop(); LV = null; XM.pick = null; cur = { xmap: true };
  $('sh').innerHTML = '<div class="xmh"><div class="top"><h2 id="shT" style="margin:0;font-size:19px;flex:1;min-width:0">엑셀 매칭 지도</h2><button class="bt sm" data-a="close">닫기</button></div><div class="lb" id="shMsg" role="status"></div></div><div id="xmcard"></div>';
  $('sheet').classList.add('on'); xmDraw(); if (t) shSay(t); if (back && XM.foc) { const e = [...$('xmcard').querySelectorAll(`[data-a=${XM.foc[0]}]`)].find(x => (x.dataset.v || '') === XM.foc[1]); if (e) e.focus({ preventScroll: true }); } $('sh').scrollTop = top;
}
const xmKeep = () => { if (!cur || !cur.xmap) return; const a = document.activeElement; XM.top = $('sh').scrollTop; XM.foc = a && a.dataset && a.dataset.a && $('xmcard').contains(a) ? [a.dataset.a, a.dataset.v || ''] : null; }, xmSaid = t => { if (cur && cur.xmap) shSay(t); else toast(t); };   // 창 위에서는 아래 알림이 가려짐
function xmDraw() {
  const q = $('xmsum'); if (q) { if ((DEMO || uid) && !SK.busy && (!SK.list && !SK.err || skStale(SK_AGE))) skList(); const t = xmSum(); if (q._h !== t) { q._h = t; q.innerHTML = t; } }
  const e = $('xmcard'); if (!e) return; if ((DEMO || uid) && !SK.busy && (!SK.list && !SK.err || skStale(SK_AGE))) skList();
  const h = xmHtml(); if (e._h === h) return; const a = document.activeElement, f = e.contains(a) && a.dataset.a ? `[data-a="${a.dataset.a}"][data-v="${CSS.escape(a.dataset.v || '')}"]` : ''; e._h = h; e.innerHTML = h; if (f) { const x = e.querySelector(f); if (x) x.focus({ preventScroll: true }); }
}
const xmUsed = (cat, rel, but) => cat.flatMap(g => g.kinds.flatMap(k => k.books.filter(b => b.slot && b.slot !== but && b.rel === rel).map(b => xmName(g, k, b))));
const xmWhen = (k, b) => k.books.length < 2 && !/^(a1|b0|p|f|d0|d1)$/.test(k.k) ? '' : b.when || '';   // 한 엑셀에 이어 적는 장부는 이름에 지난 해가 있어도 해를 안 붙임
const xmName = (g, k, b) => [g.n, k.k === 'f' ? '' : k.n, xmWhen(k, b)].filter(Boolean).join(' · ');
function xmHtml() {
  if (!SK.list) return `<div class="lb">${SK.err ? '장부 목록을 못 불러왔어요 · ' + esc(SK.err) : '불러오는 중…'}</div>${SK.err ? '<button class="bt sm" data-a="xmre">다시</button>' : ''}`;
  const cat = xcAll(SK.list).filter(g => g.g !== 'z'), c = xmCount(), off = XM.none || !XM.data ? 'disabled' : '', shut = XM.shut || (XM.shut = new Set(['-', ...(LAY ? [] : cat.slice(1).map(g => g.g))])), on = new Set(cat.flatMap(g => g.kinds.flatMap(k => k.books.flatMap(b => [b.rel, b.auto && b.auto.rel])))), rest = XM.ex ? xmFiles().filter(f => !on.has(f.rel) && !xmFresh().some(x => x.rel === f.rel)) : [];   // rest = 어느 단추에도 안 이어진 엑셀
  return `<div class="top"><span class="chip ${c.bad ? 'am' : 'ok'}">${c.bad ? `확인할 것 ${c.bad}` : `단추 ${c.all}개`}</span>${c.n ? `<span class="chip">바꾼 짝 ${c.n}</span>` : ''}${xmFresh().length ? `<span class="chip am">새 엑셀 ${xmFresh().length}</span>` : ''}</div>
  <div class="lb">[장부]의 '원본 엑셀' 단추를 누르면 어느 엑셀이 열리는지 적은 표예요. 틀린 짝은 [바꾸기]로 고쳐요.</div>
  <div class="xmn"><b>바꾸면 바뀌는 것</b> 미리보기, 노트북 엑셀로 열기, 다운로드, 카톡 보내기<br><b>바꿔도 그대로인 것</b> 프로그램이 적는 엑셀, 재고와 출고 표의 숫자</div>
  ${XM.none ? '<div class="warn">서버에 아직 안 들어가서 지금은 보기만 돼요.</div>' : XM.err ? `<div class="warn">바꿔 둔 짝을 못 읽었어요 · ${esc(XM.err)} <button class="bt sm" data-a="xmre">다시</button></div>` : ''}
  ${xmNew(off)}
  ${cat.map(g => `<details class="xmg" data-g="${g.g}" ${shut.has(g.g) ? '' : 'open'}><summary><b>${esc(g.n)}</b> <span class="lb">${g.kinds.reduce((t, k) => t + k.books.length, 0)}개</span>${g.kinds.some(k => k.books.some(b => b.ghost || xmGone(b.rel))) ? ' <span class="chip am">확인</span>' : ''}</summary>
  ${g.kinds.map(k => `<div class="xmk"><div><b>${esc(k.n)}</b><div class="lb">${esc(XM_SAY[k.k] || '')}</div></div>${k.books.map(b => xmRow(g, k, b, off, cat)).join('')}</div>`).join('')}</details>`).join('')}
  ${rest.length ? `<details class="xmg" data-g="-" ${shut.has('-') ? '' : 'open'}><summary><b>아직 안 이어진 엑셀</b> <span class="lb">${rest.length}개</span></summary>${rest.map(f => `<div class="ask"><div>${esc(xmFile(f.rel))}<div class="lb">${esc(xmDir(f.rel))}${f.at ? ` · ${tm(f.at)} 저장` : ''}</div></div><div class="btns"><button class="bt sm" data-a="xmtie" data-v="${esc(f.rel)}" aria-label="${esc(xmFile(f.rel))} 단추에 잇기" ${off}>단추에 잇기</button></div></div>`).join('')}</details>` : ''}
  <div class="btns"><button class="bt" data-a="xmadd" ${off}>＋ 단추 더하기</button></div>${XM.data && XM.data.seen ? `<div class="lb">노트북 폴더 확인 ${tm(XM.data.seen)} · 엑셀 ${xmFiles().length}개</div>` : ''}`;
}
function xmNew(off) {   // 폴더에 새로 생긴 엑셀(설계 113). 프로그램이 아는 장부면 저절로 이어져 있음
  const l = xmFresh(); if (!l.length) return ''; return `<div class="nwx"><div class="top"><b>새로 생긴 엑셀 ${l.length}</b><span class="lb">노트북 폴더를 5분마다 봐요</span></div>${l.map(f => { const v = esc(f.rel), tie = xmTied(f.rel), g = tie.length ? null : xmGuess(f.rel), nm = xmFile(f.rel);
    return `<div class="ask"><div><b>${esc(nm)}</b><div class="lb">${esc(xmDir(f.rel))} · ${tm(f.at)}에 생김${tie.length ? `<br>저절로 이어졌어요: ${esc(tie.join(', '))}` : g ? `<br>비슷한 단추: ${esc(g.name)}` : ''}</div></div><div class="btns">${tie.length ? `<button class="bt sm" data-a="xmknow" data-v="${v}">확인</button>` : `<button class="bt sm" data-a="xmtie" data-v="${v}" aria-label="${esc(nm)} 단추에 잇기" ${off}>단추에 잇기</button><button class="bt sm" data-a="xmnew" data-v="${v}" aria-expanded="${XM.nw === f.rel}" ${off}>새 단추 만들기</button><button class="bt sm" data-a="xmknow" data-v="${v}">안 씀</button>`}</div>
    ${XM.nw === f.rel && !tie.length ? `<div class="clo"><input id="in_xmnew" maxlength="30" value="${esc(nm.slice(0, 30))}" aria-label="새 단추 이름"><button class="bt sm bp" data-a="xmmake" data-v="${v}">만들기</button></div>` : ''}</div>`; }).join('')}</div>`;
}
function xmGuess(rel) {   // 이름이 가장 비슷한 장부 {k, name}
  let out = null, top = .5; for (const g of xcAll(SK.list || []).filter(x => !'zy'.includes(x.g))) for (const k of g.kinds) for (const b of k.books) { const p = xmLike(rel.split('\\').pop(), b.name) + (xmDir(b.rel) === xmDir(rel) ? .05 : 0); if (p >= top) { top = p; out = { k: k.k, name: [g.n, k.k === 'f' ? '' : k.n].filter(Boolean).join(' · ') }; } } return out;
}
const xmBadge = () => { const b = document.querySelector('#tabs [data-v=settings] .nb'), n = xmFresh().length; if (b) { if (n) b.textContent = n; else b.remove(); $('tabs')._h = ''; } };
const xmKnown = async rel => { if (xmFresh().some(f => f.rel === rel)) try { XM.ex = await API.fileKnown(rel); } catch (e) {} };
function xmRow(g, k, b, off, cat) {
  const gone = !b.ghost && xmGone(b.rel), w = XM_WRITE.has(k.k), diff = xmDiff(b), same = b.pick ? xmUsed(cat, b.rel, b.slot) : [], nm = xmName(g, k, b), v = esc(b.slot), chip = b.ghost ? ['am', xmGone(b.rel) ? '폴더에 없음' : '올리는 중'] : gone ? ['am', '폴더에 없음'] : b.pick ? ['', b.auto ? '바꾼 짝' : '더한 단추'] : null;
  return `<div class="xmr" data-slot="${v}"><div class="xmt"><b>${esc(xmWhen(k, b) || '지금 쓰는 것')}</b>${chip ? ` <span class="chip ${chip[0]}">${chip[1]}</span>` : ''}</div>
  <div class="xmf"><div><span class="lb">보는 엑셀</span><span><b>${esc(xlName(b))}</b><small class="lb">${esc(xmDir(b.rel))}${b.file_at ? ` · ${tm(b.file_at)} 저장` : ''}</small></span></div>
  <div><span class="lb">프로그램이 적는 엑셀</span><span class="${diff ? 'xmd' : ''}">${!w ? '안 적어요(보기만)' : !b.auto ? '없어요(더한 단추)' : diff ? `<b>${esc(xlName(b.auto))}</b> · 보는 엑셀과 달라요` : '보는 엑셀과 같음'}</span></div>${w && b.auto && XM.ex ? `<div><span class="lb">이 엑셀에 적는 업무</span><span class="xmj">${xmWorks(b.auto.rel).map(j => `<span title="마지막 ${tm(j.at)}">${esc(j.work)}</span>`).join('') || '<i class="lb">아직 없어요. 적으면 저절로 나와요.</i>'}</span></div>` : ''}</div>
  ${same.length ? `<div class="warn">${esc(same.join(', '))}도 같은 엑셀을 열어요.</div>` : ''}${gone ? '<div class="warn">노트북 장부 폴더에 이 엑셀이 없어요. 이름이 바뀌었거나 옮겨졌으면 [바꾸기]로 새 엑셀을 골라 주세요.</div>' : ''}${b.ghost ? `<div class="warn">${esc(b.why.replace('[매칭 지도]', '[바꾸기]'))}</div>` : ''}${b.pick ? `<div class="lb">${tm(b.pick.at)}에 바꿈${b.auto && b.auto.rel !== b.rel ? ` · 처음 짝 ${esc(xlName(b.auto))}` : ''}</div>` : ''}
  <div class="xmb"><button class="bt sm" data-a="xmpick" data-v="${v}" aria-label="${esc(nm)} 바꾸기" ${off}>바꾸기</button><button class="bt sm" data-a="xmsee" data-v="${esc(b.v)}" aria-label="${esc(nm)} 미리보기" ${b.ghost ? 'disabled' : ''}>미리보기</button>${b.pick ? `<button class="bt sm" data-a="xmback" data-v="${v}" aria-label="${esc(nm)} ${b.auto ? '원래대로' : '단추 빼기'}" ${off}>${b.auto ? '원래대로' : '이 단추 빼기'}</button>` : ''}</div></div>`;
}
document.addEventListener('toggle', e => { const t = e.target; if (t && t.classList && t.classList.contains('xmg') && XM.shut) { if (t.open) XM.shut.delete(t.dataset.g); else XM.shut.add(t.dataset.g); const c = $('xmcard'); if (c) c._h = xmHtml(); } }, true);
// 고르는 창
const xmAt = slot => { for (const g of xcAll(SK.list || [])) for (const k of g.kinds) { const b = k.books.find(x => x.slot === slot); if (b) return { g, k, b }; } return null; };
function xmLike(name, want) { const f = t => String(t).replace(/\.xlsx$/i, '').replace(/[\d\s._()\-년월]/g, ''), a = f(name), b = f(want), n = new Set(); for (let i = 0; i + 1 < b.length; i++) n.add(b.slice(i, i + 2)); let c = 0; for (let i = 0; i + 1 < a.length; i++) if (n.has(a.slice(i, i + 2))) c++; return c / Math.max(1, a.length - 1, n.size); }
const xmList = () => xmFiles().length ? xmFiles() : (SK.list || []).map(b => ({ rel: b.rel, size: b.size, at: b.file_at }));
function xmOpen(p) { xmKeep(); XM.pick = { rel: '', q: '', ...p }; cur = { xm: true }; xlDrop(); svDrop(); LV = null; xmSheet(); $('sheet').classList.add('on'); $('sh').scrollTop = 0; }
const xmYears = () => { const y = +kstToday().slice(0, 4); return [1, 0, -1, -2, -3, -4].map(n => y + n); };
function xmTo(p) {   // 지금 고르는 자리 {slot, name, at}. 더하기면 고른 장부와 때에서
  const t = xcTable(SK.list || []).filter(g => g[0] !== 'b' || book2()), at = s => xmAt(s);
  if (!p.add) { const x = at(p.slot); return x ? { slot: p.slot, name: xmName(x.g, x.k, x.b), at: x } : null; }
  const g = t.find(x => x[2].some(k => k[0] === p.k)), k = g[2].find(x => x[0] === p.k), when = `${p.y}년` + (p.k === 'f' ? ` ${p.m}월` : ''), slot = `${p.k}|${when}`; return { slot, name: [g[1], p.k === 'f' ? '' : k[1], when].filter(Boolean).join(' · '), at: at(slot) };
}
function xmSheet() {
  const p = XM.pick, to = xmTo(p), T = xcTable(SK.list || []).filter(g => g[0] !== 'b' || book2()), x = to && to.at, sel = (id, l, v, t) => `<select id="${id}" aria-label="${t}">${l.map(([a, n]) => `<option value="${esc(a)}" ${String(a) === String(v) ? 'selected' : ''}>${esc(n)}</option>`).join('')}</select>`;
  $('sh').innerHTML = `<h2 id="shT" style="margin:0;font-size:19px;overflow-wrap:anywhere">${p.add ? '단추 더하기' : esc(to ? to.name : '')}</h2>
  ${p.add ? `<div class="lb">어느 단추인지 고르고, 아래에서 엑셀을 골라 주세요.</div><div class="xms">${sel('xmk', T.flatMap(g => g[2].map(k => [k[0], `${g[1]} · ${k[1]}`])), p.k, '장부 종류')}${sel('xmy', xmYears().map(y => [y, y + '년']), p.y, '해')}${p.k === 'f' ? sel('xmm', [...Array(12)].map((_, i) => [i + 1, i + 1 + '월']), p.m, '달') : ''}</div>${x ? '<div class="warn">이미 있는 단추예요. 엑셀을 고르면 그 단추의 짝이 바뀌어요.</div>' : ''}` : ''}
  ${x ? `<div class="lb">지금 여는 엑셀: <b>${esc(xlName(x.b))}</b></div>` : ''}
  <input id="xmq" type="search" placeholder="엑셀 이름이나 폴더로 찾기" aria-label="엑셀 찾기" value="${esc(p.q)}">
  ${xmFiles().length ? '' : '<div class="warn">노트북이 아직 폴더 목록을 안 보냈어요. 지금 올라와 있는 엑셀만 보여요.</div>'}<div id="xmlist" class="xml" role="group" aria-label="엑셀 고르기"></div>
  <div id="xmend"></div>`;
  xmRows(); xmEnd();
}
function xmRows() {
  const p = XM.pick, to = xmTo(p), x = to && to.at, want = x && (x.b.auto || x.b), key = want ? want.name : ((xcAll(SK.list || []).flatMap(g => g.kinds).find(k => k.k === p.k) || { books: [] }).books[0] || {}).name || '', q = nkey(p.q), yr = to && (/(20\d\d)년/.exec(to.slot) || [])[1], l = xmList().filter(f => !q || nkey(f.rel).includes(q));
  const pt = f => (key ? xmLike(f.rel.split('\\').pop(), key) : 0) + (yr && f.rel.includes(yr) ? .15 : 0) + (want && xmDir(f.rel) === xmDir(want.rel) ? .1 : 0), top = q ? [] : l.map(f => [pt(f), f]).filter(y => y[0] >= .5).sort((a, b) => b[0] - a[0]).slice(0, 5).map(y => y[1]), rest = l.filter(f => !top.includes(f));
  const row = f => { const now = x && x.b.rel === f.rel, on = p.rel === f.rel; return `<button class="pkrow ${on ? 'on' : ''}" data-a="xmrel" data-v="${esc(f.rel)}" aria-pressed="${on}" ${now ? 'disabled' : ''}><b>${esc(xmFile(f.rel))}</b>${now ? ' <span class="chip">지금 짝</span>' : ''}<span class="lb" style="display:block;overflow-wrap:anywhere">${esc(xmDir(f.rel))}${f.at ? ` · ${tm(f.at)} 저장` : ''}</span></button>`; };
  const dirs = new Map(); for (const f of rest) { const d = xmDir(f.rel); if (!dirs.has(d)) dirs.set(d, []); dirs.get(d).push(f); }
  $('xmlist').innerHTML = `${top.length ? `<h3>이름이 비슷한 엑셀</h3>${top.map(row).join('')}` : ''}${[...dirs].map(([d, fs]) => `<h3>${esc(d)}</h3>${fs.map(row).join('')}`).join('')}` || '<div class="lb">찾는 엑셀이 없어요.</div>';
}
function xmEnd() {
  const p = XM.pick, to = xmTo(p), x = to && to.at, slot = to && to.slot, used = p.rel ? xmUsed(xcAll(SK.list || []), p.rel, slot) : [], auto = x && x.b.auto, k = slot && slot.split('|')[0], up = (SK.list || []).some(b => b.rel === p.rel);
  $('xmend').innerHTML = `${p.rel ? `<div class="xmn"><b>${esc(to.name)}</b><br>${x ? `${esc(xlName(x.b))} → ` : ''}<b>${esc(xmFile(p.rel))}</b></div>${auto && auto.rel !== p.rel && XM_WRITE.has(k) ? `<div class="warn">보는 엑셀만 바뀌어요. 프로그램은 계속 <b>${esc(xlName(auto))}</b>에 적어요.</div>` : ''}${used.length ? `<div class="warn">${esc(used.join(', '))}도 이 엑셀을 열고 있어요. 그래도 바꿀 수 있어요.</div>` : ''}${up ? '' : '<div class="lb">아직 앱에 안 올라온 엑셀이에요. 바꾸면 노트북이 보통 10분 안에 올려요.</div>'}` : ''}<div class="lb" id="shMsg" role="status"></div><div class="btns"><button class="bt" data-a="xmgo">‹ 매칭 지도</button><button class="bt bp" data-a="xmsave" ${p.rel ? '' : 'disabled'}>${p.add && !x ? '이 단추 더하기' : '이 엑셀로 바꾸기'}</button></div>`;
}
async function xmPut(slot, rel, x) {   // rel 이 없거나 처음 짝과 같으면 원래대로
  const auto = x && x.b.auto, seen = x && x.b.pick ? x.b.pick.rel : null, to = rel && auto && auto.rel === rel ? null : rel; if (!to && !seen) return;
  const d = await API.matchSet(slot, to || null, auto ? auto.rel : null, seen); XM.data = d && d.match ? d : XM.data; XM.err = ''; XF.sel = {}; if (XS) xsDrop();
}
async function xmClick(a, b) {
  const v = b.dataset.v;
  if (a === 'xmgo') xmMap();
  else if (a === 'xmre') { SK.err = ''; SK.at = 0; await skList(); }
  else if (a === 'xmpick') xmOpen({ slot: v });
  else if (a === 'xmadd') xmOpen({ add: true, k: 'a1', y: +kstToday().slice(0, 4) - 2, m: +kstToday().slice(5, 7) });
  else if (a === 'xmtie') { const g = xmGuess(v), y = xcYm({ name: v.split('\\').pop(), rel: v }); xmOpen({ add: true, k: g ? g.k : 'a1', y: y[0] || +kstToday().slice(0, 4), m: y[1] || +kstToday().slice(5, 7), rel: v }); }
  else if (a === 'xmnew') { XM.nw = XM.nw === v ? '' : v; xmDraw(); if ($('in_xmnew')) $('in_xmnew').focus({ preventScroll: true }); }
  else if (a === 'xmknow') { b.disabled = true; try { XM.ex = await API.fileKnown(v); xmSaid('새 엑셀 목록에서 뺐어요. 엑셀은 그대로 있어요.'); } catch (e) { b.disabled = false; xmSaid('못 했어요: ' + ((e && e.message) || e)); } xmDraw(); if (TAB === 'settings') xmBadge(); }
  else if (a === 'xmmake') {
    const n = $('in_xmnew').value.replace(/[|\x00-\x1f]/g, ' ').replace(/\s+/g, ' ').trim(), slot = 'z|' + n; if (!n) { xmSaid('단추 이름을 적어 주세요.'); return; } if (xmMatch()[slot]) { xmSaid('같은 이름의 단추가 이미 있어요. 다른 이름을 적어 주세요.'); return; } b.disabled = true;
    try { await xmPut(slot, v, null); await xmKnown(v); XM.nw = ''; xmSaid(`'${n}' 단추를 만들었어요. [장부]의 [기타] › [더한 엑셀]에서 열어요.`); } catch (e) { b.disabled = false; xmSaid('못 만들었어요: ' + ((e && e.message) || e)); await xmLoad(); } xmDraw(); xfDraw(); xmBadge();
  }
  else if (a === 'xmsee') { const x = xcSlot(xcAll(SK.list || []), v); if (x && !x.ghost) { xmKeep(); await openXl({ rel: x.rel, v, map: true }); } }
  else if (a === 'xmrel') { XM.pick.rel = v; for (const e of $('xmlist').querySelectorAll('.pkrow')) { const on = e.dataset.v === v; e.classList.toggle('on', on); e.setAttribute('aria-pressed', on); } xmEnd(); const e = $('xmend'); if (e.scrollIntoView) e.scrollIntoView({ block: 'nearest' }); }
  else if (a === 'xmsave') {
    const p = XM.pick, to = xmTo(p), me = cur; if (!to || !p.rel) return; shLock(true); shSay('저장 중…');
    try { await xmPut(to.slot, p.rel, to.at); await xmKnown(p.rel); xmBadge(); } catch (e) { await xmLoad(); if (cur === me) { shLock(false); xmRows(); xmEnd(); shSay('못 바꿨어요: ' + ((e && e.message) || e)); } xmDraw(); xfDraw(); return; }
    const t = `${to.name} 단추가 이제 '${xmFile(p.rel)}'을(를) 열어요.`; shLock(false); if (cur === me) xmMap(t); else { xmDraw(); xmSaid(t); } xfDraw();
  } else if (a === 'xmback') {
    const x = xmAt(v); if (!x) return; b.disabled = true;
    try { await xmPut(v, null, x); xmSaid(x.b.auto ? `원래대로 했어요: ${xlName(x.b.auto)}` : '더한 단추를 뺐어요. 엑셀은 그대로 있어요.'); } catch (e) { xmSaid('못 바꿨어요: ' + ((e && e.message) || e)); await xmLoad(); }
    b.disabled = false; xmDraw(); xfDraw();
  }
}
document.addEventListener('input', e => { if (e.target && e.target.id === 'xmq' && XM.pick) { XM.pick.q = e.target.value; xmRows(); } });
document.addEventListener('change', e => { const t = e.target, f = t && { xmk: 'k', xmy: 'y', xmm: 'm' }[t.id]; if (!f || !XM.pick) return; XM.pick[f] = f === 'k' ? t.value : +t.value; const id = t.id; xmSheet(); $(id).focus({ preventScroll: true }); });
// 카톡 보내기 칸: 열기만 해서는 아무것도 안 나감. 받는 곳이 적힌 단추를 눌러야 나감
let XS = null, XS_T = 0;   // {at 자리('xl' = 미리보기 창), b 장부, talk 방 상태, xlsx 폰에서 넘길 파일, bad, msg, again, busy}
const xsMine = me => XS === me && !!document.querySelector('.xs');
function xsDrop() { clearTimeout(XS_T); if (XS && XS.faxing) FAX_STOP(); XS = null; const e = $('xlsend'); if (e && e._h) { e._h = ''; e.innerHTML = ''; } }
// 정해 둔 방은 단추로 늘 보임(준 1/1 09:26 "모든 탭에 넣어야한다"). 누르면 그 방만 있는 칸이 열리고 [지금 보내기]를 눌러야 나감
const xsRoom = () => { const t = ((DEMO ? S.settings : SETTINGS) || {}).talk || {}; return t.mode === '켬' ? String(t.room || '').trim() : ''; };
function xsTurn(at, b, only) { const open = XS && XS.at === at && XS.b.rel === b.rel && XS.only === only; if (open) xsDrop(); else xsOpen(at, b, only); xsDraw(); }
function xsOpen(at, b, only = false) {
  xsDrop(); const me = XS = { at, b, only, talk: null, xlsx: null, bad: '', msg: '', again: '', busy: false, faxing: false };
  if (isPhone() && !only) bookFile(b).then(f => { me.xlsx = f; }, e => { me.bad = (e && e.message) || String(e); }).then(() => { if (XS === me) { xsDraw(); xsShow(me); } });   // 누른 바로 뒤에 넘겨야 폰이 허락하므로 미리 받아 둠
  xsLoad(me);
}
function xsDraw() { if ($('xlsend')) { const h = XS && XS.at === 'xl' ? xsHtml() : '', e = $('xlsend'); if (e._h !== h) { const f = e.contains(document.activeElement) ? document.activeElement.dataset.a : ''; e._h = h; e.innerHTML = h; const x = f && e.querySelector(`[data-a="${f}"]:not(:disabled)`); if (x) x.focus({ preventScroll: true }); } for (const [n, o] of [['xlsend', false], ['xlroom', true]]) { const b = document.querySelector(`#sh [data-a=${n}]`); if (b) b.setAttribute('aria-expanded', !!h && XS.only === o); } } xfDraw(); }
async function xsLoad(me) {   // 칸이 열려 있는 동안만 방·노트북 상태를 봄. SQL 048 이 없으면 방으로 보내기만 안 보임
  clearTimeout(XS_T); if (XS !== me) return; let t = null, no = false;
  try { t = await API.bookTalk(); } catch (e) { no = /PGRST202|could not find/i.test(`${e && e.code} ${e && e.message}`); t = no ? { room: null } : me.talk ? { ...me.talk, bad: true } : { room: null, bad: true }; }
  if (XS !== me) return; const first = !me.talk; me.talk = t; xsDraw(); if (first) xsShow(me); if (no || !t.room && !t.bad) return;
  clearTimeout(XS_T); XS_T = setTimeout(() => { if (xsMine(me)) xsLoad(me); else if (XS === me) xsDrop(); }, window.__tkMs || (xsRow(me) && TK_ON.includes(xsRow(me).status) ? 2e3 : 8e3));
}
const xsShow = me => { const e = me.at === 'xl' && $('xlsend'); if (e && e.scrollIntoView) e.scrollIntoView({ block: 'nearest' }); };   // 미리보기 창에서는 칸이 아래에 열리므로 보이게 내림
const xsRow = me => ((me.talk || {}).rows || []).find(x => x.rel === me.b.rel);
function xsHtml() {
  const v = XS, b = v.b, t = v.talk, x = xsRow(v), wait = x && TK_ON.includes(x.status), st = t && ((t.host || {}).note || '노트북 꺼짐'), ready = !!t && st === '준비됨' && !t.bad, old = x && x.file_at !== b.file_at ? ' (앞서 저장한 장부)' : '';
  const line = !x || (x.status === '취소' && x.reason === '취소했어요') ? '' : x.status === '대기' ? `<div class="row"><span>노트북이 가져가길 기다리는 중…</span><button class="bt sm" data-a="xscancel" data-i="${esc(x.id)}">취소</button></div>` : x.status === '보내는 중' ? '<div class="lb"><b>보내는 중…</b> 노트북 화면에 카톡이 잠깐 떠요.</div>'
    : x.status === '보냄' ? `<div class="lb"><span class="chip ok">보냄</span> '${esc(x.room)}' 방 · ${tm(x.at)}${old}</div>` : x.status === '확인 필요' ? `<div class="warn"><b>갔는지 '${esc(x.room)}' 방에서 봐 주세요${old}.</b><div>${esc(x.reason || '')}</div><div class="btns" style="margin-top:8px"><button class="bt" data-a="xsyes" data-i="${esc(x.id)}">방에 있어요</button><button class="bt" data-a="xsno" data-i="${esc(x.id)}">방에 없어요</button></div></div>` : `<div class="warn">안 보냈어요${old}. ${esc(x.reason || '')}</div>`;
  const room = !t ? '<div class="lb">보낼 방을 확인하는 중…</div>' : !t.room ? (t.bad ? '<div class="warn">정해 둔 방을 못 읽었어요. 인터넷을 확인해 주세요.</div>' : v.only ? '<div class="warn">지금은 이 방으로 못 보내요. [설정]의 카톡방으로 바로 보내기를 확인해 주세요.</div>' : '') : `<button class="bt bp" data-a="xsroom" ${!ready || v.busy || wait ? 'disabled' : ''}>${v.only ? v.again ? '한 번 더 보내기' : '지금 보내기' : v.again ? `'${esc(t.room)}' 방으로 한 번 더 보내기` : `'${esc(t.room)}' 방으로 보내기`}</button>${v.again ? `<div class="warn">같은 파일을 이 방에 이미 보냈어요(${tm(v.again)}). 또 보내려면 한 번 더 눌러 주세요.</div>` : ''}${ready ? '' : `<div class="warn">${t.bad ? '상태를 못 읽었어요. 인터넷을 확인해 주세요.' : TK_WHY[st] || esc(st)}</div>`}`;
  const w = isPhone() && v.xlsx ? xlWay(v) : '', pick = !isPhone() ? '<div class="lb">다른 대화방에는 [다운로드]로 받은 파일을 그 대화창에 끌어다 놓으세요.</div>'
    : v.bad ? `<div class="warn">엑셀을 못 받았어요 · ${esc(v.bad)}</div>` : !v.xlsx ? '<button class="bt" disabled>받는 사람 고르기 (파일 준비 중…)</button>'
    : w === 'none' ? `<div class="lb">이 파일은 커서(${xfSize(v.xlsx.size)}) 폰에서 받는 사람을 바로 못 골라요. ${t && t.room ? '위 방으로 보낸 뒤 그 방에서 전달하거나, ' : ''}[다운로드]한 뒤 폰의 파일 앱에서 카톡으로 공유하세요.</div>`
    : `<button class="bt" data-a="xspick">카톡에서 받는 사람 고르기</button>${w === 'link' ? XL_MISS ? '<div class="warn">카톡이 바로 안 열렸어요. 폰에 [팩스·카톡 연결] 앱 0.3이 있어야 해요. 없으면 [다운로드]한 뒤 폰의 파일 앱에서 카톡으로 공유하세요.</div>' : '<div class="lb">카톡이 열리면 받는 사람을 고르고 [확인]을 누르세요.</div>' : ''}`;
  return `<div class="xs" role="group" aria-label="카톡으로 보내기"><div><span class="lb">보낼 파일</span> <b>${esc(xcLabel(SK.list || (XV && XV.list) || [b], b))}</b> <span class="lb">${esc(xlName(b))} (${tm(b.file_at)} 저장)</span></div>${v.only ? `<div><span class="lb">받는 방</span> <b>${esc((t && t.room) || xsRoom())}</b></div><div class="lb">거래처와 금액이 들어 있을 수 있어요. [지금 보내기]를 눌러야 나가요.</div>` : '<div class="lb">거래처와 금액이 들어 있을 수 있어요. 받는 곳이 적힌 아래 단추를 눌러야 나가요.</div>'}${room}${line ? `<div role="status">${line}</div>` : ''}${v.only ? '' : pick}<div class="lb" role="status" ${v.msg ? '' : 'hidden'}>${esc(v.msg)}</div></div>`;
}
async function xsClick(a, btn) {
  const me = XS; if (!me) return;
  if (a === 'xspick') {
    const w = xlWay(me); if (!w || me.faxing) return; me.msg = '';
    if (w === 'share') { try { await navigator.share({ files: [me.xlsx] }); } catch (e) { if (e && e.name !== 'AbortError') me.msg = '보내기 창을 못 열었어요. [다운로드]로 받아 카톡에서 보내 주세요.'; } }
    else if (w === 'link') await linkOut(me, me.xlsx, (d, r) => xlUrl(me.xlsx, d, r), () => { XL_MISS = true; if (XS === me) xsDraw(); }, () => { XL_MISS = false; me.faxing = false; if (XS === me) xsDraw(); });
    if (XS === me) xsDraw(); return;
  }
  if (me.busy) return; me.busy = true; me.msg = ''; const again = !!me.again; if (a === 'xsroom') me.again = ''; xsDraw();
  try {
    if (a === 'xsroom') { const r = await API.bookTalkAdd({ id: crypto.randomUUID(), rel: me.b.rel, file_at: me.b.file_at, again }); if (r && r.again) me.again = r.again; }
    else if (a === 'xscancel') await API.talkCancel(btn.dataset.i); else await API.talkAnswer(btn.dataset.i, a === 'xsyes');
  } catch (e) { me.msg = (a === 'xsroom' ? '안 보냈어요: ' : '못 했어요: ') + ((e && e.message) || e); if (/새로 저장/.test(me.msg)) SK.at = 0; }
  me.busy = false; if (XS === me) { xsDraw(); await xsLoad(me); }
}
async function xlClick(a, b) {
  if (a === 'xl') { const j = b.dataset.j && D.jobs.find(x => String(x.id) === b.dataset.j); await openXl(j ? { j } : b.dataset.n ? { name: b.dataset.n } : null); return; }
  if (!XV) return;
  if (a === 'xlre') { XV.err = ''; drawShots(); await xlLoad(XV); }
  else if (a === 'xlopen') await xlOpen(b.dataset.v);
  else if (a === 'xlback') xlBack();
  else if (a === 'xlagain') await xlPic();
  else if (a === 'xlget') { const me = XV, book = me.book; await bookGet(b, book, t => { if (xlMine(me) && me.book === book) shSay(t); }); }
  else if (a === 'xlsend' || a === 'xlroom') xsTurn('xl', XV.book, a === 'xlroom');
  else if (a === 'xlcp') { const me = XV, k = me.k, book = me.book, s = book && book.sheets.find(x => x.sheet === me.sheet); if (s) await copySheet(b, book, s, me.list, t => { if (xlMine(me) && me.book === book && me.sheet === s.sheet) shSay(t); }); }
  else if (a === 'xltab') { if (b.dataset.v !== XV.sheet) await xlSheet(b.dataset.v); }
  else if (a === 'xlz' && FS) { const me = XV, v = b.dataset.v, w = $('xlpic').clientWidth || 360; if (!me.pg.length) return; me.fw = v === 'p' ? 'p' : +v ? Math.max(w * .25, Math.min(w * 5, me.w * (+v > 0 ? 1.25 : .8))) : 'w'; await xlRe(me); }
  else if (a === 'xlz') { const v = +b.dataset.v, z = v ? Math.max(0, Math.min(XL_ZOOM.length - 1, XV.zoom + v)) : 0; if (z === XV.zoom || !XV.doc) return; XV.zoom = z; await xlRe(XV); }
}
// ---- 시트 복사(설계 71): 그림 = 뽑아 둔 PDF를 PNG로, 표 = 엑셀 파일의 값으로 ----
const CP_W = 2200, CP_MAX = 14e6, CP = new Map();   // CP: 준비된 것(지문별). 막혔을 때 한 번 더 누르면 바로 넣음
const cpKeep = (k, v) => { CP.delete(k); CP.set(k, v); while (CP.size > 6) CP.delete(CP.keys().next().value); return v; };
const cpBtns = (a, b, s) => `<button class="bt" data-a="${a}" data-v="png" ${b && s && s.key ? '' : 'disabled'}>그림 복사</button><button class="bt" data-a="${a}" data-v="table" ${b && s && b.has ? '' : 'disabled'}>표 복사</button>`;
async function shotPdf(rel, key) { const r = await API.shotGet(rel, key); if (!r || !r.data) throw new Error('그 사이 새 그림으로 바뀌었어요. 잠시 뒤 다시 눌러 주세요'); const lib = await pdfjs(); return lib.getDocument({ data: unb64(r.data), isEvalSupported: false }).promise; }
function inkBox(c) {   // 글자나 선이 있는 자리. 못 재면 null(통째로)
  let d; try { d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; } catch (e) { return null; } if (!d) return null;
  let x0 = c.width, x1 = -1, y0 = c.height, y1 = -1;
  for (let y = 0, i = 0; y < c.height; y++) for (let x = 0; x < c.width; x++, i += 4) if (d[i] < 245 || d[i + 1] < 245 || d[i + 2] < 245) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; y1 = y; }
  return x1 < 0 ? null : { x0, x1: x1 + 1, y0, y1: y1 + 1 };
}
async function pdfShot(doc, w, max) {   // PDF → 그림 하나: 흰 가장자리를 자르고 여러 쪽은 아래로 이음. w = 그림 너비(점)
  const n = Math.min(doc.numPages, XL_PAGES), P = [], draw = async (page, vp, W, H) => { const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(W)); c.height = Math.max(1, Math.round(H)); const g = c.getContext('2d'); if (g.fillRect) { g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); } await page.render({ canvasContext: g, viewport: vp }).promise; return c; };
  for (let i = 1; i <= n; i++) { const page = await doc.getPage(i), v = page.getViewport({ scale: 1 }), c = await draw(page, v, v.width, v.height), b = inkBox(c) || { x0: 0, x1: v.width, y0: 0, y1: v.height }; P.push({ page, y0: Math.max(0, b.y0 - 3), y1: Math.min(v.height, b.y1 + 3), x0: Math.max(0, b.x0 - 3), x1: Math.min(v.width, b.x1 + 3) }); }
  const x0 = Math.min(...P.map(p => p.x0)), x1 = Math.max(...P.map(p => p.x1)), tall = P.reduce((t, p) => t + p.y1 - p.y0, 0), sc = Math.min(w / (x1 - x0), Math.sqrt(max / ((x1 - x0) * tall)), 16000 / tall), parts = [];
  for (const p of P) parts.push(await draw(p.page, p.page.getViewport({ scale: sc, offsetX: -x0 * sc, offsetY: -p.y0 * sc }), (x1 - x0) * sc, (p.y1 - p.y0) * sc));
  let out = parts[0]; if (parts.length > 1) { out = document.createElement('canvas'); out.width = parts[0].width; out.height = parts.reduce((t, c) => t + c.height, 0); const g = out.getContext('2d'); let y = 0; for (const c of parts) { g.drawImage(c, 0, y); y += c.height; } }
  out.cut = doc.numPages - n; return out;
}
async function cpPng(b, s) {
  const k = 'p|' + s.key; if (CP.has(k)) return CP.get(k); const doc = await shotPdf(b.rel, s.key);
  try { const c = await pdfShot(doc, CP_W, CP_MAX), blob = await new Promise(r => c.toBlob(r, 'image/png')); if (!blob) throw new Error('그림을 못 만들었어요'); return cpKeep(k, { png: blob, note: c.cut > 0 ? ` 앞 ${XL_PAGES}쪽만 들어 있어요.` : '' }); } finally { doc.destroy(); }
}
async function xlBook(b) {   // 서버의 엑셀 파일을 읽어 둔 것
  const k = 'x|' + b.rel + '|' + b.file_at; if (CP.has(k)) return CP.get(k); const r = await API.shotGet(b.rel, null); if (!r || !r.data) throw new Error('엑셀 파일이 아직 안 올라왔어요');
  const raw = unb64(r.data); if (r.sha && window.crypto && crypto.subtle && await sha256(raw) !== r.sha) throw new Error('엑셀이 받는 중에 깨졌어요. 다시 눌러 주세요');
  return cpKeep(k, XlRead.book(await SlipMake.unzip(raw)));
}
const cpKey = (b, s, list) => ['t', s.sheet, b.rel, b.file_at, ...list.map(x => x.file_at)].join('|');
async function cpTable(b, s, list) {
  const k = cpKey(b, s, list); if (CP.has(k)) return CP.get(k);
  const x = await xlBook(b), f = await XlRead.follow(x, s.sheet, async n => { const l = list.filter(y => y.name === n && y.has && y.tag !== 'x'); return l.length === 1 ? xlBook(l[0]) : null; }), t = XlRead.table(x, s.sheet); if (!t) throw new Error('빈 시트예요');
  const odd = f.unknown.length + f.stale.length; return cpKeep(k, { html: t.html, text: t.text, note: odd ? ` 다른 장부와 이어진 칸 ${odd}개(${f.unknown.concat(f.stale).slice(0, 5).join(', ')})는 저장된 값이라 옛 숫자일 수 있어요.` : '' });
}
function cpEvent(t) {   // 준비가 끝난 표를 바로 넣음. 엑셀 서식이 안 지워지는 길
  let ok = false; const h = e => { e.clipboardData.setData('text/html', t.html); e.clipboardData.setData('text/plain', t.text); e.preventDefault(); e.stopImmediatePropagation(); ok = true; };
  document.addEventListener('copy', h, true); try { document.execCommand('copy'); } catch (e) {} finally { document.removeEventListener('copy', h, true); } return ok;
}
async function copySheet(btn, b, s, list, say) {
  const png = btn.dataset.v === 'png', name = png ? '그림' : '표', was = btn.textContent; if (btn.disabled) return; btn.disabled = true; btn.textContent = '복사 중…'; say('');
  const made = png ? cpPng(b, s) : cpTable(b, s, list); made.catch(() => {}); let bad = null; made.catch(e => { bad = e; });
  try {
    const quick = png ? null : CP.get(cpKey(b, s, list)) || await Promise.race([made, new Promise(r => setTimeout(r, 2500))]);   // 표: 빨리 준비되면 서식까지 들어가는 길로
    if (!(quick && cpEvent(quick))) {
      if (!navigator.clipboard || !window.ClipboardItem) { await made; throw new Error('이 브라우저는 복사를 막아 놓았어요'); }
      const as = (t, f) => made.then(m => new Blob([f(m)], { type: t }));
      await navigator.clipboard.write([new ClipboardItem(png ? { 'image/png': made.then(m => m.png) } : { 'text/html': as('text/html', m => m.html), 'text/plain': as('text/plain', m => m.text) })]);
    }
    const m = await made; say(`${name}${png ? '을' : '를'} 복사했어요. ${isPhone() ? '붙여넣을 곳을 길게 눌러 붙여넣으세요.' : png ? '카톡이나 엑셀에서 Ctrl+V 하세요.' : '엑셀에서 Ctrl+V 하세요.'}${m.note}`);
  } catch (e) {
    await Promise.race([made.catch(() => {}), new Promise(r => setTimeout(r, 15e3))]); const k = CP.has(png ? 'p|' + s.key : cpKey(b, s, list));
    say(bad ? `${name}${png ? '을' : '를'} 복사하지 못했어요 · ${(bad && bad.message) || bad}` : k && !btn.dataset.again ? `${name} 준비가 끝났어요. 한 번 더 누르면 복사돼요.` : `브라우저가 복사를 막았어요. 원본 엑셀의 [다운로드]로 받아 주세요.`); if (!bad) btn.dataset.again = '1';
  } finally { btn.disabled = false; btn.textContent = was; }
}
// ---- 서버에 올라온 장부 목록. 날짜별 보기·제품별·운반비·일지·홈 재고가 함께 씀 ----
const SK_SHEET = '재고총괄', SK_AGE = 300e3, SK = { list: null, at: 0, err: '', busy: false };
// 해·달이 바뀌면 노트북이 새 파일을 같은 이름표(tag)로 올리고 지난 파일도 서버에 남음 → 같은 이름표가 여럿이면 가장 새 달(해)의 장부를 씀
function skWhen(b) {   // 어느 달(해)의 장부인지: 폴더의 '2026년_12월' → 파일 이름의 달 → 파일 이름의 해. 없으면 0
  const n = String(b.name || b.rel || '').split(/[\\/]/).pop(), a = /(20\d\d)년[_ ]*(\d{1,2})월/.exec(b.rel || ''), y = /(20\d\d)/.exec(n), m = /(\d{1,2})월/.exec(n); if (a) return a[1] * 100 + +a[2];
  if (!m) return y ? y[1] * 100 : 0; if (y) return y[1] * 100 + +m[1]; const d = new Date(b.file_at || 0); return isNaN(d) ? 0 : (d.getFullYear() - (+m[1] > d.getMonth() + 1 ? 1 : 0)) * 100 + +m[1];
}
const skAll = tag => (SK.list || []).filter(x => x.tag === tag).sort((a, b) => skWhen(b) - skWhen(a) || String(b.file_at || '').localeCompare(String(a.file_at || '')));
const skFind = tag => { const b = skAll(tag)[0] || null; return { b, s: b && b.sheets.find(x => x.sheet.replace(/\s/g, '') === SK_SHEET) }; };
const skStale = age => !SK.busy && Date.now() - SK.at > age;
function skList() { return SK.p = skListGo(); }   // 장부 목록. 재고표·[장부] 탭·홈 재고가 함께 씀
async function skListGo() {
  SK.busy = true; SK.at = Date.now();
  const mt = xmLoad(); try { const l = await API.shotList() || []; await mt; SK.list = l; SK.err = ''; } catch (e) { SK.err = /PGRST202|could not find/i.test(`${e && e.code} ${e && e.message}`) ? '서버에 엑셀 보기가 아직 안 들어갔어요' : (e && e.message) || String(e); } SK.busy = false; xfDraw(); xmDraw();
}
// ---- 생산을 적으면 그 엑셀 줄로(설계 99): 날짜별 생산 아래(설계 117)에 실제 엑셀의 그 시트·그 줄. 읽기만 함 ----
// on: draft 적는 중 · row 방금 적었거나 누른 줄 · auto 저절로. t: {id} 서버의 줄 | {co, sheet, r} 장부의 줄. news 저절로 들어갔는데 아직 안 본 줄, mine 이 화면에서 적은 줄, touch 마지막으로 손댄 때
const MX = { on: 'auto', t: null, more: false, seen: null, news: new Set(), mine: new Set(), view: {}, touch: 0, ix: new WeakMap() };
const MX_ROWS = [[3, 2], [2, 2]], MX_HOLD = 300e3, MX_IN = ['들어감', '사본만'], mxCo = x => dyIn2(x) ? 'b' : 'a', mxCoName = co => (bxCos().find(c => c[0] === co) || ['', ''])[1];
const mxLive = () => D.daysBad ? [] : D.days.filter(x => !x.cancel_requested && x.status !== '취소'), mxToday = x => mkDay(x.updated_at) === kstToday();
const mxRecent = () => mxLive().filter(mxToday).sort((a, b) => String(b.updated_at).localeCompare(String(a.updated_at)) || (b.kind === '생산') - (a.kind === '생산'));
const mxQty = (co, unit, qty) => co === 'b' && ['말', '세트'].includes(unit) ? +qty : qty * DAY_KG[unit];   // 둘째 회사 액상 시트는 개수, 나머지는 kg
function mxDraft() {   // 적는 칸에서 고른 제품
  if (MX.on !== 'draft' || !DY.pick || dayMode() === '끔') return null; const r = dayRow1().row, it = dayItems(DY.fac).find(y => y[0] === DY.pick); if (!it) return null;
  return { id: '', draft: true, kind: '생산', status: '적기 전', day: r ? r.day : DY.date || kstToday(), factory: DY.fac, product: it[0], unit: it[1], qty: r ? r.qty : null, book: DY.book, result: {} };
}
function mxLast() {   // 장부의 마지막 생산 줄
  let best = null; for (const [co] of bxCos()) for (const q of dvState('make', co).rows || []) if (q.day <= kstToday() && (!best || q.day > best.day)) best = { co, ...q }; return best;
}
function mxTarget() {   // → {x 서버의 줄} | {q 장부의 줄, last} | null
  const d = mxDraft(); if (d) return { x: d };
  if (MX.t) { if (MX.t.id) { const x = mxLive().find(y => y.id === MX.t.id); if (x) return { x }; } else { const q = (dvState('make', MX.t.co).rows || []).find(y => y.sheet === MX.t.sheet && y.r === MX.t.r); if (q) return { q: { co: MX.t.co, ...q } }; } }
  const x = mxRecent()[0]; if (x) return { x }; const q = mxLast(); return q && { q, last: true };
}
function mxSheet(co, m, p) {   // 아직 안 들어간 것이 들어갈 시트. 하나로 안 정해지면 ''. p {factory, product, unit}
  const has = s => s && m.book.names.includes(s) ? s : '', same = mxLive().filter(y => y.kind === '생산' && mxCo(y) === co && y.factory === p.factory && y.product === p.product && y.unit === p.unit && y.status === '들어감').map(y => ((y.result || {}).lines || [])[0]).filter(Boolean);
  const old = [...new Set(same.map(l => l.sheet))]; if (old.length === 1 && has(old[0])) return old[0];
  const np = npd().rows.find(y => y.status === '들어감' && y.factory === p.factory && (npB(y) ? 'b' : 'a') === co && npKey(y.name) === npKey(p.product) && y.unit === p.unit); if (np && has((np.result || {}).sheet)) return np.result.sheet;
  if (NM.st !== 'ok') return ''; let c = MX.ix.get(m.s); if (!c || c.names !== NM.names) { const B = StockLeft.book(NM.names, NM.aliases); MX.ix.set(m.s, c = { names: NM.names, B, X: StockLeft.index(m.s, B.find) }); }
  const w = StockLeft.match(c.X, c.B, { product: p.product, unit: p.unit }).row; if (!w) return ''; if (!w.fs) return has(w.sheet); const f = w.fs.find(y => y.f === p.factory); return f && StockLeft.seatOk(f) ? has(f.sheet) : '';
}
function mxLines(x, co, m) {   // 이 줄이 적힌(적힐) 시트들: [{sheet, r, v, k, no}]
  const l = (x.result || {}).lines || []; if (l.length && MX_IN.concat('이미 있음').includes(x.status)) return l.map(y => ({ sheet: y.sheet, r: y.row, v: y.kg, k: y.kind === '출고' ? 'o' : 'i', no: x.no }));
  if (x.kind === '생산') return [{ sheet: mxSheet(co, m, x), v: x.qty == null ? null : mxQty(co, x.unit, x.qty), k: 'i' }];
  const s = [...new Set((x.items || []).map(i => mxSheet(co, m, { factory: x.factory, product: i.product, unit: i.unit })))].filter(Boolean); return s.length ? s.map(y => ({ sheet: y, v: null, k: 'o', no: x.no })) : [{ sheet: '', v: null, k: 'o', no: x.no }];
}
/** 들어간 줄이 지금 읽은 파일의 어느 행인지. {r, same, unsure} | {wait: 아직 옛 파일} | {lost: 새 파일인데 없음}. 노트북은 파일을 저장한 뒤 몇 초 지나 '들어감'을 적으므로 파일 시각이 조금 앞서는 것이 보통 */
function mxFind(x, l, q, b) {
  const day = String(x.day).slice(0, 10), hit = q ? BookRead.seek(q, { ...l, day }) : [], at = Date.parse(x.updated_at), file = Date.parse(b.file_at), old = !(file >= at), one = hit[0]; if (x.status === '이미 있음') return one ? { r: one.r, same: hit.length } : { lost: true };
  if (!old) return one ? { r: one.r, same: hit.length } : { lost: true }; if (!one) return { wait: true }; if (one.r === l.r) return { r: one.r, same: hit.length };
  const all = mxLive().filter(y => y.status === '들어감' && String(y.day).slice(0, 10) === day && ((y.result || {}).lines || []).some(z => z.sheet === l.sheet && z.kg === l.v && (z.kind === '출고') === (l.k === 'o'))).length;   // 서버가 넣은 같은 내용의 줄이 파일에 다 있는지
  return at - file < 900e3 && hit.length >= all || Date.now() - at > 2 * 3600e3 && hit.length === 1 ? { r: one.r, same: hit.length, unsure: true } : { wait: true };
}
const mxSeen = (x, co) => { const m = BX.bk[co + '2']; return x.status === '들어감' && !!(m && m.book) && ((x.result || {}).lines || []).length > 0 && mxLines(x, co, m).every(l => !!mxFind(x, l, m.book.names.includes(l.sheet) ? bxRows(m, l.sheet) : null, m.b).r); };   // 원본 파일에서 찾았는지
function mxAt() {   // 지금 보이는 장부·시트. '원본 엑셀' 묶음이 따라감
  const t = mxTarget(); if (!t) return null; if (t.q) return { co: t.q.co, sheet: t.q.sheet }; const co = mxCo(t.x), m = BX.bk[co + '2']; return { co, sheet: m && m.book ? (mxLines(t.x, co, m)[0].sheet || undefined) : undefined };
}
function mxTable(m, sheet, o) {   // 실제 엑셀 줄. o {r 강조할 행, add {at, prev, day, v, stock, memo, tag} 끼울 줄}
  const q = bxRows(m, sheet), L = q.rows.filter(y => !y.hide), c = o.r ? L.findIndex(y => y.r === o.r) : o.add ? L.filter(y => y.r < o.add.at).length : L.length - 1, [a, z] = MX.more ? [40, 20] : MX_ROWS[LAY ? 0 : 1];
  const own = L.slice(Math.max(0, c - a + (o.add ? 0 : o.r ? 0 : 1)), c + z + (o.add ? 0 : 1)).map(y => y.r), rows = [1, 2, ...own, ...(q.sum ? [q.sum] : [])], t = document.createElement('template'); t.innerHTML = XlRead.table(m.book, sheet, { rows, on: o.r ? [o.r] : [] }).html;
  const tb = t.content.querySelector('table'), tr = [...tb.querySelectorAll('tr')], cell = (e, k) => e.querySelector(`td[data-ref^="${k}"]`), th = (e, s) => { const h = document.createElement('th'); h.textContent = s; e.prepend(h); };
  if (o.add) {   // 바로 윗줄의 모양을 본뜸. 값은 날짜·수량·재고만
    const A = o.add, src = tr.find(e => +e.dataset.r === A.prev.r) || tr.find(e => own.includes(+e.dataset.r)), sty = m.book.styles(), C = m.book.cells(sheet).cells, say = (k, v) => { const x = C.get(k + A.prev.r), f = ((x && sty[x.s]) || {}).f || 'General'; return XlRead.show(v, f === 'General' && k !== 'A' ? '#,##0.###' : f === 'General' ? 'yyyy-mm-dd' : f); };
    if (src) {
      const e = src.cloneNode(true), put = (k, v, right) => { const d = [...e.children].find(y => y.dataset.ref === k + A.prev.r); if (!d) return; d.textContent = v; if (right && !/text-align/.test(d.getAttribute('style') || '')) d.style.textAlign = 'right'; };
      for (const d of e.children) { d.textContent = ''; d.removeAttribute('rowspan'); } e.className = 'mxn'; e.dataset.r = '+'; e.style.height = ''; put('A', say('A', Date.parse(A.day + 'T00:00:00Z') / 864e5 + 25569)); if (A.v != null) put('B', say('B', A.v), true); if (A.stock != null) put('D', say('D', A.stock), true); if (A.memo) { put('E', A.memo); const d = [...e.children].find(y => y.dataset.ref === 'E' + A.prev.r); if (d && isHot(A.memo)) d.classList.add('xred'); }
      for (const d of e.children) delete d.dataset.ref; const f = e.children[5] || e.lastElementChild, g = document.createElement('i'); g.className = 'mxtag'; g.textContent = A.tag; if (f) f.append(g);
      const next = tr.find(y => +y.dataset.r >= A.at && +y.dataset.r > 2); if (next) next.before(e); else tb.tBodies[0].append(e);
    }
  }
  for (const e of tb.querySelectorAll('tr')) {   // 칸 너비를 넘는 글은 엑셀처럼 옆 빈칸 위로. 줄 높이는 화면에 맞게 낮춤
    for (const d of e.children) { const x = d.nextElementSibling; if (!d.textContent || d.querySelector('br,i') || d.rowSpan > 1) continue; if (!x || !x.textContent) d.classList.add('mxf'); }
    if (parseFloat(e.style.height) > 21) e.style.height = '21pt'; const n = e.dataset.r; th(e, n === '+' ? '새 줄' : n); if (+n === own[0] && own[0] > 3 || +n === q.sum) e.classList.add('mxg'); if (+n === q.sum) e.classList.add('mxs');
  }
  const g = tb.querySelector('colgroup'), col = document.createElement('col'); cw = LAY ? 1 : .6; let w = LAY ? 44 : 36; col.style.width = w + 'px';   // 폰은 칸을 좁혀 날짜·생산·출고·재고가 한눈에
  for (const c of g.children) { const n = Math.round(parseInt(c.style.width, 10) * cw); c.style.width = n + 'px'; c.width = n; w += n; } g.prepend(col); tb.style.width = w + 'px';
  return `<div class="mxl" tabindex="0" aria-label="${esc(sheet)} 시트의 실제 엑셀 줄">${t.innerHTML}</div>`;
}
function mxView(x) {   // 노트북이 넣은 직후의 모습(서버). 처음 볼 때 한 번만 읽음
  const k = x.id + '|' + x.updated_at, c = MX.view[k]; if (c) return c; if (!(x.result || {}).view) return { none: true }; const n = MX.view[k] = { wait: true };
  API.dayView(x.id).then(v => { MX.view[k] = v && v.view && Object.keys(v.view).length ? { v: v.view } : { none: true }; }, e => { MX.view[k] = { err: (e && e.message) || String(e), at: Date.now() }; }).then(mxDraw); return n;
}
const mxViewHtml = (x, c, bad) => c.v ? Object.values(c.v).map(p => `<div class="lb">${esc(p.sheet)} 시트</div>${putTable(p)}`).join('') : c.wait ? '<div class="lb">넣은 모습을 불러오는 중…</div>' : c.err ? `<div class="warn">넣은 모습을 못 불러왔어요 · ${esc(c.err)}</div><button class="bt sm" data-a="mxre">다시</button>` : bad || '';
function mxStock(x, co, m, sheet, s) {   // 끼울 줄의 재고. 같은 시트에 기다리는 다른 줄이 있으면 셈하지 않음
  const other = mxLive().filter(y => y.id !== x.id && DAY_ST.includes(y.status) && mxCo(y) === co && (y.kind === '생산' || dayReady(y)) && mxLines(y, co, m).some(l => l.sheet === sheet)).length, v = x.qty == null ? null : mxQty(co, x.unit, x.qty);
  return other ? { other } : { stock: v == null || s.prev.s == null ? null : Math.round((s.prev.s + v) * 1000) / 1000 };
}
function mxBody() {   // → {html, co, sheet, r, chip: [글, 색], title, file}
  const t = mxTarget(), book = co => { const { b } = skFind(co + '2'), m = BX.bk[co + '2']; return { b, m, ok: !!(m && m.book && m.s) }; };
  if (!t) return { html: `<div class="lb">${!SK.list && SK.err ? '장부 목록을 못 불러왔어요 · ' + esc(SK.err) : SK.list && !bxCos().some(([co]) => book(co).b) ? '노트북이 생산일보를 아직 안 올렸어요.' : bxCos().every(([co]) => dvState('make', co).rows || dvState('make', co).bad) ? '장부에 적힌 생산이 아직 없어요.' : '장부를 읽는 중…'}</div>` };
  const x = t.x, co = x ? mxCo(x) : t.q.co, { b, m, ok } = book(co), s = x ? x.status : '', out = { co, x, title: x ? x.draft ? `${Ship.md(x.day)} 생산 · ${facName(x.factory)} ${x.product}${x.qty == null ? '' : ' ' + dyQty(x)}` : dayTitle(x) : `${Ship.md(t.q.day)} 생산 · ${t.q.factory ? facName(t.q.factory) + ' ' : ''}${t.q.item}` };
  const wait = !x ? [t.last ? '마지막 생산' : '들어감', 'ok'] : x.draft ? ['적기 전', 'am'] : ['확인 필요', '실패'].includes(s) ? ['멈춤 · 아직 안 들어감', 'am'] : ['처리중', '교체중'].includes(s) ? ['넣는 중', 'am'] : ['아직 안 들어감', 'am']; out.chip = wait;
  if (s === '사본만') { const c = mxView(x), l = ((x.result || {}).lines || [])[0]; return { ...out, chip: ['시험 사본', 'am'], sheet: l && l.sheet, copy: true, html: `<div class="mxw">시험이라 사본에만 적었어요. <b>원본 엑셀에는 없어요.</b></div>${mxViewHtml(x, c, '<div class="lb">사본의 모습이 서버에 없어요. 노트북의 _장부입력 폴더에 있어요.</div>')}` }; }
  if (!ok) return { ...out, html: `<div class="${(m && m.err) || (b && !b.has) || (SK.list && !b) ? 'warn' : 'lb'}">${m && m.err ? '장부를 못 읽었어요 · ' + esc(m.err) : SK.list && !b ? '노트북이 이 생산일보를 아직 안 올렸어요.' : b && !b.has ? esc(b.why || '엑셀 파일이 아직 안 올라왔어요.') : SK.err ? '장부 목록을 못 불러왔어요 · ' + esc(SK.err) : '장부를 읽는 중…'}</div>${m && m.err || SK.err ? '<button class="bt sm" data-a="mxre">다시</button>' : ''}` };
  out.file = m.b; if (!x) return { ...out, sheet: t.q.sheet, r: t.q.r, html: mxTable(m, t.q.sheet, { r: t.q.r }) };
  const lines = mxLines(x, co, m), part = [], note = [], done = ['들어감', '이미 있음'].includes(s); let view = false;
  for (const l of lines) {
    const head = lines.length > 1 ? `<div class="lb mxh2">${esc(l.sheet)} 시트</div>` : '';
    if (!l.sheet) { part.push(`<div class="lb">${done ? '어느 시트에 적었는지 서버에 기록이 없어요.' : NM.st === 'ok' || NM.st === 'err' ? '어느 시트에 들어가는지는 넣은 뒤에 보여요.' : '들어갈 시트를 찾는 중…'}</div>`); continue; }
    if (!m.book.names.includes(l.sheet)) { part.push(`<div class="warn">${done && Date.parse(m.b.file_at) < Date.parse(x.updated_at) ? `'${esc(l.sheet)}' 시트가 든 새 파일을 기다리는 중이에요.` : `지금 장부에 '${esc(l.sheet)}' 시트가 없어요.`}</div>`); view = view || done; continue; }
    const q = bxRows(m, l.sheet); if (!q || !q.rows.length) { part.push(head + `<div class="lb">이 시트는 모양이 달라 줄로 못 보여요. [전체 보기]로 봐 주세요.</div>`); continue; }
    if (done) {
      const f = l.v == null && !l.no ? { lost: true } : mxFind(x, l, q, m.b);
      if (f.r) { part.push(head + mxTable(m, l.sheet, { r: f.r })); if (out.r == null) Object.assign(out, { r: f.r, sheet: l.sheet }); if (f.same > 1) note.push(`같은 날 같은 양의 줄이 ${f.same}개 있어요. ${l.r ? '넣은 행에서 가장 가까운 줄' : '그 가운데 하나'}을 보여요.`); if (f.unsure) note.push('파일이 넣은 시각보다 조금 먼저 저장된 것이라, 이 줄이 맞는지 확실하지 않아요.'); if (!out.late) out.chip = [s === '이미 있음' ? '이미 있음' : '들어감', 'ok']; }
      else if (f.wait) { view = out.late = true; out.chip = ['들어감 · 새 파일 기다리는 중', '']; }
      else { view = true; if (!out.late) out.chip = ['못 찾음', 'am']; part.push(head + `<div class="warn">${s === '이미 있음' ? '이미 적혀 있다고 했는데, 지금 장부에서 그 줄을 못 찾았어요.' : '지금 장부에서 이 줄을 못 찾았어요. 넣은 뒤에 장부에서 고쳤거나 지웠을 수 있어요.'}</div>`); }
      continue;
    }
    const sp = l.k === 'i' && BookRead.spot(q, x.day.slice(0, 10)); if (!out.sheet) out.sheet = l.sheet;
    if (!sp) { part.push(head + mxTable(m, l.sheet, {}) + (l.k === 'o' ? '' : '<div class="lb">들어갈 줄 자리는 넣은 뒤에 보여요.</div>')); if (l.k === 'o' && lines[0] === l) note.push('출고는 아직 안 들어갔어요. 들어갈 시트의 마지막 줄들이에요.'); continue; }
    const st = mxStock(x, co, m, l.sheet, sp); part.push(head + mxTable(m, l.sheet, { add: { ...sp, day: x.day.slice(0, 10), v: l.v, stock: st.stock, memo: x.memo || '', tag: x.draft ? '적기 전' : '아직 안 들어감' } }));
    note.push(`점선 줄이 들어갈 자리예요(예상).${st.other ? ' 이 시트에 기다리는 다른 줄이 있어서 재고는 넣은 뒤에 보여요.' : ''}${sp.year ? ` '${x.day.slice(0, 4)}년' 줄도 그 위에 함께 들어가요.` : ''}`);
  }
  if (!out.sheet) out.sheet = lines[0].sheet || undefined;
  if (['확인 필요', '실패'].includes(s)) note.unshift('멈춰 있어요. 아래 [확인할 줄]에서 까닭을 봐 주세요.'); else if (s === '들어감' && fxNow(x)) note.unshift('이 줄을 고치는 중이에요. 아래는 고치기 전 모습이에요.');
  if (view) { const c = mxView(x), hour = out.late && Date.now() - Date.parse(x.updated_at) > 3600e3; part.push(c.none ? out.late ? `<div class="lb">엑셀에 넣었어요. 새 파일이 올라오면 그 줄이 여기에 보여요.</div>` : '' : `<div class="lb">노트북이 넣은 직후의 모습이에요.</div>${mxViewHtml(x, c)}`); if (out.late) note.push(hour ? '한 시간이 넘도록 새 파일이 안 올라왔어요. 노트북이 켜져 있는지 봐 주세요.' : '새 엑셀 파일은 10~30분쯤 뒤에 올라와요.'); }
  return { ...out, html: part.join('') + (note.length ? `<div class="mxo">${[...new Set(note)].map(n => `<div>${esc(n)}</div>`).join('')}</div>` : '') };
}
const mxFull = x => x && x.id && (x.result || {}).view;
function mxHtml() {
  const o = mxBody(), id = o.x && o.x.id, l = mxRecent(), n = LAY ? 6 : 3, show = [...new Set([...l.filter(x => MX.news.has(x.id)), ...l])].slice(0, n).sort((a, b) => l.indexOf(a) - l.indexOf(b)), name = x => x.kind === '생산' ? `${x.product} ${dyQty(x)}` : `출고 ${x.no || dyGoods(x)}`;
  const chips = show.length > 1 || (show.length && show[0].id !== id) ? `<div class="chips mxc" role="group" aria-label="오늘 바뀐 줄">${show.map(x => `<button class="fc ${x.id === id ? 'on' : ''}" data-a="mxgo" data-v="${esc(x.id)}" aria-pressed="${x.id === id}">${esc(name(x))}${MX.news.has(x.id) && x.id !== id ? ' <span class="nb">새로</span>' : ''}</button>`).join('')}</div>` : '';
  const at = o.co && [`${mxCoName(o.co)} 생산일보`, o.sheet ? `${o.sheet} 시트` : '', o.r ? `${o.r}행` : ''].filter(Boolean).join(' › ');
  return `<div class="mxh"><b>엑셀 미리보기</b>${o.chip ? `<span class="chip ${o.chip[1]}">${esc(o.chip[0])}</span>` : ''}${at ? `<span class="mxp">${esc(at)}</span>` : ''}</div>${chips}${o.title ? `<div class="mxt">${esc(o.title)}</div>` : ''}${o.copy ? `<div class="mxcopy">${o.html}</div>` : o.html}
  ${o.co && o.sheet ? `<div class="mxb"><span class="lb">${o.copy || !o.file ? '' : `${tm(o.file.file_at)}에 저장한 원본`}</span>${o.copy || o.late && !o.r || !o.file ? '' : `<button class="bt sm" data-a="mxmore" aria-expanded="${MX.more}">${MX.more ? '줄이기' : '앞뒤 줄 더 보기'}</button>`}${o.copy && mxFull(o.x) ? '<button class="bt sm" data-a="mxfull">전체 보기</button>' : ''}<button class="bt sm" data-a="mxall">${o.copy ? '원본 ' : ''}전체 보기</button></div>` : ''}`;
}
const mxBox = () => '<section id="mxv" aria-label="엑셀 미리보기"></section>';   // 엑셀은 늘 아래(설계 117): 날짜와 그날 생산 다음, 적은 것 앞
const goBar = (id, l, n = '엑셀 원본') => l.length ? `<button class="mxj" data-a="mxdown" data-v="${id}"><b>${n}</b>${l.map(t => `<span class="mxp">${esc(t)}</span>`).join('')}<span class="mxd">엑셀 보기 ↓</span></button>` : '';   // 출고·운반비·넣은 뒤 보는 창: 표·단추 위 한 줄, 누르면 아래 엑셀로
const mxGoBar = () => '<button class="mxj" id="mxj" data-a="mxdown" hidden></button>';   // 적는 칸 아래 한 줄: 지금 미리보기가 어느 줄인지, 누르면 아래로
function mxBar(e) {   // 미리보기 머리글을 그대로 옮김(따로 셈하지 않음)
  const j = $('mxj'); if (!j) return; const t = e.querySelector('.mxt'), c = e.querySelector('.mxh .chip'), p = e.querySelector('.mxp'), n = MX.news.size;
  j.hidden = !t; j.innerHTML = t ? `<b>${esc(t.textContent)}</b>${c ? c.outerHTML : ''}${p ? `<span class="mxp">${esc(p.textContent)}</span>` : ''}${n ? `<span class="nb">새로 ${n}</span>` : ''}<span class="mxd">엑셀 보기 ↓</span>` : '';
}
function mxWatch() {   // 화면을 켜 둔 사이 새로 들어간 줄
  if (D.daysBad || !D.days) return; const now = new Map(D.days.map(x => [x.id, x.status])), was = MX.seen; MX.seen = now; if (!was) return;
  const got = mxRecent().filter(x => MX_IN.includes(x.status) && !MX_IN.includes(was.get(x.id)) && !MX.mine.has(x.id)); if (!got.length) return;
  if (!mxDraft() && (MX.on === 'auto' || Date.now() - MX.touch > MX_HOLD)) { MX.on = 'auto'; MX.t = { id: got[0].id }; got.slice(1).forEach(x => MX.news.add(x.id)); } else got.forEach(x => { if (!MX.t || MX.t.id !== x.id) MX.news.add(x.id); });
}
function mxDraw() {   // 같으면 안 건드림. 적는 칸은 이 칸 밖이라 그대로
  const e = $('mxv'); if (!e) return; if (NM.st === 'none' && (DEMO || uid)) loadNames().then(mxDraw); mxWatch(); let h; try { h = mxHtml(); } catch (x) { h = `<div class="mxh"><b>엑셀 미리보기</b></div><div class="warn">미리보기를 못 만들었어요 · ${esc((x && x.message) || x)}</div>`; }
  if (e._h === h) return; const a = document.activeElement, f = e.contains(a) ? { ...a.dataset } : null, left = [...e.querySelectorAll('.mxl')].map(y => y.scrollLeft); e._h = h; e.innerHTML = h; mxBar(e);
  [...e.querySelectorAll('.mxl')].forEach((y, i) => { if (left[i]) y.scrollLeft = left[i]; }); if (f && f.a) { const l = [...e.querySelectorAll(`[data-a="${f.a}"]`)], y = l.find(z => z.dataset.v === f.v) || l[0]; if (y) y.focus({ preventScroll: true }); } xfDraw();
}
function mxGo(t, move) {   // 그 줄로
  MX.on = 'row'; MX.t = t; MX.touch = Date.now(); if (t.id) MX.news.delete(t.id); mxDraw(); const e = $('mxv'); if (!move || !e) return;
  const r = e.getBoundingClientRect(); if (r.top < 60 || r.top > window.innerHeight * .6) { try { e.scrollIntoView({ block: 'start', behavior: 'smooth' }); } catch (x) {} }
}
async function mxClick(a, b) {
  const v = b.dataset.v; MX.touch = Date.now();
  if (a === 'mxdown') { const e = $(v || 'mxv'); if (e) try { e.scrollIntoView({ block: 'start', behavior: 'smooth' }); } catch (x) {} }
  else if (a === 'mxgo') mxGo({ id: v }, !b.closest('#mxv')); else if (a === 'mxrow') { const [co, r, ...s] = v.split('|'); mxGo({ co, r: +r, sheet: s.join('|') }, true); }
  else if (a === 'mxmore') { MX.more = !MX.more; mxDraw(); }
  else if (a === 'mxre') { MX.view = {}; SK.at = 0; SK.err = ''; ['a2', 'b2'].forEach(t => { const m = BX.bk[t], d = DV.m[t]; if (m) m.bad = m.err = ''; if (d) d.tried = d.err = ''; }); mxDraw(); dvLoad(); }
  else if (a === 'mxfull') { const x = mxBody().x; if (x) { fsFrom(b); await openPutView(null, x, true); } }
  else if (a === 'mxall') { const o = mxBody(), { b: k } = skFind(o.co + '2'), m = BX.bk[o.co + '2'], q = m && m.book && o.sheet && m.book.names.includes(o.sheet) ? bxRows(m, o.sheet) : null; fsFrom(b); if (k) await openXl({ full: true, rel: k.rel, sheet: o.sheet, at: q && q.sum ? (o.r || (q.rows.at(-1) || {}).r || 0) / q.sum : 0 }); }
}
const mxLate = () => { const t = mxTarget(), x = t && t.x; if (!x || x.status !== '들어감' || Date.now() - Date.parse(x.updated_at) > 1800e3) return false; const co = mxCo(x), m = BX.bk[co + '2']; return !!(m && m.book) && !mxSeen(x, co); };   // 넣은 지 30분 안이고 새 파일을 기다리는 중
const mxDue = () => dvOn() && dvKind() === 'make' && Date.now() - (D.daysAt || 0) > 120e3;   // 기다리는 것이 없어도 2분마다: 저절로 들어온 것을 알아채게
if (!BOARD) setInterval(() => { if (!sheetOpen() && dvOn() && dvKind() === 'make' && mxLate() && skStale(55e3)) dvLoad(55e3); }, 20e3);
for (const ev of ['pointerdown', 'keydown']) document.addEventListener(ev, e => { if (e.target && e.target.closest && e.target.closest('#daycard')) MX.touch = Date.now(); }, true);
// ---- 날짜별 출고·생산(설계 79): [장부] 출고내역·생산. 장부 파일을 읽기만 함 ----
const DV = { day: { out: null, make: null }, end: { out: null, make: null }, by: 'ship', m: {}, pic: {}, msg: {} };
const dvKind = () => BX.tab === 'out' ? 'out' : 'make', dvTag = (k, co) => co + (k === 'out' ? '0' : '2');
const dvOn = () => TAB === 'book' && !!$('dvbox') && (DEMO || !!uid) && document.visibilityState !== 'hidden';
const dvBox = () => '<section id="dvbox" class="dv" aria-label="날짜별 보기"></section>';
const dvOld = (k, tag) => k === 'out' ? skAll(tag).slice(1, 2).filter(b => b.has) : [];   // 해마다 새 파일인 장부(둘째 회사 월별): 새해 초에는 지난해 것도 함께 봄(설계 95)
const dvOwn = (st, sheet) => st.b && !st.b.sheets.some(s => s.sheet === sheet) && (st.old || []).find(b => b.sheets.some(s => s.sheet === sheet)) || st.b;   // 그 줄이 든 파일
function dvState(k, co) {   // {b 서버의 장부, old 지난해 장부, rows 읽은 줄, bad 까닭, wait 읽는 중}
  const tag = dvTag(k, co), { b } = skFind(tag);
  if (!SK.list) return { wait: !SK.err, bad: SK.err };
  if (!b) return { bad: '노트북이 이 장부를 아직 안 올렸어요.' }; if (!b.has) return { b, bad: b.why || '엑셀 파일이 아직 안 올라왔어요.' };
  const m = DV.m[tag], key = k === 'out' ? b.file_at : bxKey(b);
  let rows = m && (k === 'out' ? rxRows('out', b, m.rows) : m.rows), months = m ? m.months : [], miss = m ? m.miss : [], late = false; const old = dvOld(k, tag);
  for (const o of old) { const y = DV.m[o.rel]; if (!y || (y.key !== o.file_at && !y.err)) late = true; if (!y) continue; if (y.err) miss = [...miss, `${xlName(o)}(${y.err})`]; else if (rows && y.rows) { rows = [...rows, ...rxRows('out', o, y.rows)]; months = [...months, ...y.months]; miss = [...miss, ...y.miss]; } }
  if (late && rows && !old.every(o => DV.m[o.rel] && (DV.m[o.rel].rows || DV.m[o.rel].err))) rows = null;   // 지난해 것을 아직 못 읽었으면 없는 것처럼 보이지 않게 기다림
  return { b, old, m: m && { ...m, months, miss }, rows, bad: m && m.err, wait: !m || (m.key !== key && !m.err) || late };
}
async function dvRead(k, co) {   // 새로 읽었거나 실패했으면 true
  const tag = dvTag(k, co), { b } = skFind(tag); if (!b || !b.has) return false;
  return (await Promise.all([dvReadOne(k, tag, tag, b), ...dvOld(k, tag).map(o => dvReadOne(k, tag, o.rel, o))])).some(Boolean);
}
async function dvReadOne(k, tag, id, b) {
  const key = k === 'out' ? b.file_at : bxKey(b), m = DV.m[id] = DV.m[id] || { key: '', tried: '', rows: null, months: [], miss: [], err: '', at: '' };
  if (m.key === key || m.tried === key || m.busy === key) return false; m.busy = key;
  try {
    let got;
    if (k === 'out') { const x = await xlBook(b); await new Promise(r => setTimeout(r, 0)); const l = DayBook.ledger(x); got = { rows: l.rows, months: l.months, miss: l.bad, book: x }; }
    else { await bkRead(tag); const x = BX.bk[tag]; if (!x || x.key !== key) throw new Error((x && x.err) || '생산일보를 못 읽었어요'); got = { rows: DayBook.made(x.book, x.s), months: [], miss: [] }; }
    if (m.busy !== key) return false; Object.assign(m, got, { key, err: '', tried: '', at: b.file_at, rel: b.rel });
  } catch (e) { if (m.busy !== key) return false; m.rel = b.rel; m.err = (e && e.message) || String(e); m.tried = key; }
  m.busy = ''; return true;
}
async function dvLoad(age = SK_AGE) {
  if (!dvOn()) return; if (skStale(age)) { await skList(); Object.values(DV.m).forEach(m => { m.tried = ''; }); if ($('dvbox')) dvDraw(); return; }
  if (!SK.list) return; const k = dvKind(), got = await Promise.all(bxCos().map(([co]) => dvRead(k, co))); if (got.some(Boolean) && $('dvbox') && dvKind() === k) dvDraw(); else dvPics();
}
const dvDate = q => DV.by === 'ship' ? q.ship : q.arr;
const dvOf = (k, rows, day) => k === 'out' ? rows.filter(q => dvDate(q) === day) : rows.filter(q => q.day === day);
const dvCount = (k, l) => k === 'out' ? new Set(l.map(q => q.no || `${q.sheet}:${q.r}`)).size : l.length;
function dvLast(k) {   // 오늘까지 중 자료가 있는 마지막 날
  const t = kstToday(), l = bxCos().flatMap(([co]) => (dvState(k, co).rows || []).map(q => k === 'out' ? dvDate(q) : q.day)).filter(d => d && d <= t);
  return l.length ? l.reduce((a, b) => a > b ? a : b) : t;
}
function dvStrip(k, day) {
  const n = LAY ? 9 : 4, end = DV.end[k] || kstToday(), shown = [], sts = bxCos().map(([co, name]) => [name, dvState(k, co).rows]);
  for (let i = n - 1; i >= 0; i--) shown.push(addDay(end, -i));
  const btn = d => { const c = sts.map(([name, rows]) => [name, rows ? dvCount(k, dvOf(k, rows, d)) : null]); return `<button class="dvd ${d === day ? 'on' : ''}" data-a="dvday" data-v="${d}" aria-pressed="${d === day}">${Ship.md(d)}<small>${c.some(x => x[1] == null) ? '…' : c.some(x => x[1]) ? c.map(x => `${esc(x[0])} ${x[1]}`).join(' · ') : '없음'}</small></button>`; };
  return `<div class="dvt"><button class="dvn" data-a="dvmove" data-v="-${n}" aria-label="앞 날짜">◀</button>${shown.map(btn).join('')}<button class="dvn" data-a="dvmove" data-v="${n}" aria-label="뒤 날짜">▶</button><input type="date" id="in_dvday" aria-label="날짜 고르기" value="${day}">${k === 'out' ? `<span class="pvs" role="group" aria-label="날짜 기준">${[['ship', '출고일'], ['arr', '도착일']].map(([v, l]) => `<button data-a="dvby" data-v="${v}" class="${DV.by === v ? 'on' : ''}" aria-pressed="${DV.by === v}">${l}</button>`).join('')}</span>` : ''}</div>`;
}
function dvPendJobs(co, day, st) {   // 출고: 앱에는 있는데 그 회사 월별 장부에 없는 건
  const first = (putCfg().companies || [])[0] || '', near = (a, b) => !a || !b || Math.abs(Date.parse(a) - Date.parse(b)) <= 10 * 864e5;
  return D.jobs.filter(j => (DV.by === 'ship' ? j.load_date : j.arrive_date) === day && (in2(j) ? 'b' : first && String(j.company || '').trim().startsWith(first) ? 'a' : '') === co && (outsOf(j).length || slipsOf(j).some(x => x.status === '만들어짐'))).filter(j => {
    const nos = nosOf(j).length ? nosOf(j) : SlipMake.siteNoOk(j.site_name) ? [String(j.site_name).trim()] : [], put = putOf(j), has = n => st.rows.some(q => DayBook.noKey(q.no) === DayBook.noKey(n) && near(q.arr, j.arrive_date));   // 번호 = 송장번호, 없으면 '동네-번호' 현장명
    if (nos.length && nos.every(has)) return false;
    if (put && put.status === '들어감' && (put.result || {}).no && has(put.result.no)) return false;   // 노트북이 적은 번호로도 찾음: 파일 저장이 '들어감'보다 늘 조금 일러 시각만으로는 안 됨(설계 132)
    return !(put && put.status === '들어감' && putMode(j) === '실제' && !(Date.parse(put.updated_at) > Date.parse(st.b.file_at)));
  });
}
function dvPend(k, co, day, st) {   // 앱에는 있는데 원본 장부에 아직 없는 것. 합계에 안 더함
  if (k === 'make') {
    if (D.daysBad) return ['<div class="warn">앱에 적은 생산을 못 읽어서 장부 반영 전 것은 안 보여요.</div>', 0];
    const l = D.days.filter(x => x.kind === '생산' && dyIs(x, day) && (dyIn2(x) ? 'b' : 'a') === co && !x.cancel_requested && !['취소', '이미 있음'].includes(x.status) && (x.status !== '들어감' || (Date.parse(x.updated_at) > Date.parse(st.b.file_at) && !mxSeen(x, co))));   // 파일은 '들어감'보다 몇 초 먼저 저장되므로 그 줄이 파일에 있으면 들어간 것
    return [l.map(x => `<div class="dvp"><button class="mxk" data-a="mxgo" data-v="${esc(x.id)}">${esc(x.product)}</button><span>${esc(facName(x.factory))}</span><b>${esc(dyQty(x))}</b><span class="chip">${x.status === '사본만' ? '시험(사본만)' : x.status === '대기' ? '대기' : esc(stWord(x.status))}</span></div>`).join(''), l.length];
  }
  const l = dvPendJobs(co, day, st);
  return [l.map(j => `<div class="dvp"><b>${esc(nosOf(j).join(' · ') || j.site_name || '번호 없음')}</b><span>${esc(jobItems(j))}</span><span class="chip">${putOf(j) ? esc(putOf(j).status === '사본만' ? '시험(사본만)' : stWord(putOf(j).status)) : '장부에 안 넣음'}</span>${rxPend(j)}</div>`).join(''), l.length];
}
function dvCard(k, co, name, day) {
  const st = dvState(k, co), head = x => `<div class="dvh"><h3>${esc(name)}${k === 'make' ? ' 생산' : ''}</h3><span class="lb">${x}</span></div>`, again = `<button class="bt sm" data-a="dvre" data-v="${co}">다시</button>`;
  if (st.bad) return `<div class="cd dvc">${head('')}<div class="warn" role="alert">${esc(st.bad)}</div>${again}</div>`;
  if (!st.rows) return `<div class="cd dvc">${head('')}<div class="lb" role="status">장부를 읽는 중…</div></div>`;
  const l = dvOf(k, st.rows, day), [pend, np] = dvPend(k, co, day, st), sum = new Map(), num = v => v == null ? '-' : bxN(v);
  for (const q of l) { const key = q.item + '\u0001' + q.unit; sum.set(key, (sum.get(key) || 0) + (q.qty || 0)); }
  const chips = [...sum].map(([key, v]) => { const [item, unit] = key.split('\u0001'); return `<div><small>${esc(item)}</small><b>${bxN(v)} ${esc(unit)}</b></div>`; }).join('');
  let body = '', said = '';
  if (l.length && k === 'make') body = `<div class="tblw"><table class="lt"><thead><tr><th class="l">제품</th><th class="l">공장</th><th>생산</th><th>그 줄의 재고</th></tr></thead><tbody>${l.map(q => `<tr><td class="l w"><button class="mxk" data-a="mxrow" data-v="${esc(`${co}|${q.r}|${q.sheet}`)}" title="엑셀 미리보기로">${esc(q.item)}</button></td><td class="l">${esc(q.factory)}</td><td><b>${num(q.qty)}</b> ${esc(q.unit)}</td><td>${num(q.stock)}</td></tr>`).join('')}</tbody></table></div>`;
  else if (l.length) {
    const g = new Map(); for (const q of l) { const id = q.no || `${q.sheet}:${q.r}`; (g.get(id) || g.set(id, []).get(id)).push(q); }
    const md = d => d ? Ship.md(d) : '-', mate = dxDay(co, st, l); said = dxSay(mate, [...g.values()]);
    body = LAY ? `<div class="tblw"><table class="lt dvl"><thead><tr><th class="l">상차일</th><th class="l">도착일</th><th class="l">품목</th><th>수량</th><th class="l">납품 장소</th><th class="l">받는 사람 · 공장</th><th class="l">번호</th><th class="l">비고</th></tr></thead><tbody>${[...g.values()].map(x => x.map((q, i) => `<tr>${i ? '' : `<td class="l" rowspan="${x.length}">${md(q.ship)}</td><td class="l" rowspan="${x.length}">${md(q.arr)}</td>`}<td class="l w">${esc(q.item)}</td><td>${num(q.qty)} ${esc(q.unit)}</td>${i ? '' : `<td class="l w" rowspan="${x.length}">${esc(q.place)}</td><td class="l" rowspan="${x.length}">${esc([q.who, q.from].filter(Boolean).join(' · '))}</td><td class="l" rowspan="${x.length}">${rxCell('out', co, q, 'no', q.no ? `<b>${esc(q.no)}</b>` : '', '번호 적기') || '<b>-</b>'}${rxChip(q)}</td><td class="l w" rowspan="${x.length}">${rxCell('out', co, q, 'note1,note2', hotT(x.map(y => y.note).filter(Boolean).join(' · '), 'memo'), '비고 적기')}</td>`}</tr>`).join('') + (h => h ? `<tr class="dvin"><td colspan="8">${h}</td></tr>` : '')(dxLine(mate, x)) + (h => h ? `<tr class="rxr"><td colspan="8">${h}</td></tr>` : '')(rxHere('out', co, x[0]))).join('')}</tbody></table></div>`
      : [...g.values()].map(x => `<div class="dvr"><div><b>${md(x[0].ship)} 상차</b><b>${md(x[0].arr)} 도착</b></div>${x.map(q => `<div><span>${esc(q.item)}</span><span>${num(q.qty)} ${esc(q.unit)}</span></div>`).join('')}<small>${esc([x[0].place, x[0].who, x[0].from].filter(Boolean).join(' · '))}</small><div class="rxn2">${rxCell('out', co, x[0], 'no', x[0].no ? `<b>${esc(x[0].no)}</b>` : '', '번호 적기') || '<b>-</b>'}${edOn() ? rxCell('out', co, x[0], 'note1,note2', hotT(x.map(y => y.note).filter(Boolean).join(' · '), 'memo'), '비고 적기') : hotT(x.map(y => y.note).filter(Boolean).join(' · '), 'memo')}${rxChip(x[0])}</div>${dxLine(mate, x)}${rxHere('out', co, x[0])}</div>`).join('');
  }
  const meta = `${Ship.md(day)} ${k === 'make' ? `${l.length}줄` : `${DV.by === 'ship' ? '출고' : '도착'} ${dvCount(k, l)}건 · 장부 ${l.length}줄`} · ${tm((l.length ? dvOwn(st, l[0].sheet) : st.b).file_at)} 저장`;
  const miss = st.m.miss.length ? `<div class="warn">못 읽은 시트: ${st.m.miss.map(esc).join(', ')}</div>` : '';
  const undated = k === 'out' && DV.by === 'ship' ? st.rows.filter(q => !q.ship && q.arr.slice(0, 7) === day.slice(0, 7)).length : 0;
  return `<div class="cd dvc">${head(meta)}${st.wait ? '<div class="lb" role="status">새로 저장한 장부를 읽는 중…</div>' : ''}${miss}${chips ? `<div class="dvs">${chips}</div>` : ''}${said}${body || `<div class="lb">이 날은 장부에 적힌 ${k === 'make' ? '생산이' : '출고가'} 없어요.</div>`}${undated ? `<div class="lb">이달 장부에 출고일이 빈 줄 ${undated}개는 [도착일]로 보면 나와요.</div>` : ''}${np ? `<div class="dvw"><b class="am">장부 반영 전 ${np}${k === 'make' ? '줄' : '건'}</b><span class="lb">앱에는 있고 원본 장부에는 아직 없어요. 위 합계에 안 더했어요.</span>${pend}</div>` : pend}</div>`;
}
function dvSheet(k, co, day) {   // 미리보기에 쓸 {b, s 시트}
  const st = dvState(k, co), b = st.b; if (!b) return { b: null, s: null };
  if (!st.rows) return { b, s: null }; const hit = dvOf(k, st.rows, day)[0], name = hit ? hit.sheet : ((st.m.months.find(x => x[1] <= day.slice(0, 7)) || st.m.months[0] || [''])[0]), own = dvOwn(st, name);
  return { b: own, s: own.sheets.find(x => x.sheet === name) || own.sheets.find(x => x.sheet.replace(/\s/g, '') === name) || null };
}
// ---- 한 출고가 들어갈 엑셀을 모두 보기(설계 132): 회사마다 두 권 + 공주 공장 건은 공장 장부. 파일을 읽어 견주기만 함 ----
const DX = { m: {}, at: new Map() }, DX_FROM = '2026-12-01';   // m: 장부 자리 → 읽은 것, at: 단추 → 그 장부·시트. 그 앞 달은 마무리된 결산이라 어긋나도 회색으로만
const dxFac = q => { const f = DayBook.noKey(q.from); return !!f && [facName(PL_FAC), PL_FAC].some(n => f.startsWith(DayBook.noKey(n))); };
const dxName = tag => tag === 'p' ? plName() : { a0: '출고내역(월별)', a1: '총출고내역', b0: '월별출고내역', b1: '출고내역(업체별)' }[tag];   // 준이 부르는 이름
const dxYm = (tag, q) => String((tag === 'p' ? q.ship || q.arr : q.arr || q.ship) || '').slice(0, 7);   // 공장 장부는 상차한 달, 나머지는 도착한 달
function dxPick(tag, q) {   // 그 줄이 적혀야 할 해의 파일(파일 이름에 해가 없으면 폴더의 해). 업체별은 한 파일에 이어 적으므로 앞 해 것도
  const y = +dxYm(tag, q).slice(0, 4), l = skAll(tag).filter(b => b.has), yr = b => Math.floor(skWhen(b) / 100) || +((/(20\d\d)년/.exec(b.rel) || [])[1] || 0); return l.find(b => yr(b) === y) || (tag === 'b1' && l.find(b => yr(b) < y)) || null;
}
const dxKey = b => b.file_at + '|' + b.size;
async function dxRead(b) {   // 새로 읽었거나 실패했으면 true
  const key = dxKey(b), m = DX.m[b.rel] = DX.m[b.rel] || { key: '', tried: '', busy: '', book: null, sheets: null, err: '' }; if ([m.key, m.tried, m.busy].includes(key)) return false; m.busy = key;
  try { const book = await xlBook(b); await new Promise(r => setTimeout(r, 0)); const sheets = DayBook.traces(book, b.tag === 'a1' ? n => n.startsWith('총출고') : b.tag === 'p' ? n => n.startsWith('출고내역') : null); if (m.busy !== key) return false; Object.assign(m, { book, sheets, key, err: '', tried: '' }); }
  catch (e) { if (m.busy !== key) return false; m.err = (e && e.message) || String(e); m.tried = key; }
  m.busy = ''; return true;
}
function dxPut(q) {   // 그 줄을 넣은 기록
  const k = DayBook.noKey(q.no), near = p => { const j = D.jobs.find(y => y.id === p.job_id); return !j || !j.arrive_date || !q.arr || Math.abs(Date.parse(j.arrive_date) - Date.parse(q.arr)) <= 10 * 864e5; };
  return k ? D.puts.find(p => p.status === '들어감' && DayBook.noKey((p.result || {}).no) === k && near(p)) : null;
}
function dxMiss(tag, q, b, m) {   // 파일에서 못 찾은 줄의 까닭. null = 그 장부에 원래 안 적는 것
  if (tag === 'p' && DayBook.wetLine(q)) return null;
  const p = dxPut(q), pl = tag === 'p' && p ? PL().rows.find(y => y.id === p.job_id) : null, t = Date.parse((pl || p || {}).updated_at);
  if (pl && !PL_END.includes(pl.status || '대기')) return { s: '아직', why: !pl.status || pl.status === '대기' ? '적을 차례' : stWord(pl.status), b };
  return { s: m.key !== dxKey(b) || (Date.parse(b.file_at) < t - 120e3 && Date.now() - t < 3600e3) ? '기다림' : '없음', b };   // 넣은 지 한 시간 안이고 파일이 그보다 옛것
}
/** 그날 줄들 → {tags, at: Map(줄 → {이름표: {s, t 줄, b 파일, why}})}. s: 있음·다름·없음·아직·기다림·읽는 중·못 읽음·파일 없음 */
function dxDay(co, st, l) {
  const at = new Map(), own = co + '0', rows = l.filter(q => q.qty != null), tags = [own, co + '1', ...(rows.some(dxFac) ? ['p'] : [])], days = new Set(rows.map(q => q.arr)); for (const q of rows) at.set(q, { [own]: { s: '있음', t: q, b: dvOwn(st, q.sheet) } });
  const all = (st.rows || []).filter(q => q.qty != null && days.has(q.arr)).map(q => ({ ...q, src: q, was: q.last && q.last.key ? q.last.key.no : '' }));   // 같은 날 도착한 줄을 함께 짝지어 한 줄을 두 번 쓰지 않음
  for (const tag of tags.slice(1)) {
    const by = new Map(); for (const q of all) { if (tag === 'p' && !dxFac(q)) continue; const b = dxPick(tag, q); (by.get(b) || by.set(b, []).get(b)).push(q); }
    for (const [b, qs] of by) {
      const m = b && DX.m[b.rel], got = m && m.sheets && m.tried !== dxKey(b) ? DayBook.mates(qs, m.sheets) : null;
      for (const q of qs) { const o = at.get(q.src), x = !o ? null : !b ? { s: '파일 없음' } : !got ? { s: m && m.err ? '못 읽음' : '읽는 중', b } : got.get(q).s === '없음' ? dxMiss(tag, q, b, m) : { ...got.get(q), b }; if (x) o[tag] = x; }
    }
  }
  return { tags, at };
}
const DX_RANK = ['없음', '다름', '아직', '못 읽음', '기다림', '읽는 중', '파일 없음', '있음'], dxOld = q => (q.ship || q.arr || '') < DX_FROM;
function dxOne(mate, x, tag) {   // 한 건(여러 줄) → {s, r 행, why} 또는 null(그 장부와 관계없음)
  const l = x.map(q => [q, (mate.at.get(q) || {})[tag]]).filter(y => y[1]); if (!l.length) return null; const [q, w] = l.slice().sort((a, b) => DX_RANK.indexOf(a[1].s) - DX_RANK.indexOf(b[1].s))[0], rs = l.filter(y => y[1].t).map(y => y[1].t.r).sort((a, b) => a - b);
  return { s: w.s, item: l.length > 1 && ['없음', '다름'].includes(w.s) ? q.item : '', why: w.why || '', r: rs.length > 1 ? `${rs[0]}~${rs.at(-1)}` : rs[0] };
}
function dxLine(mate, x) {   // 건 아래 한 줄: 들어간 엑셀
  if (!mate || !x.some(q => mate.at.has(q))) return '';
  const chip = tag => { const o = dxOne(mate, x, tag); if (!o) return ''; const ok = o.s === '있음', bad = ['없음', '다름', '못 읽음', '아직'].includes(o.s) && !dxOld(x[0]), say = ok ? `${o.r}행` : { 없음: '에 없어요', 다름: `다르게 적힘(${o.why})`, 아직: o.why, 기다림: '새 파일 기다리는 중', '읽는 중': '읽는 중…', '파일 없음': '그 해 파일 없음' }[o.s] || o.s;
    return `<button class="chip ${ok ? 'ok' : bad ? 'am' : ''}" data-a="dvgo" data-v="${tag}">${ok ? '✓ ' : ''}${esc(dxName(tag))}${o.s === '없음' ? '' : ' '}${esc(say)}${o.item ? ` · ${esc(o.item)}` : ''}</button>`; };
  return `<div class="dvln"><span class="lb">들어간 엑셀</span>${mate.tags.map(chip).join('')}</div>`;
}
function dxSay(mate, groups) {   // 카드 위 한 줄: 모두 들어갔는지
  const list = groups.filter(x => x.some(q => mate.at.has(q))), T = mate.tags; if (!list.length) return ''; const n = tag => list.map(x => dxOne(mate, x, tag)).filter(Boolean), cnt = (tag, ...s) => n(tag).filter(o => s.includes(o.s)).length, any = (...s) => T.some(tag => cnt(tag, ...s));
  const bad = T.flatMap(tag => [['없음', '없는'], ['다름', '다르게 적힌'], ['못 읽음', ''], ['아직', '아직 안 적은']].map(([s, w]) => [cnt(tag, s), w]).filter(y => y[0]).map(([c, w]) => w ? `${dxName(tag)}에 ${w} 건 ${c}` : `${dxName(tag)}을 못 읽어 ${c}건은 확인 못 했어요`));
  if (bad.length) return `<div class="${list.every(x => dxOld(x[0])) ? 'lb' : 'warn'} dvall">${bad.map(esc).join(' · ')}</div>`;
  if (any('읽는 중')) return '<div class="lb dvall" role="status">다른 엑셀에도 들어갔는지 읽는 중…</div>'; if (any('기다림', '파일 없음')) return '';
  const p = T.includes('p') ? n('p').length : 0; return `<div class="dvall ok">✓ ${list.length}건 ${list.length > 1 ? '모두 ' : ''}${p === list.length ? '세' : '두'} 엑셀에 들어갔어요${p && p < list.length ? ` · ${esc(dxName('p'))}에는 ${p}건` : ''}</div>`;
}
function dxCards(day) {   // 미리보기 할 장부들 → [{tag, co, title, parts: [{b, sheet, hit: [행]}]}]
  const out = [], plant = { tag: 'p', co: 'p', title: plName(), parts: [] }; let on = false;
  const last = (tag, co, q) => {   // 그날 줄이 없을 때 보일 시트
    if (tag.endsWith('0')) { const { b, s } = dvSheet('out', co, day); return b ? [{ b, sheet: s ? s.sheet : '', hit: [] }] : []; }
    const b = dxPick(tag, q) || skAll(tag)[0], m = b && DX.m[b.rel], names = m && m.sheets ? [...m.sheets.keys()] : []; return b ? [{ b, sheet: tag === 'b1' ? '' : names.find(n => DayBook.monthOf(n) === dxYm(tag, q)) || names[0] || '', hit: [] }] : [];   // 업체별은 어느 업체 시트인지 정할 수 없음
  };
  const hits = (to, mate, tag) => { for (const o of mate.at.values()) { const x = o[tag]; if (!x || !x.t) continue; const p = to.parts.find(y => y.b === x.b && y.sheet === x.t.sheet); if (p) p.hit.push(x.t.r); else to.parts.push({ b: x.b, sheet: x.t.sheet, hit: [x.t.r] }); } };
  let first = null;
  for (const [co, name] of bxCos()) {
    const st = dvState('out', co), ok = !!st.rows && !st.bad, l = ok ? dvOf('out', st.rows, day) : [], mate = dxDay(co, st, l), gone = ok ? dvPendJobs(co, day, st).find(j => j.factory === PL_FAC) : null, q0 = l[0] || { ship: day, arr: day };
    for (const tag of [co + '0', co + '1']) { const c = { tag, co, title: `${name} ${dxName(tag)}`, parts: [] }; hits(c, mate, tag); if (!c.parts.length) c.parts = last(tag, co, q0); out.push(c); }
    if (mate.tags.includes('p') || (gone && plOn())) { on = true; first = first || l.find(dxFac) || { ship: gone.load_date, arr: gone.arrive_date }; hits(plant, mate, 'p'); }
  }
  if (on) { if (!plant.parts.length) plant.parts = last('p', 'p', first); out.push(plant); } return out;
}
function dxTable(p) {   // 실제 엑셀 줄: 머리글 + 그날 줄과 앞뒤. 못 만들면 ''
  const own = Object.values(DV.m).find(m => m.book && m.rel === p.b.rel), m = own || DX.m[p.b.rel], book = m && m.book, t = book && p.sheet && book.names.includes(p.sheet) ? own ? DayBook.traceSheet(book, p.sheet) : m.sheets.get(p.sheet) : null; if (!t || !t.rows.length) return '';
  const all = t.rows.map(x => x.r), hit = new Set(p.hit), last = all.at(-1), show = new Set([t.head]); for (const r of hit.size ? hit : [last]) { const i = all.indexOf(r), [a, z] = hit.size ? [2, 1] : [4, 0]; for (const y of all.slice(Math.max(0, i - a), i + z + 1)) show.add(y); if (r === last) show.add(r + 1); }
  p.at = hit.size ? Math.min(...hit) / (last + 3) : 1; const box = document.createElement('template'); box.innerHTML = XlRead.table(book, p.sheet, { rows: [...show].sort((a, b) => a - b), on: [...hit] }).html; const tb = box.content.querySelector('table'); let w = 40, was = t.head;
  for (const e of tb.querySelectorAll('tr')) { const r = +e.dataset.r, h = document.createElement('th'); h.textContent = r; e.prepend(h); if (parseFloat(e.style.height) > 34) e.style.height = '34pt'; if (r > was + 1) e.classList.add('mxg'); was = r; }
  const g = tb.querySelector('colgroup'), c0 = document.createElement('col'); c0.style.width = '40px'; for (const c of g.children) { const n = Math.round(parseInt(c.style.width, 10) * (LAY ? .9 : .8)); c.style.width = n + 'px'; c.width = n; w += n; } g.prepend(c0); tb.style.width = w + 'px';
  return `<div class="mxl dvxl" tabindex="0" aria-label="${esc(p.sheet)} 시트의 실제 엑셀 줄">${box.innerHTML}</div>`;
}
function dxPrev(c) {
  const part = (p, i) => {
    const s = p.b.sheets.find(x => x.sheet === p.sheet) || p.b.sheets.find(x => x.sheet.replace(/\s/g, '') === p.sheet) || null, id = c.tag + '|' + i, m = c.tag.endsWith('0') ? null : DX.m[p.b.rel] || {}; let t = ''; try { t = dxTable(p); } catch (e) {} DX.at.set(id, { b: p.b, s, at: p.at });
    const wait = m ? !m.sheets && !m.err : !Object.values(DV.m).some(x => x.rel === p.b.rel && (x.book || x.err)), rs = [...new Set(p.hit)].sort((a, b) => a - b), none = rs.length || wait || (m && m.err) ? '' : `<div class="lb">${c.tag === 'p' ? '이 날 나간 건이 이 엑셀에는 아직 없어요.' : '이 날 들어간 줄이 없어요.'}${t ? ' 아래는 마지막 줄들이에요.' : ''}</div>`;
    const pic = `<button class="dvpic" data-a="dvbig" data-v="${esc(id)}" data-pic="${s && s.key ? esc(p.b.rel + '|' + s.key) : ''}" aria-label="${esc(c.title)} 전체 보기"><span class="lb">${s && s.key ? '그림을 불러오는 중…' : '그림이 아직 없어요. 누르면 장부가 열려요.'}</span><i>누르면 전체 보기</i></button>`;
    return `<div class="dvpt" data-c="${esc(id)}"><div class="dvh"><span class="lb">${p.sheet ? `${esc(p.sheet)} 시트${rs.length ? ` <b>${rs.join('·')}행</b>` : ''} · ` : ''}파일 ${esc(xlName(p.b))} · ${tm(p.b.file_at)} 저장</span><span class="skb">${fullBtn('dvbig', id)}${cpBtns('dvcp', p.b, s)}</span></div>
    <div class="lb" role="status" id="dvmsg_${esc(id)}" ${DV.msg[id] ? '' : 'hidden'}>${esc(DV.msg[id] || '')}</div>${m && m.err ? `<div class="warn" role="alert">이 엑셀을 못 읽었어요 · ${esc(m.err)}</div><button class="bt sm" data-a="dvre" data-v="${esc(c.tag)}">다시</button>` : ''}${none}${t || (wait ? '<div class="lb" role="status">엑셀을 읽는 중…</div>' : p.sheet ? pic : '')}</div>`;
  };
  return `<div class="cd dvc dvx" id="dvx_${c.tag}"><div class="dvh"><h3>${esc(c.title)}</h3></div>${c.parts.length ? c.parts.map(part).join('') : '<div class="lb">노트북이 이 엑셀을 아직 안 올렸어요.</div>'}</div>`;
}
async function dxLoad(day) {   // 그날 필요한 파일만 읽음. 새로 읽은 것이 있으면 true
  const need = new Set(dxCards(day).filter(c => !c.tag.endsWith('0')).flatMap(c => c.parts.map(p => p.b)));
  for (const [co] of bxCos()) { const st = dvState('out', co); if (st.rows && !st.bad) for (const q of dvOf('out', st.rows, day)) { need.add(dxPick(co + '1', q)); if (dxFac(q)) need.add(dxPick('p', q)); } }
  return (await Promise.all([...need].filter(b => b && b.has).map(dxRead))).some(Boolean);
}
function dvDraw() {   // 화면을 다시 그릴 때와 장부를 새로 읽었을 때
  const box = $('dvbox'); if (!box || rxHold(box)) return; const k = dvKind(), cos = bxCos(), ready = cos.every(([co]) => { const st = dvState(k, co); return st.bad || st.rows; });
  const f = box.contains(document.activeElement) ? { ...document.activeElement.dataset, id: document.activeElement.id, at: rxAt() } : null;
  const day = DV.day[k] || (ready ? dvLast(k) : kstToday()), errs = SK.err ? `<div class="${SK.list ? 'lb' : 'warn'}">${SK.list ? '새로 저장했는지 확인하지 못했어요' : '장부 목록을 못 불러왔어요'} · ${esc(SK.err)}</div>` : '';
  const cards = k === 'out' ? dxCards(day) : [], slid = new Map([...box.querySelectorAll('.dvxl')].map(e => [e.closest('[data-c]').dataset.c, e.scrollLeft]));
  box.innerHTML = `${errs}${dvStrip(k, day)}${k === 'out' ? goBar('dvxl', cards.map(c => c.title)) : ''}<div class="dvg">${cos.map(([co, n]) => dvCard(k, co, n, day)).join('')}</div>${k === 'out' ? `<div class="dvg" id="dvxl">${cos.map(([co]) => `<div class="dvcol">${cards.filter(c => c.co === co).map(dxPrev).join('')}</div>`).join('')}</div>${cards.filter(c => c.co === 'p').map(dxPrev).join('')}` : ''}`;
  if (f) { const e = f.id ? $(f.id) : [...box.querySelectorAll(`[data-a="${f.a}"]`)].find(x => x.dataset.v === f.v); if (e) { e.focus({ preventScroll: true }); rxAt(e, f.at); } }
  for (const e of box.querySelectorAll('.dvxl')) e.scrollLeft = slid.get(e.closest('[data-c]').dataset.c) || 0;
  rxAfter(); drawCal(); mxDraw(); xfDraw(); dvPics(); if (k === 'out' && ready && dvOn()) dxLoad(day).then(y => { if (y && $('dvbox') && dvKind() === 'out') dvDraw(); }); if (dvOn() && !ready) dvLoad(); else if (dvOn() && cos.some(([co]) => dvState(k, co).wait)) dvLoad();
}
const PIC_AT = '#dvbox .dvpic, #frv .dvpic, #smv .smpic, #clpic .smpic, #tlpic .smpic';
async function dvPics() {   // 미리보기 그림: 지문이 같으면 들고 있던 것을 다시 붙임
  for (const e of document.querySelectorAll(PIC_AT)) {
    const id = e.dataset.pic; if (!id || !e.isConnected || e.querySelector('canvas')) continue;   // 기다리는 사이 새로 그려져 떨어진 옛 칸이 그림을 가져가면 화면이 비어 보임
    const have = DV.pic[id]; if (have && have.c) { e.querySelector('.lb').remove(); e.prepend(have.c); continue; }
    if (have || !(DEMO || uid)) continue; const p = DV.pic[id] = {}, i = id.indexOf('|');
    try { const doc = await shotPdf(id.slice(0, i), id.slice(i + 1)); try { p.big = e.classList.contains('smpic'); p.c = p.big ? await pdfShot(doc, 2400, 12e6) : await pdfShot(doc, 1400, 4e6); } finally { doc.destroy(); }
      if (p.big) for (const [k, o] of Object.entries(DV.pic)) if (k !== id && o.big && o.c && !o.c.isConnected && (['raw', 'real', 'etc'].includes(BX.tab) || k.startsWith(id.slice(0, i + 1)))) { o.c.width = o.c.height = 0; delete DV.pic[k]; }   // 큰 그림은 장부마다 새것 하나만(메모리)
      dvPics(); }
    catch (x) { delete DV.pic[id]; const s = [...document.querySelectorAll(PIC_AT)].find(y => y.dataset.pic === id); if (s && s.querySelector('.lb')) s.querySelector('.lb').textContent = s.classList.contains('smpic') ? '그림을 못 불러왔어요. 위의 [미리보기]를 누르면 장부가 열려요.' : '그림을 못 불러왔어요. 누르면 장부가 열려요.'; }
  }
}
async function dvClick(a, b) {
  const v = b.dataset.v, k = dvKind();
  if (a === 'dvday') { DV.day[k] = v; DV.msg = {}; dvDraw(); }
  else if (a === 'dvmove') { const e = addDay(DV.end[k] || kstToday(), +v); DV.end[k] = e >= kstToday() ? null : e; dvDraw(); }
  else if (a === 'dvby') { DV.by = v; DV.msg = {}; dvDraw(); }
  else if (a === 'dvgo') { const e = $('dvx_' + v); if (e) try { e.scrollIntoView({ block: 'start', behavior: 'smooth' }); } catch (x) {} }
  else if (a === 'dvre' && !bxCos().some(y => y[0] === v)) { for (const y of skAll(v)) if (DX.m[y.rel]) DX.m[y.rel].tried = DX.m[y.rel].err = ''; SK.at = 0; dvDraw(); }
  else if (a === 'dvre') { for (const id of [dvTag(k, v), ...dvOld(k, dvTag(k, v)).map(o => o.rel)]) { const m = DV.m[id]; if (m) { m.tried = m.err = ''; m.key = ''; m.rows = null; } } const x = BX.bk[dvTag(k, v)]; if (x) x.bad = x.err = ''; SK.at = 0; SK.err = ''; dvDraw(); }
  else {
    const id = a === 'dvcp' ? b.closest('[data-c]').dataset.c : v, { b: book, s, at } = DX.at.get(id) || {}; if (!book) return;
    if (a === 'dvbig') fsFrom(b), await openXl({ full: true, rel: book.rel, sheet: s ? s.sheet : undefined, at });
    else if (s) await copySheet(b, book, s, SK.list, t => { DV.msg[id] = t; const e = $('dvmsg_' + id); if (e) { e.textContent = t; e.hidden = !t; } });
  }
}
document.addEventListener('change', e => { const t = e.target; if (!t || t.id !== 'in_dvday' || !/^\d{4}-\d\d-\d\d$/.test(t.value)) return; const k = dvKind(); DV.day[k] = t.value; DV.end[k] = t.value >= kstToday() ? null : t.value; dvDraw(); });
// ---- 전달표(설계 123): 노트북이 생산일보로 만드는 엑셀 5개를 보고, 표마다 갱신 시각을 정함. 총량은 엑셀의 노란 칸에 적음 ----
const TL_BK = [['t0', 'ship', () => '출고일정'], ['t1', 'gj', () => '공주 전달표'], ['t2', 'dj', () => '당진 전달표'], ['t3', 'site', () => bxCos()[0][1] + ' 현장별 종합'], ['t4', 'log', () => '일일 기록표']], tlName = k => TL_BK.find(x => x[0] === k)[2]();
const TL = { k: 't0', sheet: {}, say: '', busy: false, open: false, put: {} }, TL_AT = '18:00', tlOk = v => /^([01]\d|2[0-3]):[0-5]\d$/.test(v || '');
const tlRaw = () => (DEMO ? S.settings || DEMO_CFG : SETTINGS) || {}, tlCfg = () => (tlRaw().ledger || {}).daily || {}, tlTime = k => { const v = (tlCfg().at || {})[k]; return tlOk(v) ? v : TL_AT; }, tlLive = () => tlCfg().live !== false;
const tlHm = v => `${+v.slice(0, 2) < 12 ? '오전' : '오후'} ${+v.slice(0, 2) % 12 || 12}시${v.slice(3) === '00' ? '' : ` ${+v.slice(3)}분`}`;
function tlAt(k) { const b = skAll(k)[0] || null; return { b, s: b && (b.sheets.find(x => x.sheet === TL.sheet[k]) || b.sheets.find(x => x.on && x.key) || b.sheets[0]) || null }; }
function renderDaily() {
  return `<div id="tlbar"></div><div id="tltop"></div>${xfBar('daily', () => { const { b, s } = tlAt(TL.k); return { items: [{ tag: TL.k, name: tlName(TL.k), rel: b ? b.rel : undefined, sheet: s ? s.sheet : undefined }], def: TL.k }; })}<section id="tlpic" class="dv" aria-label="전달표 엑셀 그림"></section>`;
}
function tlTop() {
  const t = TL_BK.map(x => tlTime(x[1])), one = new Set(t).size === 1 ? tlHm(t[0]) : '표마다 다름', on = ['시험', '실제'].includes(tlCfg().mode);
  return `<div class="lb" id="tlsay" role="status" ${TL.say ? '' : 'hidden'}>${esc(TL.say)}</div>${on ? '' : '<div class="warn">아직 꺼져 있어요. 켜면 노트북이 엑셀을 만들어요.</div>'}${tlCfg().mode === '시험' ? '<div class="warn">시험 중이에요. 노트북의 시험 폴더에만 만들고 있어요.</div>' : ''}
  ${['t1', 't2', 't3'].includes(TL.k) ? '<div class="lb">총량은 아래 [노트북 엑셀로 열기]로 열어 노란 칸에 적고 저장해 주세요. 손으로 고친 칸은 다음 갱신 때도 그대로예요.</div>' : ''}
  <details class="cd fold" id="tlset" ${TL.open ? 'open' : ''}><summary><b>갱신 시각</b><span class="lb">매일 ${one}${tlLive() ? ' · 생산일보가 바뀌면 바로' : ' · 그 시각에만'}</span></summary>
  <div class="tlt">${TL_BK.map(([, k, n]) => `<label for="tl_${k}">${esc(n())}</label><input type="time" id="tl_${k}" value="${esc(TL.put[k] ?? tlTime(k))}" required>`).join('')}</div>
  <label class="tll"><input type="checkbox" id="tl_live" ${TL.put.live ?? tlLive() ? 'checked' : ''}><span>생산일보가 바뀌면 그때도 바로 갱신</span></label>
  <div class="lb">노트북이 켜져 있으면 정한 시각부터 5분쯤 안에 갱신해요. 꺼져 있었으면 켠 뒤 첫 차례에 해요.</div>
  <button class="bt bp" data-a="tlsave" ${TL.busy ? 'disabled' : ''}>저장</button></details>`;
}
function tlDraw() {
  if (TAB !== 'daily' || !$('tltop')) return;
  clPut($('tlbar'), `<div class="clbar"><div class="dys" role="group" aria-label="전달표 엑셀">${TL_BK.map(([k, , n]) => `<button data-a="tlk" data-v="${k}" class="${k === TL.k ? 'on' : ''}" aria-pressed="${k === TL.k}">${esc(n())}</button>`).join('')}</div></div>`);
  const a = document.activeElement, set = $('tlset'), typing = set && set.contains(a) && a.tagName === 'INPUT'; if (!typing) clPut($('tltop'), tlTop());      // 시각을 고르는 중에는 안 건드림
  const p = $('tlpic'), at = p.querySelector('.smpic'), left = at ? at.scrollLeft : 0, h = smCard(TL.k, ''); if (p._h !== h) { const f = p.contains(a) && a.id; p._h = h; p.innerHTML = h; const n = p.querySelector('.smpic'); if (n) n.scrollLeft = left; if (f && $(f)) $(f).focus({ preventScroll: true }); } dvPics(); xfDraw();
  if ((DEMO || uid) && document.visibilityState !== 'hidden' && skStale(SK_AGE)) skList().then(tlDraw);
}
async function tlClick(a, b) {
  if (a === 'tlk') { TL.k = b.dataset.v; TL.say = ''; SM.msg = {}; $('tltop')._h = null; tlDraw(); return; }
  const at = Object.fromEntries(TL_BK.map(([, k]) => [k, $('tl_' + k).value.slice(0, 5)])), live = $('tl_live').checked, bad = TL_BK.find(([, k]) => !tlOk(at[k])), say = t => { TL.say = t; const e = $('tlsay'); if (e) { e.textContent = t; e.hidden = false; } };
  if (bad) { say(`${bad[2]()} 시각을 적어 주세요.`); $('tl_' + bad[1]).focus(); return; }
  if (TL.busy) return; TL.busy = b.disabled = true;
  try {
    await API.freshSettings(); const x = JSON.parse(JSON.stringify(tlRaw())); x.ledger = { ...x.ledger, daily: { ...(x.ledger || {}).daily, at, live } }; await API.saveOwn(x); if (!DEMO) SETTINGS = x;      // 다른 설정은 서버에 있는 그대로
    TL.busy = false; TL.put = {}; TL.say = '저장했어요. 노트북이 다음 차례부터 이 시각에 갱신해요.'; const box = $('tltop'); if (box) { box._h = null; clPut(box, tlTop()); }
  } catch (e) { TL.busy = b.disabled = false; say('저장하지 못했어요: ' + ((e && e.message) || e)); }
}
document.addEventListener('input', e => { const m = /^tl_(\w+)$/.exec(e.target.id || ''); if (m) TL.put[m[1]] = m[1] === 'live' ? e.target.checked : e.target.value; });      // 저장 전에 화면이 새로 그려져도 고른 시각이 안 없어지게
document.addEventListener('toggle', e => { if (e.target.id === 'tlset' && e.target.isConnected) TL.open = e.target.open; }, true);
setInterval(() => { if (!BOARD && TAB === 'daily' && !sheetOpen()) tlDraw(); }, 30e3);
// ---- [장부] 총괄표(설계 91): 두 회사 '재고총괄' 시트의 그림을 끝까지, 화면 너비만큼. 보기만 함 ----
const SM = { co: '', raw: 'i1', sheet: '', zoom: {}, msg: {} };   // sheet [기타]에서 고른 시트   // co '' 두 회사 모두 · raw 원재료총괄에서 고른 장부
// [장부] 원재료총괄(설계 96): [태그, 이름, 총괄 시트인지]. 업체 이름은 코드에 안 두고 올라온 파일 이름의 첫 '_' 앞에서 가져옴
const rmName = (tag, t) => { const b = skAll(tag)[0], n = b && /^([^_]{1,10})_/.exec(String(b.name || '')); return n ? n[1].trim() : t; };
const RM_BOOKS = [['i1', () => '당진 원료', t => t === SK_SHEET], ['i3', () => rmName('i3', '공주'), t => t === '총괄'], ['i2', () => '비닐', t => /목록\(종합\)$/.test(t)], ['i4', () => '수중몰탈', t => t === '총재고']];
const rmCos = () => RM_BOOKS.map(([k, n]) => [k, n()]), rmAt = k => { const f = RM_BOOKS.find(x => x[0] === k)[2], b = skAll(k)[0] || null; return { b, s: b && b.sheets.find(x => f(String(x.sheet).normalize('NFC').replace(/\s/g, ''))) || null }; };
const smZoom = co => SM.zoom[co] ?? (LAY ? 0 : 2), smAt = co => { if (co === 'z') { const { one } = xfNow('etc'), b = (one && one.b) || null; return { b, s: b && (b.sheets.find(x => x.sheet === SM.sheet) || b.sheets.find(x => x.sheet === one.sheet) || b.sheets.find(x => x.on && x.key) || b.sheets.find(x => x.key) || b.sheets[0]) || null }; } if (co === 'r') { const b = skAll('i6')[0] || null; return { b, s: b && (b.sheets.find(x => x.sheet === RR.sheet) || b.sheets[0]) || null }; } if (co[0] === 'i') return rmAt(co); if (co[0] === 'm') return clHas(CL.mon, co); if (co[0] === 't') return tlAt(co); const { b } = skFind(co + '2'); return { b, s: b && (b.sheets.find(x => x.sheet === SK_SHEET) || b.sheets.find(x => x.sheet.replace(/\s/g, '') === SK_SHEET)) || null }; };
function smCard(co, name) {
  const { b, s } = smAt(co), z = smZoom(co), etc = ['z', 'r', 't'].includes(co[0]), title = co === 'r' ? '엑셀 모습' : co[0] === 't' ? esc(tlName(co)) : etc ? esc(b ? xcLabel(SK.list, b, xfNow('etc').one.v) : '엑셀 그림') : co[0] === 'm' ? (co === 'm0' ? clMd(CL.mon) : +CL.mon.slice(5, 7) + '월') + ' 시트' : `${esc(name)} 재고 총괄표`, why = !SK.list ? (SK.err ? '' : '장부 목록을 읽는 중…') : !b ? co[0] === 'm' ? `${CL.mon.slice(0, 4)}년 엑셀이 아직 없어요.` : co[0] === 't' ? '아직 만들어진 엑셀이 없어요. 노트북이 만들면 여기에 보여요.' : '노트북이 이 장부를 아직 안 올렸어요.' : !s ? etc ? '이 엑셀에는 올라온 시트가 없어요.' : co[0] === 'm' ? '이 달 시트가 아직 없어요. 노트북이 세면 저절로 만들어져요.' : `이 장부에서 ${co[0] === 'i' ? '총괄' : '재고총괄'} 시트를 못 찾았어요.` : !s.key ? (s.why ? `이 시트는 그림이 없어요: ${s.why}` : '노트북이 이 시트의 그림을 뽑는 중이에요. 몇 분 뒤 다시 열어 주세요.') : '';
  return `<div class="cd dvc" data-c="${co}"><div class="dvh"><h3>${title}</h3><span class="lb">${b ? `${tm(b.file_at)}에 저장한 장부` : ''}</span><span class="skb jlb"><button class="bt" data-a="smz" data-v="-1" aria-label="${title} 작게" ${z && s && s.key ? '' : 'disabled'}>−</button><button class="bt" data-a="smz" data-v="1" aria-label="${title} 크게" ${z < JL_ZOOM.length - 1 && s && s.key ? '' : 'disabled'}>＋</button>${fullBtn('smbig', co, !!(b && s))}${cpBtns('smcp', b, s)}</span></div>
  ${etc && b && b.sheets.length > 1 ? `<div class="smt"><label for="in_smsh" class="lb">시트</label><select id="in_smsh">${b.sheets.map(x => `<option value="${esc(x.sheet)}" ${x === s ? 'selected' : ''}>${esc(x.sheet)}</option>`).join('')}</select></div>` : ''}
  <div class="lb" role="status" id="smmsg_${co}" ${SM.msg[co] ? '' : 'hidden'}>${esc(SM.msg[co] || '')}</div>${s && s.key && !s.fresh ? `<div class="warn">${s.why ? `새 그림을 못 뽑았어요: ${esc(s.why)}` : '장부가 바뀌어 새 그림을 뽑는 중이에요.'} 아래는 앞서 뽑은 그림이에요.</div>` : ''}
  ${why ? `<div class="${s && s.why ? 'warn' : 'lb'}">${esc(why)}</div>` : s && s.key ? `<div class="jlpic smpic" tabindex="0" role="group" aria-label="${title} 그림" data-pic="${esc(b.rel + '|' + s.key)}" style="--z:${JL_ZOOM[z]}"><span class="lb">그림을 불러오는 중…</span></div>` : ''}</div>`;
}
function smDraw() {   // 바뀐 것이 있을 때만 다시 그림: 보던 자리와 그림이 안 흔들리게
  const box = $('smv'); if (!box) return; const raw = BX.tab === 'raw', etc = ['etc', 'real'].includes(BX.tab), cos = etc ? [[BX.tab === 'real' ? 'r' : 'z', '']] : raw ? rmCos() : bxCos(); if (!raw && !etc && !cos.some(x => x[0] === SM.co)) SM.co = ''; const now = etc ? '' : raw ? SM.raw : SM.co;
  const seg = cos.length < 2 ? '' : `<div class="dys bxk" role="group" aria-label="${raw ? '원재료 장부' : '회사'}">${[...(raw ? [] : [['', '모두']]), ...cos].map(([k, n]) => `<button data-a="smco" data-v="${k}" class="${k === now ? 'on' : ''}" aria-pressed="${k === now}">${esc(n)}</button>`).join('')}</div>`;
  const h = `${seg}${SK.err ? `<div class="${SK.list ? 'lb' : 'warn'}">${SK.list ? '새로 저장했는지 확인하지 못했어요' : '장부 목록을 못 불러왔어요'} · ${esc(SK.err)}</div><button class="bt sm" data-a="bxre">다시</button>` : ''}${cos.filter(x => !now || x[0] === now).map(x => smCard(...x)).join('')}`;
  if (box._h !== h) {
    const a = document.activeElement, f = box.contains(a) ? { ...a.dataset, id: a.id, c: (a.closest('[data-c]') || { dataset: {} }).dataset.c } : null, at = {}; box.querySelectorAll('.smpic').forEach(e => { at[e.closest('[data-c]').dataset.c] = e.scrollLeft; });
    box._h = h; box.innerHTML = h; dvPics(); box.querySelectorAll('.smpic').forEach(e => { const x = at[e.closest('[data-c]').dataset.c]; if (x) e.scrollLeft = x; });
    if (f && f.id && $(f.id)) $(f.id).focus({ preventScroll: true }); else if (f && f.a) { const l = [...box.querySelectorAll(`${f.c ? `[data-c="${f.c}"] ` : ''}[data-a="${f.a}"]`)].filter(x => !x.disabled), e = l.find(x => x.dataset.v === f.v) || (f.a === 'smz' && l[0]); if (e) e.focus({ preventScroll: true }); }
  } else dvPics();
  xfDraw();
}
document.addEventListener('change', e => { if (e.target.id === 'in_smsh') { if (TAB === 'daily') { TL.sheet[TL.k] = e.target.value; SM.msg = {}; tlDraw(); return; } (BX.tab === 'real' ? RR : SM).sheet = e.target.value; SM.msg = {}; smDraw(); } });
async function smClick(a, b) {
  const v = b.dataset.v, co = (b.closest('[data-c]') || { dataset: {} }).dataset.c;
  if (a === 'smco') { SM[BX.tab === 'raw' ? 'raw' : 'co'] = v; SM.msg = {}; smDraw(); rpDraw(); return; }
  if (a === 'smz') { SM.zoom[co] = Math.max(0, Math.min(JL_ZOOM.length - 1, smZoom(co) + +v)); smDraw(); clDraw(); tlDraw(); return; }
  const { b: book, s } = smAt(co); if (!book) return;
  if (a === 'smbig' && s) { fsFrom(b); await openXl({ full: true, rel: book.rel, sheet: s.sheet }); }
  if (a === 'smcp' && s) await copySheet(b, book, s, SK.list, t => { SM.msg[co] = t; const e = $('smmsg_' + co); if (e) { e.textContent = t; e.hidden = !t; } });
}
// ---- [장부] 원재료-실사용계산(설계 120): 노트북이 만든 '실제 원료 재고 장부' 엑셀의 총괄·하루 소모를 표로. 앱은 따로 계산하지 않음, 쓰기 없음 ----
const RR = { d: null, key: '', bad: '', busy: '', err: '', day: '', mon: '', by: '하루', sheet: '' };   // day 고른 날('' = 마지막 생산일) · mon 고른 달 · sheet 아래 그림의 시트
const rrN = (v, n = 1) => v == null ? '' : Number(v).toLocaleString('ko-KR', { minimumFractionDigits: n < 3 ? n : 0, maximumFractionDigits: n }), rrTd = (v, n) => `<td class="${v < 0 ? 'rrneg' : ''}">${v ? rrN(v, n) : v === 0 ? '-' : ''}</td>`;
const rrLast = () => { const l = RR.d ? RR.d.days : []; return l.length ? l.at(-1).day : ''; }, rrDay = () => RR.day || rrLast(), rrMons = () => [...new Set((RR.d ? RR.d.days : []).map(x => x.day.slice(0, 7)))], rrMon = () => rrMons().includes(RR.mon) ? RR.mon : rrMons().at(-1) || '';
async function rrLoad() {   // 저장한 때가 바뀌었을 때만 다시 읽음
  const b = skAll('i6')[0]; if (!b || !b.has || !(DEMO || uid)) return; const key = b.rel + '|' + b.file_at; if ([RR.key, RR.bad, RR.busy].includes(key)) return; RR.busy = key;
  try { const d = StockBook.read(await xlBook(b)); if (RR.busy === key) Object.assign(RR, { d, key, err: '', bad: '' }); } catch (e) { if (RR.busy === key) { RR.err = (e && e.message) || String(e); RR.bad = key; } }
  if (RR.busy === key) RR.busy = ''; if (BX.tab === 'real' && $('rrt')) { rrDraw(); drawHead(); drawCal(); }
}
const rrHead = first => `<thead><tr><th class="l">${first}</th><th>생산(톤)</th><th>횟수</th>${RR.d.names.map(n => `<th>${esc(n)}</th>`).join('')}</tr></thead>`;
const rrRow = (name, x, c = '') => `<tr class="${c}"><th class="l" scope="row">${name}</th>${rrTd(x.ton, 3)}${rrTd(x.n, 2)}${x.use.map(v => rrTd(v)).join('')}</tr>`;
const rrWho = x => `${esc(x.item)}<small>${[x.co, x.plant].filter(Boolean).map(esc).join(' · ')}</small>${x.note ? `<small class="rrnote">${esc(x.note)}</small>` : ''}`;
function rrDayCard() {
  const d = RR.d, day = rrDay(), i = d.days.findIndex(x => x.day === day), x = d.days[i], prev = [...d.days].reverse().find(y => y.day < day), next = d.days.find(y => y.day > day), mo = +day.slice(5, 7) + '월';
  const nav = `<div class="clm"><button class="bt" data-a="rrday" data-v="${prev ? prev.day : ''}" aria-label="앞 생산일" ${prev ? '' : 'disabled'}>◀</button><b>${bxDay(day)}</b><button class="bt" data-a="rrday" data-v="${next ? next.day : ''}" aria-label="다음 생산일" ${next ? '' : 'disabled'}>▶</button></div>`;
  if (!x) return nav + `<div class="lb">이날은 생산이 없어요.</div>`;
  const run = x.run || { ton: null, n: null, use: d.names.map(() => null) };
  if (LAY) return nav + `<div class="tblw"><table class="lt rrt">${rrHead('만든 제품')}<tbody>${x.rows.map(y => rrRow(rrWho(y), y)).join('')}${rrRow('하루 합계', x.sum, 'rrs')}${rrRow(mo + ' 누적', run, 'rrm')}</tbody></table></div>`;
  return nav + `<div class="rrl">${x.rows.map(y => `<div><b>${esc(y.item)}</b><b class="n">${y.ton ? rrN(y.ton, 3) + '톤' : '안 셈'}</b><span class="lb">${[y.co, y.plant].filter(Boolean).map(esc).join(' · ')}</span><span class="lb n">${y.n ? rrN(y.n, 2) + '회' : ''}</span>${y.note ? `<span class="rrnote">${esc(y.note)}</span>` : ''}</div>`).join('')}</div>
  <div class="tblw"><table class="lt rrt"><thead><tr><th class="l">쓴 원료(kg)</th><th>하루 합계</th><th>${mo} 누적</th>${x.rows.length > 1 ? x.rows.map(y => `<th>${esc(y.item)}</th>`).join('') : ''}</tr></thead><tbody><tr class="rrs"><th class="l" scope="row">생산(톤)</th>${rrTd(x.sum.ton, 3)}${rrTd(run.ton, 3)}${x.rows.length > 1 ? x.rows.map(y => rrTd(y.ton, 3)).join('') : ''}</tr>${d.names.map((n, k) => `<tr><th class="l" scope="row">${esc(n)}</th>${rrTd(x.sum.use[k])}${rrTd(run.use[k])}${x.rows.length > 1 ? x.rows.map(y => rrTd(y.use[k])).join('') : ''}</tr>`).join('')}</tbody></table></div>`;
}
function rrMonCard() {
  const d = RR.d, mon = rrMon(), l = rrMons(), i = l.indexOf(mon), days = d.days.filter(x => x.day.startsWith(mon)), sum = d.months.find(x => x.month === mon);
  return `<div class="clm"><button class="bt" data-a="rrmon" data-v="${l[i - 1] || ''}" aria-label="앞 달" ${l[i - 1] ? '' : 'disabled'}>◀</button><b>${clMd(mon)}</b><button class="bt" data-a="rrmon" data-v="${l[i + 1] || ''}" aria-label="다음 달" ${l[i + 1] ? '' : 'disabled'}>▶</button></div>
  ${sum && !sum.ok ? '<div class="warn">달 합계와 마지막 누적이 달라요. 엑셀의 하루 소모 시트를 확인해 주세요.</div>' : ''}<div class="tblw"><table class="lt rrt">${rrHead('날짜')}<tbody>${days.map(x => rrRow(`<button class="rrd" data-a="rrday" data-v="${x.day}">${Ship.md(x.day)}</button>`, x.sum)).join('')}${sum ? rrRow(+mon.slice(5, 7) + '월 합계', sum, 'rrm') : ''}</tbody></table></div>`;
}
function rrStock() {
  const d = RR.d, on = d.mats.filter(m => m.on), off = d.mats.filter(m => !m.on), cls = m => m.now < 0 ? 'rrbad' : '';
  return `<div class="cd" id="rrstock"><div class="dvh"><h3>원료 재고</h3><span class="lb">${esc(d.base)}</span></div><div class="tblw"><table class="lt"><thead><tr><th class="l">원료</th>${LAY ? '<th>시작 재고</th><th>들어온 양</th><th>쓴 양</th>' : ''}<th>지금 재고</th><th>남은 날</th>${LAY ? '<th class="l">상태</th>' : ''}</tr></thead><tbody>
  ${on.map(m => `<tr class="${cls(m)}"><td class="l w"><b>${esc(m.name)}</b>${!LAY && m.say ? `<small class="rrnote">${esc(m.say)}</small>` : ''}</td>${LAY ? rrTd(m.start) + rrTd(m.in) + rrTd(m.out) : ''}<td class="${m.now < 0 ? 'rrneg' : ''}"><b>${rrN(m.now)}</b></td><td>${m.left == null ? '' : rrN(m.left, 0) + '일'}</td>${LAY ? `<td class="l w rrnote">${esc(m.say)}</td>` : ''}</tr>`).join('')}</tbody></table></div>
  ${off.length ? `<div class="lb">${off.map(m => `${esc(m.name)} ${rrN(m.out)}kg`).join(' · ')}<br>이 원료는 입고 기록이 없어 쓴 양만 세요.</div>` : ''}</div>`;
}
function rrDraw() {
  const box = $('rrt'); if (!box) return; rrLoad(); const b = skAll('i6')[0], d = RR.d, out = [];
  if (RR.err) out.push(`<div class="warn">엑셀을 표로 못 읽었어요 · ${esc(RR.err)} <button class="bt sm" data-a="rrre">다시</button></div>`);
  if (!SK.list) out.push(SK.err ? '' : '<div class="lb">장부 목록을 읽는 중…</div>'); else if (!b) out.push('<div class="cd"><b>아직 엑셀이 없어요.</b><div class="lb">노트북이 실제 원료 재고 장부를 만들면 여기에 나와요.</div></div>'); else if (!d && !RR.err) out.push('<div class="lb">엑셀을 읽는 중…</div>');
  if (b && d) {
    if (d.bad) out.push(`<div class="warn">엑셀에 계산이 안 된 칸이 ${d.bad}개 있어요. 아래 엑셀을 확인해 주세요.</div>`);
    if (d.asks.length) out.push(`<div class="warn" id="rrask"><b>확인할 것 ${d.asks.length}</b><br>${d.asks.map(esc).join('<br>')}</div>`);
    out.push(!d.days.length ? '<div class="cd"><div class="lb">아직 계산한 생산이 없어요.</div></div>' : `<div class="cd" id="rrday"><div class="dvh"><h3>${RR.by === '하루' ? '하루 생산과 쓴 원료' : '한 달 동안 쓴 원료'}</h3><span class="lb">kg</span><div class="dys" role="group" aria-label="보는 법">${['하루', '한 달'].map(k => `<button data-a="rrby" data-v="${k}" class="${k === RR.by ? 'on' : ''}" aria-pressed="${k === RR.by}">${k}</button>`).join('')}</div></div>${RR.by === '하루' ? rrDayCard() : rrMonCard()}</div>`, rrStock());
  }
  const h = out.join(''); if (box._h === h) return; const a = document.activeElement, f = box.contains(a) ? { a: a.dataset.a, i: [...box.querySelectorAll(`[data-a="${a.dataset.a}"]`)].indexOf(a) } : null;
  box._h = h; box.innerHTML = h; if (f) { const l = [...box.querySelectorAll(`[data-a="${f.a}"]`)], e = l[f.i] && !l[f.i].disabled ? l[f.i] : l.find(x => !x.disabled); if (e) e.focus({ preventScroll: true }); }
}
function rrClick(a, b) {
  const v = b.dataset.v; if (a === 'rrday') { if (!v) return; RR.day = v === rrLast() ? '' : v; RR.by = '하루'; RR.mon = v.slice(0, 7); MC = null; } else if (a === 'rrby') { RR.by = v; if (v === '한 달') RR.mon = rrDay().slice(0, 7); } else if (a === 'rrmon') { if (!v) return; RR.mon = v; } else { RR.bad = ''; RR.err = ''; }
  rrDraw(); drawCal();
}
// ---- 월말결산(설계 113): 노트북이 생산일보·출고내역에서 센 수와 두 엑셀(월별 종합, 월별 생산량)에 적은 결과. 앱은 보기와 고르기만 ----
const CL = { d: null, err: '', none: false, at: 0, busy: false, mon: '', bk: '종합', say: '', other: '' };   // other = '다른 줄'을 펼친 물음
const CL_BK = [['종합', 'm0'], ['생산량', 'm1']], clTag = () => CL_BK.find(x => x[0] === CL.bk)[1], clCo = () => bxCos()[0][1], clName = bk => bk === '종합' ? '월별 종합' : clCo() + ' 월별 생산량';
const clMd = m => `${+m.slice(0, 4)}년 ${+m.slice(5, 7)}월`, clStep = (m, n) => { const d = new Date(Date.UTC(+m.slice(0, 4), +m.slice(5, 7) - 1 + n, 1)); return d.toISOString().slice(0, 7); };
const clOne = (l, f = () => true) => ((CL.d || {})[l] || []).filter(x => String(x.month).slice(0, 7) === CL.mon && f(x));
function clHas(mon, tag) {   // 그 달 시트가 있는 엑셀
  const y = +mon.slice(0, 4), w = tag === 'm0' ? `${y}년${+mon.slice(5, 7)}월` : `${+mon.slice(5, 7)}월`, l = skAll(tag), bk = CL_BK.find(x => x[1] === tag)[0], said = ((CL.d || {}).books || []).filter(x => x.book === bk && (x.result || {}).rel), mine = said.filter(x => +String(x.month).slice(0, 4) === y).map(x => x.result.rel), b = l.find(x => mine.includes(x.rel)) || l.find(x => xcYm(x)[0] === y) || l.find(x => !xcYm(x)[0] && !said.some(z => z.result.rel === x.rel) && clYear(x) === y);   // 이름에 해가 없으면 노트북이 적은 기록이 먼저
  return { b: b || null, s: b ? b.sheets.find(x => String(x.sheet).normalize('NFC').replace(/\s/g, '') === w) || null : null };
}
const clYear = b => +String(b.file_at || '').slice(0, 4) - (+String(b.file_at || '').slice(5, 7) < 2 ? 1 : 0);   // 이름에 해가 없는 엑셀: 저장한 해(1월에 저장했으면 지난해 것)
function clMonths() {   // 볼 수 있는 달들
  const out = new Set(((CL.d || {}).months || []).map(x => String(x.month).slice(0, 7))); out.add(kstToday().slice(0, 7));
  for (const b of skAll('m0')) for (const s of b.sheets) { const m = /^(20\d\d)년(\d{1,2})월$/.exec(String(s.sheet).normalize('NFC').replace(/\s/g, '')); if (m) out.add(`${m[1]}-${m[2].padStart(2, '0')}`); }
  return [...out].sort();
}
const clFirst = () => { const t = kstToday(); return +t.slice(8) <= 10 ? clStep(t.slice(0, 7), -1) : t.slice(0, 7); };   // 달 첫머리에는 지난달 결산부터
function renderClose() {
  if (!CL.mon) CL.mon = clFirst();
  return `<div id="clbar"></div><div id="cltop"></div>${xfBar('close', () => { const { b, s } = clHas(CL.mon, clTag()); return { items: [{ tag: clTag(), name: clName(CL.bk), rel: b ? b.rel : undefined, sheet: s ? s.sheet : undefined }], def: clTag() }; })}<section id="clpic" class="dv" aria-label="월말결산 엑셀 그림"></section>`;
}
const clN = v => Number(v || 0).toLocaleString('ko-KR', { maximumFractionDigits: 2 }), clSum = (l, f) => (l || []).filter(f).reduce((t, x) => t + x[2], 0);
function clTotals(c) {
  const box = (n, v, u, f) => `<div class="cd"><div class="lb">${esc(n)}</div><div class="v">${clN(v)}<i>${u}</i></div><div class="lb">${esc(f)}</div></div>`, [a, b] = [bxCos()[0][1], (bxCos()[1] || [0, '둘째 회사'])[1]], s = c.sum || {}, by = p => clSum(c.made, x => x[0] === p), liq = ['프라이머', '코트프라이머', '철근방청제', '구체강화제', '빈말통'], kinds = p => new Set(c.made.filter(x => x[0] === p && x[2]).map(x => x[1])).size;
  return CL.bk === '종합' ? box(`${a} 몰탈 생산`, s.made, 'kg', `당진 ${clN(by('당진'))} · 공주 ${clN(by('공주'))}`) + box(`${a} 액상 출고`, s.liq, 'kg', '1말 = 20kg, 제품 이름별') + box(`${b} 몰탈 출고`, s.dry, 'kg', '도착한 달로 셈') + box(`${b} 액상 출고`, s.cans, '말', `철근방청제 ${clN(s.sets)}세트 따로`)
    : box('몰탈 생산 합계', s.made, 'kg', '생산일보에서 셈') + box('당진', by('당진'), 'kg', `제품 ${kinds('당진')}개`) + box('공주', by('공주'), 'kg', `제품 ${kinds('공주')}개`) + box('액상', clSum(c.liq, x => liq.includes(x[1])) + (c.in3383 || 0), 'kg', `출고와 #3383 입고 ${clN(c.in3383)}`);
}
const CL_ST = { 대기: ['', '곧 적어요'], 교체중: ['', '적는 중'], 사본만: ['am', '시험(사본에만)'], 들어감: ['ok', '자동으로 적음'], 실패: ['rd', '못 적음'], 기다림: ['', '장부 기다림'], '새해 파일 없음': ['am', '엑셀이 아직 없음'] };
function clChip(x) { if (!x) return ''; const [c, t] = x.status === '들어감' && (x.result || {}).left ? ['', '바뀐 수를 곧 적어요'] : CL_ST[x.status] || ['', x.status]; return `<span class="chip ${c}">${esc(t)}</span>`; }
const clCell = k => { const p = String(k).split('|'); return ({ 줄: p.slice(1), 품목: [p[1], '품목표 식'], 총괄: [p[1], '생산총괄 식'], 합계: ['합계 식'] }[p[0]] || p).join(' '); };
function clAsk(a, rows) {
  const k = esc(a.key), it = a.items.map(([n, u, q]) => `${n} ${clN(q)}${u}`).join(', '), open = CL.other === a.key, more = rows.filter(r => !a.opts.includes(r));
  return `<div class="ask"><div><b>${esc(it)}</b><div class="lb">${esc([(a.days || []).join('·'), a.addr].filter(Boolean).join(' · '))}<br>어느 줄에 적을까요? 지금은 ${esc(a.guess)} 줄에 있어요.</div></div><div class="btns">${(a.opts.length ? a.opts : [a.guess]).map(o => `<button class="bt sm" data-a="clpick" data-k="${k}" data-v="${esc(o)}">${esc(o)}</button>`).join('')}${more.length ? `<button class="bt sm" data-a="clmore" data-k="${k}" aria-expanded="${open}">다른 줄</button>` : ''}</div>
  ${open ? `<div class="clo"><select id="in_clrow" aria-label="적을 줄">${more.map(r => `<option>${esc(r)}</option>`).join('')}</select><button class="bt sm bp" data-a="clpick" data-k="${k}">이 줄로</button></div>` : ''}</div>`;
}
// 업체가 안 적혀 프로그램이 찾았거나 준이 고른 것(설계 129): 언제든 다른 줄로
const clKey = f => 'f:' + f.key, clBy = f => f.by === '준' ? '준이 고름' : f.by === '지난 달들처럼' || f.by === '같은 곳으로 간 제품' ? f.by + ' 넣음' : `${f.by}에서 찾음`;
function clFound(m, rows, picks) {
  const l = (m.counts || {}).found || []; if (!l.length) return ''; const by = new Map(); for (const f of l) { if (!by.has(f.key)) by.set(f.key, []); by.get(f.key).push(f); }
  const one = ([key, g]) => { const f = g[0], k = esc(key), p = picks.find(x => x.key === key), open = CL.other === clKey(f), tos = [...new Set(g.map(x => x.to))], same = p && tos.length === 1 && clSame(p.to, f.to), wait = p ? !same : f.by === '준';
    const say = wait ? p ? `곧 <b>${esc(p.to)}</b> 줄로 옮겨요` : '곧 장부에서 다시 찾아요' : `<b>${tos.map(esc).join(', ')}</b> 줄 · ${esc([...new Set(g.map(clBy))].join(', '))}`;
    return `<div class="ask"><div><b>${esc(g.flatMap(x => x.items).map(([n, u, q]) => `${n} ${clN(q)}${u}`).join(', '))}</b><div class="lb">${esc([[...new Set(g.flatMap(x => x.days))].join('·'), f.addr].filter(Boolean).join(' · '))}</div><div class="clto">${say}</div></div><div class="btns"><button class="bt sm" data-a="clmore" data-k="${esc(clKey(f))}" aria-expanded="${open}">다른 줄로</button>${p ? `<button class="bt sm" data-a="clforget" data-k="${k}">저절로 찾기</button>` : ''}</div>
  ${open ? `<div class="clo"><select id="in_clrow" aria-label="옮길 줄">${rows.filter(r => !tos.includes(r) || tos.length > 1).map(r => `<option>${esc(r)}</option>`).join('')}<option value="">표에 없는 이름 직접 적기</option></select><input id="in_clnew" maxlength="40" placeholder="결산표에 쓸 이름" aria-label="결산표에 쓸 이름" hidden><button class="bt sm bp" data-a="clpick" data-k="${k}">이 줄로</button></div>` : ''}</div>`; };
  return `<details class="cd fold" id="clfound"><summary><b>업체를 찾아 넣은 것 ${by.size}</b> <span class="lb">다르면 바꿀 수 있어요</span></summary><div class="lb">월별 출고내역에 업체가 안 적힌 것이에요. 한 번 바꾸면 기억해서 같은 곳으로 간 같은 제품은 다음에도 그 줄에 적어요.</div>${[...by].map(one).join('')}</details>`;
}
const clSame = (a, b) => String(a || '').replace(/\s/g, '').toUpperCase() === String(b || '').replace(/\s/g, '').toUpperCase();
document.addEventListener('change', e => { if (e.target.id === 'in_clrow' && $('in_clnew')) { $('in_clnew').hidden = !!e.target.value; if (!e.target.value) $('in_clnew').focus(); } });
// 월말 경계(설계 122): 달이 겹치는 생산을 어디까지 그 달로 셀지 제품마다. 줄 = [날짜, 그날 몇째, kg, 비고]
function clEdges() {
  const d = CL.d || {}, month = CL.mon + '-01', next = clStep(CL.mon, 1) + '-01', own = !!clOne('months')[0], mine = l => (d[l] || []).filter(x => x.month === month);
  if (d.mode === '끔' || !d.open || month < d.open) return [];
  return ((d.edges || {})[CL.mon] || []).map(([t, l]) => {
    const cut = mine('cuts').find(x => x.sheet === t), by = l.reduce((a, x, i) => x[0] < next ? i : a, -1), same = cut ? l.map((x, i) => i).filter(i => l[i][0] === cut.day && +l[i][2] === +cut.kg) : [], hit = same.find(i => l[i][1] === cut.nth), at = hit !== undefined ? hit : same.length === 1 ? same[0] : -1, lost = !!cut && at < 0;
    const end = !cut ? by : lost ? l.reduce((a, x, i) => x[0] <= cut.day ? i : a, -1) : at, over = l.some(x => x[0] >= next), set = !!cut || mine('plains').some(x => x.sheet === t);
    return { t, l, by, end, lost, over, set, ask: lost || own && over && !set };
  });
}
function clEdge() {
  const all = clEdges(); if (!all.length) return ''; const a = +CL.mon.slice(5), z = a % 12 + 1, own = !!clOne('months')[0], asks = all.filter(x => x.ask), set = all.filter(x => !x.ask && (x.set || x.over)), rest = all.filter(x => !x.ask && !x.set && !x.over), off = CL.cut ? ' disabled' : '';
  const line = `<div class="egl">여기까지 ${a}월</div>`, card = x => { const k = esc(x.t), up = x.l.filter((_, i) => i > x.by && i <= x.end).reduce((s, v) => s + v[2], 0), down = x.l.filter((_, i) => i <= x.by && i > x.end).reduce((s, v) => s + v[2], 0);
    return `<div class="egp${x.ask ? ' q' : ''}" role="group" aria-label="${k}"><div class="egh"><b>${k}</b><span class="chip ${x.ask ? 'am' : x.set ? 'ok' : ''}">${x.lost ? '줄이 바뀌었어요 · 다시 정해 주세요' : x.set ? '준이 정함' : x.ask ? '아직 안 정함 · 날짜대로' : '날짜대로'}</span></div>${x.end < 0 ? line : ''}${x.l.map((v, i) => `<button class="egr${i <= x.end ? ' in' : ''}" data-a="clcut" data-k="${k}" data-v="${i === x.by ? '' : i}" aria-pressed="${i === x.end}"${off}><span>${+v[0].slice(5, 7)}/${+v[0].slice(8)}</span><span><b>${clN(v[2])}</b>kg${v[3] ? `<small>${esc(v[3])}</small>` : ''}</span><span>${i > x.end ? z : v[0].slice(0, 7) < CL.mon ? +v[0].slice(5, 7) : a}월</span></button>${i === x.end ? line : ''}`).join('')}<div class="lb">${up ? `날짜보다 ${clN(up)}kg을 ${a}월에 더 셌어요` : down ? `${clN(down)}kg을 ${z}월로 넘겼어요` : '날짜 그대로예요'}</div>${x.ask && !x.lost ? `<button class="bt bp" data-a="clcut" data-k="${k}" data-v=""${off}>이대로 정하기</button>` : ''}</div>`; };
  const grid = l => `<div class="eg">${l.map(card).join('')}</div>`, tell = `<div class="lb">줄을 누르면 그 줄까지 ${a}월, 그 아래부터 ${z}월로 셉니다.${own ? '' : ` ${a}월 엑셀은 적혀 있던 그대로 두고, ${z}월에 셀지만 바뀌어요.`}</div>`, more = rest.length ? `<details class="fold" id="clegrest"><summary><b>${z}월 초 생산이 없는 제품 ${rest.length}</b></summary>${grid(rest)}</details>` : '';
  return asks.length ? `<div class="cd" id="cledge"><div class="top"><b>어디까지 ${a}월 생산인가요?</b><span class="lb">${asks.length}개 제품을 정해 주세요</span></div>${tell}${grid([...asks, ...set])}${asks.filter(x => !x.lost).length > 1 ? `<button class="bt" data-a="clall"${off}>안 정한 ${asks.filter(x => !x.lost).length}개 모두 날짜대로 정하기</button>` : ''}${more}</div>`
    : `<details class="cd fold" id="cledge"><summary><b>어디까지 ${a}월 생산인가요?</b> <span class="lb">${set.some(x => x.set) ? `정한 제품 ${set.filter(x => x.set).length}` : '날짜대로 세고 있어요'}</span></summary>${tell}${set.length ? grid(set) : ''}${more}</details>`;
}
function clTop() {
  const m = clOne('months')[0], x = clOne('books', b => b.book === CL.bk)[0], r = (x && x.result) || {}, out = [], d = CL.d;
  if (CL.none) out.push('<div class="warn">서버에 아직 안 들어갔어요. 지금은 엑셀 그림만 볼 수 있어요.</div>');
  else if (CL.err && !d) out.push(`<div class="warn">결산을 못 불러왔어요 · ${esc(CL.err)} <button class="bt sm" data-a="clre">다시</button></div>`);
  else if (!d) out.push('<div class="lb">불러오는 중…</div>');
  else if (d.mode === '끔') out.push('<div class="warn">자동으로 적기가 꺼져 있어요. 지금은 엑셀 그림만 볼 수 있어요.</div>');
  else if (!m) out.push(`<div class="lb">${CL.mon >= '2026-12' ? '노트북이 아직 이 달을 안 셌어요.' : '이 달은 프로그램이 적지 않고, 적혀 있던 그대로 보여요.'}</div>`);
  if (m) out.push(`<div class="clsum">${clTotals(m.counts)}</div>`);
  if (d) out.push(clEdge());
  if (m) {
    const names = (clOne('books', b => b.book === '종합')[0] || {}).result, rows = (names && names.names) || [...new Set(m.asks.flatMap(a => a.opts).concat('기타'))], picks = d.picks || [];
    const asks = m.asks.filter(a => !picks.some(p => p.key === a.key));   // 고른 것은 노트북이 다시 세기 전에도 안 물음
    if (CL.bk === '종합' && asks.length) out.push(`<div class="cd" id="clasks"><div class="top"><b>확인할 것 ${asks.length}</b><span class="lb">한 번 고르면 기억해서 다음 달부터 안 물어요</span></div>${asks.map(a => clAsk(a, rows)).join('')}</div>`);
    if (CL.bk === '종합') out.push(clFound(m, rows, picks));
    if (x && (x.reasons || []).length) out.push(`<div class="warn">${x.reasons.map(esc).join('<br>')}</div>`);
    const kept = r.kept || [], wait = new Set(x ? x.force || [] : []);
    if (kept.length) out.push(`<div class="cd" id="clkept"><div class="top"><b>손으로 고친 칸 ${kept.length}</b><span class="lb">준이 고친 대로 두고, 프로그램이 다시 안 바꿔요</span></div>${kept.map(k => { const f = v => typeof v === 'number' ? clN(v) : String(v); return `<div class="ask"><div><b>${esc(k.cell)}</b> ${esc(clCell(k.key))}<div class="lb">엑셀 ${esc(f(k.book))} · 장부에서 세면 ${esc(f(k.count))}</div></div><div class="btns">${wait.has(k.key) ? '<span class="lb">곧 바꿔요</span>' : `<button class="bt sm" data-a="clforce" data-k="${esc(k.key)}">장부 값으로</button>`}</div></div>`; }).join('')}</div>`);
    const marks = r.marks || [], more = [...m.notes.map(t => esc(t)), ...(r.added || []).map(t => `새 줄: ${esc(t)}`), ...marks.map(k => `고친 칸 ${esc(k.sheet)} ${esc(k.cell)}: ${esc(k.why)}`)];
    if (more.length) out.push(`<details class="cd fold" id="clnote"><summary><b>셀 때 알아 둘 것 ${more.length}</b></summary>${more.map(t => `<div class="clt">${t}</div>`).join('')}</details>`);
    if (CL.bk === '종합' && picks.length) out.push(`<details class="cd fold" id="clmem"><summary><b>기억한 답 ${picks.length}</b></summary>${picks.map(p => `<div class="ask"><div><b>${esc(p.to)}</b><div class="lb">${esc(p.name || p.key.replace('|', ' · '))}</div></div><div class="btns"><button class="bt sm" data-a="clforget" data-k="${esc(p.key)}">잊기</button></div></div>`).join('')}</details>`);
  }
  return `<div class="lb" id="clsay" role="status" ${CL.say ? '' : 'hidden'}>${esc(CL.say)}</div>${out.join('')}`;
}
function clPut(e, h) {   // 바뀐 때만. 펼친 것과 초점은 그대로
  if (!e || e._h === h) return; const a = document.activeElement, f = e.contains(a) ? { ...a.dataset, id: a.id, val: a.value } : null, open = [...e.querySelectorAll('details[open]')].map(x => x.id); e._h = h; e.innerHTML = h; open.forEach(i => { if ($(i)) $(i).open = true; });
  if (f) { const x = f.id ? $(f.id) : [...e.querySelectorAll(`[data-a="${f.a}"]`)].find(y => y.dataset.k === f.k && y.dataset.v === f.v); if (x) { if (f.id && f.val) x.value = f.val; if (f.id === 'in_clnew') { x.hidden = false; $('in_clrow').value = ''; } x.focus({ preventScroll: true }); } }
}
function clDraw() {
  if (TAB !== 'close' || !$('cltop')) return; const l = clMonths(), i = l.indexOf(CL.mon), step = n => l[i < 0 ? -1 : i + n] || (n < 0 ? [...l].reverse().find(m => m < CL.mon) : l.find(m => m > CL.mon)), x = clOne('books', b => b.book === CL.bk)[0];
  clPut($('clbar'), `<div class="clbar"><div class="clm"><button class="bt" data-a="clmon" data-v="${step(-1) || ''}" aria-label="앞 달" ${step(-1) ? '' : 'disabled'}>◀</button><b>${clMd(CL.mon)}</b><button class="bt" data-a="clmon" data-v="${step(1) || ''}" aria-label="다음 달" ${step(1) ? '' : 'disabled'}>▶</button></div><div class="dys" role="group" aria-label="결산 엑셀">${CL_BK.map(([b]) => `<button data-a="clbk" data-v="${b}" class="${b === CL.bk ? 'on' : ''}" aria-pressed="${b === CL.bk}">${esc(clName(b))}</button>`).join('')}</div>${clChip(x)}</div>`);
  clPut($('cltop'), clTop()); const p = $('clpic'), at = p.querySelector('.smpic'), left = at ? at.scrollLeft : 0, h = smCard(clTag(), ''); if (p._h !== h) { p._h = h; p.innerHTML = h; const n = p.querySelector('.smpic'); if (n) n.scrollLeft = left; } dvPics(); xfDraw();
  if ((DEMO || uid) && document.visibilityState !== 'hidden') { if (skStale(SK_AGE)) skList().then(clDraw); if (!CL.busy && Date.now() - CL.at > 60e3) clLoad(); }
}
async function clLoad() {
  if (CL.busy || !(DEMO || uid)) return; CL.busy = true; CL.at = Date.now();
  try { CL.d = await API.closes() || { mode: '끔' }; CL.err = ''; CL.none = false; } catch (e) { CL.none = /PGRST202|could not find/i.test(`${e && e.code} ${e && e.message}`); CL.err = (e && e.message) || String(e); } CL.busy = false; clDraw();
}
async function clCut(todo) {   // [[시트, 줄(없으면 날짜대로)]]
  if (CL.cut || !todo.length) return; const mon = CL.mon, a = +mon.slice(5); CL.cut = true; clDraw(); let n = 0;
  try { for (const [t, l] of todo) { CL.d = await API.closeCut(mon + '-01', t, l); n++; } CL.say = `${n > 1 ? `${n}개 제품을` : `${todo[0][0]}: ${todo[0][1] ? `${+todo[0][1][0].slice(5, 7)}/${+todo[0][1][0].slice(8)} ${clN(todo[0][1][2])}kg까지 ${a}월로` : '날짜대로'}`} 정했어요. 노트북이 몇 분 안에 다시 세어 엑셀에 적어요.`; }
  catch (e) { CL.say = `${n ? `${n}개는 정했고 나머지는 ` : ''}못 정했어요: ${(e && e.message) || e}`; CL.at = 0; } CL.cut = false; clDraw();
}
async function clClick(a, b) {
  const v = b.dataset.v, k = b.dataset.k; if (a === 'clmon') { if (v) { CL.mon = v; CL.say = ''; clDraw(); } return; } if (a === 'clbk') { CL.bk = v; CL.say = ''; clDraw(); return; } if (a === 'clre') { await clLoad(); return; }
  if (a === 'clmore') { CL.other = CL.other === k ? '' : k; clDraw(); if (CL.other && $('in_clrow')) $('in_clrow').focus({ preventScroll: true }); return; }
  const say = t => { CL.say = t; clDraw(); }; if (a === 'clcut' || a === 'clall') { await clCut(a === 'clall' ? clEdges().filter(x => x.ask && !x.lost).map(x => [x.t, null]) : [[k, v === '' ? null : (clEdges().find(x => x.t === k) || { l: [] }).l[+v] || null]]); return; }
  b.disabled = true;
  try {
    if (a === 'clpick') { const mm = clOne('months')[0], q = mm.asks.find(x => x.key === k) || ((mm.counts || {}).found || []).find(x => x.key === k), to = (v || $('in_clrow').value || ($('in_clnew') || {}).value || '').trim(); if (!to) { b.disabled = false; say('결산표에 쓸 이름을 적어 주세요.'); if ($('in_clnew')) $('in_clnew').focus(); return; } CL.d = await API.closePick(k, to, q ? `${q.items.map(x => x[0]).join(', ')} · ${q.addr}` : null); CL.other = ''; say(`'${to}' 줄로 기억했어요. 노트북이 몇 분 안에 엑셀에 옮겨 적어요.`); }
    else if (a === 'clforget') { CL.d = await API.closePick(k, null, null); say('잊었어요. 노트북이 장부에서 다시 찾고, 없을 때만 물어요.'); }
    else if (a === 'clforce') { const x = clOne('books', y => y.book === CL.bk)[0]; CL.d = await API.closeForce(x.month, CL.bk, x.rev, [k]); say('노트북이 몇 분 안에 장부에서 센 값으로 바꿔요.'); }
  } catch (e) { b.disabled = false; say('못 했어요: ' + ((e && e.message) || e)); if (a === 'clforce') clLoad(); }
}
setInterval(() => { if (!BOARD && TAB === 'close' && !sheetOpen() && !(document.activeElement && ['in_clrow', 'in_clnew'].includes(document.activeElement.id))) clDraw(); }, 30e3);
// ---- [장부] 줄 고치기(설계 90): 출고내역·운반비 줄을 누르면 그 아래에서 글을 고쳐 실제 엑셀에 넣음. 실제 엑셀 줄의 미리보기를 늘 보임 ----
const RX = { id: '', v: {}, f: '', more: false, busy: false, say: '', book: null, pj: '', pv: {}, late: false };
const ED0 = () => ({ mode: '끔', rows: [] }), edOn = () => ['시험', '실제'].includes((D.ed || ED0()).mode);
async function loadEdits() { try { const r = await API.edits(); D.ed = { mode: r.mode, rows: r.rows || [] }; } catch (e) { D.ed = ED0(); } }   // SQL 047 없음 포함: 그때는 전처럼 보기만
const RXM = new WeakMap(), rxRows = (k, b, rows) => {   // 장부 줄에 앱에서 고친 것을 덧입힘(같은 자료면 다시 안 만듦)
  const list = (D.ed || ED0()).rows, c = RXM.get(rows); if (!rows || !list.length) return rows; if (c && c.list === list && c.at === b.file_at) return c.out;
  const out = DayBook.edited(k, b.rel, rows, list, b.file_at); RXM.set(rows, { list, at: b.file_at, out }); return out; };
const rxBook = (b, f, tag) => {   // 운반비 시트들
  if (!f || !edOn()) return f; const list = D.ed.rows, c = RXM.get(f); if (c && c.list === list && c.at === b.file_at) return c.out;
  const keys = Object.keys(f.sheets), all = DayBook.edited('fr', b.rel, keys.flatMap(k => f.sheets[k].rows), list, b.file_at), out = { ...f, sheets: {} }; let i = 0;
  for (const k of keys) { const n = f.sheets[k].rows.length; out.sheets[k] = { ...f.sheets[k], rows: all.slice(i, i += n).map(q => ({ ...q, tag })) }; } RXM.set(f, { list, at: b.file_at, out }); return out; };
const rxId = (k, w, q) => [k, w, q.sheet, q.r].join('|');
const rxSig = (k, q) => JSON.stringify([...RX_MAIN[k], ...RX_MORE[k]].map(f => q.top.cols[f] ? DayBook.edGet(k, q, f) : 0).concat(q.item, q.qty ?? 0, q.ship, q.arr));   // 그 줄의 모습. 장부가 새로 와서 줄이 밀려도 다른 줄을 고치지 않게
function rxMove() {   // 다시 그리기 전: 연 줄이 밀렸으면 따라가고, 없어졌거나 달라졌으면 닫음
  if (!RX.id || !RX.sig) return; const [k, w, sheet, r] = RX.id.split('|'), rows = k === 'out' ? dvState('out', w).rows : ((fvBooks().find(y => y.id === w) || {}).f || { sheets: null }).sheets; if (!rows) return;
  const all = (k === 'out' ? rows : Object.values(rows).flatMap(s => s.rows)).filter(q => q.sheet === sheet && rxSig(k, q) === RX.sig); if (all.some(q => q.r === +r)) return;
  if (all.length === 1) { RX.id = rxId(k, w, all[0]); RX.book = null; return; } const had = Object.keys(RX.v).length; rxShut(); if (had) toast('장부가 그 사이 바뀌었어요. 줄을 다시 눌러 주세요.');
}
function rxFind(id = RX.id) {   // → {k, w, b 장부, q 줄, g 한 건의 줄들}
  const x = rxRow(id); return x && id === RX.id && RX.sig && rxSig(x.k, x.q) !== RX.sig ? null : x; }
function rxRow(id) {
  const [k, w, sheet, r] = String(id).split('|'); if (k === 'out') { const st = dvState('out', w), q = (st.rows || []).find(x => x.sheet === sheet && x.r === +r); return q && { k, w, b: dvOwn(st, sheet), q, g: st.rows.filter(x => x === q || (x.sheet === sheet && x.one === q.r)) }; }
  const x = k === 'fr' && fvBooks().find(y => y.id === w), q = x && x.f && Object.values(x.f.sheets).flatMap(s => s.rows).find(y => y.sheet === sheet && y.r === +r); return q ? { k, w, b: x.b, q, g: [q] } : null;
}
const RX_MAIN = { out: ['no', 'note1', 'note2'], fr: ['car', 'tons', 'fare', 'no', 'memo'] }, RX_MORE = { out: ['place', 'site', 'who', 'phone', 'from'], fr: [] };
function rxLabel(k, q, f) {
  const c = q.top.cols[f] || '', L = { no: k === 'out' ? '출고번호' : '송장번호', note1: '비고', note2: /특이/.test(q.top.name ? q.top.name('note2') : '') ? '특이사항' : '송장표기·비고', place: '납품 장소', site: '현장명', who: '받는 사람', phone: '연락처', from: '상차지', memo: '비고', car: '차량번호', tons: '톤수', fare: '공급가액' };
  return `${L[f]} <small>${c}열</small>`;
}
const rxHas = (q, f) => !!q.top.cols[f], rxOf = (k, q, f) => DayBook.edGet(k, q, f), rxNow = (k, q, f) => q.ed && f in q.ed.sets ? q.ed.sets[f] : rxOf(k, q, f);
const rxShow = (f, v) => { if (f !== 'fare') return v; const n = DayBook.edFare(v); return n == null ? v : bxN(n); }, rxSame = (a, b) => String(a ?? '').replace(/\s/g, '') === String(b ?? '').replace(/\s/g, '');
const rxDiff = (k, q) => Object.keys(q.top.cols).filter(f => rxHas(q, f) && !rxSame(rxShow(f, RX.v[f] ?? rxNow(k, q, f)), rxShow(f, rxOf(k, q, f))));   // 장부와 달라질 칸
const rxDirty = (k, q) => Object.keys(RX.v).some(f => !rxSame(rxShow(f, RX.v[f]), rxShow(f, rxNow(k, q, f))));                                   // 지금 걸린 것과도 다른지
// 비고에 따로 적은 말은 늘 눈에 띄는 색(설계 110). mode: memo 늘, mix 번호·양·물류회사뿐이면 아님
const isHot = (t, mode = 'mix') => { if (typeof DayBook === 'undefined' || !DayBook.hot) return false; DayBook.usual(Object.values(Ship.CFG.FACTORY).map(f => f.name)); return DayBook.hot(t, mode); };   // 그 파일을 못 읽은 화면도 글은 보이게
const hotT = (t, mode = 'mix') => isHot(t, mode) ? `<span class="memo">${esc(t)}</span>` : esc(t);
const hotI = (t, mode = 'mix') => ` data-hot="${mode}"${isHot(t, mode) ? ' class="memo"' : ''}`, hotSet = e => { if (e && e.dataset && e.dataset.hot) e.classList.toggle('memo', isHot(e.value, e.dataset.hot)); };
const RX_HOT = { note1: 'memo', note2: 'memo', memo: 'mix' }, rxHot = (f, v) => RX_HOT[f] ? hotT(v, RX_HOT[f]) : esc(v);
document.addEventListener('input', e => hotSet(e.target));
function rxCell(k, w, q, f, html, name) {   // 누르면 고치는 칸이 열리는 글
  if (!edOn() || !q.top || !q.top.cols) return html; const e = q.ed, on = e && ['대기', '교체중'].includes(e.status) && f.split(',').some(x => x in e.sets), to = f.split(',').find(x => q[DayBook.ED_KIND[k].on[x]] || (x === 'fare' && q.fare != null)) || f.split(',').filter(x => rxHas(q, x)).at(-1);
  if (!to) return html; const text = on ? (k === 'fr' && !LAY ? { fare: '공급가액 ', car: '차 ' }[f] || '' : '') + (f.split(',').map(x => rxHot(x, rxShow(x, rxNow(k, q, x)))).filter(Boolean).join(' · ') || '비움') : html, id = rxId(k, w, q);
  return `<button class="rxb${on ? ' on' : ''}" data-a="rxgo" data-v="${esc(id)}|${to}" aria-expanded="${RX.id === id}" title="누르면 고쳐요">${text || `<span class="lb">${name}</span>`}<i aria-hidden="true">✎</i></button>`;
}
function rxChip(q) {
  const e = q.ed, l = q.last, t = d => tm(d); if (e) return e.status === '대기' ? '<span class="chip rxw">엑셀에 넣기 전</span>' : e.status === '교체중' ? '<span class="chip rxw">넣는 중</span>' : e.status === '사본만' ? '<span class="chip">시험(사본에만)</span>' : '<span class="chip rxq">확인할 것</span>';
  return l && Date.now() - Date.parse(l.done_at) < 864e5 ? `<span class="chip rxd">✓ ${t(l.done_at)} 엑셀에 넣음${((l.result || {}).miss || []).length ? ' · 못 넣은 곳 있음' : ''}</span>` : '';
}
function rxOften(k, f) {   // 그 칸에 자주 적은 글
  const n = new Map(), all = k === 'out' ? bxCos().flatMap(([co]) => dvState('out', co).rows || []) : fvBooks().flatMap(x => x.f ? x.f.sheets.all.rows : []); for (const q of all) { const t = rxOf(k, q, f); if (t && t.length <= 24) n.set(t, (n.get(t) || 0) + 1); }
  return [...n].filter(x => x[1] > 1).sort((a, b) => b[1] - a[1]).slice(0, LAY ? 6 : 4).map(x => x[0]);
}
function rxPrev(x) {   // {say 바뀌는 곳과 경고(단추 위), xl 실제 엑셀 줄(맨 아래, 설계 117)}
  const { k, w, q, g } = x, d = rxDiff(k, q), C = q.top.cols, val = f => RX.v[f] ?? rxNow(k, q, f), say = [], warn = [], row = f => `<div>${rxLabel(k, q, f).replace(/<\/?small>/g, '')} <s>${esc(rxShow(f, rxOf(k, q, f)) || '빈칸')}</s> → <b>${rxHot(f, rxShow(f, val(f))) || '빈칸'}</b></div>`;
  if (d.length) {
    if (k === 'out') { say.push(w === 'a' ? '총 출고내역 파일의 같은 줄(총출고·현장별)' : '업체별 출고내역 파일의 같은 줄'); if (d.includes('no') && q.no) say.push('생산일보와 운반비 세 시트의 같은 번호', ...(/공주|^빌드/.test(q.from) ? ['공주 공장 출고내역의 같은 번호'] : [])); }
    else say.push('총운반비·업체·물류(택배) 세 시트의 같은 줄');
    if (d.includes('no')) warn.push(k === 'fr' ? '번호는 운반비 장부에서만 바뀌어요. 모든 장부에서 바꾸려면 [출고]에서 고치세요.' : !q.no ? '번호가 비어 있던 건이라 생산일보·운반비에서는 같은 줄을 못 찾아요.' : '이미 만든 출고증과 일지에는 옛 번호가 남아요.');
    if (k === 'out' && d.includes('no') && !String(val('no')).trim()) warn.push('번호를 비우면 다음에 이 건을 찾기 어려워요.');
    if (d.includes('fare') && String(val('fare')).trim() && DayBook.edFare(val('fare')) == null) warn.push('공급가액이 숫자가 아니라 합계에 안 들어가요.');
  }
  if (d.some(f => /^\s*[=＝]/.test(val(f)))) warn.push('= 로 시작하는 글은 엑셀이 식으로 읽어서 못 넣어요.');
  const set = {}, red = []; for (const f of d) for (const p of f === 'no' ? g : [q]) { set[C[f] + p.r] = rxShow(f, val(f)) || '(비움)'; if (RX_HOT[f] && isHot(val(f), RX_HOT[f])) red.push(C[f] + p.r); }
  let xl = '<div class="lb" role="status">실제 엑셀 줄을 불러오는 중…</div>';
  if (RX.book && RX.book.err) xl = `<div class="lb">${esc(RX.book.err)}</div>`; else if (RX.book && RX.book.b) { const n = g.length, r = q.r; try { xl = `<div class="rxxl" tabindex="0" aria-label="실제 엑셀 줄 미리보기">${XlRead.table(RX.book.b, q.sheet, { rows: [q.top.head, r - 1, ...g.map(y => y.r), g[n - 1].r + 1].filter((y, i) => i === 0 || y > q.top.head), set, red, on: g.map(y => y.r) }).html}</div>`; } catch (e) { xl = `<div class="lb">미리보기를 못 만들었어요: ${esc(e.message || e)}</div>`; } }
  return { xl: `<div class="rxh2"><b>엑셀 미리보기</b><span class="lb">${esc(q.sheet)} 시트 ${q.r}행${d.length ? ' · 민트색 칸이 바뀌어요' : ' · 지금 장부 그대로'}</span><button class="bt sm" data-a="rxfull">전체 보기</button></div>${xl}`, say: `${d.length ? `<div class="rxl">${d.map(row).join('')}</div><div class="lb">함께 고치는 곳: ${say.join(', ')}</div>` : ''}${warn.map(t => `<div class="am">${t}</div>`).join('')}` };
}
function rxBtns(x) {
  const { k, q } = x, e = q.ed, d = rxDiff(k, q), stop = d.some(f => /^\s*[=＝]/.test(RX.v[f] ?? '')), b = (a, t, c = '', off) => `<button class="bt ${c}" data-a="${a}" ${off || RX.busy ? 'disabled' : ''}>${t}</button>`, run = e && e.status === '교체중';
  return `${b('rxsave', RX.busy ? '거는 중…' : e && !d.length ? '고치기 취소하고 그대로 두기' : e ? '바꾼 글로 다시 걸기' : '엑셀에 넣기', 'bp', run || stop || !rxDirty(k, q))}${e && !run ? b('rxx', '걸어 둔 것 취소') : ''}${e && ['확인 필요', '실패', '사본만'].includes(e.status) ? b('rxr', '다시 해 보기') : ''}${!e && q.last ? b('rxu', '되돌리기(전 글 채우기)') : ''}${b('rxc', '닫기')}`;
}
function rxForm(x) {
  const { k, q } = x, e = q.ed, l = q.last, main = RX_MAIN[k].filter(f => rxHas(q, f)), more = RX_MORE[k].filter(f => rxHas(q, f)), often = RX.f && rxHas(q, RX.f) && !['no', 'fare', 'car', 'phone'].includes(RX.f) ? rxOften(k, RX.f) : [];
  const box = f => `<label class="rxf${['note1', 'note2', 'memo', 'place'].includes(f) ? ' w' : ''}"><span>${rxLabel(k, q, f)}</span><input id="rx_${f}" data-rx="${f}" maxlength="200" autocomplete="off"${RX_HOT[f] ? hotI(RX.v[f] ?? rxNow(k, q, f), RX_HOT[f]) : ''} ${f === 'fare' ? 'inputmode="numeric"' : ''} value="${esc(RX.v[f] ?? rxShow(f, rxNow(k, q, f)))}"></label>`;
  const miss = ((e || l || {}).result || {}).miss || [], why = e ? e.reasons || [] : [], p = rxPrev(x);
  return `<div class="rx" id="rx" role="group" aria-label="엑셀 줄 고치기"><div class="rxh"><b>${[q.ship, q.arr].map((d, i) => d ? `${Ship.md(d)} ${['상차', '도착'][i]}` : '').filter(Boolean).join(' · ')} 고치기</b><span class="lb">${esc([q.item, k === 'out' ? (q.qty == null ? '' : bxN(q.qty) + ' ' + q.unit) : q.route, q.no || '번호 없음'].filter(Boolean).join(' · '))}</span>${rxChip(q)}</div>
  ${e && why.length && !['교체중'].includes(e.status) ? `<div class="warn">${why.map(esc).join('<br>')}</div>` : ''}${!e && l && miss.length ? `<div class="warn"><b>같이 못 고친 곳</b><br>${miss.map(esc).join('<br>')}</div>` : ''}
  <div class="rxg">${main.map(box).join('')}${RX.more ? more.map(box).join('') : ''}</div>${often.length ? `<div class="chips rxo2"><span class="lb">자주 적은 글</span>${often.map(t => `<button class="fc" data-a="rxput" data-v="${esc(t)}">${esc(t)}</button>`).join('')}</div>` : ''}
  ${more.length && !RX.more ? `<button class="bt sm rxm" data-a="rxmore">다른 칸도 고치기(${more.map(f => rxLabel(k, q, f).replace(/ <small>.*/, '')).join('·')})</button>` : ''}
  <div id="rxdiff">${p.say}</div><div class="warn" id="rxsay" role="alert" ${RX.say ? '' : 'hidden'}>${esc(RX.say)}</div><div class="rxk" id="rxbtn">${rxBtns(x)}</div>${k === 'out' ? '<div class="lb">수량·품목·날짜는 이 건의 [수정]에서 고쳐요.</div>' : ''}<div id="rxprev">${p.xl}</div></div>`;
}
const rxHere = (k, w, q) => { if (!RX.id || RX.id !== rxId(k, w, q)) return ''; const x = rxFind(); return x ? rxForm(x) : ''; };   // 이 줄이 열려 있으면 고치는 칸
function rxFill() {   // 글을 적는 동안: 미리보기와 단추만 바꿈(적는 칸은 안 건드림)
  const x = rxFind(), p = $('rxprev'); if (!x || !p) return; const old = p.querySelector('.rxxl'), left = old ? old.scrollLeft : null; const v = rxPrev(x); p.innerHTML = v.xl; $('rxdiff').innerHTML = v.say; $('rxbtn').innerHTML = rxBtns(x); rxSee(left);
}
function rxSee(left) {   // 바뀌는 칸이 보이게
  const b = document.querySelector('#rxprev .rxxl'); if (!b) return; const x = rxFind(), n = x && b.querySelector(`.rxn[data-ref="${x.q.top.cols[RX.f]}${x.q.r}"]`) || b.querySelector('.rxn'); if (left != null) b.scrollLeft = left; if (!n || !n.getBoundingClientRect) return;
  const a = n.getBoundingClientRect(), c = b.getBoundingClientRect(); if (a.left < c.left || a.right > c.right) b.scrollLeft += a.left - c.left - Math.max(20, (c.width - a.width) / 2);
}
async function rxRead() { const id = RX.id, x = rxFind(); if (!x) return; try { const b = await xlBook(x.b); if (RX.id === id) RX.book = { b, at: x.b.file_at }; } catch (e) { if (RX.id === id) RX.book = { err: '실제 엑셀을 못 불러왔어요: ' + (e.message || e) }; } if (RX.id === id) rxFill(); }
function rxAfter() { if (!RX.id) return; const x = rxFind(); if (!x) { RX.id = ''; return; } if (!RX.book || (RX.book.b && RX.book.at !== x.b.file_at)) { RX.book = null; rxRead(); } else rxSee(); }   // 다시 그린 뒤
const rxDraw = () => { if ($('dvbox')) dvDraw(); if ($('frv')) fvDraw(); };
const rxAt = (e, at) => { if (!e) { const a = document.activeElement; return a.dataset.rx || a.dataset.rp ? a.selectionStart : null; } if (at != null) e.setSelectionRange(at, at); };   // 글자 자리 기억
const rxHold = box => { if (!KO || !box.contains(KO)) { rxMove(); return false; } RX.late = true; return true; };   // 한글 조합 중에는 다시 안 그림
document.addEventListener('compositionend', () => { if (RX.late) { RX.late = false; setTimeout(rxDraw, 0); } });
document.addEventListener('input', e => { const t = e.target; if (!t || !t.dataset) return; if (t.dataset.rx) { RX.v[t.dataset.rx] = t.value; RX.say = ''; const s = $('rxsay'); if (s) s.hidden = true; rxFill(); } else if (t.dataset.rp) RX.pv[t.dataset.rp] = t.value; });
document.addEventListener('focusin', e => { const f = e.target && e.target.dataset && e.target.dataset.rx; if (!f || f === RX.f) return; RX.f = f; const x = rxFind(), o = document.querySelector('#rx .rxo2'), box = x && !['no', 'fare', 'car', 'phone'].includes(f) ? rxOften(x.k, f) : [];   // 자주 적은 글을 지금 칸 것으로
  const h = box.length ? `<span class="lb">자주 적은 글</span>${box.map(t => `<button class="fc" data-a="rxput" data-v="${esc(t)}">${esc(t)}</button>`).join('')}` : ''; if (o) o.innerHTML = h; else if (h) document.querySelector('#rx .rxg').insertAdjacentHTML('afterend', `<div class="chips rxo2">${h}</div>`); });
const rxShut = () => Object.assign(RX, { id: '', v: {}, f: '', more: false, say: '', book: null, sig: '' });
async function rxDo(fn, done) {   // 서버에 걸고 다시 그림. 실패하면 적은 글은 그대로
  if (RX.busy) return; RX.busy = true; RX.say = ''; const id = RX.id, b = $('rxbtn'), x0 = rxFind(); if (b && x0) b.innerHTML = rxBtns(x0);
  try { await fn(); await loadEdits(); if (RX.id === id) rxShut(); toast(done); } catch (e) { RX.say = '못 걸었어요: ' + (e.message || e); } RX.busy = false; rxDraw();
}
async function rxClick(a, b) {
  const v = b.dataset.v, x = rxFind();
  if (a === 'rxgo') { const i = v.lastIndexOf('|'), id = v.slice(0, i), f = v.slice(i + 1); if (RX.busy) return; if (RX.id === id) { const e = $('rx_' + f); if (e) e.focus(); return; } const y = RX.id && x; if (y && rxDirty(y.k, y.q) && !b.dataset.sure) { b.dataset.sure = 1; toast('적던 글이 있어요. 한 번 더 누르면 버리고 이 줄을 열어요.'); return; } const z = rxRow(id); if (!z) return; rxShut(); RX.pj = ''; RX.id = id; RX.f = f; RX.sig = rxSig(z.k, z.q); rxDraw(); const e = $('rx_' + f); if (e) { e.focus({ preventScroll: true }); e.setSelectionRange(e.value.length, e.value.length); $('rx').scrollIntoView({ block: 'nearest' }); } return; }
  if (a === 'rxp' || a === 'rxpc') { RX.pj = a === 'rxp' ? v : ''; RX.pv = {}; RX.say = ''; rxShut(); rxDraw(); const e = $('rp_no'); if (e) e.focus({ preventScroll: true }); return; }
  if (a === 'rxps') { const no = String(RX.pv.no || '').trim(), note = String(RX.pv.note || '').trim(), j = D.jobs.find(y => y.id === RX.pj); if (!j || RX.busy) return; RX.busy = true; RX.say = ''; try { await API.putWith(j.id, no, note || null, []); await loadPuts(); RX.pj = ''; toast('걸어 뒀어요. 노트북이 몇 분 안에 장부에 넣어요.'); } catch (e) { RX.say = '못 걸었어요: ' + (e.message || e); } RX.busy = false; rxDraw(); return; }
  if (!x) { rxDraw(); return; } const { k, w, q } = x;
  if (a === 'rxc') { rxShut(); rxDraw(); const e = [...document.querySelectorAll('.rxb')].find(y => y.dataset.v.startsWith(rxId(k, w, q) + '|')); if (e) e.focus({ preventScroll: true }); }
  else if (a === 'rxmore') { RX.more = true; rxDraw(); }
  else if (a === 'rxfull') {   // 그 장부의 시트 전체를 그 줄 자리에서(설계 119). 적던 글은 그대로 남음
    const t = RX.book && RX.book.b && RX.book.b.cells(q.sheet); let n = q.r; if (t) for (const c of t.cells.values()) if (c.k && c.r > n) n = c.r;
    fsFrom(b); await openXl({ full: true, rel: x.b.rel, sheet: q.sheet, at: q.r / n });
  }
  else if (a === 'rxput') { const e = $('rx_' + RX.f); if (!e) return; RX.v[RX.f] = e.value = v; hotSet(e); e.focus(); rxFill(); }
  else if (a === 'rxu') { for (const [f, t] of Object.entries(q.last.was)) RX.v[f] = rxShow(f, t); if (Object.keys(q.last.was).some(f => RX_MORE[k].includes(f))) RX.more = true; rxDraw(); }
  else if (a === 'rxx') await rxDo(() => API.editCancel(q.ed.id), '취소했어요. 엑셀은 그대로예요.');
  else if (a === 'rxr') await rxDo(() => API.editRetry(q.ed.id), '다시 걸었어요.');
  else if (a === 'rxsave') {
    const e = q.ed, d = rxDiff(k, q), sets = {}, was = {}; for (const f of new Set([...d, ...(e ? Object.keys(e.sets) : [])])) { sets[f] = d.includes(f) ? String(RX.v[f] ?? rxNow(k, q, f)).trim() : rxOf(k, q, f); was[f] = rxOf(k, q, f); if (!d.includes(f) && e && f in e.was) sets[f] = e.was[f]; }
    await rxDo(() => API.editPut({ kind: DayBook.ED_KIND[k].kind, book: k === 'out' ? w : null, key: e ? e.key : DayBook.edKey(k, x.b.rel, q), was, sets }), d.length ? '걸어 뒀어요. 노트북이 몇 분 안에 엑셀에 넣어요.' : '취소했어요. 엑셀은 그대로예요.');
  }
}
// 아직 장부에 없는 건: 번호·비고를 정해서 넣기
const rxPendOk = j => { const p = putOf(j); return edOn() && putOn(j) && (!p || ['대기', '생산 대기', '취소', '실패'].includes(p.status) || (p.status === '확인 필요' && !(p.look || []).length)); };
const rxPend = j => !rxPendOk(j) ? '' : RX.pj !== j.id ? `<button class="bt sm" data-a="rxp" data-v="${esc(j.id)}">번호·비고 적고 넣기</button>` : `<div class="rx rxp" role="group" aria-label="번호와 비고를 정해 장부에 넣기"><div class="rxg"><label class="rxf"><span>출고번호</span><input id="rp_no" data-rp="no" maxlength="40" autocomplete="off" placeholder="비우면 저절로 정해요" value="${esc(RX.pv.no || '')}"></label><label class="rxf w"><span>비고(송장표기 등)</span><input id="rp_note" data-rp="note" maxlength="200" autocomplete="off"${hotI(RX.pv.note, 'memo')} placeholder="비우면 출고증에 적은 대로" value="${esc(RX.pv.note || '')}"></label></div>
  ${RX.say ? `<div class="warn" role="alert">${esc(RX.say)}</div>` : ''}<div class="rxk"><button class="bt bp" data-a="rxps" ${RX.busy ? 'disabled' : ''}>장부에 넣기</button><button class="bt" data-a="rxpc">닫기</button></div></div>`;
let RXP = false;
async function rxPoll() {   // 걸어 둔 것이 있으면 30초마다 확인. 끝났으면 새 장부도 다시 읽음
  if (RXP || TAB !== 'book' || !['out', 'fr'].includes(BX.tab) || document.visibilityState === 'hidden' || sheetOpen() || !(DEMO || uid) || !(D.ed || ED0()).rows.some(x => ['대기', '교체중'].includes(x.status))) return;
  RXP = true; const was = JSON.stringify(D.ed.rows.map(x => [x.id, x.status])); try { await loadEdits(); if (JSON.stringify(D.ed.rows.map(x => [x.id, x.status])) !== was) { await skList(); await loadMarks(); rxDraw(); } } finally { RXP = false; }
}
if (!BOARD) setInterval(rxPoll, 30e3);
// ---- 칸 고치기(설계 124): 아무 장부, 아무 시트의 칸을 눌러 글을 고침. 노트북이 몇 분 안에 원본 엑셀에 넣음. 식 칸은 막음 ----
const CE = { b: null, sheet: '', bk: null, at: '', z: 1, n: 0, q: '', busy: false, say: '', err: '', run: 0, D: new Map(), old: false };   // b 장부 · bk 읽은 엑셀 · at 고른 칸 · n 보일 마지막 줄 수 · D 아직 안 넣은 글 {장부|시트: {칸: {t, as, raw, sig}}}(창을 닫아도 남음)
const CE0 = () => ({ mode: '끔', rows: [] }), ceD = () => D.cells || CE0(), ceOn = () => ['시험', '실제'].includes(ceD().mode), CE_OPEN = ['대기', '교체중', '사본만', '확인 필요', '실패'], CE_BAD = ['확인 필요', '실패'];
async function loadCells() { try { const r = await API.cells(); D.cells = { mode: r.mode, rows: r.rows || [] }; } catch (e) { if (!D.cells || /PGRST202|could not find/i.test(`${e && e.code} ${e && e.message}`)) D.cells = CE0(); } }   // SQL 065 없음 포함: 그때는 단추가 안 보임
const ceBtn = (a, v = '', on = true) => ceOn() ? `<button class="bt ceb" data-a="${a}" data-v="${esc(v)}" ${on ? '' : 'disabled'}>칸 고치기</button>` : '';
const ceStuck = () => ceOn() ? ceD().rows.filter(x => CE_BAD.includes(x.status)) : [];
const ceHome = () => { const n = ceStuck().length; return n ? `<div id="homece">${tdl('data-a="cestuck"', `칸 고치기에서 확인할 것 ${n}건`)}</div>` : ''; };
const jnEdit = x => ceOn() && ['들어감', '이미 있음'].includes(x.status) ? dayBtn(x, 'cejn', '칸 고치기') : '';
const ceKey = s => CE.b.rel + '|' + s, ceMap = s => CE.D.get(ceKey(s)) || new Map(), ceRow = s => ceD().rows.find(x => x.rel === CE.b.rel && x.sheet === s && CE_OPEN.includes(x.status)), ceLock = () => (ceRow(CE.sheet) || {}).status === '교체중';
const cePos = a => { const m = /^([A-Z]+)(\d+)$/.exec(a); return { c: XlRead.colNo(m[1]), r: +m[2] }; }, ceEq = (a, b) => typeof a === 'number' || typeof b === 'number' ? a === b : String(a ?? '').replace(/\r/g, '').trim() === String(b ?? '').replace(/\r/g, '').trim();
const ceToday = () => Date.parse(kstToday()) / 864e5 + 25569;
function ceCells(s) {   // 그 시트의 지금 칸들. 넣었는데 새 엑셀이 아직 안 올라온 것은 넣은 글로
  const t = CE.bk.cells(s), m = new Map(t ? t.cells : []), at = Date.parse(CE.b.file_at) || 0;
  for (const x of ceD().rows.filter(y => y.rel === CE.b.rel && y.sheet === s && y.status === '들어감' && Date.parse(y.done_at) > at).reverse()) for (const d of (x.result || {}).done || []) {
    const on = m.get(d.cell); if (ceEq(on ? on.v : null, d.now)) continue; const a = d.from || d.cell, p = cePos(a); m.set(a, { s: 0, ...(m.get(a) || {}), ...p, k: d.now == null ? '' : typeof d.now === 'number' ? 'n' : 's', v: d.now ?? '', f: '', did: true });
  }
  return m;
}
const ceFmt = x => ((x && CE.bk.styles()[x.s]) || {}).f || 'General', ceVal = x => !x || !x.k ? null : x.v, ceSig = (m, r) => JSON.stringify(XlRead.near(m, [r])[r][1]);
function ceCalc(a, d, m = CE.m, s = CE.sheet) {   // 적은 글 → {was, now, say, old, why, warn, same}. same = 지금 걸린 것(없으면 장부)과 같음
  const x = m.get(a), f = ceFmt(x), was = ceVal(x), y = CE.bk.y1904, v = d.raw !== undefined ? { now: d.raw, say: XlRead.says(d.raw, f, y), kind: typeof d.raw === 'number' ? 'num' : 'text' } : XlRead.value(d.t, was, f, { as: d.as, today: ceToday(), y1904: y }), w = ((ceRow(s) || {}).cells || {})[a];
  return { ...v, was, f, old: XlRead.says(was, f, y), same: !v.why && ceEq(v.now, w ? w.now : was), held: w };
}
const ceTodo = (s, m = ceCells(s)) => [...ceMap(s)].map(([a, d]) => ({ a, ...ceCalc(a, d, m, s) })).filter(x => !x.same).sort((p, q) => { const a = cePos(p.a), b = cePos(q.a); return a.r - b.r || a.c - b.c; });
const ceSheets = () => CE.b ? CE.b.sheets.map(s => s.sheet).filter(s => ceMap(s).size) : [], ceCount = () => ceSheets().reduce((n, s) => n + ceTodo(s).length, 0);
const ceMine = n => CE.run === n && cur && cur.cell;
async function openCells(rel, sheet) {
  if (!DEMO && !uid || !ceOn()) return; xlDrop(); svDrop(); LV = null; cur = { cell: true }; const n = ++CE.run; Object.assign(CE, { rel, b: null, bk: null, sheet: sheet || '', at: '', n: LAY ? 300 : 150, say: '', err: '', busy: false, q: '', old: false }); fsSet('direct'); $('sheet').classList.add('on'); ceDraw();
  if (!SK.list) await skList(); if (!ceMine(n)) return; const b = (SK.list || []).find(x => x.rel === rel);
  if (!b || !b.has) { CE.err = b ? b.why || '엑셀 파일이 아직 안 올라왔어요. 노트북이 켜져 있으면 몇 분 뒤에 돼요.' : SK.err ? '장부 목록을 못 불러왔어요 · ' + SK.err : '이 장부가 아직 안 올라왔어요.'; ceDraw(); return; }
  const r = ceD().rows.find(x => x.rel === rel && CE_BAD.includes(x.status)); await ceRead(b, n, sheet || (r || {}).sheet, true);
}
async function ceRead(b, n, sheet, first) {   // 엑셀을 읽음. 새 엑셀로 바뀌었으면 적던 글의 줄이 그대로인지 봄
  try { const k = await xlBook(b); if (!ceMine(n)) return; CE.b = b; CE.bk = k; CE.err = ''; } catch (e) { if (!ceMine(n)) return; CE.err = '엑셀을 못 읽었어요 · ' + ((e && e.message) || e); ceDraw(); return; }
  const all = b.sheets.map(s => s.sheet).filter(s => CE.bk.cells(s)); CE.sheet = all.includes(sheet) ? sheet : all.includes(CE.sheet) ? CE.sheet : (b.sheets.find(s => s.on && all.includes(s.sheet)) || {}).sheet || all[0] || '';
  let gone = 0; for (const s of ceSheets()) { const m = ceCells(s), l = ceMap(s); for (const [a, d] of [...l]) if (!CE.bk.cells(s) || d.sig !== ceSig(m, cePos(a).r)) { l.delete(a); gone++; } if (!l.size) CE.D.delete(ceKey(s)); }
  if (gone) CE.say = `그 사이 장부가 바뀌어서 적던 칸 ${gone}개는 뺐어요. 새 글을 보고 다시 적어 주세요.`; ceDraw(first);
}
function ceNote(b) {   // 그 장부에서 미리 알 것
  const t = b.tag || ''; return /^t[0-4]$/.test(t) ? '노트북이 다시 만드는 표예요. 총량처럼 손으로 적는 칸은 남지만, 계산한 칸은 다음 갱신 때 다시 바뀌어요.' : t === 'i6' ? '노트북이 날마다 계산하는 장부예요. 손으로 적는 칸은 남지만, 계산한 칸은 다시 바뀌어요.'
    : /^(a0|a1|b0|b1|p|f\d)$/.test(t) ? '이 칸만 바뀌어요. 번호·비고·차량·금액을 여러 장부에 한꺼번에 고치려면 [장부] 출고·운반비의 줄을 눌러 고치세요.' : '이 칸만 바뀌어요. 다른 장부의 같은 건은 그대로예요.';
}
function ceRows() {   // 걸린 것과 끝난 것
  const l = ceD().rows.filter(x => x.rel === CE.b.rel), live = l.filter(x => CE_OPEN.includes(x.status)), done = l.filter(x => x.status === '들어감').slice(0, 20), pair = ([a, x]) => `<span class="cep1"><b>${esc(a)}</b> ${esc((x.say || [])[0] || '빈칸')} → ${esc((x.say || [])[1] || '빈칸')}</span>`;
  const btn = (x, a, t) => `<button class="bt sm" data-a="${a}" data-d="${esc(x.id)}">${t}</button>`, go = x => x.sheet === CE.sheet ? '' : `<button class="bt sm" data-a="cego" data-v="${esc(x.sheet)}">그 시트 보기</button>`;
  const say = { 대기: '노트북이 몇 분 안에 엑셀에 넣어요.', 교체중: '지금 엑셀에 넣는 중이에요.', 사본만: '시험: 사본에만 넣어 봤어요. 원본은 그대로예요.' };
  const one = x => `<div class="dyi${CE_BAD.includes(x.status) ? ' bad' : ''}" data-ce="${esc(x.id)}"><div class="top"><b>${esc(x.sheet)} · ${Object.keys(x.cells).length}칸</b><span class="chip ${CE_BAD.includes(x.status) ? 'am' : ''}" style="margin-left:auto">${esc(stWord(x.status))}</span></div><div class="cepl">${Object.entries(x.cells).slice(0, 12).map(pair).join('')}</div>
    <div class="${CE_BAD.includes(x.status) ? 'warn' : 'lb'}">${CE_BAD.includes(x.status) ? '' : say[x.status] || ''}${(x.reasons || []).map(t => `<div>${esc(t)}</div>`).join('')}</div><div class="chips">${go(x)}${CE_BAD.includes(x.status) ? btn(x, 'cere', '지금 엑셀 글로 다시 걸기') : ''}${[...CE_BAD, '사본만'].includes(x.status) ? btn(x, 'ceretry', '그대로 다시 해 보기') : ''}${x.status === '교체중' ? '' : btn(x, 'cecancel', '취소')}</div></div>`;
  const fin = x => { const r = x.result || {}, d = r.done || [], mv = r.moved || [], n = r.n || mv.length; return `<div class="dyi"><div class="top"><b>${esc(x.sheet)}</b><span class="lb">${tm(x.done_at || x.updated_at)}</span><span class="chip ok" style="margin-left:auto">엑셀에 넣음</span></div><div class="cepl">${(d.length ? d.map(y => [y.cell, x.cells[y.from || y.cell] || { say: [y.was, y.now] }]) : Object.entries(x.cells)).slice(0, 12).map(pair).join('')}</div>${(x.reasons || []).map(t => `<div class="lb">${esc(t)}</div>`).join('')}${n ? `<div class="lb">따라서 바뀐 계산 칸 ${n}개: ${mv.slice(0, 5).map(y => `${y.sheet === x.sheet ? '' : esc(y.sheet) + ' '}${esc(y.cell)} ${esc(bxN2(y.was))} → ${esc(bxN2(y.now))}`).join(' · ')}</div>` : ''}<div class="chips">${go(x)}${d.length ? btn(x, 'ceundo', '되돌리기') : ''}</div></div>`; };
  return `${live.map(one).join('')}${done.length ? `<details class="cehis" ${CE.old ? 'open' : ''}><summary>앞서 고친 것 ${done.length}건</summary>${done.map(fin).join('')}</details>` : ''}`;
}
const bxN2 = v => typeof v === 'number' ? bxN(v) : v == null || v === '' ? '빈칸' : v;
function ceDraw(first) {
  const sh = $('sh'), b = CE.b, g = $('ceg'), keep = g && !first ? [g.scrollLeft, g.scrollTop] : null, head = `<div class="top ceh"><h2 id="shT">칸 고치기${b ? ` · ${esc(xcLabel(SK.list || [], b))}` : ''}</h2><button class="bt sm" data-a="close">닫기</button></div>`;
  if (!b || CE.err) { sh.innerHTML = `${head}<div class="${CE.err ? 'warn' : 'lb'}" role="status">${CE.err ? esc(CE.err) : '엑셀을 불러오는 중…'}</div>${CE.err ? '<div class="btns"><button class="bt" data-a="ceagain">다시</button></div>' : ''}`; return; }
  sh.innerHTML = `${head}<div class="cem"><select id="cesheet" aria-label="시트 고르기">${b.sheets.filter(s => CE.bk.cells(s.sheet)).map(s => `<option value="${esc(s.sheet)}" ${s.sheet === CE.sheet ? 'selected' : ''}>${esc(s.sheet)}${ceMap(s.sheet).size ? ' ●' : ''}</option>`).join('')}</select><span class="cefi"><input id="ceq" type="search" placeholder="찾기(현장, 번호, 날짜…)" aria-label="이 시트에서 찾기" autocomplete="off" value="${esc(CE.q)}"><button class="bt sm" data-a="cefind">찾기</button></span><span class="xlz" role="group" aria-label="크기"><button class="pvn" data-a="cez" data-v="-1" aria-label="작게">−</button><button class="pvn" data-a="cez" data-v="1" aria-label="크게">+</button></span></div>
  <div class="lb cen">${ceD().mode === '시험' ? '<b>시험 모드: 사본에만 넣고 원본은 그대로 둬요.</b> ' : ''}${esc(ceNote(b))}</div><div id="cerows">${ceRows()}</div>
  <div id="ceg" class="ceg" tabindex="0" aria-label="엑셀 표. 칸을 누르면 고쳐요"></div><div id="cebar"></div><div id="cels"></div>`;
  $('cesheet').onchange = e => ceSheet(e.target.value); $('ceq').oninput = e => { CE.q = e.target.value; }; $('ceq').onkeydown = e => { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); ceFind(); } };
  const his = sh.querySelector('.cehis'); if (his) his.ontoggle = () => { CE.old = his.open; };
  ceGrid(); const e = $('ceg'); if (keep) { e.scrollLeft = keep[0]; e.scrollTop = keep[1]; } else ceStart(); ceBar(); ceList();
}
function ceGrid() {
  const e = $('ceg'), s = CE.sheet, m = CE.m = ceCells(s), set = {}, cls = {}, w = (ceRow(s) || {}).cells || {}, sh = (v, x) => v == null ? '' : typeof v === 'number' ? XlRead.show(v, ceFmt(x), CE.bk.y1904) : String(v);
  for (const [a, x] of m) if (x.did) { set[a] = sh(ceVal(x), x); cls[a] = 'ced'; }
  for (const a of Object.keys(w)) { set[a] = sh(w[a].now, m.get(a)); cls[a] = 'cep'; }
  for (const x of ceTodo(s, m)) { set[x.a] = x.why ? String(ceMap(s).get(x.a).t) : sh(x.now, m.get(x.a)); cls[x.a] = x.why ? 'cex' : 'rxn'; }
  const t = XlRead.table(CE.bk, s, { set, cls, edit: { n: CE.n } }); CE.t = t; e.innerHTML = t.html; e.style.setProperty('--cz', CE.z);
  const c = e.querySelector('.cecut td'); if (c) c.innerHTML = `<button class="bt sm" data-a="cemore">위에 안 보인 줄 ${t.cut}개 더 보기</button>`;
  e.onclick = v => { const d = v.target.closest('td[data-ref]'); if (d) ceSel(d.dataset.ref); }; ceMark();
}
function ceStart() {   // 긴 시트는 맨 아래(새 줄)부터, 짧은 시트는 맨 위부터
  const e = $('ceg'), t = CE.t, tr = e.querySelector(`tr[data-r="${t.last}"]`); e.scrollLeft = 0; e.scrollTop = t.last > 60 && tr ? Math.max(0, tr.offsetTop - e.clientHeight + 90) : 0;
}
const ceTd = a => $('ceg') && $('ceg').querySelector(`td[data-ref="${a}"]`);
function ceMark(see) { const e = $('ceg'); if (!e) return; e.querySelectorAll('.ces').forEach(x => x.classList.remove('ces')); const d = CE.at && ceTd(CE.at); if (!d) return; d.classList.add('ces'); if (see && d.scrollIntoView) d.scrollIntoView({ block: see === 2 ? 'center' : 'nearest', inline: see === 2 ? 'center' : 'nearest' }); }
function ceTidy() { const l = ceMap(CE.sheet), d = CE.at && l.get(CE.at); if (d && ceCalc(CE.at, d).same) { l.delete(CE.at); if (!l.size) CE.D.delete(ceKey(CE.sheet)); ceTdSet(CE.at); } }   // 바뀐 것이 없는 칸은 안 남김
function ceSel(a, see = 1, focus = true) { ceTidy(); CE.at = a; ceMark(see); ceBar(); ceList(); const i = $('ce_v'); if (i && focus) { i.focus({ preventScroll: true }); i.select(); } }
function ceBar() {
  const e = $('cebar'), a = CE.at; if (!e) return; if (!a) { e.innerHTML = '<div class="lb">고칠 칸을 누르세요. 회색 칸은 식으로 계산하는 칸이라 못 고쳐요.</div>'; return; }
  const x = CE.m.get(a), d = ceMap(CE.sheet).get(a), w = ((ceRow(CE.sheet) || {}).cells || {})[a], ref = `<b class="cer">${esc(a)}</b>`;
  if (x && x.f) { e.innerHTML = `<div class="cel">${ref}<span class="lb">지금 ${esc(XlRead.says(ceVal(x), ceFmt(x), CE.bk.y1904) || '빈칸')}</span></div><div class="warn">식으로 계산하는 칸이에요${x.f === '?' ? '' : ` <span class="cefx">=${esc(x.f.slice(0, 200))}</span>`}. 글로 덮으면 계산이 없어져서 여기서는 못 고쳐요. 계산에 들어가는 칸을 고치면 저절로 바뀌어요.</div>`; return; }
  if (x && (x.k === 'e' || x.k === 'b')) { e.innerHTML = `<div class="cel">${ref}</div><div class="warn">이 칸은 앱에서 못 고쳐요. 노트북 엑셀에서 고쳐 주세요. ${openBtn('book', CE.b.rel, '노트북 엑셀로 열기', 'sm')}</div>`; return; }
  const v = d ? d.t : XlRead.typed(w ? w.now : ceVal(x), ceFmt(x), CE.bk.y1904), lock = ceLock() || CE.busy;
  e.innerHTML = `<div class="cel">${ref}<span class="lb">지금 엑셀: ${esc(XlRead.says(ceVal(x), ceFmt(x), CE.bk.y1904) || '빈칸')}</span><span id="ceh" role="status"></span></div><div class="ceI"><textarea id="ce_v" rows="${Math.min(4, String(v).split('\n').length)}" aria-label="${esc(a)} 칸에 적을 글" autocomplete="off" spellcheck="false" enterkeyhint="next" ${lock ? 'disabled' : ''}></textarea><button class="bt sm" data-a="cedel" ${lock ? 'disabled' : ''}>지우기</button></div>${ceLock() ? '<div class="warn">이 시트는 지금 엑셀에 넣는 중이에요. 끝난 뒤에 고쳐 주세요.</div>' : ''}`;
  const i = $('ce_v'); i.value = v; i.oninput = () => cePut({ t: i.value });
  i.onkeydown = k => {   // Enter 아래 칸 · Tab 오른쪽 칸 · Shift/Alt+Enter 줄바꿈 · Esc 그 칸 그대로
    if (k.isComposing || k.keyCode === 229) return;
    if (k.key === 'Enter' && k.altKey) { k.preventDefault(); i.setRangeText('\n', i.selectionStart, i.selectionEnd, 'end'); cePut({ t: i.value }); i.rows = Math.min(4, i.value.split('\n').length); } else if (k.key === 'Enter' && !k.shiftKey) { k.preventDefault(); ceMove(1, 0); } else if (k.key === 'Tab') { k.preventDefault(); ceMove(0, k.shiftKey ? -1 : 1); }
    else if (k.key === 'Escape') { k.preventDefault(); k.stopPropagation(); ceDrop(CE.at); }
  };
  ceHint();
}
function ceMove(dr, dc) {   // 보이는 다음 칸으로(합친 칸·숨긴 줄은 건너뜀)
  const p = cePos(CE.at); for (let i = 1; i < 40; i++) { const a = XlRead.colName(Math.max(1, p.c + dc * i)) + Math.max(1, p.r + dr * i); if (ceTd(a)) { ceSel(a); return; } } ceTidy(); ceList();
}
function cePut(o) {   // 글을 적는 동안
  const a = CE.at, k = ceKey(CE.sheet), l = CE.D.get(k) || new Map(), was = l.get(a) || { sig: ceSig(CE.m, cePos(a).r) }; CE.D.set(k, l); l.set(a, { as: was.as, sig: was.sig, ...o }); CE.say = ''; ceTdSet(a); ceHint(); ceList();
}
function ceTdSet(a) {   // 표의 그 칸만 바꿈
  const e = ceTd(a); if (!e) return; const d = ceMap(CE.sheet).get(a), x = CE.m.get(a), w = ((ceRow(CE.sheet) || {}).cells || {})[a], v = d && ceCalc(a, d), on = v && !v.same, show = y => y == null ? '' : typeof y === 'number' ? XlRead.show(y, ceFmt(x), CE.bk.y1904) : String(y);
  e.textContent = on ? v.why ? d.t : show(v.now) : show(w ? w.now : ceVal(x)); e.classList.toggle('rxn', !!on && !v.why); e.classList.toggle('cex', !!on && !!v.why); e.classList.toggle('cep', !on && !!w); e.classList.toggle('ced', !on && !w && !!(x && x.did));
}
function ceHint() {
  const e = $('ceh'), d = ceMap(CE.sheet).get(CE.at); if (!e) return; const v = d && ceCalc(CE.at, d); if (!v || v.same) { e.className = 'lb'; e.textContent = ''; return; }
  const flip = (k, t) => ` <button class="bt sm" data-a="ceas" data-v="${k}">${t}</button>`, n = v.kind === 'text' && XlRead.kindOf(v.f) !== 'text' && XlRead.value(d.t, null, v.f === '@' ? 'General' : v.f, { as: 'n', today: ceToday() }).kind === 'num';
  e.className = v.why ? 'ceb1' : v.warn ? 'cew1' : 'ceo1'; e.innerHTML = v.why ? esc(v.why) : `${v.kind === '' ? '빈칸이 돼요' : `${{ num: '숫자로', day: '날짜로', time: '시각으로', text: '글로' }[v.kind]} 들어가요${v.kind === 'text' ? '' : `: <b>${esc(v.say)}</b>`}`}${v.warn ? ` · ${esc(v.warn)}` : ''}${n ? flip('n', '숫자로 넣기') : v.kind === 'num' && d.raw === undefined && v.was == null || d.as === 'n' ? flip('s', '글로 넣기') : ''}`;
}
function ceList() {   // 바뀔 칸 목록과 단추
  const e = $('cels'); if (!e) return; const l = ceTodo(CE.sheet, CE.m), bad = l.filter(x => x.why).length, rest = ceSheets().filter(s => s !== CE.sheet).map(s => [s, ceTodo(s).length]).filter(x => x[1]), n = l.length + rest.reduce((t, x) => t + x[1], 0);
  e.innerHTML = `${n ? `<div class="cech"><b>바뀔 칸 ${n}</b>${l.map(x => `<span class="cec${x.why ? ' bad' : ''}"><button data-a="cego" data-v="${esc(CE.sheet)}" data-s="${x.a}"><b>${x.a}</b> ${esc(ceCut(x.old) || '빈칸')} → ${x.why ? '고쳐야 해요' : esc(ceCut(x.say) || '빈칸')}</button><button data-a="cedrop" data-v="${x.a}" aria-label="${x.a} 빼기">✕</button></span>`).join('')}${rest.map(([s, k]) => `<span class="cec"><button data-a="cego" data-v="${esc(s)}">${esc(s)} ${k}칸</button></span>`).join('')}</div>` : ''}
  <div id="cesay" class="${CE.say ? 'warn' : ''}" role="status">${esc(CE.say)}</div><div class="btns"><button class="bt" data-a="ceclear" ${n && !CE.busy ? '' : 'disabled'}>모두 빼기</button><button class="bt bp" data-a="cesave" ${n && !bad && !CE.busy ? '' : 'disabled'}>${CE.busy ? '거는 중…' : `엑셀에 넣기${n ? ` (${n}칸)` : ''}`}</button></div>`;
}
const ceCut = t => { t = String(t ?? '').replace(/\s+/g, ' '); return t.length > 24 ? t.slice(0, 23) + '…' : t; };
function ceSheet(s, a) { ceTidy(); if (s !== CE.sheet) { CE.sheet = s; CE.at = ''; CE.n = LAY ? 300 : 150; ceDraw(true); } if (a) { ceMore(a); ceSel(a, 2); } }
function ceDrop(a) { const k = ceKey(CE.sheet), l = ceMap(CE.sheet); l.delete(a); if (!l.size) CE.D.delete(k); ceTdSet(a); if (a === CE.at) { ceBar(); const i = $('ce_v'); if (i) { i.focus({ preventScroll: true }); i.select(); } } ceList(); }
function ceMore(a) { if (ceTd(a)) return; CE.n = 1e9; ceGrid(); }   // 안 보인 줄에 있으면 모두 펼침
function ceFind() {   // 다음 칸으로. 보이는 글과 날짜(2026-12-29)에서 찾음
  const q = CE.q.replace(/\s+/g, '').toLowerCase(); if (!q) return; const t = CE.bk.cells(CE.sheet), l = [...CE.m.values()].filter(x => x.k && !t.hideR.has(x.r) && !t.hideC.has(x.c) && [XlRead.says(x.v, ceFmt(x), CE.bk.y1904), typeof x.v === 'number' ? XlRead.show(x.v, ceFmt(x), CE.bk.y1904) + ' ' + x.v : ''].some(s => String(s).replace(/\s+/g, '').toLowerCase().includes(q))).sort((a, b) => a.r - b.r || a.c - b.c);
  if (!l.length) { CE.say = `이 시트에 '${CE.q}'이(가) 없어요.`; ceList(); return; } const p = CE.at ? cePos(CE.at) : { r: 0, c: 0 }, x = l.find(y => y.r > p.r || y.r === p.r && y.c > p.c) || l[0], a = XlRead.colName(x.c) + x.r; CE.say = l.length > 1 ? `'${CE.q}' ${l.length}곳 가운데 ${l.indexOf(x) + 1}번째` : ''; ceMore(a); ceSel(a, 2, false);
}
const ceSay = v => typeof v === 'string' && v.length > 290 ? v.slice(0, 290) + '…' : v;
async function ceSend(s, list, m) {   // 서버에 걸기
  const cells = {}; for (const x of list) cells[x.a] = { was: x.was, now: x.now, say: [ceSay(x.old), ceSay(x.say)] };
  await API.cellPut({ rel: CE.b.rel, sheet: s, cells, near: XlRead.near(m, [...new Set(list.map(x => cePos(x.a).r))]) });
}
async function ceDo(fn, done) {
  if (CE.busy) return; const n = CE.run; CE.busy = true; CE.say = ''; ceList(); let ok = false;
  try { await fn(); ok = true; } catch (e) { CE.say = '못 걸었어요: ' + ((e && e.message) || e); } await loadCells(); CE.busy = false; if (ok) toast(done); if (ceMine(n) && CE.b) { const a = CE.at; ceDraw(); if (a && !CE.say) { CE.at = a; ceMark(); ceBar(); } }
}
function ceSave() {
  ceTidy(); const l = ceSheets().map(s => { const m = ceCells(s); return { s, m, l: ceTodo(s, m) }; }).filter(x => x.l.length), why = l.flatMap(x => x.l.filter(y => y.why).map(y => [x.s, y])); if (!l.length) return;
  if (why.length) { const [s, y] = why[0]; ceSheet(s, y.a); return; } if (l.some(x => x.l.length > 200)) { CE.say = '한 시트에 한 번에 200칸까지 넣을 수 있어요. 나눠서 넣어 주세요.'; ceList(); return; }
  return ceDo(async () => { for (const x of l) { await ceSend(x.s, x.l, x.m); CE.D.delete(ceKey(x.s)); } }, ceD().mode === '시험' ? '걸어 뒀어요. 시험이라 사본에만 넣어요.' : '걸어 뒀어요. 노트북이 몇 분 안에 엑셀에 넣어요.');
}
function ceUndo(x) {   // 앞 글을 채워 둠. 넣기는 준이 누름
  const m = ceCells(x.sheet), k = ceKey(x.sheet), l = CE.D.get(k) || new Map(); let n = 0, miss = 0, at = '';
  for (const d of x.result.done) { const a = [d.cell, d.from].find(r => r && ceEq(ceVal(m.get(r)), d.now) && !(m.get(r) || {}).f); if (!a) { miss++; continue; } l.set(a, { t: XlRead.typed(d.was, ceFmt(m.get(a)), CE.bk.y1904), raw: d.was ?? null, sig: ceSig(m, cePos(a).r) }); at = at || a; n++; }
  if (n) CE.D.set(k, l); CE.sheet = x.sheet; CE.at = at; CE.say = (n ? `앞 글 ${n}칸을 채웠어요. [엑셀에 넣기]를 눌러야 바뀌어요.` : '') + (miss ? ` ${miss}칸은 그 뒤에 또 바뀌어서 안 채웠어요.` : ''); ceDraw(true); if (at) { ceMore(at); ceMark(2); }
}
async function ceClick(a, b) {
  const v = b.dataset.v, x = b.dataset.d && ceD().rows.find(y => y.id === b.dataset.d);
  if (a === 'cexf') { const now = xfNow(b.closest('.xf').dataset.xf), o = now.one; fsFrom(b); if (o && o.b && !o.b.ghost) await openCells(o.b.rel, b.closest('.xf').dataset.xf === 'etc' ? (smAt('z').s || {}).sheet : o.sheet); return; }
  if (a === 'cexl') { const k = XV && XV.book; if (k) await openCells(k.rel, XV.sheet); return; }
  if (a === 'cejl') { const y = jlAt(v, JL.day || jlLast(kstToday()) || kstToday()); fsFrom(b); if (y) await openCells(y.b.rel, y.s.sheet); return; }
  if (a === 'cejn') { const y = JN().rows.find(z => z.id === b.dataset.d); if (!y) { await refresh(); return; } fsFrom(b); b.disabled = true; if (!SK.list) await skList(); b.disabled = false; const t = (JL_FILES.find(z => z[1] === y.file) || [])[0], g = jlSheets(t).find(z => z.s.sheet === y.sheet) || jlAt(t, (y.days || []).at(-1) || y.day); if (g) await openCells(g.b.rel, g.s.sheet); else toast('이 일지의 엑셀이 아직 안 올라왔어요.'); return; }
  if (a === 'cestuck') { const y = ceStuck()[0]; if (y) await openCells(y.rel, y.sheet); else await refresh(); return; }
  if (a === 'ceagain') { SK.at = 0; await skList(); await openCells(CE.rel, CE.sheet); return; }
  if (!cur || !cur.cell || !CE.b) return;
  if (a === 'cez') { CE.z = Math.max(.5, Math.min(2, +(CE.z + .15 * v).toFixed(2))); $('ceg').style.setProperty('--cz', CE.z); ceMark(1); }
  else if (a === 'cemore') { const e = $('ceg'), h = e.scrollHeight, y = e.scrollTop; CE.n += 1000; ceGrid(); e.scrollTop = y + e.scrollHeight - h; }
  else if (a === 'cefind') ceFind(); else if (a === 'cedel') { $('ce_v').value = ''; cePut({ t: '' }); $('ce_v').focus({ preventScroll: true }); }
  else if (a === 'ceas') { const d = ceMap(CE.sheet).get(CE.at); if (d) { d.as = v; cePut({ t: d.t }); $('ce_v').focus({ preventScroll: true }); } }
  else if (a === 'cedrop') ceDrop(v); else if (a === 'ceclear') { for (const s of ceSheets()) CE.D.delete(ceKey(s)); CE.say = ''; ceDraw(); } else if (a === 'cego') ceSheet(v, b.dataset.s); else if (a === 'cesave') await ceSave();
  else if (!x) { await loadCells(); ceDraw(); } else if (a === 'ceundo') ceUndo(x);
  else if (a === 'cecancel') await ceDo(() => API.cellCancel(x.id), '취소했어요. 엑셀은 그대로예요.'); else if (a === 'ceretry') await ceDo(() => API.cellRetry(x.id), '다시 걸었어요.');
  else if (a === 'cere') {   // 지금 엑셀의 그 자리를 새로 읽은 글로 보고 다시 걺
    const m = ceCells(x.sheet), l = Object.entries(x.cells).map(([r, c]) => { const q = m.get(r); return { a: r, f: q && q.f, was: ceVal(q), now: c.now, old: XlRead.says(ceVal(q), ceFmt(q), CE.bk.y1904), say: (c.say || [])[1] || '' }; }); if (l.some(y => y.f)) { CE.say = '그 자리가 지금은 식 칸이에요. [취소]하고 칸을 새로 골라 주세요.'; ceList(); return; }
    if (b.dataset.sure !== '1') { b.dataset.sure = '1'; b.textContent = `${l.slice(0, 3).map(y => `${y.a} ${ceCut(y.old) || '빈칸'} → ${ceCut(y.say) || '빈칸'}`).join(', ')}${l.length > 3 ? ` 외 ${l.length - 3}칸` : ''} 맞아요, 걸기`; if (x.sheet !== CE.sheet) return; ceMore(l[0].a); CE.at = l[0].a; ceMark(2); ceBar(); return; }
    await ceDo(() => ceSend(x.sheet, l, m), '다시 걸었어요.');
  }
}
function ceLeave() { if (!CE.b) return; ceTidy(); const n = ceCount(); if (n) setTimeout(() => toast(`아직 엑셀에 안 넣은 칸 ${n}개는 그대로 둘게요. 다시 열면 이어서 할 수 있어요.`), 0); }
async function cePoll() {   // 걸어 둔 것이 끝났는지. 끝났으면 새 엑셀도 다시 읽음. 글을 적는 중에는 표를 안 바꿈
  if (CE.poll || document.visibilityState === 'hidden' || !(DEMO || uid) || !ceOn()) return; const here = !!(cur && cur.cell && CE.b), rows = ceD().rows, t = here ? Date.parse(CE.b.file_at) || 0 : 0, sig = () => JSON.stringify(ceD().rows.map(x => [x.id, x.status, x.updated_at]));
  const wait = rows.some(x => ['대기', '교체중'].includes(x.status)), late = here && rows.some(x => x.rel === CE.b.rel && x.status === '들어감' && Date.parse(x.done_at) > t && Date.parse(x.done_at) > Date.now() - 36e5); if (!wait && !late) return;
  CE.poll = true; const n = CE.run, was = sig();
  try {
    if (wait) await loadCells(); const moved = sig() !== was; if (moved || late) await skList(); if (!here) { if (moved && !sheetOpen() && !(document.activeElement && /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement.tagName))) render(); return; }
    if (!ceMine(n) || CE.busy || (KO && KO.id === 'ce_v')) return; const b = (SK.list || []).find(x => x.rel === CE.b.rel), a = CE.at, i = $('ce_v'), f = i && document.activeElement === i ? i.selectionStart : null;
    if (b && b.has && b.file_at !== CE.b.file_at) await ceRead(b, n, CE.sheet); else if (moved) ceDraw(); else return; if (!ceMine(n)) return;
    if (a && ceTd(a)) { CE.at = a; ceMark(); ceBar(); const e = $('ce_v'); if (e && f != null) { e.focus({ preventScroll: true }); e.setSelectionRange(f, f); } }
  } finally { CE.poll = false; }
}
if (!BOARD) setInterval(cePoll, 20e3);
// ---- [장부] 운반비 시트 다섯 개(설계 81): 운반비 장부 파일을 읽기만 함. 건수는 총 = 업체 시트 둘의 합 = 물류 + 택배 ----
const FV = { tab: 'all', day: null, all: '', end: null, by: 'ship', m: {}, msg: '', only: false, see: false, hit: '', ix: -1, sp: new Map() };   // m·all 은 장부 자리(rel)로 찾음. all 이 있으면 그 달 전체
const FV_BOOKS = ['f0', 'f1'], FV_MAX = 3, fvBox = () => '<section id="frv" class="dv" aria-label="운반비 보기"></section>';
const fvOn = () => TAB === 'book' && BX.tab === 'fr' && !!$('frv') && (DEMO || !!uid) && document.visibilityState !== 'hidden';
const fvList = () => FV_BOOKS.flatMap(skAll).sort((a, b) => skWhen(b) - skWhen(a)).slice(0, FV_MAX);   // 최근 석 달. f0·f1 은 '올린 날의 이번 달·지난달'이라 달이 바뀌면 f1 이 여럿이거나 f0 이 없음
const fvNow = () => +kstToday().slice(0, 7).replace('-', '');   // 202701
function fvBooks() {
  return fvList().map(b => { const m = FV.m[b.rel] || {}, mm = /(\d{1,2})월/.exec(b.name || '');
    return { id: b.rel, b, m, f: rxBook(b, m.f, b.rel), month: mm ? `${+mm[1]}월` : b.tag === 'f0' ? '이번 달' : '지난달', wait: !m.f && !m.err, bad: !b.has ? b.why || '엑셀 파일이 아직 안 올라왔어요.' : m.err }; });
}
async function fvRead(b) {   // 새로 읽었거나 실패했으면 true
  if (!b.has) return false;
  const key = b.file_at, m = FV.m[b.rel] = FV.m[b.rel] || { key: '', tried: '', busy: '', f: null, diff: [], err: '' };
  if (m.key === key || m.tried === key || m.busy === key) return false; m.busy = key;
  try { const f = DayBook.freight(await xlBook(b)); if (m.busy !== key) return false; Object.assign(m, { f, diff: DayBook.freightDiff(f), key, err: '', tried: '' }); }
  catch (e) { if (m.busy !== key) return false; m.err = (e && e.message) || String(e); m.tried = key; }
  m.busy = ''; return true;
}
async function fvLoad(age = SK_AGE) {
  if (!fvOn()) return; if (skStale(age)) { await skList(); Object.values(FV.m).forEach(m => { m.tried = ''; }); if ($('frv')) fvDraw(); return; }
  if (!SK.list) return; const got = await Promise.all(fvList().map(fvRead)); if (got.some(Boolean) && $('frv')) fvDraw(); else dvPics();
}
const fvDate = q => FV.by === 'ship' ? q.ship : q.arr;
const fvName = (k, books) => { const x = books.find(y => y.f && y.f.sheets[k]); return x ? x.f.sheets[k].label : DayBook.FR_WHAT[k]; };   // 시트 이름에서 읽은 글
function fvRows(k, books, day) {   // 고른 시트의 그 날(또는 그 달) 줄
  if (FV.all) { const x = books.find(y => y.id === FV.all); return (x && x.f && x.f.sheets[k] && x.f.sheets[k].rows) || []; }
  return books.flatMap(x => (x.f && x.f.sheets[k] && x.f.sheets[k].rows) || []).filter(q => fvDate(q) === day);
}
function fvLast(books) {
  const t = kstToday(), l = books.flatMap(x => x.f ? x.f.sheets.all.rows.map(fvDate) : []).filter(d => d && d <= t);
  return l.length ? l.reduce((a, b) => a > b ? a : b) : t;
}
const fvMd = d => d ? Ship.md(d) : '-', fvTons = t => !t ? '-' : /^\d+(\.\d+)?$/.test(t) ? t + '톤' : t;
const fvFare = q => q.fare != null ? bxN(q.fare) : q.fareText ? esc(q.fareText) : '<span class="lb">빈 칸</span>', fvC = (q, f, h, n) => q.tag ? rxCell('fr', q.tag, q, f, h, n) : h, fvHere = q => q.tag ? rxHere('fr', q.tag, q) : '';
// 고칠 곳·확인할 곳(설계 118). 금액은 마감 달 장부만: 달 중에는 비어 있는 것이 정상
const fvShut = b => { const w = skWhen(b), n = fvNow(); return w > 0 && (w < n || (w === n && +kstToday().slice(8) >= 25)); };
const fvSpots = books => new Map(books.filter(x => x.f).flatMap(x => [...DayBook.freightSpots(x.f, { fare: fvShut(x.b), diff: x.m.diff })]));
const fvSp = q => FV.sp.get(q), FV_SAY = { fare: '공급가액이 비었어요', diff: '건수가 안 맞아요' };
const fvKeep = q => !FV.only || !!fvSp(q) || (!!RX.id && !!q.tag && RX.id === rxId('fr', q.tag, q));
function fvMk(q, f) {   // 그 칸의 칠: [글자 종류, 속성]
  const s = fvSp(q), c = s && (s.fix.includes(f) ? 'spf' : s.ask.includes(f) ? 'spa' : ''); if (!c) return ['', ''];
  const k = `${q.sheet}|${q.r}|${f}`; return [c + (FV.hit === k ? ' sph' : ''), ` data-sp="${esc(k)}"`];
}
const fvNo = (q, n, t = 'td') => { const s = fvSp(q) || { fix: [], ask: [] }, [c, at] = fvMk(q, 'diff'); return `<${t} class="fno ${c || (s.fix.length ? 'nf' : s.ask.length ? 'na' : '')}"${at}><b>${n}</b>${s.fix.includes('diff') ? '<small>건수 안 맞음</small>' : LAY ? '' : s.fix.length ? '<small>고칠 곳</small>' : s.ask.length ? '<small>확인</small>' : ''}</${t}>`; };   // 컴퓨터는 칸에 글이 있어 번호에는 색만
const fvTd = (q, f, html, cls = '', blank = '빈 칸') => { const [c, at] = fvMk(q, f); return `<td class="${[cls, c].filter(Boolean).join(' ')}"${at}>${f === 'by' ? c ? `<span class="spt">${blank}</span>` : html : fvC(q, f, c && !(f === 'fare' && q.fareText) ? blank : html)}`; };   // </td> 는 부르는 쪽에서
const fvPh = (q, f, name, html) => { const [c, at] = fvMk(q, f); return c ? `<span class="${c}"${at}>${f === 'by' ? `<span class="spt">${name} 빈 칸</span>` : fvC(q, f, f === 'fare' && q.fareText ? html : `${name} 없음`)}</span>` : html === null ? '' : f === 'by' ? html : fvC(q, f, html); };
function fvBand(rows, books) {   // 맨 위 띠: 지금 보이는 줄에서 셈
  const l = rows.map(fvSp).filter(Boolean), fx = l.filter(s => s.fix.length), ak = l.filter(s => s.ask.length), wt = l.filter(s => s.wait.length).length, bad = books.some(x => x.bad || (x.f && x.f.bad.length));
  const cnt = (xs, k, name) => Object.entries(name).map(([f, t]) => [t, xs.filter(s => s[k].includes(f)).length]).filter(x => x[1]).map(([t, n]) => `${t} ${n}`).join(' · ');
  if (!fx.length && !ak.length && !wt) return FV.all && !bad && fvShut((books.find(x => x.id === FV.all) || {}).b || {}) ? '<div class="good" id="frfix">✓ 고치거나 확인할 칸이 없어요.</div>' : '';
  const n = l.reduce((a, s) => a + s.fix.length + s.ask.length, 0), by = ak.some(s => s.ask.includes('by'));
  return `<div class="fxb${fx.length ? ' fx' : ''}" id="frfix" role="group" aria-label="고칠 곳과 확인할 곳"><div class="fxw">${fx.length ? `<div><span class="chip fix">고칠 곳 ${fx.length}줄</span> <b>${cnt(fx, 'fix', FV_SAY)}</b></div>` : ''}${ak.length ? `<div><span class="chip need">확인할 곳 ${ak.length}줄</span> 빈 칸: ${cnt(ak, 'ask', DayBook.FR_ASK)}</div>` : ''}${wt ? `<div class="lb">엑셀에 넣는 중 ${wt}줄</div>` : ''}
  <div class="lb">${n ? `${fx.length ? '빨간' : '노란'} 칸이 ${fx.length ? '고칠' : '확인할'} 자리예요.${edOn() ? ' 누르면 바로 적을 수 있어요.' : ''}${by ? ' 물류업체 칸은 노트북 엑셀에서 적어 주세요.' : ''}` : '칠한 칸이 없어요.'}${bad ? ' 못 읽은 장부가 있어서 읽은 것만 셌어요.' : ''}</div></div>
  <div class="fxg">${n ? `<button class="bt bp" data-a="fvnext">다음 칸 ›<small id="frat">${FV.hit ? '' : `모두 ${n}칸`}</small></button>` : ''}<button class="bt" data-a="fvonly" aria-pressed="${FV.only}">${FV.only ? '모든 줄 보기' : '칠한 줄만 보기'}</button></div></div>`;
}
const spSee = (e, at = 'center') => { if (e && e.scrollIntoView) try { e.scrollIntoView({ block: at }); } catch (x) {} };
function fvNext() {   // 빨간 칸을 먼저 돌고 노란 칸, 끝나면 처음으로. 방금 고친 칸이 없어졌으면 그 자리의 다음 칸
  const box = $('frv'), l = ['.spf', '.spa'].flatMap(c => [...box.querySelectorAll(c + '[data-sp]')]); if (!l.length) { toast('칠한 칸이 없어요.'); return; }
  const was = l.findIndex(e => e.dataset.sp === FV.hit); FV.ix = (FV.hit && was < 0 ? Math.max(0, FV.ix) : was + 1) % l.length; const e = l[FV.ix]; FV.hit = e.dataset.sp;
  box.querySelectorAll('.sph').forEach(x => x.classList.remove('sph')); e.classList.add('sph'); spSee(e); const b = e.querySelector('button'); if (b) b.focus({ preventScroll: true }); const t = $('frat'); if (t) t.textContent = `${l.length}칸 중 ${FV.ix + 1}번째`;
}
function fvTable(rows, co) {   // co = 업체명 칸을 보임. 번호는 거르기 전 차례
  rows = rows.map((q, i) => [q, i + 1]).filter(([q]) => fvKeep(q)); if (!rows.length) return '<div class="lb">칠한 줄이 없어요.</div>';
  if (!LAY) return rows.map(([q, n]) => `<div class="dvr"><div>${fvNo(q, n, 'span')}<b>${fvMd(q.ship)} 상차</b><b>${fvMd(q.arr)} 도착</b></div><div><span>${esc(q.item || '-')}</span><span class="rxn2">${fvPh(q, 'tons', '톤수', esc(fvTons(q.tons)))} ${fvPh(q, 'car', '차량번호', '차 ' + esc(q.car || '-'))}</span></div>
    <small>${co ? `${esc(q.co || '-')} · ` : ''}${esc(q.route || '-')}${fvMk(q, 'by')[0] ? '' : ` · ${esc(q.by || '-')}`}${edOn() || fvMk(q, 'fare')[0] ? '' : ` · 공급가액 ${fvFare(q)}`}</small><div class="rxn2">${fvPh(q, 'fare', '공급가액', edOn() ? '공급가액 ' + fvFare(q) : null)}${fvPh(q, 'by', '물류업체', null)}${fvPh(q, 'no', '송장번호', `<b>${esc(q.no || '-')}</b>`)}${edOn() ? fvC(q, 'memo', hotT(q.memo), '비고 적기') : hotT(q.memo)}${rxChip(q)}</div>${fvHere(q)}</div>`).join('');
  return `<div class="tblw"><table class="lt dvl"><thead><tr><th class="fno">번호</th><th class="l">상차일</th><th class="l">도착일</th>${co ? '<th class="l">업체</th>' : ''}<th class="l">제품</th><th class="l">상차지 → 하차지</th><th>톤수</th><th>차량번호</th><th>공급가액</th><th class="l">물류업체</th><th class="l">송장번호</th><th class="l">비고</th></tr></thead><tbody>${rows.map(([q, n]) =>
    `<tr>${fvNo(q, n)}<td class="l">${fvMd(q.ship)}</td><td class="l">${fvMd(q.arr)}</td>${co ? `<td class="l">${esc(q.co || '-')}</td>` : ''}<td class="l w">${esc(q.item || '-')}</td><td class="l w">${esc(q.route || '-')}</td>${fvTd(q, 'tons', esc(fvTons(q.tons)))}</td>${fvTd(q, 'car', `<b>${esc(q.car || '-')}</b>`)}</td>${fvTd(q, 'fare', fvFare(q), '', '금액 없음')}</td>${fvTd(q, 'by', esc(q.by || '-'), 'l')}</td>${fvTd(q, 'no', `<b>${esc(q.no || '-')}</b>`, 'l')}${rxChip(q)}</td><td class="l w">${edOn() ? fvC(q, 'memo', hotT(q.memo), '비고 적기') : hotT(q.memo || '-')}</td></tr>${(h => h ? `<tr class="rxr"><td colspan="${co ? 12 : 11}">${h}</td></tr>` : '')(fvHere(q))}`).join('')}</tbody></table></div>`;
}
function fvPend(who, day, books) {   // 앱의 운반비 대기 건 중 원본에 같은 송장번호가 없는 것. 건수·합계에 안 더함
  if (FV.all || FV.by !== 'ship' || !['all', 'c1', 'c2'].includes(who)) return '';
  if (D.frBad) return '<div class="warn">앱의 운반비 대기 건을 못 읽어서 장부 반영 전 것은 안 보여요.</div>';
  if (!frOn()) return '';
  const rows = books.flatMap(x => x.f ? x.f.sheets.all.rows : []), second = fvName('c2', books), isB = x => String(x.company || '').startsWith(second);
  const l = FR().rows.filter(x => x.load_date === day && !['들어감', '이미 있음'].includes(x.status) && (who === 'all' || isB(x) === (who === 'c2'))
    && !rows.some(q => q.no && q.no === (x.no || x.site_name) && Math.abs(Date.parse(q.ship) - Date.parse(day)) <= 10 * 864e5));
  return l.length ? `<div class="dvw dvw1"><b>장부 반영 전 ${l.length}건</b><span class="lb">앱에는 있고 원본 장부에는 아직 없어요. 위 건수에 안 더했어요.</span><button class="bt sm" data-a="bxfold" data-v="fr">위에서 보기</button></div>` : '';
}
function fvCard(k, books, day, who, rows, title) {   // 표 한 칸
  const meta = FV.all ? `${title} 전체 ${rows.length}건` : `${Ship.md(day)} ${FV.by === 'ship' ? '상차' : '도착'} ${rows.length}건`;
  return `<div class="cd dvc"><div class="dvh"><h3>${esc(who)}</h3><span class="lb">${meta} (장부에 적힌 것)</span></div>${rows.length ? fvTable(rows, ['all', 'jj', 'pk', 'c2'].includes(k)) : '<div class="lb">장부에 적힌 운반비가 없어요.</div>'}</div>`;
}
function fvCheck(books) {   // 건수 규칙
  return books.filter(x => x.f).map(x => {
    const S = x.f.sheets, n = k => S[k] ? S[k].rows.length : '?', at = k => `${S[k] ? S[k].label : DayBook.FR_WHAT[k]} ${n(k)}`, line = `${x.month} 총 ${n('all')} = ${at('c1')} + ${at('c2')} = ${at('jj')} + ${at('pk')}`;
    const bad = x.f.bad.length || x.m.diff.length || n('all') !== n('c1') + n('c2') || n('all') !== n('jj') + n('pk');
    if (!bad) return `<div class="lb">✓ 건수가 맞아요 · ${line}</div>`;
    return `<div class="warn" role="alert"><b>${x.month} 운반비 건수가 안 맞아요</b> · ${line.replace(/ = /g, ' / ')}${x.f.bad.length ? `<div>못 읽은 시트: ${x.f.bad.map(esc).join(', ')}</div>` : ''}${x.m.diff.slice(0, 20).map(d => `<div>${fvMd(d.q.ship)} ${esc(d.q.no || d.q.item)} ${esc(d.q.car)} · ${esc(d.has)}에는 있고 ${esc(d.no)}에는 없어요 (${d.q.r}행)</div>`).join('')}${x.m.diff.length > 20 ? `<div>그 밖 ${x.m.diff.length - 20}건</div>` : ''}</div>`;
  }).join('');
}
function fvShotSheet(books, day) {   // 그림을 볼 {b, s}
  const hit = x => x.f && x.f.sheets[FV.tab] && x.f.sheets[FV.tab].rows.some(q => fvDate(q) === day);
  const x = FV.all ? books.find(y => y.id === FV.all) : books.find(hit) || books.find(y => y.f && y.f.sheets.all.rows.some(q => String(fvDate(q)).slice(0, 7) === day.slice(0, 7))) || books[0];
  if (!x) return { x: null, b: null, s: null };
  const sh = x.f && x.f.sheets[FV.tab]; return { x, b: x.b, s: (sh && x.b.sheets.find(y => y.sheet === sh.sheet)) || null };
}
function fvSum(books, day) {   // 시트의 총액 줄(엑셀이 저장한 값)
  const { x } = fvShotSheet(books, day), s = x && x.f && x.f.sheets[FV.tab]; if (!s) return '';
  const v = n => n == null ? '-' : bxN(Math.round(n)), blank = s.rows.filter(q => q.fare == null).length, off = s.net != null && Math.abs(s.net - s.sum) > 0.5;
  return `<div class="dvs"><div><small>${x.month} ${esc(s.label)} 공급가액</small><b>${v(s.net)}</b></div><div><small>부가세</small><b>${v(s.vat)}</b></div><div><small>총액</small><b>${v(s.total)}</b></div><div><small>금액 빈 칸</small><b>${blank}건</b></div></div>${off ? `<div class="warn">합계 줄의 공급가액(${v(s.net)})이 줄마다 더한 값(${v(s.sum)})과 달라요.</div>` : ''}`;
}
function fvStrip(books, day) {
  const n = LAY ? 9 : 4, end = FV.end || kstToday(), shown = []; for (let i = n - 1; i >= 0; i--) shown.push(addDay(end, -i));
  const count = d => books.reduce((a, x) => a + (x.f && x.f.sheets[FV.tab] ? x.f.sheets[FV.tab].rows.filter(q => fvDate(q) === d).length : 0), 0);
  const btn = d => { const on = !FV.all && d === day, c = count(d); return `<button class="dvd ${on ? 'on' : ''}" data-a="fvday" data-v="${d}" aria-pressed="${on}">${Ship.md(d)}<small>${c ? c + '건' : '없음'}</small></button>`; };
  return `<div class="dvt"><button class="dvn" data-a="fvmove" data-v="-${n}" aria-label="앞 날짜">◀</button>${shown.map(btn).join('')}<button class="dvn" data-a="fvmove" data-v="${n}" aria-label="뒤 날짜">▶</button><input type="date" id="in_frday" aria-label="날짜 고르기" value="${day}">${books.map(x => `<button class="dvd ${FV.all === x.id ? 'on' : ''}" data-a="fvall" data-v="${esc(x.id)}" aria-pressed="${FV.all === x.id}">${x.month} 전체<small>${x.f && x.f.sheets[FV.tab] ? x.f.sheets[FV.tab].rows.length + '건' : '…'}</small></button>`).join('')}</div>`;
}
function fvDraw() {   // 화면을 다시 그릴 때와 장부를 새로 읽었을 때
  const box = $('frv'); if (!box || rxHold(box)) return; const books = fvBooks(), ready = SK.list && books.every(x => !x.wait || x.bad);
  const f = box.contains(document.activeElement) ? { ...document.activeElement.dataset, id: document.activeElement.id, at: rxAt() } : null;
  if (FV.all && !books.some(x => x.id === FV.all)) FV.all = '';
  const day = FV.day || (ready ? fvLast(books) : kstToday()), errs = (SK.err ? `<div class="${SK.list ? 'lb' : 'warn'}">${SK.list ? '새로 저장했는지 확인하지 못했어요' : '장부 목록을 못 불러왔어요'} · ${esc(SK.err)}</div>` : '')
    + books.filter(x => x.bad).map(x => `<div class="warn" role="alert">${x.month} 운반비 장부: ${esc(x.bad)} <button class="bt sm" data-a="fvre">다시</button></div>`).join('');
  if (SK.list && !books.length) { box.innerHTML = `${errs}<div class="cd dvc"><div class="lb">노트북이 운반비 장부를 아직 안 올렸어요.</div></div>`; return; }
  const count = k => ready ? fvRows(k, books, day).length : '…';
  const tabs = `<div class="chips" role="group" aria-label="운반비 시트">${DayBook.FR_KEYS.map(k => `<button class="fc ${k === FV.tab ? 'on' : ''}" data-a="fvtab" data-v="${k}" aria-pressed="${k === FV.tab}">${esc(fvName(k, books))} ${count(k)}</button>`).join('')}</div>`;
  const by = `<div class="chips">${[['ship', '상차일로 보기'], ['arr', '도착일로 보기']].map(([k, t]) => `<button class="bt sm ${FV.by === k ? 'bp' : ''}" data-a="fvby" data-v="${k}" aria-pressed="${FV.by === k}">${t}</button>`).join('')}</div>`;
  let cards = '<div class="cd dvc"><div class="lb" role="status">운반비 장부를 읽는 중…</div></div>', band = '';
  if (ready) {
    const rows = fvRows(FV.tab, books, day), title = FV.all ? books.find(x => x.id === FV.all).month : '';
    FV.sp = fvSpots(books); if (FV.only && !rows.some(fvSp)) FV.only = false; band = fvBand(rows, books);
    if (FV.tab === 'all') {   // 총운반비는 업체별 두 칸으로 나눠 보임
      const two = ['c1', 'c2'].map(k => [k, fvName(k, books)]), in1 = n => q => q.co.startsWith(n), rest = rows.filter(q => !two.some(([, n]) => in1(n)(q)));
      cards = two.map(([k, n]) => fvCard('split', books, day, `${n} 운반비`, rows.filter(in1(n)), title) + fvPend(k, day, books)).join('') + (rest.length ? fvCard('all', books, day, '그 밖', rest, title) : '');
    } else cards = fvCard(FV.tab, books, day, `${fvName(FV.tab, books)} 시트`, rows, title) + fvPend(FV.tab, day, books);
  }
  const shot = fvShotSheet(books, day), { b, s } = shot, name = `${shot.x ? shot.x.month + ' ' : ''}${fvName(FV.tab, books)} 원본`;
  const prev = `<div class="cd dvc" id="fvxl"><div class="dvh"><h3>${esc(name)}</h3><span class="lb">${s ? esc(s.sheet) + ' · 실제 엑셀에서 뽑은 그림' : ''}</span><span class="skb">${fullBtn('fvbig', '', !!b)}${cpBtns('fvcp', b, s)}</span></div>
  <div class="lb" role="status" id="fvmsg" ${FV.msg ? '' : 'hidden'}>${esc(FV.msg)}</div>${s && s.key && !s.fresh ? '<div class="lb">장부가 바뀌어 새 그림을 뽑는 중이에요. 앞서 뽑은 그림이에요.</div>' : ''}
  <button class="dvpic" data-a="fvbig" data-pic="${s && s.key ? esc(b.rel + '|' + s.key) : ''}" ${b ? '' : 'disabled'} aria-label="${esc(name)} 전체 보기"><span class="lb">${s && s.key ? '그림을 불러오는 중…' : b ? '그림이 아직 없어요. 누르면 장부가 열려요.' : '장부가 아직 없어요.'}</span><i>누르면 전체 보기</i></button></div>`;
  box.innerHTML = `${errs}${tabs}${fvStrip(books, day)}${by}${ready ? fvCheck(books) + fvSum(books, day) : ''}${band}${goBar('fvxl', s ? [`${shot.x.month} 운반비 › ${s.sheet} 시트`] : [])}${cards}<div class="lb">${books.map(x => x.month).join('·')} 장부를 보여요.${fvList().some(b => skWhen(b) === fvNow()) ? '' : ` ${+kstToday().slice(5, 7)}월 운반비 장부는 아직 안 올라왔어요.`} 더 지난 달은 위 [원본 엑셀]에서 볼 수 있어요.</div>${prev}`;
  if (f) { const e = f.id ? $(f.id) : [...box.querySelectorAll(`[data-a="${f.a}"]`)].find(x => x.dataset.v === f.v); if (e) { e.focus({ preventScroll: true }); rxAt(e, f.at); } }
  if (FV.see && ready && fvOn()) { FV.see = false; spSee($('frfix'), 'start'); }   // 마감 점검에서 온 때
  rxAfter(); drawCal(); xfDraw(); dvPics(); if (fvOn() && !ready) fvLoad();
}
async function fvClick(a, b) {
  const v = b.dataset.v;
  if (a === 'fvnext') { fvNext(); return; }
  if (['fvtab', 'fvday', 'fvall', 'fvby'].includes(a)) { FV.hit = ''; FV.ix = -1; }
  if (a === 'fvonly') { FV.only = !FV.only; fvDraw(); spSee($('frfix'), 'nearest'); return; }
  if (a === 'fvtab') { FV.tab = v; FV.msg = ''; fvDraw(); }
  else if (a === 'fvday') { FV.day = v; FV.all = ''; FV.msg = ''; fvDraw(); }
  else if (a === 'fvall') { FV.all = v; FV.msg = ''; fvDraw(); }
  else if (a === 'fvmove') { const e = addDay(FV.end || kstToday(), +v); FV.end = e >= kstToday() ? null : e; fvDraw(); }
  else if (a === 'fvby') { FV.by = v; FV.msg = ''; fvDraw(); }
  else if (a === 'fvre') { Object.values(FV.m).forEach(m => { m.tried = m.err = ''; m.key = ''; m.f = null; }); SK.at = 0; SK.err = ''; fvDraw(); }
  else {
    const books = fvBooks(), { b: book, s } = fvShotSheet(books, FV.day || fvLast(books)); if (!book) return;
    if (a === 'fvbig') fsFrom(b), await openXl({ full: true, rel: book.rel, sheet: s ? s.sheet : undefined });
    else if (s) await copySheet(b, book, s, SK.list, t => { FV.msg = t; const e = $('fvmsg'); if (e) { e.textContent = t; e.hidden = !t; } });
  }
}
document.addEventListener('change', e => { const t = e.target; if (!t || t.id !== 'in_frday' || !/^\d{4}-\d\d-\d\d$/.test(t.value)) return; FV.day = t.value; FV.all = ''; FV.end = t.value >= kstToday() ? null : t.value; fvDraw(); });
// ---- [장부] 일지(설계 85): 고른 날의 생산일지·업무일지를 서버의 실제 엑셀 그림으로 바로 보임. 보기만, 쓰기 없음 ----
const JL_FILES = [['d0', '생산일지'], ['d1', '업무일지']], JL_ZOOM = [1, 1.5, 2.2, 3], JL_KEEP = () => LAY ? 6 : 3;
const JL = { day: null, end: null, one: '', zoom: {}, msg: {}, pic: new Map(), view: {}, list: null, by: {} };   // one '' 나란히(폰은 생산일지) · pic 그림 지문별 · view 시험 사본 표
const jlBox = () => '<section id="jlv" class="dv" aria-label="날짜별 일지"></section>';
const jlOn = () => TAB === 'book' && BX.tab === 'jn' && !!$('jlv') && (DEMO || !!uid) && document.visibilityState !== 'hidden';
const jlShown = () => LAY && !JL.one ? JL_FILES : JL_FILES.filter(x => x[0] === (JL.one || 'd0')), jlZoom = tag => JL.zoom[tag] ?? (LAY ? 0 : 2);
function jlSheets(tag) {   // [{b, s, days}] 새로 저장한 장부부터. 해가 바뀌면 같은 이름표의 장부가 둘일 수 있음
  if (JL.list !== SK.list) { JL.list = SK.list; JL.by = {}; }
  return JL.by[tag] = JL.by[tag] || (SK.list || []).filter(b => b.tag === tag).sort((a, b) => String(b.file_at || '').localeCompare(String(a.file_at || ''))).flatMap(b => b.sheets.map(s => ({ b, s, days: DayBook.journalDays(s.sheet) })));
}
const jlAt = (tag, day) => { const l = jlSheets(tag).filter(x => x.days.includes(day)); return l.find(x => x.b.name.includes(day.slice(0, 4))) || l[0]; };   // 그 해의 파일 먼저: 옛 파일을 다시 저장해도 안 바뀜
const jlTry = (file, day) => jnOn() ? JN().rows.find(x => x.file === file && ((x.days || []).length ? x.days : [x.day]).includes(day) && x.status !== '이미 있음') : undefined;   // 노트북이 저절로 적은 것(시험이면 사본에만)
const jlBad = x => ['확인 필요', '실패'].includes(x.status) || jnLate(x), jlLast = t => JL_FILES.flatMap(([tag]) => jlSheets(tag).flatMap(x => x.days)).filter(d => d <= t).reduce((a, b) => a > b ? a : b, '');
function jlMark(day) {   // 날짜 단추 아래 글: [글, 색]
  const n = JL_FILES.filter(([tag]) => jlAt(tag, day)), t = JL_FILES.map(([, f]) => jlTry(f, day)).filter(Boolean);
  return n.length === 2 ? ['원본', 'ok'] : t.some(jlBad) ? ['확인 필요', 'am'] : n.length ? [`${n[0][1]}만`, 'ok'] : t.some(x => x.status === '사본만') ? ['시험 사본', 'am'] : t.length ? [stWord(t[0].status), 'am'] : ['없음', ''];
}
const jlN = () => LAY ? 9 : 3, jlEnd = day => JL.end || (day <= addDay(kstToday(), -jlN()) ? addDay(day, jlN() - 1) : kstToday());   // 날짜 줄의 마지막 날. 고른 날이 늘 줄 안에 보이게
function jlStrip(day, seg) {
  const n = jlN(), end = jlEnd(day), shown = []; for (let i = n - 1; i >= 0; i--) shown.push(addDay(end, -i));
  return `<div class="dvt"><button class="dvn" data-a="jlmove" data-v="-${n}" aria-label="앞 날짜">◀</button>${shown.map(d => { const [t, c] = SK.list ? jlMark(d) : ['…', '']; return `<button class="dvd ${d === day ? 'on' : ''}" data-a="jlday" data-v="${d}" aria-pressed="${d === day}">${Ship.md(d)}<small class="jl${c}">${esc(t)}</small></button>`; }).join('')}<button class="dvn" data-a="jlmove" data-v="${n}" aria-label="뒤 날짜">▶</button>${LAY ? '' : '</div><div class="jlr">'}<input type="date" id="in_jlday" aria-label="날짜 고르기" value="${day}">${seg}</div>`;
}
function jlCard(tag, file, day) {
  const x = jlAt(tag, day), l = jlSheets(tag), name = `일일${file}`, t = x ? null : jlTry(file, day), again = v => `<button class="bt sm" data-a="jlre" data-v="${v}">다시</button>`; let chip = '', meta = '', size = '', btn = '', body = '';
  if (x) {
    const { b, s } = x, id = s.key ? b.rel + '|' + s.key : '', p = JL.pic.get(id), z = jlZoom(tag); chip = '<span class="chip ok">원본</span>'; meta = `${esc(s.sheet)}${b.file_at ? ` · ${tm(b.file_at)} 저장` : ''}`;
    size = `<span class="xlz" role="group" aria-label="${name} 크기"><button class="pvn" data-a="jlz" data-v="${tag}-" aria-label="작게" ${z ? '' : 'disabled'}>−</button><button class="pvn" data-a="jlz" data-v="${tag}+" aria-label="크게" ${z < JL_ZOOM.length - 1 ? '' : 'disabled'}>+</button></span>`; btn = `${ceBtn('cejl', tag, b.has)}${cpBtns('jlcp', b, s)}${fullBtn('jlbig', tag)}${openBtn('book', b.rel, '노트북 엑셀로 열기')}`;
    body = !s.key ? `<div class="${s.why ? 'warn' : 'lb'}">${s.why ? `그림이 없어요: ${esc(s.why)}` : '노트북이 이 시트의 그림을 뽑는 중이에요. 몇 분 뒤 저절로 보여요.'}</div>`
      : `${s.fresh ? '' : `<div class="warn">${s.why ? `새 그림을 못 뽑았어요: ${esc(s.why)}` : '일지가 바뀌어서 새 그림을 뽑는 중이에요.'} 아래는 앞서 뽑은 그림이에요${s.at ? `(${tm(s.at)})` : ''}.</div>`}${p && p.err ? `<div class="warn" role="alert">그림을 못 불러왔어요 · ${esc(p.err)}</div>${again(tag)}` : `<div class="jlpic" data-pic="${esc(id)}" data-t="${tag}" style="--z:${JL_ZOOM[z]}" tabindex="0" role="img" aria-label="${name} ${esc(s.sheet)} 엑셀 그림"><span class="lb">그림을 불러오는 중…</span></div>`}`;
  } else if (t) {
    const why = (t.reasons || []).map(r => `<div>${esc(r)}</div>`).join(''), has = t.view && ['사본만', '들어감'].includes(t.status), v = JL.view[t.id]; meta = esc(t.sheet || '');
    chip = `<span class="chip am">${esc(t.status === '사본만' ? '시험 사본' : stWord(t.status))}</span>`; btn = has ? `<button class="bt" data-a="jlfull" data-v="${esc(t.id)}">전체 보기</button>` + dayBtn(t, 'jltry', '엑셀 사본 받기 · 자세히', '') : ''; if (['확인 필요', '실패', '사본만', '대기'].includes(t.status)) btn += dayBtn(t, 'jnr', '다시 해 보기', '');
    body = `<div class="warn">${t.status === '사본만' ? '<b>원본 일지에는 아직 없어요.</b> 노트북이 시험으로 사본에만 적은 모습이에요.' : t.status === '들어감' ? '원본에 적었어요. 새 그림이 올라올 때까지 적은 직후의 표를 보여요.' : jlBad(t) ? '<b>이 날 일지를 저절로 못 적었어요.</b>' : '이 날 일지는 노트북이 적을 차례예요.'}${why}</div>`
      + (!has ? '' : v && v.err ? `<div class="warn" role="alert">표를 못 불러왔어요 · ${esc(v.err)}</div>${again(tag)}` : v && v.v && v.at === t.updated_at ? v.v.map(putTable).join('') || '<div class="lb">노트북이 표를 아직 안 올렸어요.</div>' : `<div class="lb" data-try="${esc(t.id)}" role="status">표를 불러오는 중…</div>`);
  } else {
    const prev = l.flatMap(y => y.days).filter(d => d < day).reduce((a, b) => a > b ? a : b, '');
    body = !l.length ? '<div class="lb">노트북이 이 일지를 아직 안 올렸어요.</div>' : `<div class="lb">이 날 일지가 없어요.${D.jnBad ? ' 저절로 적는 상태도 못 읽었어요.' : ''}</div>${prev ? `<button class="bt sm" data-a="jlday" data-v="${prev}">앞 일지 보기 · ${Ship.md(prev)}</button>` : ''}`;
  }
  const rest = l.filter(y => !y.days.length), more = rest.length ? `<select class="jlx" data-jlx="${tag}" aria-label="${name}의 날짜 없는 시트"><option value="">날짜 없는 시트 ${rest.length}개</option>${rest.map((y, i) => `<option value="${i}">${esc(y.s.sheet)}</option>`).join('')}</select>` : '';
  return `<div class="cd dvc jlc" data-t="${tag}"><div class="dvh"><h3>${name}</h3>${chip}<span class="lb">${meta}</span>${size}</div>${btn || more ? `<div class="skb jlb">${btn}${more}</div>` : ''}<div class="lb" role="status" id="jlmsg_${tag}" ${JL.msg[tag] ? '' : 'hidden'}>${esc(JL.msg[tag] || '')}</div>${body}</div>`;
}
function jlLate(last, day) {   // 마지막 원본 뒤로 시험 사본에만 있는 날
  const d = [...new Set(jnOn() ? JN().rows.filter(x => x.status === '사본만').flatMap(x => x.days || [x.day]) : [])].filter(x => x > last && x <= kstToday() && JL_FILES.some(([tag]) => !jlAt(tag, x))).sort(); if (!d.length || d.includes(day)) return '';   // 그 날을 보고 있으면 칸 안에 적혀 있음
  return `<div class="warn jlw"><span><b>${d.length > 3 ? `${Ship.md(d[0])}부터 ${d.length}일치` : d.map(x => Ship.md(x)).join(', ')} 일지는 시험 사본에만 있어요.</b> 원본 엑셀에는 아직 안 적었어요.</span><button class="bt sm" data-a="jlday" data-v="${d.at(-1)}">${Ship.md(d.at(-1))} 보기</button></div>`;
}
function jlDraw() {   // 화면을 다시 그릴 때와 목록·그림이 새로 왔을 때
  const box = $('jlv'); if (!box) return; const a = document.activeElement, f = box.contains(a) ? { ...a.dataset, id: a.id } : null, at = {}; box.querySelectorAll('.jlpic').forEach(e => { at[e.dataset.pic] = e.scrollLeft; });
  const last = jlLast(kstToday()), day = JL.day || last || kstToday(), one = JL.one || (LAY ? '' : 'd0');
  const err = SK.err ? `<div class="${SK.list ? 'lb' : 'warn'}" role="alert">${SK.list ? '새로 저장했는지 확인하지 못했어요' : '장부 목록을 못 불러왔어요'} · ${esc(SK.err)}</div>${bxRe}` : '';
  const seg = `<div class="dys jls" role="group" aria-label="볼 일지">${[...(LAY ? [['', '나란히']] : []), ...JL_FILES].map(([k, n]) => `<button data-a="jlone" data-v="${k}" class="${k === one ? 'on' : ''}" aria-pressed="${k === one}">${n}</button>`).join('')}</div>`;
  box.innerHTML = `${err}${jlStrip(day, seg)}${SK.list ? `${jlLate(last, day)}<div class="dvg">${jlShown().map(([tag, n]) => jlCard(tag, n, day)).join('')}</div>` : SK.err ? '' : '<div class="cd dvc"><div class="lb" role="status">일지를 불러오는 중…</div></div>'}`;
  jlPut(); box.querySelectorAll('.jlpic').forEach(e => { if (at[e.dataset.pic]) e.scrollLeft = at[e.dataset.pic]; });
  if (f) { const e = f.id ? $(f.id) : f.pic ? [...box.querySelectorAll('.jlpic')].find(x => x.dataset.pic === f.pic) : [...box.querySelectorAll(`[data-a="${f.a}"]`)].find(x => x.dataset.v === f.v && !x.disabled); if (e) e.focus({ preventScroll: true }); }
  drawCal(); xfDraw(); if (jlOn()) { jlPics(); jlViews(); }
}
function jlPut() {   // 들고 있는 그림을 자기 자리에 붙임
  document.querySelectorAll('#jlv .jlpic').forEach(e => { const p = JL.pic.get(e.dataset.pic); if (p && p.c && p.c.parentNode !== e) { e.innerHTML = ''; e.append(p.c); } });
}
async function jlPics() {   // 화면에 있는 것만 받음. 지문이 같으면 다시 안 받고, 최근 것만 남김(폰 메모리)
  const want = [...document.querySelectorAll('#jlv .jlpic')].map(e => e.dataset.pic);
  for (const id of want) { const p = JL.pic.get(id); if (p) { JL.pic.delete(id); JL.pic.set(id, p); } }
  await Promise.all(want.filter(id => !JL.pic.has(id)).map(async id => {
    const p = {}, i = id.indexOf('|'); JL.pic.set(id, p);
    try { const doc = await shotPdf(id.slice(0, i), id.slice(i + 1)); try { p.c = await pdfShot(doc, LAY ? 2000 : 1500, LAY ? 12e6 : 6e6); } finally { doc.destroy(); } jlPut(); }
    catch (e) { p.err = (e && e.message) || String(e); if ([...document.querySelectorAll('#jlv .jlpic')].some(x => x.dataset.pic === id)) jlDraw(); else JL.pic.delete(id); }
  }));
  const here = new Set([...document.querySelectorAll('#jlv .jlpic')].map(e => e.dataset.pic)); for (const [id, p] of [...JL.pic]) { if (JL.pic.size <= JL_KEEP()) break; if (!here.has(id) && (p.c || p.err)) { JL.pic.delete(id); if (p.c) p.c.width = p.c.height = 0; } }   // 너비 0 = 그림 메모리를 바로 돌려줌
}
async function jlViews() {   // 시험 사본 표
  for (const e of document.querySelectorAll('#jlv [data-try]')) {
    const id = e.dataset.try, t = JN().rows.find(x => x.id === id); if (!t || (JL.view[id] && JL.view[id].busy === t.updated_at)) continue; const v = JL.view[id] = { busy: t.updated_at };
    API.journalView(id).then(r => { v.v = Object.values((r && r.view) || {}); v.at = t.updated_at; }, x => { v.err = (x && x.message) || String(x); }).then(() => { v.busy = ''; if (JL.view[id] === v && $('jlv')) jlDraw(); });
  }
}
async function jlClick(a, b) {
  const v = b.dataset.v;
  if (a === 'jlday') { JL.msg = {}; const end = jlEnd(JL.day || jlLast(kstToday()) || kstToday()); JL.end = v > end || v <= addDay(end, -jlN()) ? v : end; JL.day = v; jlDraw(); }
  else if (a === 'jlmove') { const e = addDay(jlEnd(JL.day || jlLast(kstToday()) || kstToday()), +v), t = kstToday(); JL.end = e > t ? t : e; jlDraw(); }
  else if (a === 'jlone') { JL.one = v; jlDraw(); }
  else if (a === 'jlz') { const tag = v.slice(0, 2), z = JL.zoom[tag] = Math.max(0, Math.min(JL_ZOOM.length - 1, jlZoom(tag) + (v[2] === '+' ? 1 : -1))), c = b.closest('.jlc'), p = c.querySelector('.jlpic'); if (p) p.style.setProperty('--z', JL_ZOOM[z]); c.querySelectorAll('[data-a=jlz]').forEach((x, i) => { x.disabled = i ? z === JL_ZOOM.length - 1 : !z; }); }
  else if (a === 'jlfull') { const x = JN().rows.find(y => y.id === v); fsFrom(b); if (x) await openPutView(null, x, true); else await refresh(); }
  else if (a === 'jltry') { const x = JN().rows.find(y => y.id === b.dataset.d); if (x) await openPutView(null, x); else await refresh(); }
  else {
    const tag = a === 'jlcp' ? b.closest('.jlc').dataset.t : v, day = JL.day || jlLast(kstToday()), x = jlAt(tag, day);
    if (a === 'jlre') { if (x && x.s.key) JL.pic.delete(x.b.rel + '|' + x.s.key); for (const k of Object.keys(JL.view)) if (JL.view[k].err) delete JL.view[k]; jlDraw(); }
    else if (!x) return; else if (a === 'jlbig') fsFrom(b), await openXl({ full: true, rel: x.b.rel, sheet: x.s.sheet });
    else await copySheet(b, x.b, x.s, SK.list, t => { JL.msg[tag] = t; const e = $('jlmsg_' + tag); if (e) { e.textContent = t; e.hidden = !t; } });
  }
}
document.addEventListener('change', async e => {
  const t = e.target; if (!t) return;
  if (t.id === 'in_jlday' && /^\d{4}-\d\d-\d\d$/.test(t.value)) { JL.day = t.value; JL.msg = {}; JL.end = t.value > kstToday() ? null : t.value; jlDraw(); }
  else if (t.dataset && t.dataset.jlx && t.value !== '') { const x = jlSheets(t.dataset.jlx).filter(y => !y.days.length)[+t.value]; t.value = ''; if (x) await openXl({ rel: x.b.rel, sheet: x.s.sheet }); }
});
// ---- [장부] 탭 1단계(설계 72): 서버에 올라온 생산일보 엑셀을 그대로 읽어 제품·줄로 보임. 보기만, 쓰기 없음 ----
const BX_TABS = [   // [열쇠, 이름, 보일지, 확인할 것 수]. 위 = 적는 칸·자동 입력, 아래 = 장부(설계 87)
  ['sum', '총괄표', () => true, () => 0], ['make', '생산', () => true, () => dayStuck().length + dayShort().length + fixDays().length], ['in', '입고', () => D.jnBad || jnOn(), () => inqN()], ['out', '출고', () => true, () => plStuck().length], ['fr', '운반비', () => true, () => frStuck().length], ['jn', '일지', () => true, () => jnStuck().length], ['raw', '원료총괄표', () => true, () => 0], ['real', '원재료-실사용계산', () => true, () => 0], ['etc', '기타', () => true, () => 0]];   // 차례와 이름은 준이 정함(설계 114·120)
const BX_N = 22;
const BX = { tab: 'make', mk: 'date', co: 'a', open: false, sel: { a: '', b: '' }, fac: {}, all: false, more: false, q: '', y: 0, bk: {} };   // open 폰에서 제품 하나를 보는 중 · sel 'd:이름'(분말)·'w:이름'(액상)·'o:시트'(총괄표에 없음) · bk 회사별 읽은 장부
const bxCos = () => [['a', bookShort((putCfg().companies || [])[0] || '첫 회사')], ...(book2() ? [['b', bookShort(book2().name)]] : [])];
const bxTag = () => BX.co === 'b' ? 'b2' : 'a2', bxName = () => (bxCos().find(x => x[0] === BX.co) || bxCos()[0])[1];
const bookView = () => !LAY && TAB === 'book' && BX.tab === 'make' && BX.mk === 'item' && BX.open && !!BX.sel[BX.co];
const bxOn = () => TAB === 'book' && !!$('bkb') && (DEMO || !!uid) && document.visibilityState !== 'hidden';
const bxKey = b => [b.rel, ...['a2', 'b2'].map(t => (skFind(t).b || {}).file_at || '')].join('|');   // 이어진 다른 회사 장부만 바뀌어도 다시 읽음
const bxN = v => v == null || v === '' ? '' : Number(v).toLocaleString('ko-KR', { maximumFractionDigits: 3 });
const bxDay = d => (d.slice(0, 4) === kstToday().slice(0, 4) ? '' : `'${d.slice(2, 4)} `) + Ship.md(d);
// ---- 고친 곳(설계 83): 노트북이 원본 장부에서 고친 칸의 보고. 엑셀에는 밝은 민트색과 메모로 표시돼 있음 ----
const MK = { open: false, n: 20, busy: false };
async function loadMarks() { try { const r = await API.marks(); D.mk = { unseen: +r.unseen || 0, rows: r.rows || [] }; } catch (e) { D.mk = D.mk || { unseen: 0, rows: [] }; } }   // SQL 044 없음 포함: 나머지 화면은 그대로
const mkOf = () => D.mk || { unseen: 0, rows: [] }, mkDay = at => { const t = Date.parse(at); return isNaN(t) ? '' : new Date(t + 9 * 3600e3).toISOString().slice(0, 10); }, mkBook = rel => String(rel || '').split('\\').pop().replace(/\.xlsx$/i, '');
const mkHome = () => mkOf().unseen ? `<button class="cd fst on" id="mkhome" data-a="mkgo"><b>장부에서 고친 곳 ${mkOf().unseen}칸</b><span class="fw"><span class="lb">무엇이 바뀌었는지 보기</span></span></button>` : '';
function mkBox() {   // [장부] 맨 위. 고친 것이 없으면 ''
  const { unseen, rows } = mkOf(); if (!rows.length) return ''; let day = '';
  const row = x => { const d = mkDay(x.at), h = d === day ? '' : `<h3 class="mkd">${d ? Ship.md(d) : ''}</h3>`; day = d;
    return `${h}<div class="mkr"><div class="mkt"><div><b>${esc(x.sheet)} ${esc(x.cell)}</b>${x.seen || MK.open ? '' : ' <span class="chip am">새것</span>'} <span class="lb">${esc(mkBook(x.rel))}</span></div><div class="mkv"><span>${esc(x.was)}</span> → <b>${esc(x.now)}</b></div><div class="lb">${esc(x.why)} · ${tm(x.at)}${x.memo === false ? ' · 이 칸은 댓글이 있어 색만 칠했어요' : ''}</div></div><button class="bt sm" data-a="mkxl" data-v="${esc(x.key)}">장부 보기</button></div>`; };
  return `<details class="cd" id="mkbox" ${MK.open ? 'open' : ''}><summary><b>고친 곳</b>${unseen ? `<span class="chip am">안 본 것 ${unseen}칸</span>` : `<span class="lb">최근 ${rows.length}칸</span>`}</summary>${MK.open ? `<div class="lb">엑셀에는 <span class="mint">밝은 민트색</span>으로 칠하고 칸 메모에 앞뒤 값을 적어 두었어요. 칸 자리는 고칠 때의 것이라 뒤에 줄이 늘면 달라질 수 있어요.</div>${rows.slice(0, MK.n).map(row).join('')}${rows.length > MK.n ? `<button class="bt" data-a="mkmore">더 보기 (${rows.length - MK.n}칸)</button>` : ''}` : ''}</details>`;
}
async function mkSeen() {   // 목록이 펼쳐져 화면에 나온 것까지만 본 것으로
  const { unseen, rows } = mkOf(); if (!unseen || !rows.length || MK.busy) return; MK.busy = true;
  try { await API.marksSeen(rows[0].at); await loadMarks(); const e = document.querySelector('#mkbox summary .chip'); if (e && !mkOf().unseen) { e.className = 'lb'; e.textContent = `최근 ${mkOf().rows.length}칸`; } } catch (e) {} finally { MK.busy = false; }   // 못 적으면 다음에 또 '안 본 것'으로 나옴
}
function mkClick(a, b) {
  if (a === 'mkgo') { MK.open = true; MK.n = 20; go('book'); const e = document.querySelector('#mkbox summary'); if (e) e.focus({ preventScroll: true }); mkSeen(); return; }
  if (a === 'mkmore') { MK.n += 40; render(); return; }
  if (a === 'mkxl') { const x = mkOf().rows.find(y => y.key === b.dataset.v); if (x) return openXl({ rel: x.rel, sheet: x.sheet }); }
}
document.addEventListener('toggle', e => { if (e.target.id !== 'mkbox' || e.target.open === MK.open) return; MK.open = e.target.open; MK.n = 20; render(); const s = document.querySelector('#mkbox summary'); if (s) s.focus({ preventScroll: true }); if (MK.open) mkSeen(); }, true);
const bxBar = () => BX_TABS.filter(x => x[2]()).map(([k, n, , c]) => { const m = c(); return `<button class="fc ${k === BX.tab ? 'on' : ''}" data-a="bxtab" data-v="${k}" aria-pressed="${k === BX.tab}">${n.replace('-', '-<wbr>')}${m ? ` <span class="nb nbw" aria-label="확인할 것 ${m}">${m}</span>` : ''}</button>`; }).join('');
function bxFix() { if (!bxCos().some(x => x[0] === BX.co)) BX.co = 'a'; if (!BX_TABS.some(x => x[0] === BX.tab && x[2]())) BX.tab = 'make'; }   // 설정에서 꺼진 것을 보고 있었으면 생산으로
function bookGo(k) {   // 홈·대기에서 [장부]의 그 자리로. 확인할 것이 든 묶음은 펼쳐 둠
  const f = { fr: 'fr', pl: 'pl', jn: 'jn' }[k]; BX.tab = k === 'pl' ? 'out' : k; BX.mk = 'date'; if (f) FOLD[f] = { open: true, bad: 0 }; go('book');
}
function inFiles(each) {   // 입고 종류마다 그 입고가 적히는 원본(설계 92). 이름이 맞는 시트가 없으면 총괄(종합) 시트, 그것도 없으면 첫 시트: 딴 품목 시트를 그 품목인 것처럼 열지 않게
  const k = inKd(), nm = t => String(t || '').normalize('NFC').replace(/\s/g, ''), it = nm(GI.item);
  const sh = (tag, f) => { const b = skAll(tag)[0], s = b && (b.sheets.find(x => f(nm(x.sheet))) || b.sheets.find(x => /^재고총괄$|목록\(종합\)/.test(nm(x.sheet))) || b.sheets[0]); return s ? s.sheet : undefined; };
  const jn = { tag: 'd0', name: '일일생산일지' }, mk = f => each('2', '생산일보', c => sh(c + '2', f)), box = (tag, name, f) => ({ tag, name, sheet: sh(tag, f) });
  if (k === '지대') return { items: [box('i0', '지대및액상입고대장', t => t === '지대입고대장'), jn], def: 'i0' };
  if (k === '액상') return { items: [box('i0', '지대및액상입고대장', t => t.startsWith(/방청제/.test(it) ? '철근방청제' : /코팅재/.test(it) ? '코팅재' : '프라이머')), ...mk(t => t === '재고총괄'), jn], def: 'i0' };
  if (k === '원료') return { items: [box('i1', '원료총괄표', t => it ? t === '당진-' + it || t.startsWith(`당진-${it}(`) : t === '재고총괄'), jn, { tag: 'i5' }], def: 'i1' };
  if (k === '비닐') return { items: [box('i2', '비닐류 재고 현황', t => { const n = /튜브/.test(it) ? '튜브' : /상부|상판/.test(it) ? '상판' : /하부|바닥/.test(it) ? '바닥' : ''; return n ? t === n + '(당진)' : /목록\(종합\)/.test(t); }), jn], def: 'i2' };
  if (k === '바탕조정재') return { items: [...mk(t => /(^|-)바탕조정재$/.test(t)), jn], def: inBook(inWho(GI.item)) || 'a2' };
  return { items: [jn], def: 'd0' };
}
const bxFiles = k => () => {   // 단추마다 붙일 원본 엑셀(설계 91). 아직 안 올라온 것은 회사 이름으로 알림
  const cos = bxCos(), each = (n, t, sheet) => cos.map(([c, nm]) => ({ tag: c + n, name: `${nm} ${t}`, sheet: sheet && sheet(c) }));
  if (k === 'sum') return { items: each('2', '생산일보', c => (smAt(c).s || {}).sheet), def: (SM.co || 'a') + '2' };
  if (k === 'etc') return { items: each('2', '생산일보'), def: 'a2' };
  if (k === 'real') return { items: [{ tag: 'i6', name: '실제 원료 재고 장부', sheet: (smAt('r').s || {}).sheet }], def: 'i6' };
  if (k === 'raw') return { items: RM_BOOKS.map(([t, n]) => ({ tag: t, name: n() + ' 재고', sheet: (smAt(t).s || {}).sheet })), def: SM.raw };
  if (k === 'out') return { items: [...each('0', '출고내역'), ...cos.map(([c]) => ({ tag: c + '1' })), { tag: 'p' }], def: 'a0' };
  if (k === 'fr') { const { b, s } = fvShotSheet(fvBooks(), FV.day || fvLast(fvBooks()) || kstToday()); return { items: FV_BOOKS.map(t => b && b.tag === t ? { tag: t, rel: b.rel, sheet: s ? s.sheet : undefined } : { tag: t }), def: b ? b.tag : 'f0' }; }
  if (k === 'in') return inFiles(each);
  if (k === 'jn') { const day = JL.day || jlLast(kstToday()) || kstToday(); return { items: JL_FILES.map(([t, f]) => { const x = jlAt(t, day); return { tag: t, name: '일일' + f, rel: (x ? x.b : skAll(t).find(b => xcYm(b)[0] === +day.slice(0, 4)) || {}).rel, sheet: x ? x.s.sheet : undefined }; }), def: JL.one || 'd0' }; }
  const mx = BX.mk !== 'item' && mxAt(); if (mx) return { items: each('2', '생산일보', c => c === mx.co ? mx.sheet : undefined), def: mx.co + '2' };   // 생산: 미리보기가 보고 있는 장부·시트(설계 99)
  const item = BX.mk === 'item', m = item && BX.bk[bxTag()], it = m && m.s && BX.sel[BX.co] && bxItem(m), p = it && bxPlace(it); return { items: each('2', '생산일보', c => p && c === BX.co ? p.sheet : undefined), def: item ? bxTag() : 'a2' };
};
function renderBook() {
  if (bookView()) return '<div id="bkb"></div>'; const k = BX.tab, box = '<div id="bkb"></div>';
  const how = `<div class="dys bxk" role="group" aria-label="생산 보는 법">${[['date', '날짜별'], ['item', '제품별']].map(([v, n]) => `<button data-a="bxmk" data-v="${v}" class="${v === BX.mk ? 'on' : ''}" aria-pressed="${v === BX.mk}">${n}</button>`).join('')}</div>`;
  return `${mkBox()}<div class="chips intabs" id="intabs" role="group" aria-label="장부 고르기">${bxBar()}</div>${k === 'raw' ? '<section class="cd in0" id="rpv" aria-label="월말 PDF 비교" hidden></section>' : ''}${k === 'in' && mpView() ? mpBar() : k === 'in' && vcView() ? vcBar() : xfBar(k, bxFiles(k))}${['make', 'sum'].includes(k) ? `<div id="npedits">${npEdits()}</div>` : ''}${k === 'make' ? how + (BX.mk === 'item' ? box : dayCard()) : k === 'in' ? inCard() : ['sum', 'raw', 'real', 'etc'].includes(k) ? box : (k === 'out' ? plCard() : k === 'fr' ? frCard() : jnCard()) + box}`;
}
const bxSeg = () => bxCos().length < 2 ? '' : `<div class="dys" role="group" aria-label="회사">${bxCos().map(([k, n]) => `<button data-a="bxco" data-v="${k}" class="${k === BX.co ? 'on' : ''}" aria-pressed="${k === BX.co}">${esc(n)}</button>`).join('')}</div>`;
const bxRe = '<button class="bt sm" data-a="bxre">다시</button>';
function bxDraw() {   // 화면을 다시 그릴 때와 장부를 새로 읽었을 때
  const box = $('bkb'); if (!box) return; const f = box.contains(document.activeElement) ? document.activeElement : null, fd = f && { ...f.dataset }, old = box.querySelector('.scr'), y = old ? old.scrollTop : null;
  if (BX.tab === 'out') { if (!$('dvbox') || !box.contains($('dvbox'))) box.innerHTML = dvBox(); dvDraw(); } else if (BX.tab === 'fr') { if (!$('frv') || !box.contains($('frv'))) box.innerHTML = fvBox(); fvDraw(); } else if (BX.tab === 'jn') { if (!$('jlv') || !box.contains($('jlv'))) box.innerHTML = jlBox(); jlDraw(); } else if (['sum', 'raw', 'real', 'etc'].includes(BX.tab)) { const rr = BX.tab === 'real'; if (!$('smv') || rr !== !!$('rrt')) box.innerHTML = `${rr ? '<section id="rrt" class="dv" aria-label="하루 생산과 원료 소모"></section>' : ''}<section id="smv" class="dv" aria-label="${{ raw: '원재료 총괄', real: '실제 원료 재고 장부 그림', etc: '고른 엑셀 그림' }[BX.tab] || '재고 총괄표'}"></section>`; if (rr) rrDraw(); smDraw(); if (BX.tab === 'raw') { rpDraw(); if (rpStale()) rpList(); } } else box.innerHTML = bxDayHtml();
  const now = box.querySelector('.scr'); if (now && y != null) now.scrollTop = y;
  if (fd && fd.a) { const e = [...box.querySelectorAll(`[data-a="${fd.a}"]`)].find(x => x.dataset.v === fd.v); if (e) e.focus({ preventScroll: true }); }
  if (f && f.id === 'in_bxq') { const e = $('in_bxq'), n = f.selectionStart; if (e) { e.focus({ preventScroll: true }); try { e.setSelectionRange(n, n); } catch (x) {} } }
  xfDraw(); if (bxOn()) bxLoad();
}
async function bxLoad(age = SK_AGE) {   // 목록은 오래됐을 때만, 엑셀은 저장한 때가 바뀌었을 때만
  if (!bxOn()) return; if (skStale(age)) { await skList(); Object.values(BX.bk).forEach(m => { m.bad = ''; }); if ($('bkb')) bxDraw(); return; }
  if (BX.tab === 'fr') await fvLoad(age); if (BX.tab !== 'make' || !SK.list) return; const tag = bxTag();
  if (await bkRead(tag) && $('bkb') && BX.tab === 'make' && bxTag() === tag) { bxDraw(); drawHead(); }
}
function bkRead(tag) {   // 생산일보 한 권 읽기. 새로 읽었거나 실패했으면 true. [장부] 탭과 홈 재고가 함께 씀
  const { b } = skFind(tag); if (!b || !b.has) return Promise.resolve(false);
  const m = BX.bk[tag] = BX.bk[tag] || { key: '', bad: '', busy: '', err: '', b: null, book: null, s: null, rows: new Map() }, key = bxKey(b); if ([m.key, m.bad].includes(key)) return Promise.resolve(false); if (m.busy === key) return m.p; m.busy = key;
  return m.p = (async () => {
    try {
      const nm = t => String(t).normalize('NFC').replace(/\s/g, ''), book = await xlBook(b); await new Promise(r => setTimeout(r, 0));   // 읽기 전에 화면이 먼저 그려지게
      const s = await BookRead.join(BookRead.stock(book), async f => { const l = SK.list.filter(x => nm(x.name) === nm(f) && x.has && x.tag !== 'x'); return l.length === 1 ? xlBook(l[0]) : null; });
      if (m.busy === key) Object.assign(m, { key, b, book, s, err: '', bad: '', rows: new Map(), others: null });
    } catch (e) { if (m.busy === key) { m.err = (e && e.message) || String(e); m.bad = key; } }
    if (m.busy !== key) return false; m.busy = ''; return true;
  })();
}
function bxRows(m, sheet) { if (!m.rows.has(sheet)) m.rows.set(sheet, BookRead.rows(m.book, sheet)); return m.rows.get(sheet); }
function bxItem(m) {   // 고른 제품 → {name, u, kg, places: [{f, v, sheet}], link}
  const k = BX.sel[BX.co], n = k.slice(2), S = m.s;
  if (k[0] === 'o') return m.book.names.includes(n) ? { name: n, u: '', kg: false, places: [{ f: '', v: null, sheet: n }] } : null;
  if (k[0] === 'w') { const w = S.wet.find(x => x.name === n); return w && { ...w, places: w.sheet ? [{ f: '', v: w.v, sheet: w.sheet }] : [] }; }
  const d = S.dry.find(x => x.name === n); return d && { ...d, u: 'kg', kg: true, places: d.fs.filter(x => x.sheet && (x.v || (bxRows(m, x.sheet) || { rows: [] }).rows.length)) };
}
const bxPlace = (it, k = BX.co + BX.sel[BX.co]) => it.places.find(x => x.sheet === BX.fac[k]) || it.places.slice().sort((a, b) => (b.v || 0) - (a.v || 0))[0] || null;
function bxDayHtml() {
  const tag = bxTag(), { b } = skFind(tag), m = BX.bk[tag], S = m && m.s; let st = '';
  if (SK.err) st += `<div class="${SK.list ? 'lb' : 'warn'}">${SK.list ? '새로 저장했는지 확인하지 못했어요' : '장부 목록을 못 불러왔어요'} · ${esc(SK.err)}</div>${bxRe}`; else if (!SK.list) st += '<div class="lb">장부를 불러오는 중…</div>';
  else if (!b) st += '<div class="lb">노트북이 이 회사 생산일보를 아직 안 올렸어요.</div>'; else if (!b.has) st += `<div class="warn">${esc(b.why || '엑셀 파일이 아직 안 올라왔어요.')}</div>`;
  if (m && m.err) st += `<div class="warn" role="alert">${esc(m.err)}${S ? ' · 아래는 앞서 읽은 장부예요.' : ''}</div><div class="bxe">${bxRe}${b ? '<button class="bt sm" data-a="bxshot" data-v="재고총괄">엑셀 모양으로 보기</button>' : ''}</div>`;
  else if (b && b.has && (!m || m.key !== bxKey(b))) st += `<div class="lb">${S ? '새로 저장한 장부를 읽는 중…' : '장부를 읽는 중…'}</div>`;
  if (!S) return `<div class="cd bxs">${bxSeg()}<div role="status">${st}</div></div>`;
  const line = `<div class="bxst"><b>${tm(m.b.file_at)}에 저장한 장부</b><span class="lb">${esc(m.b.name)} · 보기만 해요</span></div>${st ? `<div role="status" class="bxe">${st}</div>` : ''}`;
  if (LAY && !BX.sel[BX.co]) BX.sel[BX.co] = 'd:' + S.dry[0].name;
  if (bookView()) return bxOne(m);
  const left = `<div class="cd bxl ${LAY ? 'scr' : ''}">${bxSeg()}<input id="in_bxq" autocomplete="off" aria-label="제품 찾기" placeholder="제품 앞글자 (레, v)" value="${esc(BX.q)}"><div id="bxlist">${bxListOf(m)}</div></div>`;
  return LAY ? `${line}<div class="bxg">${left}${bxOne(m)}</div>` : line + left;
}
function bxListOf(m) {
  const S = m.s, cur = BX.sel[BX.co], hit = n => !BX.q.trim() || nameRank(n, BX.q) < 9, V = (v, u) => v ? `${bxN(v)}<i>${u}</i>` : '-';
  const row = (k, n, v, u, sub) => `<button class="pi ${k === cur && LAY ? 'on' : ''} ${v ? '' : 'z'}" data-a="bxsel" data-v="${esc(k)}" ${k === cur && LAY ? 'aria-current="true"' : ''}><span>${esc(n)}</span><b>${V(v, u)}</b>${sub ? `<em>${sub}</em>` : ''}</button>`;
  const d = S.dry.filter(x => hit(x.name)).map(x => { const l = x.fs.filter(f => f.v); return row('d:' + x.name, x.name, x.v, 'kg', [l.length > 1 ? l.map(f => `${esc(f.f)} ${bxN(f.v)}`).join(' · ') : '', x.odd ? '<span class="am">공장을 더한 값과 합계 칸이 달라요</span>' : ''].filter(Boolean).join('<br>')); });
  const w = S.wet.filter(x => hit(x.name)).map(x => row('w:' + x.name, x.name, x.v, x.u, x.link ? x.lost ? '<span class="am">이어진 장부를 못 읽어 저장된 값이에요</span>' : '다른 회사 장부와 이어진 값' : ''));
  const o = BX.more || BX.q.trim() ? (m.others = m.others || BookRead.others(m.book, S.used)).filter(hit).map(n => `<button class="pi z ${'o:' + n === cur && LAY ? 'on' : ''}" data-a="bxsel" data-v="${esc('o:' + n)}"><span>${esc(n)}</span><b></b></button>`) : [];
  return `${d.length ? `<div class="pg"><b>1. 분말제품</b><span>${S.total == null || BX.q.trim() ? '' : `총 합계 ${bxN(S.total)} kg`}</span></div>${d.join('')}` : ''}${w.length ? `<div class="pg"><b>2. 액상제품</b><span>개수</span></div>${w.join('')}` : ''}${BX.q.trim() ? (o.length ? `<div class="pg"><b>총괄표에 없는 제품</b></div>${o.join('')}` : '') : `<button class="bt sm bxm" data-a="bxmore" aria-expanded="${BX.more}">총괄표에 없는 제품 ${BX.more ? `${o.length}개 ▴` : '보기 ▾'}</button>${o.join('')}`}${!d.length && !w.length && !o.length ? '<div class="lb">그런 제품이 없어요.</div>' : ''}`;
}
function bxOne(m) {   // 제품 하나의 줄
  const it = bxItem(m); if (!it) return `<div class="cd bxo"><div class="lb">이 제품이 새 장부의 총괄표에 없어요. 목록에서 다시 골라 주세요.</div></div>`;
  const p = bxPlace(it), q = p && bxRows(m, p.sheet), head = `${LAY ? `<h2>${esc(it.name)}</h2>` : ''}<span class="lb">${[bxName(), p && p.f ? facName(p.f) : '', p ? `시트 이름 ${p.sheet}` : ''].filter(Boolean).map(esc).join(' · ')}</span>`;
  if (it.link) return `<div class="cd bxo"><div class="ph">${head}</div><div class="nums"><div class="nm"><span>지금 재고</span><b>${bxN(it.v)} <i>${it.u}</i></b></div></div><div class="lb">${it.lost ? '이어진 장부를 못 읽어 이 장부에 저장된 값이에요.' : '다른 회사 생산일보와 함께 쓰는 재고예요. 줄은 그 장부에 있어요.'}</div>${it.link.name ? `<button class="bt bp" data-a="bxlink" data-v="${esc(it.link.name)}">${esc((bxCos().find(x => x[0] !== BX.co) || ['', '다른 회사'])[1])} ${esc(it.link.name)} 보기</button>` : ''}</div>`;
  if (!q) return `<div class="cd bxo"><div class="ph">${head}</div><div class="lb">${p ? '이 시트는 모양이 달라 줄로 못 보여요.' : '재고 총괄표가 이 제품의 시트를 가리키지 않아요.'}</div>${p ? `<button class="bt" data-a="bxshot" data-v="${esc(p.sheet)}">엑셀 모양으로</button>` : ''}</div>`;
  const u = it.kg ? 'kg' : it.u, mo = BookRead.month(q, kstToday().slice(0, 7)), mm = +kstToday().slice(5, 7), bag = m.s.bag.get(p.sheet) ?? q.bagNow, seen = q.rows.filter(x => !x.hide), L = BX.all ? seen : seen.slice(-BX_N), nm = (l, v, x) => `<div class="nm"><span>${l}</span><b>${v == null ? '-' : bxN(v)} <i>${x}</i></b></div>`;
  const now = p.v == null ? q.now : p.v, note = [q.hidden ? `엑셀에서 숨긴 줄 ${q.hidden}개는 안 보여요` : '', mo.loose ? `${mm}월 수량은 날짜 없는 줄을 뺀 값이에요` : '', q.now != null && q.last != null && Math.abs(q.now - q.last) > .01 ? `합계 줄의 재고(${bxN(q.now)})와 마지막 줄의 재고(${bxN(q.last)})가 달라요` : ''].filter(Boolean);
  const unit = u ? `(${u})` : '', bagU = q.bag;
  const table = () => `<div class="tblw"><table class="lt"><thead><tr><th class="l">줄</th><th class="l">날짜</th><th>${q.put}${unit}</th><th>출고${unit}</th><th>재고${unit}</th><th class="l">번호 · 메모</th><th class="l">내용</th>${q.more.map((h, i) => `<th class="${i ? '' : 'sep'} ${bagU || h !== '제품명' ? '' : 'l'}">${esc(h)}</th>`).join('')}</tr></thead><tbody>${L.map(x => `<tr><td class="l no">${x.r}</td><td class="l">${x.day ? bxDay(x.day) : esc(x.label)}</td><td class="i">${x.i ? bxN(x.i) : ''}</td><td>${x.o ? bxN(x.o) : ''}</td><td><b>${bxN(x.s)}</b></td><td class="l w">${esc(x.a)}</td><td class="l w m">${esc(x.b)}</td>${x.more.map((v, i) => `<td class="${i ? '' : 'sep'} ${typeof v === 'string' ? 'l w' : ''}">${typeof v === 'number' ? (v || i === 2 ? bxN(v) : '') : esc(v)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
  const cards = () => L.slice().reverse().map(x => { const t = bagU ? [x.more[0] ? `지대 ${bxN(x.more[0])}장 입고` : '', x.more[1] ? `지대 ${bxN(x.more[1])}장 사용` : ''] : [q.more.map((h, i) => x.more[i] === '' || x.more[i] === 0 ? '' : typeof x.more[i] === 'number' ? bxN(x.more[i]) : x.more[i]).filter(Boolean).join(' ')];
    return `<div class="phl"><div class="t"><b>${x.day ? bxDay(x.day) : esc(x.label) || '날짜 없음'}</b>${x.i ? `<span class="i">${q.put} +${bxN(x.i)}</span>` : ''}${x.o ? `<span>출고 -${bxN(x.o)}</span>` : ''}<b>${bxN(x.s)}</b></div><div>${[x.a, x.b, ...t].filter(Boolean).map(esc).join(' · ')}</div></div>`; }).join('');
  const more = seen.length > BX_N ? `<button class="bt sm bxm" data-a="bxall">${BX.all ? `마지막 ${BX_N}줄만 보기` : `앞 줄 ${seen.length - BX_N}개 더 보기`}</button>` : '';
  return `<div class="cd bxo"><div class="ph">${head}<span class="r"><button class="bt" data-a="bxshot" data-v="${esc(p.sheet)}">엑셀 모양으로</button>${openBtn('book', m.b.rel, '노트북 엑셀로 열기')}</span></div>
  ${it.places.length > 1 ? `<div class="dys bxf" role="group" aria-label="공장">${it.places.map(x => `<button data-a="bxfac" data-v="${esc(x.sheet)}" class="${x === p ? 'on' : ''}" aria-pressed="${x === p}">${esc(x.f)} ${bxN(x.v)}</button>`).join('')}</div>` : ''}
  <div class="nums">${nm('지금 재고', now, it.places[0].f ? 'kg' : it.u)}${bag || q.bag ? nm('지대 재고', bag, '장') : ''}${nm(`${mm}월 ${q.put}`, mo.i, u)}${nm(`${mm}월 출고`, mo.o, u)}</div>${note.map(t => `<div class="warn">${t}</div>`).join('')}
  ${!seen.length ? '<div class="lb">아직 적은 줄이 없어요.</div>' : LAY ? more + table() : cards() + more}</div>`;
}
function bxShut() { BX.open = false; render(); try { window.scrollTo(0, BX.y); } catch (e) {} const e = [...document.querySelectorAll('[data-a=bxsel]')].find(x => x.dataset.v === BX.sel[BX.co]); if (e) e.focus({ preventScroll: true }); }
function bxPick(k) { BX.sel[BX.co] = k; BX.all = false; if (!LAY) { if (!BX.open) BX.y = window.scrollY || 0; BX.open = true; } render(); if (!LAY) { try { window.scrollTo(0, 0); } catch (e) {} } }
async function bxClick(a, b) {
  const v = b.dataset.v;
  if (a === 'bxfold') { FOLD[v] = { open: true, bad: 0 }; foldDraw(v); const e = document.querySelector(`details[data-fold=${v}] summary`); if (e) { try { e.scrollIntoView({ block: 'center' }); } catch (x) {} e.focus({ preventScroll: true }); } }
  else if (a === 'bxmk') { if (v === BX.mk) return; BX.mk = v; BX.open = false; render(); const e = document.querySelector(`[data-a=bxmk][data-v="${v}"]`); if (e) e.focus({ preventScroll: true }); }
  else if (a === 'bxtab') { if (v !== BX.tab) XF.sel = {}; BX.tab = v; BX.open = false; MC = null; render(); const e = document.querySelector(`[data-a=bxtab][data-v="${v}"]`); if (e) e.focus({ preventScroll: true }); }
  else if (a === 'bxco') { if (v === BX.co) return; BX.co = v; BX.all = false; BX.q = ''; render(); const e = document.querySelector(`[data-a=bxco][data-v="${v}"]`); if (e) e.focus({ preventScroll: true }); }
  else if (a === 'bxsel') bxPick(v);
  else if (a === 'bxlink') { BX.co = BX.co === 'a' ? 'b' : 'a'; BX.q = ''; bxPick('w:' + v); }
  else if (a === 'bxfac') { BX.fac[BX.co + BX.sel[BX.co]] = v; BX.all = false; bxDraw(); }
  else if (a === 'bxall') { BX.all = !BX.all; bxDraw(); }
  else if (a === 'bxmore') { BX.more = !BX.more; bxDraw(); }
  else if (a === 'bxre') { SK.at = 0; SK.err = ''; Object.values(BX.bk).forEach(m => { m.bad = m.err = ''; }); bxDraw(); }
  else if (a === 'bxshot') { const x = skFind(bxTag()).b, s = x && x.sheets.find(y => y.sheet === v || y.sheet.replace(/\s/g, '') === v); if (x) await openXl({ rel: x.rel, sheet: s ? s.sheet : v }); }
}
document.addEventListener('input', e => { if (!e.target || e.target.id !== 'in_bxq') return; BX.q = e.target.value; const m = BX.bk[bxTag()], l = $('bxlist'); if (m && m.s && l) l.innerHTML = bxListOf(m); });
setInterval(() => { if (sheetOpen()) return; if (dvOn()) dvLoad(); if (bxOn()) bxLoad(); if (edSee()) edLoad(); else if (hsOn()) hsLoad(); }, 60e3);
document.addEventListener('visibilitychange', () => { if (dvOn()) dvLoad(120e3); if (bxOn()) bxLoad(120e3); if (edSee()) edLoad(120e3); else if (hsOn()) hsLoad(120e3); });
async function getPutFile(b) {
  const me = LV, i = +b.dataset.v, say = t => { if (LV === me && $('shMsg')) $('shMsg').textContent = t; }; if (!me || !me.files || !me.files[i]) return;
  b.disabled = true; say('엑셀을 받는 중…');
  try {
    const r = await (me.d ? me.d.fx ? API.fixFile(me.d.id, i) : me.d.fr ? API.freightFile(me.d.id, i) : me.d.pl ? API.plantFile(me.d.id, i) : me.d.file ? API.journalFile(me.d.id, i) : API.dayFile(me.d.id, i) : API.putFile(me.j.id, i)); if (!r || !r.data) { say('앱 보관 기간이 지났어요. 노트북의 _장부입력\\보냄 폴더에 있어요.'); return; }
    const raw = unb64(r.data); if (r.sha && window.crypto && crypto.subtle && [...new Uint8Array(await crypto.subtle.digest('SHA-256', raw))].map(c => c.toString(16).padStart(2, '0')).join('') !== r.sha) { say('엑셀이 받는 중에 깨졌어요. 다시 눌러 주세요.'); return; }
    const name = lvFile(r.name, me.at); saveFile(new File([raw], name, { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' })); say(`받았어요: ${name}`);
  } catch (e) { say('엑셀을 못 받았어요 · ' + ((e && e.message) || e)); } finally { b.disabled = false; }
}
const jobName = j => `${j.company || '회사 미정'} · ${j.site_name || (j.dest_addr || '하차지 미정').split(' ').slice(0, 2).join(' ')}`;
const jobItems = j => (j.items || []).map(x => `${x.product} ${x.qty}${x.unit}`).join(', ') || '품목 없음';
function openRemove(j) {
  cur = { remove: j.id };
  const xs = slipsOf(j), made = ownSlips(j).filter(x => x.status === '만들어짐').concat(filesOf(j).filter(f => f.status === '저장됨')), sav = xs.filter(x => x.status === '저장중').length, wait = xs.filter(x => !['만들어짐', '저장중', '취소'].includes(x.status)).length;
  $('sh').innerHTML = `<h2 id="shT" style="margin:0;font-size:19px">이 건을 삭제할까요?</h2>
  <div class="cd"><b>${esc(jobName(j))}</b><div>${esc(jobItems(j))}</div><div class="lb">도착 ${j.arrive_date ? Ship.md(j.arrive_date) : '날짜 미정'} ${esc(j.arrive_time || '')}</div></div>
  ${made.length ? `<div class="warn">이미 만든 출고증 파일 ${made.length}개는 노트북에 그대로 남아요: ${made.map(x => esc(x.out_name || x.product || '')).join(', ')}</div>` : ''}
  ${outsOf(j).length ? `<div class="warn" id="rmout">이미 ${outWord(outsOf(j).at(-1))} 출고증이 있어요(${tm(outsOf(j).at(-1).created_at)}). 받은 분께는 따로 알려 주세요.</div>` : ''}
  ${sav ? `<div class="warn">지금 저장 중인 출고증 ${sav}개는 파일이 만들어질 수 있어요.</div>` : ''}
  ${wait ? `<div class="lb">아직 안 만든 출고증 요청 ${wait}개는 취소돼요.</div>` : ''}${fileWait(j) ? '<div class="lb" id="rmfile">노트북 폴더에 아직 안 들어간 엑셀은 안 넣어요(되살리면 넣어요).</div>' : ''}
  ${putOf(j) && ['들어감', '교체중'].includes(putOf(j).status) ? '<div class="warn" id="rmput">엑셀 장부에 적힌 줄은 그대로 남아요. ' + (fixOn() ? '장부에서도 빼려면 삭제한 뒤 홈의 [장부에서 빼기]를 누르세요.' : '필요하면 장부에서 직접 지워 주세요.') + '</div>' : ''}
  <div class="lb">장부앱 진행 업무에서만 빠져요. 업무비서의 업무는 그대로이고, 새 건을 가져와도 다시 들어오지 않아요. 기록 탭에서 되살릴 수 있어요.</div>
  <div class="btns"><button class="bt" data-a="close">취소</button><button class="bt" style="background:#B91C1C;border-color:#B91C1C" data-a="jdelok">삭제</button></div>`;
  $('sheet').classList.add('on');
}
function removedCard() {
  if (!D.removed.length) return '';
  const rows = [...D.removed].sort((a, b) => String(b.removed).localeCompare(String(a.removed))).map(j => `<div class="hl" style="flex-wrap:wrap"><div style="flex:1;min-width:0"><b>${esc(jobName(j))}</b><div class="lb">${esc(jobItems(j))} · 도착 ${j.arrive_date ? Ship.md(j.arrive_date) : '미정'} · ${tm(j.removed)} 삭제</div></div><button class="bt sm" data-a="jback" data-j="${esc(j.id)}">되살리기</button></div>`).join('');
  return `<div class="cd" id="rmcard"><b>삭제한 건 (도착일 기준 최근 ${DEMO ? PV_BACK : FAR.n}일)</b>${rows}</div>`;
}
// 톤 제품과 말통·세트·포가 함께인 건(설계 25): 출고증 한 장. 말통은 따로 요청·상태를 안 보임. 노트북 [만들기 요청]은 한 품목만 써서 이런 건에는 안 씀
const mixed = j => tonsOf(j).length > 0 && looseOf(j).length > 0 && !jobForm(j);
const looseKey = (j, k) => mixed(j) && looseOf(j).some(x => keyIn(j)(x) === k);
const lapOnly = j => mixed(j) && tonsOf(j).length === 1 && !arrived(j) ? slipsOf(j).find(x => x.status === '만들어짐' && x.out_name && !looseKey(j, x.item_key || x.item_id) && !fileFor(j, x.item_key || x.item_id)) : undefined;   // 노트북이 만든, 톤 제품만 적힌 파일
const lapWait = j => mixed(j) && slipsOf(j).some(x => WAITING.includes(x.status) && !x.cancel_requested && !fileFor(j, x.item_key || x.item_id));
const looseNames = j => esc(looseOf(j).map(qtyName).join(', '));
const lapWarn = j => lapOnly(j) ? `<div class="warn lapmiss">노트북에 있는 출고증 파일에는 <b>${looseNames(j)}</b> 줄이 없어요. 보내셨으면 한 장짜리로 다시 보내 주세요. [미리보기 · 카톡 · 다운로드]에서 보내거나 받으면 폴더의 파일도 한 장짜리로 바뀌어요.</div>`
  : lapWait(j) ? `<div class="warn lapmiss">노트북에 요청해 둔 출고증에는 <b>${looseNames(j)}</b> 줄이 빠져요. [출고증] 창에서 취소하고 [미리보기 · 카톡 · 다운로드]로 만들어 주세요.</div>` : '';
const badPack = x => { try { SlipMake.extraRow(x); return ''; } catch (e) { return e.message; } };   // 한 장에 못 담는 품목이면 이유
function slipsOf(j) { return D.slips.filter(x => x.job_id === j.id); }
// 지금 화면에 보일 상태(설계 19-4): 빈 칸을 채운 뒤에는 서버에 남은 '빈 칸 있음'을 그대로 보이지 않음
function slipState(j, x) {
  const it = (j.items || []).find((y, i) => itemKey(j, y, i) === x.item_key || y.id === x.item_id);
  if (x.status !== '빈 칸 있음' || !it) return { st: x.status, why: x.reasons || [] };
  const c = Ship.slipCheck(j, it, Ship.CFG.SLIP || {});
  return c.status === '요청됨' ? { st: '다시 요청 필요', why: [] } : { st: c.status, why: c.reasons };
}
function slipSummary(j) {
  const xs = ownSlips(j), n = (j.items || []).length, fs = filesOf(j), fc = (...k) => fs.filter(f => k.includes(f.status)).length;
  const nb = [[fc('저장됨'), '노트북에 저장됨'], [fc('대기', '저장중'), '노트북 저장 기다림'], [fc('실패'), '노트북에 못 넣음']].filter(x => x[0]).map(x => ` · ${x[1]} ${x[0]}`).join('');
  if (wholeJob(j)) { const m = xs.filter(x => x.status === '만들어짐').length; return `앱에서 바로 만들어요 · 품목 ${n}개 한 장${m ? ` · 노트북 파일 ${m}개` : ''}${nb}`; }
  if (mixed(j) && !xs.length) return `앱에서 바로 만들어요 · 품목 ${n}개${tonsOf(j).length === 1 ? ' 한 장' : ''}${nb}`;
  if (!xs.length && nb) return `제품 ${n}개${nb}`;
  if (!xs.length) return (Ship.CFG.SLIP || {}).enabled ? `제품 ${n}개 · 아직 요청 안 함` : '출고증 꺼짐 · 설정에서 켜기';
  const L = xs.map(x => slipState(j, x).st), c = (...k) => L.filter(x => k.includes(x)).length;
  const parts = [mixed(j) ? `품목 ${n}개${tonsOf(j).length === 1 ? ' 한 장' : ''}` : `제품 ${n}개`];
  if (c('만들어짐')) parts.push(`${mixed(j) ? '노트북 파일' : '만들어짐'} ${c('만들어짐')}`);
  if (c(...WAITING)) parts.push(`기다림 ${c(...WAITING)}`);
  for (const k of ['준 결정 필요', '빈 칸 있음', '다시 요청 필요']) if (c(k)) parts.push(k);
  if (c('실패')) parts.push(`실패 ${c('실패')}`);
  if (c('취소')) parts.push(`취소 ${c('취소')}`);
  if (xs.some(x => x.status === '만들어짐' && x.stale)) parts.push('내용 바뀜');
  return parts.join(' · ') + nb;
}
function whyText(why) {   // 노트북이 보낸 이유 + 할 일
  const t = (why || []).join(', ');
  if (/폴더 못 찾음/.test(t)) return t + ' · 노트북에 이 이름의 제품 폴더가 없어요. 폴더 이름을 확인하거나 설정의 [폴더 별칭]에서 이어 주세요.';
  if (/양식 후보 없음|지원 양식 없음/.test(t)) return t + ' · 노트북에서 본뜰 지난 출고증을 못 찾았어요.';
  return t;
}
function slipLine(x, s) {
  if (x.status === '만들어짐') return x.out_name || '';
  if (x.status === '취소' && x.out_name) return '취소했지만 파일은 이미 만들어졌어요: ' + x.out_name;
  if (x.status === '취소' && (x.reasons || []).includes(BY_APP)) return '앱에서 만든 엑셀로 넣으려고 요청을 취소했어요';
  if (x.status === '취소') return (x.reasons || []).includes(APP_ONLY) ? APP_ONLY + '이에요. 위의 [미리보기]로 만들어 주세요' : '취소했어요 · 다시 만들려면 [만들기 요청]을 누르세요';
  if (x.status === '저장중' && x.cancel_requested) return '취소 요청됨 · 노트북이 저장을 끝내면 취소로 바뀌어요';
  if (WAITING.includes(x.status)) return laptop() === 'off' ? '노트북이 꺼져 있어요 · 켜지면 만들어져요' : '노트북이 5분마다 확인해서 만들어요';
  if (s.st === '다시 요청 필요') return '빈 칸은 채워졌어요 · [만들기 요청]을 누르세요';
  if (s.st === '빈 칸 있음') return `빈 칸: ${s.why.join(', ')} · [내용 수정]에서 채운 뒤 [만들기 요청]을 누르세요`;
  return whyText(s.why);
}
let SLP = null;
function slipPoll(j) {   // 창을 열어 둔 동안 기다리는 요청이 있을 때만 상태를 다시 읽음(창이 열려 있으면 화면 새로 고침은 미뤄지므로)
  clearTimeout(SLP); const me = cur;
  if (!fileWait(j) && (wholeJob(j) || !slipsOf(j).some(x => WAITING.includes(x.status)))) return;
  SLP = setTimeout(async () => {
    if (cur !== me) return;
    if (document.visibilityState !== 'hidden') try {
      const fkey = () => D.files.filter(x => x.job_id === j.id).map(x => [x.id, x.status, x.updated_at].join('|')).sort().join('\n'), f0 = fkey();
      const xs = (await API.slipsOfJobs([j.id])).filter(x => !slipDone(x)); await loadFiles([j.id]); if (cur !== me) return;
      const key = a => a.map(x => [x.id, x.status, x.updated_at, x.out_name, x.stale, x.cancel_requested].join('|')).sort().join('\n');
      if ((fkey() !== f0 || key(xs) !== key(slipsOf(j))) && !$('sh').querySelector('[data-sure="1"]')) {
        D.slips = D.slips.filter(x => x.job_id !== j.id).concat(xs);
        const y = [$('sh').scrollTop, $('sheet').scrollTop]; openSlips(j, me.note); $('sh').scrollTop = y[0]; $('sheet').scrollTop = y[1]; return;
      }
    } catch (e) {}   // 잠깐 끊기면 다음 차례에
    if (cur === me) slipPoll(j);
  }, window.__slipPollMs || 20e3);
}
const shSay = t => { const e = $('shMsg'); if (e) { e.textContent = t; if (t && e.scrollIntoView) e.scrollIntoView({ block: 'nearest' }); } };
const shLock = on => $('sh').querySelectorAll('button').forEach(b => { b.disabled = on; });
async function lost() { $('sheet').classList.remove('on'); svDrop(); cur = null; await refresh(); toast('이 건이 목록에서 빠졌어요. 목록을 새로 읽었어요.'); }   // 열어 둔 사이 삭제·취소된 건
function openSlips(j, note) {
  cur = { slips: j, note };
  if (!FM.list.length) needForms();
  const cfg = Ship.CFG.SLIP || {}, mode = cfg.mode === '실제' ? '실제(회사·제품 폴더에 저장)' : '시험(시험 폴더에만 저장)';
  const whole = wholeJob(j);   // 건 하나가 한 장인 양식(노트북 프로그램은 못 만듦)
  const mix = mixed(j), one = mix && tonsOf(j).length === 1;
  const rows = (j.items || []).map((it, i) => {
    if (mix && !isTon(it)) return '';   // 톤 카드 안에 같이 보임
    const key = itemKey(j, it, i), x = slipsOf(j).find(y => y.item_key === key || y.item_id === key);
    if (whole) return `<div class="cd" style="margin:8px 0"><b>${esc(it.product)} ${esc(it.qty)}${esc(it.unit)}</b>${x && x.out_name && !fileFor(j, key) ? `<div class="lb">노트북이 전에 만든 파일: ${esc(x.out_name)}</div>` : ''}</div>`;   // 노트북 상태·취소는 안 보임(설계 19-3)
    const add = mix ? `<div class="lb wit">같이 적는 품목: ${esc(looseOf(j).map(qtyName).join(', '))}${one ? '' : ' (차가 여러 대라, 미리보기에서 어느 장에 넣을지 골라요)'}${!one && x && x.out_name ? '<br>노트북이 만든 파일에는 이 품목들이 안 적혀 있어요.' : ''}</div>${looseOf(j).map(badPack).filter(Boolean).map(t => `<div class="warn">${esc(t)}</div>`).join('')}` : '';
    const af = fileFor(j, key);   // 앱 엑셀이 들어가는 품목: 노트북이 또 만들면 두 파일이 되므로 요청 버튼을 안 보임
    if (af) return `<div class="cd" style="margin:8px 0"><div class="top"><b>${esc(it.product)} ${esc(it.qty)}${esc(it.unit)}</b><span class="chip ${af.status === '저장됨' ? 'ok' : ''}" style="margin-left:auto">${af.status === '저장됨' ? '노트북에 저장됨' : '저장 기다림'}</span></div>
      <div class="lb">앱에서 만든 엑셀을 써요. 내용을 고쳤으면 아래에서 다시 보내 주세요. 폴더의 앞 파일은 _옛출고증 폴더로 옮겨져요.</div>${add}${formBtn(j, it, i)}</div>`;
    const s = x ? slipState(j, x) : { st: '요청 전', why: [] }, old = x && x.status === '저장중' && Date.now() - Date.parse(x.updated_at) > 3600e3;
    const btn = mix ? '' : !x || ['취소', '실패', '준 결정 필요', '빈 칸 있음'].includes(x.status) ? `<button class="bt bp" data-a="sreq" data-i="${esc(key)}">만들기 요청</button>`
      : x.status === '만들어짐' ? `<button class="bt ${x.stale ? 'bp' : ''}" data-a="sre" data-i="${esc(key)}">다시 만들기</button>` : '';
    const cancel = x && WAITING.concat('준 결정 필요', '빈 칸 있음').includes(x.status) && !x.cancel_requested ? `<button class="bt br" data-a="scancel" data-s="${esc(x.id)}">취소</button>` : '';
    if (mix && !(x && (WAITING.includes(x.status) || x.out_name))) return `<div class="cd" style="margin:8px 0"><b>${esc(it.product)} ${esc(it.qty)}${esc(it.unit)}</b>${add}${formBtn(j, it, i)}</div>`;   // 노트북이 만든 것도 기다리는 것도 없으면 노트북 상태를 안 보임
    return `<div class="cd" style="margin:8px 0"><div class="top"><b>${esc(it.product)} ${esc(it.qty)}${esc(it.unit)}</b>
      <span class="chip ${SLIP_TONE[s.st] || ''}" style="margin-left:auto">${esc(mix && x.status === '만들어짐' ? '노트북 파일 있음' : s.st)}</span>${x && x.mode === '시험' && x.out_name ? '<span class="chip">시험</span>' : ''}${!mix && x && x.status === '만들어짐' && x.stale ? '<span class="chip am">내용 바뀜 · 다시 만들기</span>' : ''}</div>
      ${x ? `<div class="lb">${esc(slipLine(x, s))}</div>${x.status === '만들어짐' ? slipOpen(x) + (x.reasons || []).map(t => `<div class="warn nbw">${esc(t)}</div>`).join('') : ''}` : ''}${!mix && x && x.status === '만들어짐' && x.stale ? '<div class="lb remk">[다시 만들기]를 누르면 노트북이 같은 번호로 새 파일(이름 끝 _변경)을 만들고, 옛 파일은 그 폴더 안 _옛출고증 폴더로 옮겨요. 현장명을 바꿨으면 번호는 새로 매겨요.</div>' : ''}${old ? '<div class="warn">1시간 넘게 저장중이에요. 노트북을 켜서 프로그램을 한 번 돌리면 정리돼요.</div>' : ''}
      ${add}${formBtn(j, it, i)}
      <div class="btns">${btn}${cancel}</div></div>`;
  }).join('') || '<div class="lb">품목이 없어요.</div>';
  $('sh').innerHTML = `<h2 id="shT" style="margin:0;font-size:19px">출고증 · ${esc(j.company || '')} ${esc(j.site_name || '')}</h2>
  ${note ? `<div class="good" id="slnote" role="status">${esc(note)}</div>` : ''}${outLines(j)}${fileLines(j)}${lapWarn(j)}${ckBox(j)}
  <div class="lb">${mixed(j) ? '이 건은 품목을 한 장에 모아 앱에서 만들어요. [미리보기]에서 카톡으로 보내거나 다운로드하면 그 엑셀이 노트북 폴더에도 저장돼요.' : whole ? '이 건은 품목을 한 장에 모아 앱에서 바로 만들어요. 카톡으로 보내거나 다운로드하면 그 엑셀이 노트북 폴더에도 저장돼요.' : '[미리보기]에서 카톡으로 보내거나 다운로드하면 그 엑셀이 노트북 폴더에도 저장돼요. 보내지 않고 폴더에만 넣으려면 [만들기 요청]을 누르세요(기존 파일은 덮어쓰지 않음).'}</div>
  ${whole ? wetJob(j) ? wetBtn(j) : jobBtn(j) : `<div class="row"><span>지금 모드</span><span>${esc(mode)}</span></div>`}
  <div class="wk" data-wks="${esc(j.id)}">${wkSlip(j.id)}</div>
  ${rows}
  ${!isPhone() && (filesOf(j).some(f => f.status === '저장됨') || ownSlips(j).some(x => x.status === '만들어짐')) ? `<div class="lb">[폴더의 출고증 열기]는 노트북 폴더의 파일을 엑셀로 열어요. 고치고 저장하면 그 파일이 바뀌어요. 여기 [미리보기]와 카톡 보내기에는 안 들어가고, 앱에서 출고증을 다시 만들면 고친 파일은 _옛출고증 폴더로 옮겨져요. ${OPEN_HERE}</div>` : ''}
  <div class="lb" id="shMsg" role="status"></div>
  <div class="btns"><button class="bt" data-a="edit" data-j="${esc(j.id)}">내용 수정</button>${EMB ? '' : '<button class="bt" data-a="close">닫기</button>'}</div>`;
  $('sheet').classList.add('on'); slipPoll(j); ckLoad(j);
}
// ---- 내보낸 출고증 기록(설계 22): 카톡·다운로드한 것과 지금 내용이 다르면 알림. 저절로 다시 보내지 않음 ----
async function loadFiles(ids) {   // 노트북 저장 상태(설계 23). 못 읽어도(SQL 016 없음 포함) 나머지 화면은 그대로
  try { const xs = ids.length ? await API.filesOfJobs(ids) : [], h = new Set(ids); D.files = D.files.filter(x => !h.has(x.job_id)).concat(xs || []); } catch (e) {}
}
const testRec = x => String(x.file_name || '').startsWith('시험_') || String(x.id || '').startsWith('7e570000-');   // 시험하며 남은 기록은 화면에서만 뺌(설계 61)
async function loadOuts(ids) {   // 못 읽어도(SQL 015 없음 포함) 나머지 화면은 그대로
  await Promise.all([loadFiles(ids), readOuts(ids)]);
}
async function readOuts(ids) {
  try { const xs = ids.length ? await API.outsOfJobs(ids) : [], h = new Set(ids); D.outs = D.outs.filter(x => !h.has(x.job_id)).concat((xs || []).filter(x => !testRec(x))); D.outsErr = ''; } catch (e) { D.outsErr = (e && e.message) || String(e); }
  embTell();
}
const byTime = (a, b) => String(a.created_at).localeCompare(String(b.created_at));
const outsOf = j => D.outs.filter(x => x.job_id === j.id).sort(byTime);
const keyIn = j => x => itemKey(j, x, j.items.indexOf(x));
const paperKeys = j => wholeJob(j) ? [jobForm(j) ? '*' : '~'] : (j.items || []).map(keyIn(j));
function paperNow(j, key, ks) {   // 지금 그 출고증에 찍힐 값. ks = 전에 그 장에 넣은 품목(차가 여러 대일 때)
  const its = j.items || [], it = its.find(x => keyIn(j)(x) === key), more = looseOf(j).filter(x => x !== it);
  return SlipMake.paperContent(j, key === '*' || key === '~' ? its : [it, ...(tonsOf(j).length < 2 ? more : more.filter(x => ks.includes(keyIn(j)(x))))], keyIn(j), key === '*', x => ownText(ownUsed(j, x)), key);
}
function outStates(j) {   // 내보낸 출고증마다 마지막 것 [{key, out, diff}]
  if (FM.st !== 'ok' || !FM.list.length || !outsOf(j).length) return [];   // 양식 목록을 알아야 한 장 단위를 앎
  const keys = paperKeys(j), xs = outsOf(j), last = new Map(xs.map(x => [x.item_key, x])), r = [];
  for (const [key, out] of last) {
    if (keys.includes(key)) {
      const was = out.content.items || [], now = paperNow(j, key, was.map(x => x.k));
      if (NM.st !== 'ok') now.items.forEach(x => { const o = was.find(y => y.k === x.k); if (o && x.unit !== '톤') x.name = o.name; });   // 정식명을 읽기 전에는 이름이 달라졌는지 모름(읽은 뒤 다시 그림)
      r.push({ key, out, diff: SlipMake.diffPaper(out.content, now) });
    }
    else if (!xs.some(x => keys.includes(x.item_key) && byTime(x, out) > 0)) r.push({ key, out, diff: [`이 출고증의 품목(${(out.content.items || []).map(x => `${x.name} ${x.qty}${x.unit}`).join(', ')})이 바뀌거나 빠졌어요`] });
  }
  return r;
}
// ---- 앱에서 만든 엑셀의 노트북 저장(설계 23) ----
const BY_APP = '앱에서 만든 것을 저장', allKey = k => k === '*' || k === '~';
const fileOver = (j, a, b) => a !== b && byTime(a, b) < 0 && (a.item_key === b.item_key || allKey(a.item_key) || allKey(b.item_key) || a.items.some(k => b.items.includes(k)) || !(j.items || []).some(x => a.items.includes(keyIn(j)(x))));   // 앞 파일(a)이 새 파일(b)로 바뀌는 것인가. 서버 ship_slip_file_over 와 같은 규칙
const filesOf = j => { const xs = D.files.filter(x => x.job_id === j.id && x.status !== '취소'); return xs.filter(a => !xs.some(b => fileOver(j, a, b))).sort(byTime); };
const fileFor = (j, key) => filesOf(j).find(f => f.status !== '실패' && (allKey(f.item_key) || f.items.includes(key)));   // 이 품목은 앱 엑셀이 폴더에 들어감(들어갈 예정)
const ownSlips = j => slipsOf(j).filter(x => !fileFor(j, x.item_key || x.item_id) && !(mixed(j) && (looseKey(j, x.item_key || x.item_id) ? !x.out_name : !x.out_name && !WAITING.includes(x.status))));   // 앱 엑셀이 대신하지 않는 노트북 요청
const fileWait = j => filesOf(j).some(f => ['대기', '저장중'].includes(f.status));
function fileLines(j) {
  const xs = filesOf(j);
  return xs.map(f => {
    const it = xs.length > 1 && !allKey(f.item_key) && (j.items || []).find(x => f.items.includes(keyIn(j)(x))), nm = it ? `${it.product} ${it.qty}${it.unit} · ` : '';
    if (f.status === '저장됨') return `<div class="lb nbf">${esc(nm)}노트북 폴더에 저장됨${f.mode === '시험' ? '(시험 폴더)' : ''}: ${esc(f.out_name || f.file_name)}</div>${slipOpen(f)}${(f.reasons || []).map(x => `<div class="warn nbw">${esc(x)}</div>`).join('')}`;
    if (f.status === '실패') return `<div class="warn nbf">${esc(nm)}노트북 폴더에 못 넣었어요: ${esc(whyText(f.reasons))}<br>출고증을 다시 보내거나 다운로드하면 또 넣어 봐요.</div>`;
    return `<div class="lb nbf">${esc(nm)}노트북 폴더 저장 기다리는 중 · ${laptop() === 'off' ? '노트북이 켜지면 들어가요' : '노트북이 5분마다 확인해서 넣어요'}</div>`;
  }).join('');
}
// 고친 내용은 항목마다 한 줄, 앞에 ✓ (설계 64)
const chgList = xs => !xs.length ? '' : `<div class="chgs"><b>고친 내용</b>${xs.map(x => `<div>✓ ${esc(x)}</div>`).join('')}</div>`;
const outWord = o => D.outs.some(x => x.job_id === o.job_id && x.item_key === o.item_key && x.rev === o.rev && !/받기/.test(x.how)) ? '보낸' : '받아 둔';   // 같은 차례를 한 번이라도 카톡으로 냈으면 '보낸'
function outLines(j) {
  const xs = outStates(j), old = arrived(j);
  return xs.map(x => {
    const it = xs.length > 1 && (x.out.content.items || [])[0], nm = it ? `${it.name} ${it.qty}${it.unit} · ` : '';
    return x.diff.length && !old ? `<div class="warn outch">${esc(nm)}${outWord(x.out)} 출고증(${tm(x.out.created_at)})과 달라요.${chgList(x.diff)}${EMB ? '' : '업무비서에서 '}고친 출고증을 다시 보내 주세요.</div>`
      : `<div class="lb outok">${esc(nm)}${outWord(x.out)} 출고증 ${tm(x.out.created_at)} (${esc(/^팩스/.test(x.out.how) ? '팩스' : x.out.how)}${x.out.rev > 1 ? ' · 변경본' : ''})</div>${old ? '' : faxLine(j, x.key, x.out.rev, nm)}`;
  }).join('');
}
// ---- 공장에 팩스로 보내기(설계 43): 모바일팩스 앱으로 넘기기만 함. 들어갔는지는 준이 보고 답함. 가장 나중 기록이 지금 상태 ----
const faxNo = j => String((Ship.CFG.FACTORY[j.factory] || {}).fax || '');
const faxLast = (j, key, rev) => outsOf(j).filter(x => x.item_key === key && x.rev === rev && /^팩스/.test(x.how)).at(-1);
const faxAsk = (j, key, rev) => `<div class="btns">${['들어감', '안 들어감'].map(v => `<button class="bt" data-a="faxans" data-j="${esc(j.id)}" data-k="${esc(key)}" data-r="${rev}" data-v="${v}">${v === '들어감' ? '들어갔음' : v}</button>`).join('')}</div>`;
function faxLine(j, key, rev, nm) {   // 카드·출고증 창에 붙는 한 줄
  const x = faxLast(j, key, rev); if (!x) return '';
  if (x.how === '팩스 들어감') return `<div class="lb faxs">${esc(nm)}팩스 들어감 확인 ${tm(x.created_at)}</div>`;
  if (x.how === '팩스 안 들어감') return `<div class="warn faxs">${esc(nm)}팩스가 안 들어갔어요(${tm(x.created_at)}). 미리보기에서 다시 보내거나 공장에 전화해 주세요.</div>`;
  return `<div class="warn faxs">${esc(nm)}팩스 확인 안 됨 · ${tm(x.created_at)}에 모바일팩스로 넘겼어요. 공장에 들어갔나요?${faxAsk(j, key, rev)}</div>`;
}
const faxOpen = j => !arrived(j) && outStates(j).some(x => { const f = !x.diff.length && faxLast(j, x.key, x.out.rev); return f && f.how !== '팩스 들어감'; });
// 모바일팩스 바로 열기(설계 46): 폰에 깐 [팩스 연결] 앱에 파일을 링크로 실어 보냄. 큰 파일은 링크에 못 실어 고르는 창으로
const FAX_MAX = 170 * 1024,   // 폰이 화면을 열 때 실을 수 있는 크기는 508KB(글자당 2바이트). base64 로 170KB = 453KB. 넘으면 폰이 연결 앱을 닫아 버림(12/28 준 폰에서 확인)
  FAX_NONE = '#nofaxlink', XL_NONE = '#noxllink';
let FAX_MISS = false, FAX_STOP = () => {};   // MISS 바로 열기가 안 됐음(창을 새로 고칠 때까지) · STOP 열리는지 지켜보기를 끝냄
const faxNear = v => /Android/i.test(navigator.userAgent) ? ['pdf', 'png'].find(k => v[k] && v[k].size > 0 && v[k].size <= FAX_MAX) : undefined;
const faxUrl = (f, kind, no, d) => `intent://send#Intent;scheme=ledgerfax;package=app.ledger.faxlink;S.t=${kind};S.n=${encodeURIComponent(no)};S.f=${encodeURIComponent(f.name)};S.browser_fallback_url=${encodeURIComponent(location.href.split('#')[0] + FAX_NONE)};S.d=${d};end`;
const readBytes = f => new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(new Uint8Array(r.result)); r.onerror = () => no(r.error); r.readAsArrayBuffer(f); });
const pack14 = b => { let s = '', have = 0, bits = 0; for (const x of b) { have = have << 8 | x; bits += 8; if (bits >= 14) { bits -= 14; s += String.fromCharCode(0x4E00 + (have >> bits)); have &= (1 << bits) - 1; } } return bits ? s + String.fromCharCode(0x4E00 + (have << 14 - bits)) : s; };   // 한자 글자 하나에 14비트. base64 의 절반 아래로 실려 240KB 도 274KB
const xlUrl = (f, d, b) => { const big = f.size > FAX_MAX; return `intent://${big ? 'big' : 'talk'}#Intent;scheme=ledgerfax;package=app.ledger.faxlink;S.t=xlsx;S.f=${encodeURIComponent(f.name)};S.browser_fallback_url=${encodeURIComponent(location.href.split('#')[0] + XL_NONE)};${big ? `S.z=${b.length};S.k=${encodeURIComponent(pack14(b))}` : `S.d=${d}`};end`; };
async function faxLink(v) {
  const kind = faxNear(v), f = v[kind], no = faxNo(v.j);
  await linkOut(v, f, d => faxUrl(f, kind, no, d), () => { FAX_MISS = true; if (SV === v) drawFax(); }, () => { FAX_MISS = false; faxDone(v, f); });
}
async function linkOut(v, f, url, lost, went) {   // 연결 앱으로 넘김. 화면이 가려지면 열린 것으로 봄. 4초 안에 안 가려지면 다른 길을 보이고, 늦게 열릴 수 있어 15초까지는 지켜봄
  FAX_STOP(); v.faxing = true;
  let d, raw; try { raw = await readBytes(f); d = b64(raw).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); } catch (e) { v.faxing = false; if (SV === v && $('shMsg')) $('shMsg').textContent = '출고증을 못 읽었어요. 미리보기를 닫고 다시 열어 주세요.'; return; }
  const miss = () => { v.faxing = false; lost(); }, on = () => { if (document.visibilityState !== 'hidden') return; FAX_STOP(); went(); };
  const t = setTimeout(miss, 4000), t2 = setTimeout(() => FAX_STOP(), 15000);
  FAX_STOP = bad => { clearTimeout(t); clearTimeout(t2); document.removeEventListener('visibilitychange', on); FAX_STOP = () => {}; if (bad) miss(); };
  document.addEventListener('visibilitychange', on); goLocal(url(d, raw));
}
async function faxDone(v, f) { v.faxAgain = 0; if (v.outs) v.outs.delete('팩스 넘김'); await faxNote(v, f); }
// 팩스 칸을 보일지: 답이 안 끝난 팩스(답 없음·안 들어감·기록 실패)는 저절로 펼침. 그 밖에는 폰에서 [팩스]를 눌렀을 때만
const faxShown = v => { const x = faxLast(v.j, v.key, v.rev); return !!(v.faxLost || (x && x.how !== '팩스 들어감') || v.faxOpen); };
function faxBox() {   // 미리보기 창의 팩스 칸. 번호가 있는 공장 건에만
  const v = SV, no = v && v.pdf ? faxNo(v.j) : ''; if (!v || !v.pdf) return '';
  const shut = !sendOpen(v); if (shut && (!no || !faxShown(v))) return '';
  if (!no) return Object.values(Ship.CFG.FACTORY).some(f => f.fax) ? '' : '<div class="lb">팩스로 보내려면 [설정]에 공장 팩스 번호를 먼저 적어 주세요.</div>';
  if (!faxShown(v)) return '';
  const x = faxLast(v.j, v.key, v.rev), phone = isPhone(), ask = v.faxAgain === v.rev;
  const st = !x ? '' : `<div class="${x.how === '팩스 들어감' ? 'lb' : 'warn'}" id="svfaxst">${x.how === '팩스 들어감' ? `팩스 들어감 확인 ${tm(x.created_at)}. 잘못 눌렀으면 다시 골라 주세요.` : x.how === '팩스 안 들어감' ? `팩스가 안 들어갔어요(${tm(x.created_at)}). 다시 보내거나 공장에 전화해 주세요.` : `${tm(x.created_at)}에 모바일팩스로 넘겼어요. 모바일팩스에서 결과를 보고 골라 주세요.`}${faxAsk(v.j, v.key, v.rev)}</div>`;
  if (shut) return `<h3 style="margin:14px 0 4px;font-size:16px">팩스 결과 확인</h3>${st}`;   // 접혀 있어도 답을 안 고른 팩스는 물음만(설계 107)
  const go = ask ? '그래도 팩스로 보내기' : '팩스로 보내기', near = faxNear(v), kinds = ['pdf', 'png'].filter(k => canSend(v[k])), many = !near || FAX_MISS, KN = { pdf: 'PDF', png: '그림' };
  const share = (many ? kinds : kinds.slice(0, 1)).map(k => `<button class="bt ${!near && k === 'pdf' ? 'bp' : ''}" data-a="svfax" data-v="${k}">${near ? '고르는 창으로 보내기' : go}${many ? ` (${KN[k]})` : ''}</button>`).join('');
  const send = !phone ? '<div class="lb">팩스는 폰에서 보내요. 폰 앱에서 이 건의 미리보기를 열면 [팩스로 보내기]가 있어요.</div>'
    : !near && !kinds.length ? '<div class="lb">이 폰은 바로 넘기기가 안 돼요. [다운로드 PDF] 뒤 모바일팩스에서 문서로 붙여 주세요.</div>'
    : `${ask ? `<div class="warn" id="svfaxre">이 출고증은 이미 팩스로 넘겼어요${x ? `(${tm(x.created_at)})` : ''}. 공장에 두 장 갈 수 있어요. 맞으면 한 번 더 눌러 주세요.</div>` : ''}${near ? `<button class="bt bp" data-a="svfax" data-v="link">${go}</button><div class="lb">모바일팩스가 출고증이 붙은 채 바로 열려요. 받는 번호 칸을 길게 눌러 붙여넣고 [팩스 발송]을 누르세요.</div>${FAX_MISS ? '<div class="warn" id="svfaxno2">모바일팩스가 바로 안 열렸어요. 이 폰에 [팩스 연결](새 이름 [팩스·카톡 연결]) 앱이 있는지 봐 주세요. 없으면 아래 단추로 보내세요.</div>' : ''}` : ''}${share}
    ${near && !many ? '' : '<div class="lb">누르면 앱 고르는 창이 떠요. 모바일팩스 → 받는 번호에 붙여넣기 → 보내기. 모바일팩스가 안 보이면 (그림)으로 하거나 [다운로드 PDF] 뒤 모바일팩스에서 붙여 주세요.</div>'}`;
  return `<h3 style="margin:14px 0 4px;font-size:16px">${esc((Ship.CFG.FACTORY[v.j.factory] || {}).name || '공장')} 팩스</h3>
  <div class="row"><b id="svfaxno" style="font-size:20px">${esc(no)}</b><button class="bt sm" data-a="faxcopy">번호 복사</button></div>${v.faxLost ? '<div class="warn" id="svfaxlost">모바일팩스로 넘겼는데 기록을 못 남겼어요. 다시 보내지 말고 기록만 다시 남겨 주세요.<button class="bt sm" data-a="faxnote" style="margin-top:8px">기록만 다시 남기기</button></div>' : ''}${st}${send}`;
}
const drawFax = () => { if ($('svfax')) { $('svfax').innerHTML = faxBox(); drawSend(); } };
async function faxCopy() {
  const no = SV && faxNo(SV.j); if (!no) return;
  try { await navigator.clipboard.writeText(no); $('shMsg').textContent = '팩스 번호를 복사했어요.'; } catch (e) { $('shMsg').textContent = '번호를 복사하지 못했어요. 위 번호를 보고 적어 주세요.'; }
}
async function faxSend(kind) {   // 넘기기까지만. 받는 번호 확인과 보내기는 모바일팩스에서 준이 직접
  const v = SV, f = v && v[kind === 'link' ? faxNear(v) : kind]; if (!f || v.faxing || !faxNo(v.j)) return;
  const x = faxLast(v.j, v.key, v.rev);
  if ((v.faxLost || (x && x.how !== '팩스 안 들어감')) && v.faxAgain !== v.rev) { v.faxAgain = v.rev; drawFax(); return; }
  if (kind !== 'link') { FAX_STOP(); v.faxing = true; }
  try { const p = navigator.clipboard.writeText(faxNo(v.j)); if (p && p.catch) p.catch(() => {}); } catch (e) {}   // 기다리지 않음: 기다리면 폰이 넘기기 창을 막을 수 있음
  if (kind === 'link') { await faxLink(v); return; }
  try { await navigator.share({ files: [f] }); }
  catch (e) { v.faxing = false; if (e && e.name !== 'AbortError' && SV === v && $('shMsg')) $('shMsg').textContent = '넘기는 창을 못 열었어요. [다운로드 PDF] 뒤 모바일팩스에서 붙여 주세요.'; return; }
  await faxDone(v, f);
}
async function faxNote(v, f) {   // 넘긴 것을 적음. 못 적었으면 다시 보내지 말고 적기만 다시(두 장 가지 않게)
  v.faxing = true; const done = await svRecord('팩스 넘김', f, v); v.faxing = false; v.faxLost = done === false ? f : null;
  if (SV === v) drawFax(); else if (v.faxLost) toast('팩스로 넘긴 기록을 못 남겼어요. 다시 보내기 전에 모바일팩스에서 보낸 내역을 확인해 주세요.');
}
let FAX_BUSY = false;
async function faxAnswer(j, key, rev, ans) {   // 앞에 넘긴 기록과 같은 내용으로 한 줄 더. 고치거나 지우지 않음
  if (FAX_BUSY) return; FAX_BUSY = true;
  try {
    const xs = (await API.outsOfJobs([j.id])).sort(byTime), top = Math.max(...xs.filter(x => x.item_key === key).map(x => x.rev)), x = xs.filter(y => y.item_key === key && y.rev === rev && /^팩스/.test(y.how)).at(-1);
    if (!x || top !== rev) { await loadOuts([j.id]); toast('그 사이 고친 출고증이 나갔어요. 화면을 다시 확인해 주세요.'); }
    else { if (x.how !== '팩스 ' + ans) await API.outAdd({ job_id: j.id, item_key: key, rev, how: '팩스 ' + ans, file_name: x.file_name, content: x.content }); await loadOuts([j.id]); toast(ans === '들어감' ? '팩스 들어감으로 적었어요.' : '팩스가 안 들어간 것으로 적었어요.'); }
  } catch (e) { toast('적지 못했어요. 다시 눌러 주세요: ' + ((e && e.message) || e)); }
  FAX_BUSY = false;
  if (SV && String(SV.j.id) === String(j.id)) drawFax(); else if (cur && cur.slips && String(cur.slips.id) === String(j.id)) openSlips(j, cur.note);
  if (TAB === 'pending') render();
}
const viewWord = (j, key) => !arrived(j) && outStates(j).some(x => x.diff.length && (x.key === key || !paperKeys(j).includes(x.key))) ? EMB ? '고친 출고증 보기 · 카톡 · 다운로드' : '고친 출고증 보기 · 수정' : EMB ? '미리보기 · 카톡 · 다운로드' : '출고증 보기 · 수정';   // 보내기는 업무비서에서(설계 107)
const needRemake = j => !arrived(j) && (outStates(j).some(x => x.diff.length) || (!wholeJob(j) && ownSlips(j).some(x => x.status === '만들어짐' && x.stale)));
function outRev(j, key, con) {   // 이 내용의 차례. 같은 내용이면 같은 차례(기록할 값도 앞의 것 그대로)
  const all = outsOf(j), own = all.filter(x => x.item_key === key), keys = paperKeys(j), prior = own.length ? own : all.filter(x => !keys.includes(x.item_key));   // 품목을 지우고 다시 넣었거나 톤↔말통이면 앞 기록에서 이어감
  if (!prior.length) return { rev: 1, con, diff: [] };
  const last = prior[prior.length - 1], diff = SlipMake.diffPaper(last.content, con);
  return diff.length ? { rev: Math.max(...prior.map(x => x.rev)) + 1, con, diff, last } : { rev: last.rev, con: own.length ? last.content : con, diff, last };
}
async function svRecord(how, f, v = SV) {   // 내보낸 뒤 한 줄 남김. 실패해도 보내기는 이미 끝났으므로 알리기만
  if (!v || !v.con || (v.outs = v.outs || new Set()).has(how)) return;
  v.outs.add(how); const say = t => { const e = $('shMsg'); if (SV === v && e) e.textContent = `${e.textContent} ${t}`.trim(); else toast(t); };
  try {
    const r = Number(await API.outAdd({ job_id: v.j.id, item_key: v.key, rev: v.rev, how, file_name: f.name, content: v.con }));
    if (r > v.rev) { v.rev = r; say('다른 기기에서 먼저 보낸, 내용이 다른 출고증이 있어요. 어느 것이 맞는지 확인해 주세요.'); }
    await loadOuts([v.j.id]);
  } catch (e) { v.outs.delete(how); if (/^팩스/.test(how)) return false; say('보낸 기록은 못 남겼어요. 나중에 내용을 고쳐도 다시 보내라는 표시가 안 나와요. 노트북 폴더에도 안 들어가요. 다시 누르면 또 해 봐요.'); return; }   // 차례를 모르면 폴더에도 안 넣음(앞 파일과 뒤바뀌지 않게)
  await svFile(v, say); if (TAB === 'pending') render(); return true;
}
const b64 = u => { let t = ''; for (let i = 0; i < u.length; i += 0x8000) t += String.fromCharCode(...u.subarray(i, i + 0x8000)); return btoa(t); };
async function svFile(v, say) {   // 내보낸 엑셀을 노트북 폴더 저장으로 걸기(설계 23). 한 장에 한 번. 실패해도 보내기는 이미 끝남
  if (v.filed || !v.xlsx) return; v.filed = true;
  const had = D.files.find(f => f.job_id === v.j.id && f.item_key === v.key && f.rev === v.rev && !['실패', '취소'].includes(f.status)); if (had) return;   // 같은 내용은 이미 걸려 있음
  try {
    const raw = new Uint8Array(await v.xlsx.arrayBuffer()), sha = [...new Uint8Array(await crypto.subtle.digest('SHA-256', raw))].map(x => x.toString(16).padStart(2, '0')).join('');
    const st = await API.fileAdd({ job_id: v.j.id, item_key: v.key, items: v.keys, rev: v.rev, product: v.product, file_name: v.xlsx.name, sha, size: raw.length, data: b64(raw) });
    if (st === '대기') say(laptop() === 'off' ? '노트북이 켜지면 폴더에도 저장돼요.' : '노트북 폴더에도 저장돼요.');
    else if (st === '지난 건') say('도착이 지난 건이라 노트북 폴더에는 안 넣었어요.');
    else if (st === '꺼짐') say('설정에서 출고증이 꺼져 있어 노트북 폴더에는 안 넣었어요.');
    await loadFiles([v.j.id]);
    try { const xs = await API.slipsOfJobs([v.j.id]); D.slips = D.slips.filter(x => x.job_id !== v.j.id).concat(xs).filter(x => !slipDone(x)); } catch (e) {}   // 같은 품목의 노트북 요청은 서버가 취소함
  } catch (e) { v.filed = false; say('노트북 폴더 저장은 못 걸었어요. 다른 [다운로드]·[카톡] 단추를 누르거나 다시 열어 보내면 또 해 봐요.'); }
}
// ---- 앱에서 출고증 만들기(설계 16): 미리보기 → 카톡 보내기·다운로드. 만드는 규칙은 slipmake.js, 양식 묶음은 서버(내 계정만) ----
let FM = { st: 'none', list: [], err: '', full: {}, seq: 0, busy: false, say: '' }, SV = null, SV_N = 0, LIBS = null;
async function loadForms() {   // 겹치면 마지막에 시작한 것만 반영
  const n = ++FM.seq; if (FM.st === 'none') FM.st = 'loading';
  let list = [], err = '';
  try { list = await API.forms(); } catch (e) { err = (e && e.message) || String(e) || '알 수 없는 오류'; }
  if (n !== FM.seq) return;
  if (!err) FM.list = list || [];
  FM.st = err && !FM.list.length ? 'err' : 'ok'; FM.err = err;   // 이미 받은 목록이 있으면 잠깐 끊겨도 그대로 씀
}
function drawForms() {   // 양식 상태가 바뀌면 보이는 곳만 다시 그림(입력 중인 창은 안 건드림)
  if ($('fmList')) $('fmList').innerHTML = formsLine();
  if ($('fmMsg')) $('fmMsg').textContent = FM.say;
  if (TAB === 'pending' || EMB) render();
  if (cur && cur.slips) { const j = D.jobs.find(x => x.id === cur.slips.id); if (j) openSlips(j, cur.note); }
}
let FM_WAIT = null;
function needForms() {   // 목록이 비었거나 못 받았을 때만 부름
  if (FM.list.length || FM.busy) return Promise.resolve();
  const was = FM.st + FM.err;
  FM_WAIT = FM_WAIT || loadForms().finally(() => { FM_WAIT = null; if (FM.st + FM.err !== was || FM.list.length) drawForms(); });
  return FM_WAIT;
}
// 품목 하나의 버튼. 못 보여 주면 이유 한 줄(준 12/23 "아직 버튼들이 보이지 않는다")
const isTon = x => x.unit === '톤', tonsOf = j => (j.items || []).filter(isTon), looseOf = j => (j.items || []).filter(x => !isTon(x));   // 톤 제품 = 출고증 한 장, 말·세트·포 = 그 장에 같이(설계 20)
const qtyName = x => `${x.product} ${x.qty}${x.unit}`;
function formBtn(j, it, i, many) {
  const loose = looseOf(j).length, one = tonsOf(j).length === 1;
  if (!isTon(it) && tonsOf(j).some(formOf)) return `<div class="lb fmwith">${esc(qtyName(it))}: ${one ? '위 출고증 한 장에 같이 들어가요' : '차가 여러 대라, 미리보기에서 어느 장에 넣을지 골라요'}</div>`;
  if (formOf(it)) return `<button class="bt bp" data-a="sview" data-j="${esc(j.id)}" data-i="${esc(itemKey(j, it, i))}">${many ? `${esc(it.product)} ${esc(it.qty)}${esc(it.unit)}<br>` : ''}${viewWord(j, itemKey(j, it, i))}${loose && one ? `<br><span style="font-weight:400">${loose + 1}품목 한 장</span>` : ''}</button>`;
  const why = !isTon(it) && FM.st === 'ok' && FM.list.length && !tonsOf(j).length ? `${qtyName(it)}: 말통만 나가는 출고증은 새 양식 파일을 한 번 넣으면 돼요`
    : FM.st === 'err' ? '양식 목록을 못 불러왔어요' : FM.st !== 'ok' ? '출고증 양식 확인 중…' : !FM.list.length ? '양식 파일을 넣으면 출고증 보기가 나와요'
    : nearJob(it) ? `${it.product}: ${nearJob(it).product} 양식은 있는데 이 이름을 몰라서 미리보기가 안 돼요. 이 양식이 아는 이름: ${Object.keys(nearJob(it).names).join(', ')}. 같은 제품이면 [내용 수정]에서 그 이름으로 바꾸고, 다른 제품이면 아래에서 직접 적어 주세요`
    : `${it.product || '이 제품'}: 앱용 출고증 양식이 아직 없어서 미리보기가 안 돼요${isTon(it) ? `(있는 양식: ${[...new Set(FM.list.filter(x => x.per !== 'job').map(x => x.product))].join(', ')}). 이 가운데 하나면 설정의 [폴더 별칭]에 '${it.product}=양식 이름'으로, 새 제품이면 아래에서 직접 적어 주세요` : ''}`;
  return `<div class="lb fmwhy">${esc(why)}</div>${FM.st === 'ok' && FM.list.length && isTon(it) && String(it.product || '').trim() ? `<button class="bt bp" data-a="ownask" data-j="${esc(j.id)}" data-i="${esc(itemKey(j, it, i))}">${many ? `${esc(it.product)} ` : ''}제품·규격·무게 직접 적기</button>` : ''}`;
}
// 건 하나가 한 장인 양식(설계 18): 이름표에 있는 품목이 하나라도 있으면 건 전체를 그 양식으로. 나머지 품목이 안 맞으면 만들 때 이유를 보이고 멈춤
const inNames = (f, p) => !!f.names && !!window.SlipMake && !!SlipMake.nameRow(f.names, p);
const nearJob = it => FM.list.find(f => f.per === 'job' && f.names && latestForm(f.product) === f && String(it.product || '').trim().startsWith(f.product));   // 양식은 있는데 이름만 모르는 것: 폴더 별칭으로는 안 풀림(설계 53)
const jobForms = () => FM.list.filter(f => f.per === 'job' && latestForm(f.product) === f);
const jobForm = j => jobForms().find(f => (j.items || []).some(x => inNames(f, x.product))) || jobForms().find(f => (j.items || []).some(x => (ownOf(x) || {}).form === f.product));
// 준이 직접 적은 제품(설계 65). 진짜 양식이나 이름표에 있는 이름이면 안 씀
const setOwn = x => { if (window.SlipMake) SlipMake.setOwnItems((x || {}).own_items); };
const ownOf = it => window.SlipMake && isTon(it) && !realForm(it) && !jobForms().some(f => inNames(f, it.product)) ? SlipMake.ownItem(it.product) : undefined;
const ownUsed = (j, it) => { const f = jobForm(j), o = window.SlipMake && isTon(it) ? f ? inNames(f, it.product) ? null : SlipMake.ownItem(it.product) : ownOf(it) : null; return o && (!f || o.form === f.product) ? o : undefined; };   // 이 건의 출고증에 정말 쓰이는 것
const ownText = o => o ? `${o.name} · ${o.spec} · 1포 ${o.kg}kg · ${o.form} 양식` : '';
const jobBtn = (j, key = '*') => `<button class="bt bp" data-a="sview" data-j="${esc(j.id)}" data-i="${key}">${viewWord(j, key)}${j.items.length > 1 ? `<br><span style="font-weight:400">${j.items.length}품목 한 장</span>` : ''}</button>`;
const noForm = j => FM.st === 'ok' && FM.list.length && (tonsOf(j).some(x => !formOf(x)) || (!tonsOf(j).length && !jobForm(j) && !wetForms().length));
// 톤 제품 없이 말통만 나가는 건(설계 21): 건 전체를 한 장으로. 어느 제품 양식인지는 품명('제품 이름 + 코트·프라이머…')으로 찾고, 모르거나 섞이면 미리보기에서 고름
const wetForms = () => FM.list.filter(f => f.per !== 'job' && Array.isArray(f.alias) && latestForm(f.product) === f);
const wetJob = j => (j.items || []).length > 0 && !tonsOf(j).length && !jobForm(j) && wetForms().length > 0;
const wholeJob = j => !!jobForm(j) || wetJob(j);
const wetBtn = j => jobBtn(j, '~');
const WET = /^\s*(코트|코팅|프라이머|구체|강화|침투|철근\s*방청|방청|액상)/;
const wetMatch = j => wetForms().filter(f => (j.items || []).some(x => { const p = String(x.product || '').trim().toLowerCase(); return f.alias.some(a => p.startsWith(a.toLowerCase()) && WET.test(p.slice(a.length))); }));
function formBar() {
  if (FM.busy) return `<div class="warn" id="fmbar" role="status">${esc(FM.say || '양식 넣는 중…')}</div>`;
  if (FM.st === 'err') return `<div class="warn" id="fmbar" role="status">출고증 양식 목록을 못 불러왔어요: ${esc(FM.err)}<button class="bt sm" data-a="fmre" style="margin-top:8px">다시 확인</button></div>`;
  if (FM.st !== 'ok' || FM.list.length) return '';
  return `<div class="warn" id="fmbar" role="status">출고증 양식이 아직 없어서 출고증을 못 보여 줘요. 받아 둔 양식 파일(출고증양식_….json)을 한 번만 넣으면 돼요.${FM.say ? `<br><b>${esc(FM.say)}</b>` : ''}<button class="bt bp" data-a="fmpick" style="margin-top:8px">양식 파일 넣기</button></div>`;
}
const latestForm = p => FM.list.filter(x => x.product === p).sort((a, b) => String(b.created_at).localeCompare(String(a.created_at)))[0];
const formOf = it => realForm(it) || (ownOf(it) ? latestForm(ownOf(it).form) : undefined);
const realForm = it => { const a = ((Ship.CFG.SLIP || {}).folder_alias || {})[it.product], f = latestForm(a || it.product) || (!a && isTon(it) && window.SlipMake ? latestForm(SlipMake.guessShort(it.product)) : undefined); return f && f.per === 'job' ? undefined : f; };   // 이름 연결은 노트북 프로그램과 같은 규칙(폴더 별칭 → 같은 이름 → '이름 몰탈'이면 '이름', 설계 25)
const canon = v => v && typeof v === 'object' ? '{' + Object.keys(v).sort().map(k => JSON.stringify(k) + ':' + canon(v[k])).join(',') + '}' : JSON.stringify(v) || '';   // 서버 jsonb 는 열쇠 순서를 바꾸므로 순서와 상관없이 비교
const unb64 = t => Uint8Array.from(atob(t), c => c.charCodeAt(0));
const formHash = async d => [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode([d.layout, d.xlsx, d.pdf, d.png].join('\n'))))].map(x => x.toString(16).padStart(2, '0')).join('');
const addScript = src => new Promise((ok, no) => { const s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = () => { s.remove(); no(new Error('프로그램 조각을 못 받았어요: ' + src)); }; document.head.append(s); });
let GULIM_F = null;
function gulimFont() {   // 굴림을 쓰는 양식일 때만 받음(약 1MB)
  GULIM_F = GULIM_F || (async () => { const r = await fetch('vendor/baekmuk-gulim.ttf'); if (!r.ok) throw new Error('글꼴을 못 받았어요'); const b = await r.arrayBuffer(), face = new FontFace('SlipGulim', b); await face.load(); document.fonts.add(face); return b; })().catch(e => { GULIM_F = null; throw e; });
  return GULIM_F;
}
function slipLibs() {   // 처음 쓸 때만 받음(약 4MB). 실패하면 다음에 다시
  LIBS = LIBS || (async () => {
    const [font] = await Promise.all([fetch('vendor/baekmuk-dotum.ttf').then(r => { if (!r.ok) throw new Error('글꼴을 못 받았어요'); return r.arrayBuffer(); }), window.PDFLib || addScript('vendor/pdf-lib.min.js'), window.fontkit || addScript('vendor/fontkit.umd.min.js')]);
    const face = new FontFace('SlipDotum', font); await face.load(); document.fonts.add(face);
    return { font, lib: window.PDFLib, fk: window.fontkit };
  })().catch(e => { LIBS = null; throw e; });
  return LIBS;
}
const siteNames = j => D.jobs.concat(D.removed).filter(x => x.id !== j.id).map(x => x.site_name).filter(Boolean);
async function makeSlip(j, it, okNo, picks, wet, onPrint) {   // wet: 말통만 있는 건 { form: 고른 양식 이름 }.
  // it 가 없으면 건 전체를 한 장으로. picks: 차가 여러 대일 때 이 장에 넣기로 고른 품목
  let extra = [], left = [], wf = null;
  if (wet) {
    if (tonsOf(j).length || !(j.items || []).length) throw new SlipMake.SlipStop('품목이 바뀌었어요. 닫고 다시 눌러 주세요');
    const m = wet.form ? wetForms().filter(x => x.product === wet.form) : wetMatch(j);
    if (m.length !== 1) { const e = new SlipMake.SlipStop(m.length ? `품목에 제품이 여러 개 섞여 있어요(${m.map(x => x.product).join(', ')}). 어느 제품 양식으로 만들까요?` : '품명만으로는 어느 제품 양식인지 몰라요. 양식을 골라 주세요.'); e.code = 'form'; throw e; }
    wf = m[0]; it = j.items[0]; extra = j.items.slice(1);
  } else if (it) {
    if (tonsOf(j).length < 2) extra = looseOf(j);
    else if (looseOf(j).length) {
      if (!picks) { const e = new SlipMake.SlipStop('톤 제품이 여러 줄이라 차가 여러 대로 보여요. 이 장에 같이 넣을 품목을 골라 주세요.'); e.code = 'pick'; throw e; }
      const inThis = x => picks.includes(itemKey(j, x, j.items.indexOf(x))); extra = looseOf(j).filter(inThis); left = looseOf(j).filter(x => !inThis(x));
    }
  }
  const f = wf || (it ? formOf(it) : jobForm(j)), own = it && !wet ? ownOf(it) : null;
  if (!f && it && isTon(it) && String(it.product || '').trim()) { const e = new SlipMake.SlipStop(`양식에 없는 제품: ${String(it.product).trim()}`); e.code = 'own'; e.items = [String(it.product).trim()]; throw e; }
  if (!f) throw new SlipMake.SlipStop('이 제품은 아직 앱용 양식이 없어요');
  const d = FM.full[f.ver] || await API.form(f.product, f.ver);
  if (!d || await formHash(d) !== f.ver) throw new Error('양식 파일이 깨졌어요. 만들지 않았어요');
  FM.full[f.ver] = d;
  const lay = JSON.parse(d.layout);
  if ((lay.not_for || []).some(x => x && String(j.company || '').includes(x))) throw new SlipMake.SlipStop('이 회사 출고증은 양식이 달라 아직 앱에서 못 만들어요');   // 회사 이름은 양식 묶음(비공개)에만
  if ((lay.only_for || []).length && !lay.only_for.some(x => String(j.company || '').includes(x))) throw new SlipMake.SlipStop('이 회사는 이 양식을 쓰는 회사가 아니에요. 회사 이름을 확인해 주세요');
  if (!it && (lay.per !== 'job' || canon(lay.names) !== canon(d.names))) throw new Error('양식 이름표가 안 맞아요. 만들지 않았어요');
  const on0 = wet || !it ? j.items : [it, ...extra], key = wet ? '~' : it ? keyIn(j)(it) : '*', pe = SlipMake.printEdit(j, key, on0), edit = pe && !pe.stale ? pe.rows : null;   // 출고증만 고쳐 쓴 것(설계 104)
  const P = { key, base: SlipMake.printBase(on0), rows: SlipMake.printRows(j, on0, lay, own), max: 0, refine: lay.kind === 'refine', on: edit, stale: pe && pe.stale ? pe.rows : null, real: on0.map(qtyName).join(' · ') };
  try { P.max = SlipMake.printMax(lay); } catch (e) {}   // 품목 줄 자리를 모르는 옛 양식은 고쳐 쓰기 없음
  if (onPrint) onPrint(P);
  const vals = it ? SlipMake.values(j, it, lay, extra, { own, edit }) : SlipMake.refineValues(j, lay, edit);
  if (!it && okNo !== vals.site.v && SlipMake.siteNoOk(vals.site.v) && siteNames(j).includes(vals.site.v)) { const e = new SlipMake.SlipStop(`${vals.site.v}은(는) 다른 건에도 있는 현장명이에요. 그대로 써도 되면 아래를 눌러 주세요`); e.code = 'no'; throw e; }
  const items = SlipMake.place(vals, lay), gulim = items.some(x => x.font === 'g'), [L, G] = await Promise.all([slipLibs(), gulim ? gulimFont() : null]);
  const img = await createImageBitmap(new Blob([unb64(d.png)], { type: 'image/png' })), c = document.createElement('canvas'); c.width = img.width; c.height = img.height;
  SlipMake.drawPreview(c.getContext('2d'), img, items, lay, { d: 'SlipDotum', g: gulim ? 'SlipGulim' : '' });
  const png = await new Promise((ok, no) => c.toBlob(b => b ? ok(b) : no(new Error('미리보기 그림을 못 만들었어요')), 'image/png'));
  const pdf = await SlipMake.makePdf(unb64(d.pdf), { d: L.font, g: G }, items, L.lib, L.fk), xlsx = await SlipMake.makeXlsx(unb64(d.xlsx), lay, vals, `app:${j.id}`);
  const R = outRev(j, key, SlipMake.paperContent(j, wet || !it ? j.items : [it, ...extra], keyIn(j), !it, x => ownText(ownUsed(j, x)), key));
  const name = (edit ? SlipMake.printFileName(lay.maker, it ? own ? own.name : f.product : (SlipMake.jobRow(lay, j.items[0].product) || {}).short || f.product, j, edit, P.rows[0]) : it ? SlipMake.fileName(lay.maker, own ? own.name : f.product, it, j, extra, own ? [] : lay.alias) : SlipMake.refineFileName(lay, j)) + SlipMake.revTail(R.rev), F = (b, ext, type) => new File([b], `${name}.${ext}`, { type });
  const ton = it && !wet ? SlipMake.noteTon(j) : null;
  const on = (wet || !it ? j.items : [it, ...extra]).filter(x => x.unit !== '톤'), re = on.filter(x => SlipMake.printName(x) !== String(x.product || '').trim());
  return { product: own ? own.name : f.product, keys: (wet || !it ? j.items : [it, ...extra]).map(keyIn(j)), names: edit ? [] : (it ? re.map(x => `${String(x.product).trim()} → ${SlipMake.printName(x)}`) : j.items.filter(x => !ownUsed(j, x) && !SlipMake.asTyped(x) && !Object.prototype.hasOwnProperty.call(lay.names, String(x.product || '').trim())).map(x => `${String(x.product).trim()} → ${SlipMake.jobRow(lay, x.product).name}`)), warn: [...(on.length && NM.st !== 'ok' ? ['정식명 목록을 못 읽어서 품명을 건에 적힌 그대로 찍었어요. 닫고 다시 열면 또 읽어요'] : []), ...vals._warn, ...sameNo(j, vals._no), ...(left.length ? [`이 장에 안 넣은 품목: ${left.map(qtyName).join(', ')} — 다른 장에 넣었는지 확인해 주세요`] : [])], info: vals._no && !wet && tonsOf(j).length > 1 ? `차가 ${tonsOf(j).length}대라 출고번호를 나눠 찍어요: ${tonsOf(j).map(x => SlipMake.shipNo(j, x)).join(' · ')} (이 장은 ${vals._no})` : '', ask: !edit && ton && ton !== Number(it.qty) ? ton : null, print: P, name, rev: R.rev, con: R.con, chg: R.diff, was: R.last, png: F(png, 'png', 'image/png'), pdf: F(pdf, 'pdf', 'application/pdf'), xlsx: F(xlsx, 'xlsx', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet') };
}
const nosOf = j => jobForm(j) ? [] : [...new Set(tonsOf(j).length ? tonsOf(j).map(x => SlipMake.shipNo(j, x)) : [SlipMake.shipNo(j)])].filter(Boolean);
const sameNo = (j, no) => no && D.jobs.some(x => x.id !== j.id && nosOf(x).includes(no)) ? [`출고번호 ${no}은(는) 다른 건에도 있어요. 확인해 주세요`] : [];
const isPhone = () => /Android|iPhone|iPad/i.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
const canSend = f => { try { return !!(navigator.canShare && navigator.share && navigator.canShare({ files: [f] })); } catch (e) { return false; } };
function svDrop() { clearTimeout(TK_T); if (SV && SV.url) URL.revokeObjectURL(SV.url); SV = null; }
async function openSlipView(j, key, from, okNo, picks, form) {   // key '*' = 건 전체 한 장, '~' = 말통만 있는 건 한 장(form: 고른 양식)
  const whole = key === '*' || key === '~', it = whole ? null : (j.items || []).find((x, i) => itemKey(j, x, i) === key); if (!whole && !it) return;
  svDrop(); const n = ++SV_N; cur = { slipview: j }; SV = { n, j, key, from, okNo, picks, form }; drawSlipView(it, '<div class="lb" id="svwait">만드는 중… 처음 한 번은 글꼴을 받느라 조금 걸려요.</div>');
  try {
    await Promise.all([loadOuts([j.id]), NM.st === 'ok' ? null : loadNames(), ckLoad(j), EMB ? null : loadFiles([j.id])]); if (!SV || SV.n !== n) return; SV.seen = true;   // 다른 기기에서 보낸 것까지 보고 차례를 정함
    const r = await makeSlip(j, it, okNo, picks, key === '~' ? { form } : null, P => { if (SV && SV.n === n) SV.print = P; }); if (!SV || SV.n !== n) return;
    Object.assign(SV, r, { url: URL.createObjectURL(r.png) });
    const rv = r.rev > 1 && (r.chg.length || D.outsErr || !paperSent(j, key, r.rev)) ? `<div class="${r.chg.length ? 'warn' : 'lb'}" id="svrev">변경본이에요(파일 이름 끝 ${esc(SlipMake.revTail(r.rev))}).${r.chg.length ? ` ${outWord(r.was)} 출고증(${tm(r.was.created_at)})에서 바뀌었어요.${chgList(r.chg)}받는 분께 앞의 출고증 대신 이것을 쓰라고 알려 주세요.` : ''}</div>`
      : D.outsErr ? '<div class="warn" id="svrev">전에 보낸 기록을 못 읽어서 변경본인지 확인하지 못했어요. 파일 이름에 _변경이 안 붙었을 수 있어요.</div>' : '';
    drawSlipView(it, `${rv}${r.info ? `<div class="lb" id="svinfo">${esc(r.info)}</div>` : ''}${r.names.length ? `<div class="lb" id="svname">품명은 연결해 둔 정식명으로 찍어요: ${r.names.map(esc).join(' · ')}</div>` : ''}${ownLine(j, it)}${ckBox(j, true)}${r.warn.filter(x => !thinOf(j).length || !/^주소에 시·도 없음/.test(x)).map(x => `<div class="warn">${esc(x)}</div>`).join('')}
    ${r.ask ? `<div class="warn" id="svask">참조에 송장 ${r.ask}톤이 적혀 있어요. 지금 출고증에는 실제 수량(${esc(it.qty)}톤)만 있어요.<button class="bt sm" data-a="svinv" data-v="${r.ask}톤" style="margin-top:8px">비고에 송장 ${r.ask}톤 기준도 함께 적기</button></div>` : ''}
    <div id="svsite" style="display:flex;justify-content:space-between;align-items:center;gap:8px"><div style="min-width:0;overflow-wrap:anywhere"><span class="lb">현장명</span> <b>${esc(String(j.site_name || '').trim() || '없음')}</b></div><button class="bt sm" data-a="svsite" style="width:auto;flex:none">현장명 고치기</button></div>
    ${printBox()}
    <img id="svimg" src="${SV.url}" alt="출고증 미리보기" style="width:100%;background:#fff;border-radius:8px">
    <div id="svsend" style="display:flex;flex-direction:column;gap:10px"></div>
    <div id="svfax" style="display:flex;flex-direction:column;gap:10px"></div>`);
    drawSend(); drawFax();
    talkLoad();
  } catch (e) {
    if (!SV || SV.n !== n) return;
    if (e && e.code === 'newform') { drawSlipView(it, `<div class="warn" id="sverr">${esc(e.message)}</div><button class="bt bp" data-a="fmpick">양식 파일 넣기</button>`); return; }
    if (e && e.code === 'own') { drawOwn(j, it, e.items, e.form || ''); return; }
    if (e && e.code === 'form') {   // 저절로 정하지 않음. 고른 것은 저장 안 함
      drawSlipView(it, `<div class="warn" id="sverr">${esc(e.message)}</div>
      <div class="btns">${wetForms().map(x => `<button class="bt svfm" data-a="svform" data-v="${esc(x.product)}">${esc(x.product)} 양식</button>`).join('')}</div><div class="lb">공급자 이름·도장이 그 양식의 것으로 찍혀요. 고른 것은 저장되지 않아서 다시 열면 또 물어요.</div>`);
      return;
    }
    if (e && e.code === 'pick') {
      drawSlipView(it, `<div class="warn" id="sverr">${esc(e.message)}</div>
      ${looseOf(j).map(x => `<label style="display:flex;gap:10px;align-items:center;min-height:44px"><input type="checkbox" class="svpk" value="${esc(itemKey(j, x, j.items.indexOf(x)))}" style="width:22px;height:22px">${esc(qtyName(x))}</label>`).join('')}
      <button class="bt bp" data-a="svpick">고른 대로 만들기</button><div class="lb">안 고른 품목은 이 장에 안 적혀요. 고른 것은 저장되지 않아서 다시 열면 또 물어요.</div>`);
      return;
    }
    if (e && e.code === 'no') { drawSite(j, it, e.message); return; }
    drawSlipView(it, `${ckBox(j, true)}<div class="warn" id="sverr">${esc(e && e.name === 'SlipStop' ? '만들지 않았어요 · ' + e.message : '못 만들었어요 · ' + ((e && e.message) || e))}</div>${ownLine(j, it)}${printBox()}`);
  }
}
// ---- 출고증만 고쳐 쓰기(설계 104): 제품명·규격·수량·비고를 적은 대로 찍음. 업무와 장부의 수량은 그대로 ----
function printBox() {
  const P = SV && SV.print; if (!P || !P.max) return '';
  const b = '<button class="bt sm" data-a="svprint" style="width:auto;flex:none">제품·수량 고쳐 쓰기</button>', L = xs => xs.map(r => `<div>${esc(SlipMake.printLine(r))}</div>`).join('');
  if (P.on) return `<div class="cd" id="svprint"><div style="display:flex;justify-content:space-between;align-items:center;gap:8px"><b>출고증만 고쳐 썼어요</b>${b}</div>${L(P.on)}<div class="lb">실제 출고: ${esc(P.real)}. 업무와 장부에는 실제 수량이 그대로 남아요.</div></div>`;
  return `${P.stale ? `<div class="warn" id="svstale">업무의 품목이 바뀌어서 전에 고쳐 쓴 글은 안 찍었어요. 필요하면 다시 고쳐 써 주세요.${L(P.stale)}</div>` : ''}<div id="svprint" style="display:flex;justify-content:space-between;align-items:center;gap:8px"><span class="lb">출고증에 찍는 제품·수량이 실제와 다르면</span>${b}</div>`;
}
function drawPrint(rows) {
  const v = SV, P = v && v.print; if (!P) return; const j = v.j, xs = rows || (P.on || P.rows).map(r => ({ ...r }));
  cur = { slipview: j, print: true };
  const F = (i, k, label, val, more) => `<div style="min-width:0;width:100%"><label for="pr_${k}${i}">${label}</label><input style="width:100%;box-sizing:border-box" id="pr_${k}${i}" data-s="print.${k}.${i}" value="${esc(val)}" autocomplete="off" ${more}></div>`;
  drawSlipView(/^[*~]$/.test(v.key) ? null : j.items.find((x, i) => itemKey(j, x, i) === v.key), `<div class="warn" id="prhelp">여기서 고친 글은 <b>출고증에만</b> 찍혀요. 업무와 장부에는 실제 수량(${esc(P.real)})이 그대로 남고, 제품명이나 수량이 다르면 장부 비고에 '송장표기'로 적어요. 실제 수량도 바꾸려면 아래 [내용 수정]에서 고쳐 주세요.</div>
  ${xs.map((r, i) => `<section class="cd fm fst prrow" data-per="${esc(r.per || 0)}" aria-label="${i + 1}번째 줄"><div style="display:flex;justify-content:space-between;align-items:center;width:100%;min-height:44px"><b>${i + 1}번째 줄</b>${xs.length > 1 ? `<button class="bt sm" data-a="prdel" data-v="${i}" style="width:auto">이 줄 빼기</button>` : ''}</div>
    ${F(i, 'name', '제품명', r.name, 'maxlength="40"')}
    <div style="display:grid;grid-template-columns:${P.refine ? '1fr 1fr' : '1fr'};gap:8px;width:100%">${F(i, 'spec', '규격', r.spec, 'maxlength="30"')}${P.refine ? F(i, 'unit', '단위', r.unit || '', 'maxlength="20" placeholder="예: 25 KG,포"') : ''}</div>
    <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;width:100%">${F(i, 'kg', '수량 (kg)', r.kg === '' ? '' : Number(r.kg).toLocaleString('ko-KR'), 'inputmode="numeric" maxlength="12" placeholder="예: 24,000"')}${F(i, 'rem', '비고 (포·말 수)', r.rem, 'maxlength="40" placeholder="예: 960포"')}</div>
    <div class="lb" data-pr="${i}" role="status"></div></section>`).join('')}
  ${xs.length < P.max ? '<button class="bt" data-a="pradd">줄 더하기</button>' : `<div class="lb">이 양식은 한 장에 ${P.max}줄까지예요.</div>`}
  <button class="bt bp" data-a="prsave">이대로 출고증 만들기</button>
  ${P.on ? '<button class="bt" data-a="prreset">실제 제품·수량으로 되돌리기</button>' : ''}<button class="bt" data-a="svkeep">그만두기</button>`);
  cur.snap = formNow(); printTon();
}
const printRead = () => [...document.querySelectorAll('.prrow')].map((e, i) => { const g = k => $(`pr_${k}${i}`).value.replace(/\s+/g, ' ').trim(); return { name: g('name'), spec: g('spec'), kg: g('kg').replace(/,|\s|kg$/gi, ''), rem: g('rem'), per: +e.dataset.per || 0, ...(SV.print.refine ? { unit: g('unit') } : {}) }; });
function printTon() { printRead().forEach((r, i) => { const e = document.querySelector(`[data-pr="${i}"]`), n = Number(r.kg); if (e) e.textContent = r.kg && n > 0 ? `= ${(n / 1000).toLocaleString('ko-KR')}톤${r.per && !Number.isInteger(n / r.per) ? ` · ${r.per}kg로 나누어 떨어지지 않아요. 비고를 확인해 주세요` : ''}` : ''; }); }
/** 수량을 고치면 비고의 맨 앞 숫자(포·말 수)를 맞춰 줌. 비고를 직접 고친 줄은 안 건드림 */
function printType(e) {
  const m = /^print\.(kg|rem)\.(\d+)$/.exec(e.dataset.s || ''); if (!m) return; const sec = e.closest('.prrow'), i = +m[2];
  if (m[1] === 'rem') { sec.dataset.mine = '1'; return; }
  const r = printRead()[i], n = Number(r.kg) / r.per; if (!sec.dataset.mine && r.per && Number.isInteger(n) && n > 0 && /^[\d,]+/.test(r.rem)) $('pr_rem' + i).value = r.rem.replace(/^[\d,]+/, SV.print.refine ? n.toLocaleString('ko-KR') : String(n)).replace(/\(송장[^)]*\)/, ''); printTon();
}
async function printSave(b, reset) {
  const v = SV, P = v && v.print; if (!P) return; const rows = reset ? null : printRead(), bad = rows && SlipMake.printBad(rows, P.max);
  if (bad) { shSay(`${rows.length > 1 ? `${bad[0] + 1}번째 줄: ` : ''}${bad[2]}`); const e = $(`pr_${bad[1]}${bad[0]}`); if (e) e.focus(); return; }
  const me = cur, say = rows && SlipMake.printSay(rows, P.rows); b.disabled = true; shSay('저장 중…');
  try { await API.savePrint(v.j.id, P.key, rows ? { base: P.base, rows: rows.map(r => ({ ...r, kg: Number(r.kg) })), ...(say ? { say } : {}) } : null); }
  catch (e) { b.disabled = false; if (cur === me) shSay('저장하지 못했어요: ' + ((e && e.message) || e) + ' · 적은 내용은 그대로 있어요. 다시 눌러 주세요.'); return; }
  await refresh(); if (cur !== me || SV !== v) return;
  const j = D.jobs.find(x => String(x.id) === String(v.j.id)); if (!j) { closeSheet(); return; }
  cur = { slipview: j }; render(); await openSlipView(j, v.key, v.from, v.okNo, v.picks, v.form);
}
/** 현장명 적기(설계 74): 비었거나 다른 건과 번호가 같을 때, 또는 [현장명 고치기]. 모양은 안 따지고 누르기 전에는 저장 안 함 */
function drawSite(j, it, why) {
  const was = String(j.site_name || '').trim(), next = SlipMake.nextNo(SlipMake.fillSido(j.dest_addr, j.dest_addr), siteNames(j)), sure = /\d$/.test(next);
  cur = { slipview: j, site: true };
  drawSlipView(it, `${why ? `<div class="warn" id="sverr">${esc(why)}</div>` : ''}
  <label class="lb" for="svno">현장명 (출고증에 적은 그대로 찍혀요)</label><input id="svno" data-s="svno" value="${esc(was || next)}" maxlength="100" placeholder="예: 가상-3, 가상(바닥)-1" autocomplete="off" style="width:100%">
  ${was && why && sure ? `<button class="bt sm" data-a="svnext" data-v="${esc(next)}" style="width:auto">다음 번호 ${esc(next)} 넣기</button>` : ''}
  <button class="bt bp" data-a="svno">이 현장명으로 만들기</button>
  ${why ? '' : '<button class="bt" data-a="svkeep">그대로 두기</button>'}
  <div class="lb">${!was ? `${sure ? '넣어 둔 것은 앱에 보이는 건 가운데 가장 큰 번호의 다음이에요. ' : ''}마음대로 바꿔 적어도 돼요. ` : ''}누르면 이 건의 현장명으로 저장돼요.</div>`);
  cur.snap = formNow();
}
// ---- 양식에 없는 제품 직접 적기(설계 65): 제품명·규격·한 포 무게. 내 계정 설정에 기억하고 다음부터 안 물음 ----
const ownIn = (j, it) => (it ? [it] : j.items || []).filter(x => ownUsed(j, x));
const ownLine = (j, it) => { const xs = ownIn(j, it); return xs.length ? `<div class="cd" id="svown"><div style="display:flex;justify-content:space-between;align-items:center;gap:8px"><b>직접 적은 제품</b><button class="bt sm" data-a="svown" style="width:auto">고치기</button></div>${xs.map(x => `<div>${esc(ownText(ownUsed(j, x)))}</div>`).join('')}</div>` : ''; };
function drawOwn(j, it, names, form, back) {   // form 이 있으면 그 양식으로 고정(아는 제품과 한 장), 없으면 준이 고름
  const was = names.map(n => SlipMake.ownItem(n) || {}), forms = [...jobForms(), ...wetForms()].map(f => f.product), pick = (was.find(x => forms.includes(x.form)) || {}).form || '';
  cur = { slipview: j, own: { names, form, back: !!back } };
  const F = (k, i, label, v, more) => `<label for="ow_${k}${i}">${label}</label><input id="ow_${k}${i}" data-s="own.${k}.${i}" value="${esc(v)}" autocomplete="off" ${more}>`;
  drawSlipView(it, `<div class="warn" id="ownask">${back ? '직접 적은 값을 고쳐요. 이 제품이 들어가는 다음 출고증에도 똑같이 바뀌어요.' : `<b>${names.map(esc).join(', ')}</b>: 출고증 양식에 없는 제품이에요. 아래에 한 번 적으면 기억해 두고 다음부터는 안 물어요.`}</div>
  ${names.map((n, i) => `<section class="cd fm fst ownit" aria-label="${esc(n)}">${names.length > 1 || n !== (was[i].name || n) ? `<b>${esc(n)}</b>` : ''}
    ${F('name', i, '제품명 (출고증에 찍을 이름)', was[i].name || n, 'maxlength="40"')}
    ${F('spec', i, '규격', was[i].spec || '', 'maxlength="30" placeholder="예: 25KG"')}
    ${F('kg', i, '한 포 무게 (kg)', was[i].kg || '', 'inputmode="decimal" maxlength="6" placeholder="예: 25"')}
    <div class="lb" data-own="${i}" role="status"></div></section>`).join('')}
  ${form ? `<div class="lb">${esc(form)} 양식으로 만들어요. 공급자 이름·도장도 그 양식의 것이 찍혀요.</div>` : `<div class="fm fst"><label for="ow_form">어느 양식으로 만들까요?</label><select id="ow_form" data-s="own.form"><option value="">골라 주세요</option>${forms.map(f => `<option value="${esc(f)}" ${f === pick ? 'selected' : ''}>${esc(f)} 양식</option>`).join('')}</select></div><div class="lb">공급자 이름·도장이 고른 양식의 것으로 찍혀요.</div>`}
  <button class="bt bp" data-a="ownsave">저장하고 출고증 만들기</button>
  ${back ? '' : '<div class="lb">이미 있는 제품인데 이름만 다르게 적힌 것이면 여기 적지 말고 [내용 수정]에서 이름을 바꿔 주세요.</div>'}`);
  cur.snap = formNow(); ownCount();
}
function ownCount() {   // 적는 동안 포 수를 바로 보여 줌
  const o = cur && cur.own; if (!o) return;
  o.names.forEach((n, i) => { const e = document.querySelector(`[data-own="${i}"]`), kg = $('ow_kg' + i).value.trim(); if (!e) return;
    e.textContent = !/^\d{1,4}(\.\d)?$/.test(kg) || !(+kg > 0) ? '' : (cur.slipview.items || []).filter(x => isTon(x) && SlipMake.ownKey(x.product) === SlipMake.ownKey(n)).map(x => { const g = Math.round(Number(x.qty) * 1e6), p = Math.round(+kg * 1000); return g % p ? `${x.qty}톤은 ${kg}kg 포로 나누어 떨어지지 않아요` : `${x.qty}톤 ÷ ${kg}kg = ${(g / p).toLocaleString('ko-KR')}포`; }).join(' · '); });
}
async function ownSave(b) {
  const o = cur && cur.own, v = SV; if (!o || !v) return;
  const val = id => $(id).value.trim(), form = o.form || val('ow_form'), rows = o.names.map((n, i) => ({ n, v: { name: val('ow_name' + i), spec: val('ow_spec' + i), kg: val('ow_kg' + i), form } }));
  for (const [i, x] of rows.entries()) { const bad = SlipMake.ownBad(x.v); if (bad) { shSay((rows.length > 1 ? x.n + ': ' : '') + bad); const e = $(/^제품명/.test(bad) ? 'ow_name' + i : /^규격/.test(bad) ? 'ow_spec' + i : /^한 포/.test(bad) ? 'ow_kg' + i : 'ow_form'); if (e) e.focus(); return; } }
  const me = cur; b.disabled = true; shSay('저장 중…'); let x;
  try {
    await API.freshSettings(); x = JSON.parse(JSON.stringify((DEMO ? S.settings || DEMO_CFG : SETTINGS) || {}));   // 다른 설정은 서버에 있는 그대로 두고 이 제품만 바꿈
    x.own_items = Object.fromEntries(Object.entries(x.own_items || {}).filter(([k]) => !rows.some(r => SlipMake.ownKey(k) === SlipMake.ownKey(r.n))));
    for (const r of rows) x.own_items[SlipMake.ownKey(r.n)] = { ...r.v, kg: +r.v.kg };
    await API.saveOwn(x);
  } catch (e) { b.disabled = false; if (cur === me) shSay('저장하지 못했어요: ' + ((e && e.message) || e) + ' · 적은 내용은 그대로 있어요. 다시 눌러 주세요.'); return; }
  if (!DEMO) SETTINGS = x; setOwn(x);
  if (cur !== me || SV !== v) { render(); return; }
  const j = D.jobs.find(y => String(y.id) === String(v.j.id)); cur = { slipview: v.j }; render(); if (!j) { closeSheet(); return; }
  await openSlipView(j, jobForm(j) ? '*' : v.key === '*' ? itemKey(j, j.items.find(isTon), j.items.indexOf(j.items.find(isTon))) : v.key, v.from, v.okNo, v.picks);
}
// ---- 보내기 칸(설계 70): 종류를 고르고 방 단추 1개 + 직접 하는 단추. 보내는 동작과 기록은 전 것 그대로 ----
const svKind = v => v.kind && v[v.kind] ? v.kind : XL_MISS && v.xlsx ? 'xlsx' : 'pdf';
function directBtns(v) {
  const k = svKind(v), bt = (a, val, t, off) => `<button class="bt svd" data-a="${a}" ${val ? `data-v="${val}"` : ''} ${off ? 'disabled' : ''}>${t}</button>`;
  if (!isPhone()) return k === 'pdf' ? bt('svdown', 'pdf', 'PDF 받기') : k === 'png' ? bt('svcopy', '', '그림 복사 (카톡에 Ctrl+V)')
    : `${bt('svxl', '', '엑셀 받기')}<div class="lb">받은 뒤 다운로드 목록에서 그 파일을 카톡 대화창으로 끌어다 놓으세요.</div>`;
  const w = xlWay(v), x = faxLast(v.j, v.key, v.rev);
  const note = k !== 'xlsx' ? '' : w === 'none' ? '<div class="lb">이 엑셀은 폰에서 바로 못 넘겨요. [파일 받기] 뒤 폰의 파일 앱에서 카톡으로 공유하세요.</div>'
    : w === 'share' ? '' : XL_MISS ? '<div class="warn" id="svxlno">카톡이 바로 안 열렸어요. 폰에 [팩스·카톡 연결] 앱 0.3이 있어야 해요(옛 앱이면 새로 깔아 주세요). 없으면 [파일 받기] 뒤 폰의 파일 앱에서 카톡으로 공유하세요.</div>'
    : '<div class="lb">엑셀을 [카톡(휴대폰)]으로 보내려면 이 폰에 [팩스·카톡 연결] 앱 0.3이 있어야 해요.</div>';
  const fax = faxNo(v.j) ? `<button class="bt" data-a="svfaxopen" aria-expanded="${faxShown(v)}">${x && x.how === '팩스 들어감' ? '팩스 ✓' : '팩스'}</button>` : '';
  return `<div class="btns" style="gap:8px${fax ? '' : ';grid-template-columns:1fr'}">${bt('svdown', k, '파일 받기', k === 'png')}${fax}</div>${note}`;
}
/** 카톡(휴대폰): 이 폰의 카톡이 열림. 컴퓨터에서는 없음(설계 101) */
function phoneKakao(v) {
  if (!isPhone()) return ''; const k = svKind(v), bt = (a, t, off) => `<button class="bt tkb" data-a="${a}" data-v="${k}" ${off ? 'disabled' : ''}>${t}</button>`, T = '카톡(휴대폰)<small>받을 방을 직접 고름</small>';
  return k === 'xlsx' ? bt('svxl', T, xlWay(v) === 'none') : canSend(v[k]) && canSend(v.pdf) ? bt('svkakao', T) : k === 'png' ? bt('svcopy', '그림 복사<small>카톡에 붙여넣기</small>') : bt('svkakao', '카톡(휴대폰)<small>이 폰에서는 안 됨</small>', true);
}
/** 이 출고증을 내보낸 기록. 보낸 뒤에도 다시 보낼 수 있다는 것을 알림 */
function sentLine(v) {
  const xs = outsOf(v.j).filter(x => x.item_key === v.key && SENT.test(x.how)); if (!xs.length) return ''; const l = xs.slice(-4).reverse(), same = canon(xs.at(-1).content) === canon(v.con);
  return `<div class="lb" id="svhist"><b>보낸 기록</b> ${l.map(x => `${esc(x.how === OUT_OFF ? '발송 완료 처리' : x.how)} ${tm(x.created_at)}`).join(' · ')}${xs.length > 4 ? ` 외 ${xs.length - 4}건` : ''}<br>${same ? '다시 보낼 수 있어요. 틀린 곳은 아래 [내용 수정]으로 고친 뒤 보내세요.' : '보낸 뒤 내용이 바뀌었어요. 지금 내용으로 다시 보내세요.'}</div>`;
}
// 보내기는 업무비서에서 하므로 장부앱에서는 작은 단추 뒤에 둠(설계 107). 업무비서 창 안(EMB)과 업무비서에 없는 건은 펼친 채
function sendOpen(v) {   // 보내는 중이거나 확인할 것이 있으면 저절로 펼침. 한번 펼치면 [접기]를 누를 때까지 그대로
  if (EMB || v.sendOpen) return true; if (v.sendShut) return false;
  return v.sendOpen = !v.j.task_id || !!v.faxLost || (XL_MISS && !!v.xlsx) || tkMine(v).some(x => TK_ON.includes(x.status) || x.status === '확인 필요');
}
function sendNote(v) {   // 접힌 동안 보이는 상태: 보낸 기록과 폴더 저장
  const xs = outsOf(v.j).filter(x => x.item_key === v.key && SENT.test(x.how)), l = xs.at(-1), same = l && canon(l.content) === canon(v.con), f = D.files.filter(x => x.job_id === v.j.id && x.item_key === v.key && x.rev === v.rev && x.status !== '취소').sort(byTime).at(-1);
  const sent = D.outsErr ? '보낸 기록을 못 읽었어요.' : !l ? '아직 안 보냈어요. 출고증은 업무비서에서 보내요.' : same ? `보냄: ${esc(l.how === OUT_OFF ? '발송 완료 처리' : l.how)} ${tm(l.created_at)}` : `보낸 뒤(${tm(l.created_at)}) 내용이 바뀌었어요. 업무비서에서 다시 보내 주세요.`;
  const file = !f ? '' : f.status === '저장됨' ? `출고증 폴더에 저장됨 ${tm(f.done_at || f.updated_at)}` : f.status === '실패' ? '출고증 폴더에 못 넣었어요(까닭은 진행 업무 카드에 있어요). 업무비서에서 다시 보내거나, 아래 [장부앱에서 보내기]에서 받으면 또 넣어요.' : '출고증 폴더에 저장 기다리는 중';
  return `<div class="${l && !same && !D.outsErr ? 'warn' : 'lb'}" id="svnote">${sent}</div>${file ? `<div class="lb" id="svfile">${file}</div>` : ''}`;
}
function sendToggle() { const v = SV; if (!v) return; const on = sendOpen(v); v.sendOpen = !on; v.sendShut = on; if (on) { v.tkAgain = null; v.faxOpen = false; if ($('ckask')) $('ckask').remove(); } drawFax(); const e = document.querySelector('#svsend [data-a=svmore]'); if (e) { e.focus({ preventScroll: true }); if (!on && $('svsend').scrollIntoView) $('svsend').scrollIntoView({ block: 'nearest' }); } }
function drawSend() {
  const e = $('svsend'), v = SV; if (!e || !v || !v.pdf) return; const k = svKind(v), on = sendOpen(v), more = EMB || !v.j.task_id ? '' : `<button class="svmore" data-a="svmore" aria-expanded="${on}">${on ? '보내기 접기' : '장부앱에서 보내기'}</button>`; v.sendDrawn = on;
  const ed = document.querySelector('#sh .btns [data-a=edit]'); if (ed && !EMB) ed.classList.toggle('bp', !on && !document.querySelector('#svoff .bp'));   // 파란 단추는 하나만
  const off = $('svoff'); if (off && more && !offPast(v.j)) off.style.display = !on ? 'none' : off.classList.contains('cd') ? 'flex' : '';   // 출고일 전의 [발송 완료 처리]도 보내기와 함께 접음
  if (!on) { e.innerHTML = `<div id="svsent">${sendNote(v)}</div>${more}`; return; }
  e.innerHTML = `<section class="cd" aria-label="보내기"><div class="dys" role="group" aria-label="파일 종류">${['pdf', 'png', 'xlsx'].filter(x => v[x]).map(x => `<button class="${x === k ? 'on' : ''}" data-a="svkind" data-v="${x}" aria-pressed="${x === k}">${TK_N[x]}</button>`).join('')}</div>
  <div id="svsent">${sentLine(v)}</div><div id="svtalk" style="display:flex;flex-direction:column;gap:8px"></div><div id="svdirect" style="display:flex;flex-direction:column;gap:8px">${directBtns(v)}</div></section>${more}`;
  drawTalk();
}
function drawSlipView(it, body) {
  const j = SV.j, off = cur && (cur.print || cur.site || cur.own) || !SV.seen ? '' : offBox(j);   // 적는 중이거나 기록을 읽기 전에는 안 보임
  $('sh').innerHTML = `${fsHead('출고증 미리보기')}
  <div class="lb">${esc(j.company || '')} · ${esc(j.site_name || '')} · ${esc(it ? `${it.product} ${it.qty}${it.unit}` : jobItems(j))}</div>
  ${off && offPast(j) ? off : ''}${body}${off && !offPast(j) ? off : ''}
  <div class="btns">${EMB && SV.from !== 'slips' ? '' : '<button class="bt" data-a="svback">뒤로</button>'}<button class="bt ${EMB ? '' : 'bp'}" data-a="edit" data-j="${esc(j.id)}">내용 수정</button></div>
  <div class="lb" id="shMsg" role="status"></div>`;
  $('sheet').classList.add('on');
}
// ---- 정해 둔 카톡방으로 바로 보내기(설계 60): 폰·컴퓨터 어디서 눌러도 노트북의 PC 카톡이 대신 보냄. 누른 것만 한 번, 저절로 다시 안 보냄 ----
let TK_T = 0;
const TK_N = { pdf: 'PDF', png: '그림', xlsx: '엑셀' }, TK_ON = ['대기', '보내는 중'];
const TK_WHY = { '노트북 꺼짐': '노트북이 꺼져 있거나 인터넷이 끊겼어요.', '카톡 꺼짐': '노트북에 카카오톡이 꺼져 있어요.', '카톡 로그인 안 됨': '노트북 카카오톡에 로그인이 안 돼 있거나 잠겨 있어요.', '화면 잠김': '노트북 화면이 잠겨 있어요.' };
const tkMine = v => ((v.talk || {}).rows || []).filter(x => x.key === v.key);
async function talkLoad() {   // 창이 열려 있는 동안 상태를 봄. 못 읽어도(SQL 040 없음 포함) 다른 보내기는 그대로
  const v = SV; clearTimeout(TK_T); if (!v || !v.con) return;
  let t = null; try { t = await API.talkView(v.j.id); } catch (e) { t = v.talk ? { ...v.talk, bad: true } : null; }
  if (SV !== v) return; const was = tkMine(v).filter(x => TK_ON.includes(x.status)).map(x => x.id); v.talk = t; drawTalk();
  if (!t || !t.room) return;
  if (tkMine(v).some(x => was.includes(x.id) && x.status === '보냄')) { await loadOuts([v.j.id]); if (SV !== v) return; if (TAB === 'pending') render(); }
  clearTimeout(TK_T); TK_T = setTimeout(talkLoad, window.__tkMs || (tkMine(v).some(x => TK_ON.includes(x.status)) ? 2e3 : 8e3));
}
function drawTalk() { if (SV && SV.pdf && $('svsend') && sendOpen(SV) !== SV.sendDrawn) { drawFax(); return; } const e = $('svtalk'), h = talkBox(); if (e && e.dataset.h !== h) { e.dataset.h = h; e.innerHTML = h; }
  const Q = s => document.querySelector(s), ks = [...document.querySelectorAll('#svtalk .tkb')], on = ks.find(b => !b.disabled); ks.forEach(b => b.classList.toggle('bp', b === on)); const d = Q('#svdirect .svd:not(:disabled)'); if (d) d.classList.toggle('bp', !on);
  const h2 = $('svsent'); if (h2 && SV) { const t = sendOpen(SV) ? sentLine(SV) : sendNote(SV); if (h2.dataset.h !== t) { h2.dataset.h = t; h2.innerHTML = t; } } }   // 바뀐 때만 다시 그림(누르는 사이 단추가 사라지지 않게)
function talkBox() {
  const v = SV, t = v && v.talk, ph = v ? phoneKakao(v) : ''; if (!t || !t.room) return ph;
  const st = (t.host || {}).note || '노트북 꺼짐', ready = st === '준비됨' && !t.bad, xs = tkMine(v), last = ['pdf', 'png', 'xlsx'].map(k => xs.find(x => x.kind === k)).filter(Boolean);
  const line = x => { const n = TK_N[x.kind], old = canon(x.content) !== canon(v.con) ? ' (고치기 전 내용)' : '';
    if (x.status === '대기') return `<div class="row"><span>${n} 노트북이 가져가길 기다리는 중…</span><button class="bt sm" data-a="tkcancel" data-i="${esc(x.id)}">취소</button></div>`;
    if (x.status === '보내는 중') return `<div class="lb"><b>${n} 보내는 중…</b> 노트북 화면에 카톡이 잠깐 떠요.</div>`;
    if (x.status === '보냄') return `<div class="lb"><span class="chip ok">보냄</span> ${n} ${tm(x.at)}${old}</div>`;
    if (x.status === '확인 필요') return `<div class="warn"><b>${n}${old}: 갔는지 방에서 봐 주세요.</b><div>${esc(x.reason || '')}</div><div class="btns" style="margin-top:8px"><button class="bt" data-a="tkyes" data-i="${esc(x.id)}">방에 있어요</button><button class="bt" data-a="tkno" data-i="${esc(x.id)}">방에 없어요</button></div></div>`;
    return x.status === '취소' && x.reason === '취소했어요' ? '' : `<div class="warn">${n}${old} 안 보냈어요. ${esc(x.reason || '')}</div>`; };
  const k = svKind(v), btn = `<button class="bt tkb" data-a="svtalk" data-v="${k}" ${!ready || v.tkBusy || xs.some(x => TK_ON.includes(x.status)) ? 'disabled' : ''}>${v.tkAgain === k ? `카톡(컴퓨터)<small>${TK_N[k]} 한 번 더 보내기</small>` : `카톡(컴퓨터)<small>'${esc(t.room)}' 방으로 바로</small>`}</button>`;
  return `${ph ? `<div class="btns" style="gap:8px">${ph}${btn}</div>` : btn}
  ${v.tkAgain ? `<div class="warn" id="tkagain">${TK_N[v.tkAgain]}${v.tkAgain === 'pdf' ? '는' : '은'} 같은 내용으로 이미 보냈어요(${tm(v.tkWas)}). 또 보내려면 [카톡(컴퓨터)]를 한 번 더 눌러 주세요.</div>` : ''}
  ${last.length ? `<div id="tkst" role="status" style="display:flex;flex-direction:column;gap:8px">${last.map(line).join('')}</div>` : ''}
  <div class="${ready ? 'lb' : 'warn'}">${t.bad ? '상태를 못 읽었어요. 인터넷을 확인해 주세요.' : ready ? '[카톡(컴퓨터)]는 컴퓨터 화면의 카톡이 움직여서 보내요.' : `${TK_WHY[st] || esc(st)} 지금은 [카톡(컴퓨터)]로 못 보내요. 다른 방법으로 보내 주세요.`}</div>`;
}
async function talkSend(k) {
  const v = SV, f = v && v[k]; if (!f || !v.talk || v.tkBusy) return;
  const again = v.tkAgain === k; v.tkBusy = true; v.tkAgain = null; drawTalk(); shSay('');
  try {
    const raw = await readBytes(f), r = await API.talkAdd({ id: crypto.randomUUID(), job_id: v.j.id, item_key: v.key, rev: v.rev, kind: k, file_name: f.name, sha: await sha256(raw), size: raw.length, data: b64(raw), content: v.con, again });
    if (r && r.again) { v.tkAgain = k; v.tkWas = r.again; } else svFile(v, t => { if (SV === v) shSay(t); });
  } catch (e) { if (SV === v) shSay('못 보냈어요: ' + ((e && e.message) || e)); }
  v.tkBusy = false; if (SV === v) await talkLoad();
}
async function talkDo(b, f) { const v = SV; b.disabled = true; try { await f(b.dataset.i); } catch (e) { if (SV === v) shSay('못 했어요: ' + ((e && e.message) || e)); } if (SV !== v) return; await loadOuts([v.j.id]); if (SV === v) { delete ($('svtalk') || { dataset: {} }).dataset.h; await talkLoad(); if (TAB === 'pending') render(); } }
async function svSend(kind) {   // 받는 사람 고르기·보내기는 카톡에서 준이 직접
  const f = SV && SV[kind]; if (!f) return;
  try { await navigator.share({ files: [f] }); const how = { pdf: '카톡 PDF', png: '카톡 그림', xlsx: '카톡 엑셀' }[kind]; if (SV && SV.outs) SV.outs.delete(how); await svRecord(how, f); drawTalk(); }
  catch (e) { if (e && e.name !== 'AbortError' && $('shMsg')) $('shMsg').textContent = '보내기 창을 못 열었어요. [다운로드]로 받아 카톡에서 보내 주세요.'; }
}
// ---- 엑셀을 카톡으로(설계 48): 폰 크롬의 공유는 엑셀을 막음 → 되는 폰(아이폰 등)은 공유 창, 안드로이드는 폰에 깐 연결 앱(0.2부터, 큰 것은 0.3)이 카톡을 엶 ----
const XL_MAX = 240 * 1024; let XL_MISS = false;
const xlWay = v => !v || !v.xlsx ? '' : !isPhone() ? 'pc' : canSend(v.xlsx) ? 'share' : /Android/i.test(navigator.userAgent) && v.xlsx.size > 0 && v.xlsx.size <= XL_MAX ? 'link' : 'none';
const drawXl = () => drawSend();
async function xlSend() {
  const v = SV, w = xlWay(v); if (!w || v.faxing) return;
  if (w === 'pc') { await svDown('xlsx'); return; }
  if (w === 'share') { await svSend('xlsx'); return; }
  if (w === 'link') await linkOut(v, v.xlsx, (d, b) => xlUrl(v.xlsx, d, b), () => { XL_MISS = true; if (SV === v) drawXl(); }, async () => { XL_MISS = false; v.faxing = false; if (SV === v) drawXl(); if (v.outs) v.outs.delete('카톡 엑셀'); await svRecord('카톡 엑셀', v.xlsx, v); if (SV === v) drawTalk(); });
}
async function svCopy() {
  if (!SV || !SV.png) return;
  try { await navigator.clipboard.write([new ClipboardItem({ 'image/png': SV.png })]); $('shMsg').textContent = '출고증 그림을 복사했어요. 카톡 대화창에서 Ctrl+V 하세요.'; await svRecord('그림 복사', SV.png); }
  catch (e) { $('shMsg').textContent = '그림을 복사하지 못했어요. [다운로드 PDF]로 받아 카톡에 끌어다 놓으세요.'; }
}
function saveFile(f) { const u = URL.createObjectURL(f), a = document.createElement('a'); a.href = u; a.download = f.name; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 60e3); }
async function svDown(kind) {
  const f = SV && SV[kind]; if (!f) return;
  saveFile(f);
  $('shMsg').textContent = `받았어요: ${f.name}`; await svRecord(kind === 'pdf' ? 'PDF 받기' : '엑셀 받기', f);
}
const formsLine = () => FM.st === 'ok' ? (FM.list.length ? [...new Set(FM.list.map(x => x.product))].map(p => `${esc(p)} (${tm(latestForm(p).created_at)})`).join(', ') : '아직 없음') : FM.st === 'err' ? '불러오기 실패: ' + esc(FM.err) : '불러오는 중…';
async function putForms(file) {
  if (FM.busy) return;
  FM.busy = true;
  const say = t => { FM.say = t; for (const id of ['fmMsg', 'fmbar']) if ($(id)) $(id).textContent = t; };
  try {
    say('양식 파일 확인 중…');
    let x = null; try { x = JSON.parse(await file.text()); } catch (e) {}
    if (!x || x.kind !== 'srtnc-slip-forms' || !Array.isArray(x.forms) || !x.forms.length) throw new Error('출고증 양식 파일이 아니에요');
    for (const f of x.forms) { const l = JSON.parse(f.data.layout); if (l.product !== f.product || await formHash(f.data) !== f.ver || (l.per || '') !== (f.data.per || '') || canon(l.names) !== canon(f.data.names) || canon(l.alias) !== canon(f.data.alias)) throw new Error(`${f.product} 양식이 깨졌어요`); }   // 다 맞을 때만 넣기 시작
    for (const f of x.forms) { say(`${f.product} 넣는 중…`); await API.saveForm(f); }
    await loadForms(); say(FM.st === 'ok' && !FM.err ? `넣었어요: ${x.forms.map(f => f.product).join(', ')}` : '넣은 뒤 확인을 못 했어요: ' + FM.err);
  } catch (e) { say('넣지 못했어요: ' + ((e && e.message) || e)); }
  FM.busy = false; drawForms(); toast(FM.say);
}
let cur = null;
const OPT = (list, v) => list.map(x => `<option value="${esc(x)}" ${x === (v ?? '') ? 'selected' : ''}>${esc(x) || '고르기'}</option>`).join('');
// ---- 공법 고르기(설계 68): 저장은 '공법 제품' 한 이름. 목록은 확정된 정식명('○○ 프라이머'·'○○ 철근방청제')과 양식 이름에서 뽑음(앱 글에는 상표를 안 적음) ----
function methods() {
  const has = new Set(FM.list.flatMap(f => f.per === 'job' ? [f.product] : Array.isArray(f.alias) ? [f.product] : []).filter(Boolean)), all = new Set(has);
  if (NM.st === 'ok') NM.names.forEach(n => { const m = n.kind === '제품' && n.status === '확정' && /^(\S+)\s+(?:철근방청제|(?:구체강화|코트)?프라이머)(?:\(|$)/.exec(n.name); if (m && !/[()\-#]/.test(m[1])) all.add(m[1]); });
  return [...all].sort((a, b) => has.has(b) - has.has(a) || a.localeCompare(b, 'ko'));
}
/** 제품 이름 → [공법, 나머지]. 공법 뒤에 빈칸이 있을 때만 나눔(붙어 있으면 이름의 일부). 뒤에 공법이 또 있으면 안 나눔(그래야 그대로 저장해도 안 바뀌고 안 막힘) */
function splitMethod(p) { const m = /^(\S+)(\s+)(\S[\s\S]*)$/.exec(p = String(p || '')); return m && m[2] === ' ' && methods().includes(m[1]) && !hasMethod(m[1], m[3]) && !otherMethod(m[1], m[3]) ? [m[1], m[3]] : ['', p]; }
const hasMethod = (m, p) => p.startsWith(m) && !/[A-Za-z0-9]/.test(p[m.length] || '');   // 'W'를 골랐을 때 'WJ…'은 다른 이름
const joinMethod = (m, p) => !m || !p || hasMethod(m, p) ? p : `${m} ${p}`;
/** 고른 공법과 제품 칸에 적힌 공법이 다르면 그 이름 */
const otherMethod = (m, p) => m && !hasMethod(m, p) && methods().find(x => x !== m && p.startsWith(x + ' ')) || '';
const methodOpts = v => OPT([...new Set(['', ...(v ? [v] : []), ...methods()])], v);
const plainForm = t => { const [k, its] = JSON.parse(t); return JSON.stringify([k, its.map(x => { const o = Object.fromEntries(x); o.product = joinMethod(o.method, o.product || ''); delete o.method; return o; })]); };   // 공법 목록이 늦게 와서 나눠 보인 모양만 다른 것은 같은 내용
function fillMethods() {   // 정식명·양식 목록이 창을 연 뒤에 오면 고를 것만 채움. 적던 값은 안 건드림
  if (!cur || !cur.edit || !sheetOpen()) return; const was = dirty();
  $('sh').querySelectorAll('.it').forEach(r => {
    const m = r.querySelector('[data-f=method]'), p = r.querySelector('[data-f=product]'), s = !was && !m.value ? splitMethod(p.value) : [m.value, p.value];
    m.innerHTML = methodOpts(s[0]); m.value = s[0]; p.value = s[1]; typedFill(r);
  });
  if (!was) cur.snap = formNow();
}
// ---- 출고증에 찍는 이름(설계 105): 제품명을 손으로 고치면 적은 글자 그대로. 양식 이름이 따로 있을 때만 고르는 칸이 보임 ----
/** 손대지 않았으면 양식이 찍을 이름. ''=적은 것과 같거나 모름, null=양식 안에 적혀 있어 아직 모름 */
function formName(p, unit) {
  if (!p || !window.SlipMake || FM.st !== 'ok') return ''; const it = { product: p, unit };
  const row = unit === '톤' && jobForms().map(f => SlipMake.nameRow(f.names, p)).find(Boolean); if (row) return row.name === p ? '' : row.name;
  if (unit !== '톤') { const n = SlipMake.printName(it); return n === p ? '' : n; }
  const f = realForm(it); if (!f) return ''; const d = FM.full[f.ver]; if (!d) return null;
  const x = JSON.parse(d.layout).fields.find(y => y.key === 'name' && y.half === 0), n = x && x.sample || ''; return n === p ? '' : n;
}
const typedOpts = (p, n, v) => `<option value="1" ${v ? 'selected' : ''}>적은 그대로: ${esc(p)}</option><option value="" ${v ? '' : 'selected'}>양식 이름${n ? ': ' + esc(n) : '(양식에 적힌 정식 이름)'}</option>`;
function typedFill(r, touched) {   // touched: 제품·공법을 방금 손으로 바꿈
  const g = k => r.querySelector(`[data-f=${k}]`), s = g('as_typed'), p = joinMethod(g('method').value, g('product').value.trim()).trim();
  if (touched) { const o = cur && cur.edit && g('id').value && (cur.edit.items || []).find(x => String(x.id) === g('id').value); s.value = o && String(o.product || '').trim() === p ? (SlipMake.asTyped(o) ? '1' : '') : p ? '1' : ''; }
  const v = s.value, n = formName(p, g('unit').value); s.innerHTML = typedOpts(p, n, v === '1'); s.value = v; s.closest('label').hidden = n === '';
}
function itemRow(x, i) {   // 이름표(data-f)는 적던 내용 되살리기(putDraft)가 그대로 씀
  const C = (n, h, c = '') => `<label class="itc ${c}"><span>${n}</span>${h}</label>`, S = (f, list, v) => `<select data-f="${f}">${OPT(list, v)}</select>`, [me, pr] = x.method === undefined ? splitMethod(x.product) : [x.method, x.product || ''];
  const ty = (x.as_typed ?? (SlipMake.asTyped(x) ? '1' : '')) === '1', full = joinMethod(me, pr.trim()), fn = formName(full, x.unit || '톤');
  return `<div class="it" data-i="${i}">${C('공법', `<select data-f="method">${methodOpts(me)}</select>`, 'itm')}${C('제품', `<input data-f="product" value="${esc(pr)}">`, 'itp')}${C('수량', `<input data-f="qty" inputmode="decimal" value="${esc(x.qty ?? '')}">`)}
  ${C('단위', S('unit', ['톤', '포', '말', '세트'], x.unit || '톤'))}${C('PLT', `<input data-f="pallets" inputmode="decimal" value="${esc(x.pallets ?? '')}">`)}
  ${C('용도', S('use_type', ['', '벽체', '바닥', '없음'], x.use_type))}${C('뚜껑색', S('lid_color', ['', '백색', '황색', '청색', '녹색', '회색', '적색'], x.lid_color))}
  ${C('라벨', S('label', ['', '있음', '무지'], x.label))}<label class="itc itn" ${fn === '' ? 'hidden' : ''}><span>출고증에 찍는 이름</span><select data-f="as_typed">${typedOpts(full, fn, ty)}</select></label><button class="bt br itx" data-a="idel" data-i="${i}">이 품목 빼기</button>
  <input type="hidden" data-f="id" value="${esc(x.id || '')}"></div>`;
}
function openEdit(j) {
  cur = { edit: j }; const st = ownSlips(j);
  const F = (k, label, v, extra = '') => `<label for="e_${k}">${label}</label><input id="e_${k}" data-k="${k}" value="${esc(v ?? '')}" ${extra}>`;
  $('sh').innerHTML = `<h2 id="shT" style="margin:0;font-size:19px">${esc(j.company || '')} 수정</h2>
  ${st.some(x => x.status === '만들어짐') ? '<div class="warn">노트북에 이미 만든 출고증 파일은 저절로 안 바뀌어요. 저장하면 출고증 창을 열어 드려요.</div>' : ''}
  ${outsOf(j).length ? `<div class="warn" id="edout">이미 ${outWord(outsOf(j).at(-1))} 출고증이 있어요(${tm(outsOf(j).at(-1).created_at)}). 출고증에 찍히는 내용을 고치면 다시 보내야 해요.</div>` : ''}
  ${st.some(x => ['요청됨', '처리중'].includes(x.status)) ? '<div class="lb">기다리는 출고증은 고친 내용으로 만들어져요.</div>' : ''}${st.some(x => x.status === '저장중') ? '<div class="warn">지금 저장 중인 출고증은 고치기 전 내용일 수 있어요. \'내용 바뀜\'이 뜨면 [다시 만들기]를 눌러 주세요.</div>' : ''}
  <div class="fm">
  ${F('company', '회사', j.company)}
  <label for="e_ship_type">종류</label><select id="e_ship_type" data-k="ship_type">${OPT(['', '당착', '야상', '월도착'], j.ship_type)}</select>
  <label for="e_factory">공장</label><select id="e_factory" data-k="factory">${OPT(['', '당진', '공주'], j.factory)}</select>
  ${F('load_date', '상차일', j.load_date, 'type="date"')}${F('arrive_date', '도착일', j.arrive_date, 'type="date"')}${F('arrive_time', '도착 시간', j.arrive_time, 'placeholder="오전 7시"')}
  ${F('dest_addr', '하차지', j.dest_addr, 'placeholder="시·도 + 주소 + (동)"')}${F('site_name', '현장명', j.site_name)}${F('receiver', '인수자', j.receiver)}${F('phone', '전화', j.phone, 'inputmode="tel"')}
  ${F('invoice_note', '송장 표기', j.invoice_note, 'placeholder="실제와 다를 때만. 예: 27톤, 또는 ○○ 프라이머 8말"' + hotI(j.invoice_note, 'memo'))}${F('ship_no', '출고번호', j.ship_no, 'placeholder="적으면 출고증에 찍혀요. 예: 20261222-01"')}${F('note', '참조', j.note)}
  </div>
  <b id="itemsT">품목</b>
  <div id="items">${(j.items || []).map(itemRow).join('')}</div>
  <button class="bt" data-a="iadd">품목 더하기</button>
  <div class="sbar"><div class="lb" id="shMsg" role="status"></div><div class="btns"><button class="bt" data-a="close">닫기</button><button class="bt bp" data-a="esave">저장</button></div></div>`;
  $('sheet').classList.add('on'); cur.snap = formNow(); spForm(j);
  if (NM.st !== 'ok') { const me = cur; loadNames().then(() => { if (cur === me) { fillMethods(); if (SPE.m.items && !$('items').classList.contains('spd')) SPE.m.items.was = spItems(); } }); }
  const d = draftOf(j.id); if (!d) return; const base = plainForm(cur.snap); if (plainForm(d.now) === base) { dropDraft(); return; }   // 이미 저장된 내용
  const same = plainForm(d.base) === base; if (same) { putDraft(d.now); spSync(); } else dropDraft();   // 그 사이 건이 바뀌었으면 적던 글로 덮지 않음
  $('shT').insertAdjacentHTML('afterend', `<div class="warn" id="eddraft">${same ? '저장 안 한 내용을 이어서 보여 드려요. 저장하려면 [저장]을 눌러 주세요.<button class="bt sm" data-a="edfirst" style="margin-top:8px">처음 내용으로</button>' : '저장 안 한 내용이 있었지만 그 사이 이 건이 바뀌어 넣지 않았어요. 지금 내용을 보고 다시 고쳐 주세요.'}</div>`);
}
// ---- 동 찾기(우편번호 서비스, 열쇠 없음). 고르면 하차지 끝에 (동)만 붙임. 찾을 주소만 보내고 회사·사람 이름은 안 보냄 ----
// 도착 시각이 이미 지났나(한국 시각, 서버 ship_arrived 와 같음. 설정 저장 때 다시 확인(SQL 013)도 이 기준)
const arrived = j => {
  if (!j.arrive_date) return false;
  const m = /([0-9]{1,2}):[0-9]{2}/.exec(j.arrive_time || ''), k = /(오전|오후|새벽|저녁|밤)\s*([0-9]{1,2})시/.exec(j.arrive_time || '');
  const h = m ? +m[1] : k ? +k[2] % 12 + (/오후|저녁|밤/.test(k[1]) ? 12 : 0) : 24;
  return Date.parse(j.arrive_date + 'T00:00:00+09:00') + h * 3600e3 <= Date.now();
};
const kstToday = () => new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10);
const dongQuery = a => { const s = String(a || '').replace(/\([^)]*\)?/g, ' ').split(',')[0].replace(/\s+/g, ' ').trim(), m = s.match(/^.*?[가-힣0-9]+(?:로|길)\s*\d+(?:-\d+)?(?![\d가-힣]*(?:로|길))/); return m ? m[0] : s; };
const guOf = a => (String(a || '').match(/[가-힣]+[구군](?=\s)/) || [])[0] || '';
function dongResult(j, d) {   // 우편번호 창에서 고른 답 → 새 하차지(또는 이유)
  const dong = String(d.bname1 || d.bname || '').trim(), g = guOf(j.dest_addr), full = `${d.roadAddress || ''} ${d.jibunAddress || d.autoJibunAddress || ''} ${d.address || ''}`;
  if (!/[동읍면리가]$/.test(dong)) return { err: '고른 주소에 동 이름이 없어요. [수정]에서 적어 주세요.' };
  if (g && !full.includes(g)) return { err: `고른 주소가 ${g}가 아니에요. 다시 골라 주세요.` };
  const flat = t => String(t).replace(/\s+/g, ''), key = flat((dongQuery(j.dest_addr).match(/[가-힣0-9]+(?:로|길|동|리)\s*\d+(?:-\d+)?$/) || [])[0] || ''), at = key ? flat(full).indexOf(key) : -1;
  if (!key || at < 0 || /[\d-]/.test(flat(full)[at + key.length] || '') && !flat(d.roadAddress || '').endsWith(key) && !flat(d.jibunAddress || d.autoJibunAddress || '').endsWith(key)) return { err: `고른 주소가 '${dongQuery(j.dest_addr)}'와 달라요. 다시 골라 주세요.` };
  return { addr: `${String(j.dest_addr).trim()} (${dong})`, dong };
}
let PC_P = null;
function loadPostcode() {
  const api = () => (window.kakao && window.kakao.Postcode) || (window.daum && window.daum.Postcode);
  if (api()) return Promise.resolve(api());
  PC_P = PC_P || new Promise((ok, no) => { const s = document.createElement('script'); s.src = 'https://t1.kakaocdn.net/mapjsapi/bundle/postcode/prod/postcode.v2.js'; s.onload = () => (api() ? ok(api()) : no(new Error('없음'))); s.onerror = () => no(new Error('못 불러옴')); document.head.appendChild(s); }).catch(e => { PC_P = null; throw e; });
  return PC_P;
}
async function openDong(j) {
  const me = cur = { dong: j.id };
  $('sh').innerHTML = `<h2 id="shT" style="margin:0;font-size:19px">동 이름 찾기</h2><div class="row"><span>하차지</span><b>${esc(j.dest_addr)}</b></div><div class="lb">맞는 주소를 누르면 하차지 끝에 (동 이름)이 붙어요.</div>
  <div id="dongbox" style="height:380px;background:#fff;border-radius:12px;overflow:hidden"></div><div class="lb" id="dongmsg" role="status">주소 찾기를 여는 중…</div><div class="btns"><button class="bt" data-a="close">닫기</button></div>`;
  $('sheet').classList.add('on');
  try {
    const PC = await loadPostcode(); if (cur !== me) return;
    const show = () => { $('dongbox').innerHTML = ''; new PC({ width: '100%', height: '100%', oncomplete: async d => {
      if (cur !== me) return; const r = dongResult(j, d);
      if (r.err) { show(); $('dongmsg').textContent = r.err; return; }
      closeSheet(); await act(() => API.saveJob(j, { dest_addr: r.addr })); if (!msg) toast(`하차지에 (${r.dong})을 붙였어요.`);
    } }).embed($('dongbox'), { q: dongQuery(j.dest_addr) }); };
    show(); $('dongmsg').textContent = '';
  } catch (e) { if (cur === me) $('dongmsg').textContent = '주소 찾기를 열지 못했어요. [수정]에서 동 이름을 적어 주세요.'; }
}
function readEdit() {
  const patch = {};
  $('sh').querySelectorAll('[data-k]').forEach(e => { patch[e.dataset.k] = e.value.trim() || null; });
  const items0 = [...$('sh').querySelectorAll('.it')].map(r => { const o = {}; r.querySelectorAll('[data-f]').forEach(e => o[e.dataset.f] = e.value.trim()); o.row = r; o.two = otherMethod(o.method, o.product); o.product = joinMethod(o.method, o.product); return o; })
    .filter(o => o.product || o.qty || o.method), rows = items0.map(o => o.row), items = items0.map(o => ({ id: o.id || undefined, product: o.product, qty: Number(o.qty), unit: o.unit, pallets: o.pallets === '' ? null : Number(o.pallets), use_type: o.use_type || null, lid_color: o.lid_color || null, label: o.label || null, as_typed: o.as_typed === '1' }));
  const bad = items.find(i => !i.product || !(i.qty > 0) || (i.pallets != null && !(i.pallets >= 0)));
  return { patch: { ...patch, ...timeOf(patch) }, items, bad, rows, two: items0.find(o => o.two) };
}
function curSettings() {   // 서버에 있던 설정 그대로 + 화면에 있는 칸(공장 이름·출고증). 없앤 문자 설정값도 지우지 않고 보존
  const x = JSON.parse(JSON.stringify((DEMO ? S.settings || DEMO_CFG : SETTINGS) || {})), F = Ship.CFG.FACTORY;
  x.factories = x.factories || {}; Object.keys(F).forEach(k => { const f = x.factories[k] || {}; x.factories[k] = { ...f, name: f.name || F[k].name }; });
  x.slip = { enabled: false, auto: false, mode: '시험', form_types: '미정', date_style: '미정', nested_copy: '미정', broken_formula: '미정', save_rule: '미정', folder_alias: {}, kg_per_bag: {}, ...(x.slip || {}) };
  x.ledger = { ...(x.ledger || {}) }; if (!['시험', '실제'].includes(x.ledger.mode)) x.ledger.mode = '끔'; if (!Array.isArray(x.ledger.companies)) x.ledger.companies = [];
  x.slip_check = { ...(x.slip_check || {}) }; if (x.slip_check.mode !== '끔') x.slip_check.mode = '켬'; if (x.slip_check.ai !== '켬') x.slip_check.ai = '끔';
  x.talk = { ...(x.talk || {}) }; if (x.talk.mode !== '켬') x.talk.mode = '끔';
  x.learn = { ...(x.learn || {}) }; if (!['기록만', '씀'].includes(x.learn.mode)) x.learn.mode = '끔';
  return x;
}
const pairs = o => Object.entries(o || {}).map(([k, v]) => `${k}=${v}`).join('\n');
const unpairs = (t, num) => Object.fromEntries(String(t || '').split('\n').map(l => l.split('=')).filter(a => a.length === 2 && a[0].trim() && a[1].trim()).map(([k, v]) => [k.trim(), num ? Number(v) : v.trim()]).filter(([, v]) => !num || v > 0));
function openSettings() {
  if (!FM.list.length) needForms();
  cur = { settings: true }; const x = curSettings();
  const SEL = (k, label, v, list) => `<label for="s_${k}">${label}</label><select id="s_${k}" data-s="${k}">${list.map(o => `<option ${o === v ? 'selected' : ''}>${o}</option>`).join('')}</select>`;
  const F = (k, label, v, extra = '') => `<label for="s_${k}">${label}</label><input id="s_${k}" data-s="${k}" value="${esc(v ?? '')}" ${extra}>`;
  $('sh').innerHTML = `<h2 id="shT" style="margin:0;font-size:19px">설정</h2>
  <div class="lb">서버에 내 계정으로만 저장돼요.</div>
  <div class="fm fst">${Object.keys(x.factories).map(k => F(k + '.name', k + ' 공장 이름', x.factories[k].name) + F(k + '.fax', k + ' 공장 팩스', x.factories[k].fax, 'inputmode="tel" placeholder="적으면 출고증을 팩스로 보낼 수 있어요"')).join('')}</div>
  <h3 style="margin:14px 0 4px;font-size:16px">출고증</h3>
  <div class="fm fst">${SEL('slip.enabled', '출고증 만들기', x.slip.enabled ? '켜기' : '끄기', ['끄기', '켜기'])}
  ${SEL('slip.mode', '저장하는 곳 (시험 = 시험 폴더, 실제 = 회사·제품 폴더)', x.slip.mode, ['시험', '실제'])}
  ${SEL('slip_check.mode', '만들 때 출고증 확인', x.slip_check.mode, ['끔', '켬'])}
  ${SEL('slip_check.ai', '노트북 AI가 미리 한 번 더 보기', x.slip_check.ai, ['끔', '켬'])}
  ${SEL('talk.mode', '카톡방으로 바로 보내기 (노트북 카톡이 보냄)', x.talk.mode, ['끔', '켬'])}
  ${F('talk.room', '보낼 카톡방 이름 (카톡에 보이는 그대로)', x.talk.room)}</div>
  <details class="more" ${['form_types', 'date_style', 'nested_copy', 'broken_formula', 'save_rule'].some(k => x.slip[k] === '미정') ? 'open' : ''}><summary>출고증 세부 규칙 (처음에 한 번 정하는 것)</summary><div class="fm fst">${SEL('slip.form_types', '쓸 출고증 양식 (지금은 A형만 만들어요)', x.slip.form_types, ['미정', 'A', 'A,B,C'])}
  ${SEL('slip.date_style', '거래일자 모양', x.slip.date_style, ['미정', '날짜값', '글자'])}
  ${SEL('slip.nested_copy', '폴더 안에 또 들어 있는 사본 폴더', x.slip.nested_copy, ['미정', '뺌', '포함'])}
  ${SEL('slip.broken_formula', '엑셀에서 #REF!로 깨진 칸', x.slip.broken_formula, ['미정', '지움', '그대로'])}
  ${SEL('slip.save_rule', '출고증을 넣을 폴더 기준', x.slip.save_rule, ['미정', '회사', '제품'])}
  <label for="s_slip.folder_alias">폴더 별칭 (이름=폴더 이름, 한 줄에 하나)</label><textarea id="s_slip.folder_alias" data-s="slip.folder_alias" rows="3">${esc(pairs(x.slip.folder_alias))}</textarea>
  <label for="s_slip.kg_per_bag">포당 kg (제품=kg, 한 줄에 하나)</label><textarea id="s_slip.kg_per_bag" data-s="slip.kg_per_bag" rows="2">${esc(pairs(x.slip.kg_per_bag))}</textarea></div>
  <div class="lb">'미정'이 하나라도 있으면 출고증은 만들지 않고 "준 결정 필요"로 보여요.</div></details>
  <div class="lb">앱에서 만드는 출고증 양식 (미리보기·카톡용)</div>
  <div class="row"><span>들어 있는 양식</span><span id="fmList">${formsLine()}</span></div>
  <button class="bt" data-a="fmpick">양식 파일 넣기</button><div class="lb" id="fmMsg" role="status">${esc(FM.say)}</div>
  <h3 style="margin:14px 0 4px;font-size:16px">엑셀 장부</h3>
  <div class="fm fst">${SEL('ledger.mode', '장부에 넣기', x.ledger.mode, ['끔', '시험', '실제'])}
  <label for="s_ledger.companies">장부에 넣을 회사 (한 줄에 하나)</label><textarea id="s_ledger.companies" data-s="ledger.companies" rows="2">${esc(x.ledger.companies.join('\n'))}</textarea></div>
  <div class="lb">시험 = 사본에만 넣음, 실제 = 원본 장부에 넣음. 생산일보도 같은 상태로 켜면 함께 넣어요.</div>
  ${D.fixBad ? '' : `<div class="fm fst">${SEL('ledger.fix', '넣은 건 고치기·빼기', x.ledger.fix || '끔', ['끔', '시험', '실제'])}</div><div class="lb">앱에서 고치거나 취소한 건을 [장부에도 고치기]·[장부에서 빼기]로 반영해요.</div>`}
  ${npd().ok ? `<div class="fm fst">${SEL('ledger.product', '새 제품 넣기 · 원본 바뀐 곳 알림', x.ledger.product || '끔', ['끔', '시험', '실제'])}</div><div class="lb">생산 제품 칸에 없는 제품을 적으면 생산일보에 시트와 총괄표 줄을 만들어요. 엑셀을 직접 고치면 바뀐 곳을 알려 줘요.</div>` : ''}
  ${x.ledger.book2 && x.ledger.book2.name ? `<div class="fm fst">${SEL('ledger.book2.mode', `${esc(x.ledger.book2.name)} 장부에 넣기`, x.ledger.book2.mode || '끔', ['끔', '시험', '실제'])}</div><div class="lb">월별·업체별 출고내역과 생산일보를 함께 켜고 꺼요.</div>` : ''}
  ${D.learn ? `<h3 style="margin:14px 0 4px;font-size:16px">고친 것 기억</h3>
  <div class="fm fst">${SEL('learn.mode', '기억하기', x.learn.mode, ['끔', '기록만', '씀'])}</div>
  <div class="lb">기록만 = 고친 것을 적어 두기만 함, 씀 = 다음 건에 저절로 바꿔 넣음.</div>` : ''}
  <div class="lb">노트북 연결</div>
  ${(D.devices || []).map(d => `<div class="row"><span>${esc(d.name)}${d.revoked_at ? ' (끊김)' : ''}</span><span>${d.last_seen ? '마지막 ' + tm(d.last_seen) : '아직 연결 안 됨'} ${d.revoked_at ? '' : `<button class="bt br" style="min-height:36px;width:auto" data-a="drevoke" data-d="${esc(d.id)}">끊기</button>`}</span></div>`).join('') || '<div class="lb">연결된 노트북 없음</div>'}
  <button class="bt" data-a="dreg">노트북 연결 코드 만들기</button><pre class="msg" id="dtok" hidden></pre>
  <div class="sbar"><div class="lb" id="shMsg" role="status"></div><div class="btns"><button class="bt" data-a="close">닫기</button><button class="bt bp" data-a="ssave">저장</button></div></div>`;
  $('sheet').classList.add('on'); cur.snap = formNow();
}
const faxClean = t => String(t || '').replace(/[^\d-]/g, '').replace(/^-+|-+$/g, ''), faxOdd = t => { const n = faxClean(t).replace(/-/g, ''); return !!String(t || '').trim() && !/^0\d{7,11}$/.test(n); };
const touched = e => e.tagName === 'SELECT' ? ![...e.options].some(o => o.defaultSelected && o.selected) : e.value !== e.defaultValue;
function readSettings() {   // 준이 바꾼 칸만 얹음(나머지는 서버 값 그대로)
  const x = curSettings();
  $('sh').querySelectorAll('[data-s]').forEach(e => {
    if (!touched(e)) return;
    const k = e.dataset.s, v = e.value.trim();
    if (k === 'slip.enabled') x.slip.enabled = v === '켜기';
    else if (k === 'slip.folder_alias') x.slip.folder_alias = unpairs(e.value, false);
    else if (k === 'slip.kg_per_bag') x.slip.kg_per_bag = unpairs(e.value, true);
    else if (k === 'ledger.companies') x.ledger.companies = [...new Set(e.value.split('\n').map(t => t.trim()).filter(Boolean))];
    else if (['ledger.mode', 'ledger.fix', 'ledger.product'].includes(k)) x.ledger[k.slice(7)] = v;
    else if (k === 'ledger.book2.mode') x.ledger.book2 = { ...x.ledger.book2, mode: v };
    else if (k === 'learn.mode') { if (x.learn.mode === '끔') x.learn.since = new Date().toISOString(); x.learn.mode = v; }   // since: 기록을 시작한 때(그 전에 고친 칸은 자동값을 모름)
    else if (k === 'slip_check.mode' || k === 'slip_check.ai') x.slip_check[k.slice(11)] = v;
    else if (k === 'talk.mode' || k === 'talk.room') x.talk[k.slice(5)] = v;
    else if (k.startsWith('slip.')) x.slip[k.slice(5)] = v;
    else if (k.includes('.')) { const [f, p] = k.split('.'); x.factories[f][p] = p === 'fax' ? faxClean(v) : v; }
  });
  return x;
}
// ---- 적는 창 지키기(설계 26): 수정·설정 창은 바깥 누름·Esc·뒤로 가기로 안 닫히고, 적던 내용은 이 기기에 잠시 보관. 직접 적은 제품(설계 65)과 현장명(설계 74)은 적기 시작한 뒤부터 ----
const DRAFT = DEMO ? 'ledger_edit_draft_demo' : 'ledger_edit_draft', DRAFT_MS = 24 * 3600e3;
const writing = () => !!(cur && (cur.edit || cur.settings || ((cur.own || cur.site || cur.plt || cur.print) && cur.snap !== undefined && formNow() !== cur.snap))) && sheetOpen();
const formNow = () => JSON.stringify([[...$('sh').querySelectorAll('[data-k],[data-s]')].map(e => [e.dataset.k || e.dataset.s, e.value]), [...$('sh').querySelectorAll('.it')].map(r => [...r.querySelectorAll('[data-f]')].map(e => [e.dataset.f, e.value]))]);
const dirty = () => writing() && cur.snap !== undefined && formNow() !== cur.snap;
const draftOf = id => { try { const d = JSON.parse(localStorage.getItem(DRAFT) || 'null'); return d && String(d.id) === String(id) && d.uid === (uid || null) && Date.now() - d.at < DRAFT_MS ? d : null; } catch (e) { return null; } };
function dropDraft() { try { localStorage.removeItem(DRAFT); } catch (e) {} }
function keepDraft() {
  if (!cur || !cur.edit || cur.snap === undefined || !sheetOpen()) return;
  const now = formNow(); if (now === cur.snap) { if (draftOf(cur.edit.id)) dropDraft(); return; }
  try { localStorage.setItem(DRAFT, JSON.stringify({ id: cur.edit.id, uid: uid || null, at: Date.now(), base: cur.snap, now })); } catch (e) {}
}
function putDraft(now) {
  const [ks, its] = JSON.parse(now); $('items').innerHTML = its.map((x, i) => itemRow(Object.fromEntries(x), i)).join('');
  for (const [k, v] of ks) { const e = $('sh').querySelector(`[data-k="${k}"]`); if (e) e.value = v; }
}
function askClose() {   // 창 아래 줄로 묻기. 다시 적기 시작하면 없어짐
  const d = dirty(); let el = $('shask'); if (!el) { el = document.createElement('div'); el.id = 'shask'; el.setAttribute('role', 'alert'); $('sh').appendChild(el); }
  el.innerHTML = `<b>${d ? '고친 내용을 아직 저장 안 했어요' : '고친 내용은 없어요'}</b><div class="btns"><button class="bt" data-a="askx">${d ? '저장 안 하고 닫기' : '닫기'}</button><button class="bt bp" data-a="askstay">${d ? '계속 고치기' : '계속 보기'}</button></div>`;
}
const askOff = () => { const e = $('shask'); if (e) e.remove(); };
// ---- 뒤로 가기(설계 36): 기록 칸 수(history.state.sheet) = 지금 창의 깊이. 창이 열려 있으면 뒤로 가기는 앱을 나가지 않고 창에서 한 단계 앞으로 ----
let HW = 0, HT = false, HN = 0;   // HW 칸을 빼는 중 · HT 뒤로 가기를 받은 뒤 아직 안 누름(이때 넣은 칸은 크롬이 건너뛰어서 누를 때까지 기다림) · HN 빼기 되풀이 수
const histNow = () => { const x = history.state; return (x && x.sheet) || 0; };
const innerView = () => FS === 'direct' ? '' : SV && SV.from === 'slips' ? 'slips' : cur && cur.link && LK && LK.pick ? 'link' : cur && cur.books && BK.open ? 'books' : cur && cur.xl && XV && (XV.book || XV.map) ? 'xl' : cur && cur.xm ? 'xm' : '';
const sheetDepth = () => (jobView() || bookView() || vcView() || mpView() || hpFull() ? 1 : 0) + (!sheetOpen() ? 0 : (writing() ? 3 : innerView() ? 2 : 1) + (FS === 'up' ? 1 : 0));   // 전체 보기로 키운 것도 한 칸(설계 119). 모바일에서 건 하나를 보는 화면도 한 칸.   // 적는 창은 연달아 눌러도 묻기에 머물게 셋
function histSync() {
  if (HW || EMB) return;   // 업무비서 창 안에서는 뒤로 가기를 업무비서가 받음
  const want = sheetDepth(), n = histNow(); if (!want) HT = false; if (n === want) { HN = 0; return; }
  try {
    if (n < want) { if (!HT) for (let i = n + 1; i <= want; i++) history.pushState({ sheet: i }, ''); }
    else if (HN < 5) { HN++; HW = setTimeout(() => { HW = 0; histSync(); }, 1000); history.go(want - n); }
  } catch (e) {}
}
function stepBack() {   // 화면의 [뒤로]·[취소]·[← 목록]·[닫기]와 같은 동작
  if (!sheetOpen()) { if (jobView()) { PV.open = null; render(); } else if (bookView()) bxShut(); else if (vcView() || mpView()) vcShut(); else if (hpFull()) go(HP.from === 'helper' ? 'home' : HP.from); return; }
  if (FS === 'up') { fsSet(''); return; }
  const v = innerView();
  if (v === 'slips') { const j = D.jobs.find(x => String(x.id) === String(SV.j.id)); svDrop(); if (j) openSlips(j); else closeSheet(); }
  else if (v === 'link') { if (!LK.saving) { LK.pick = null; drawLink(); } }
  else if (v === 'books') { BK.open = null; drawBooks(); }
  else if (v === 'xl') xlBack();
  else if (v === 'xm') { if (!$('sh').querySelector('[data-a=xmsave]:disabled') || !XM.pick.rel) xmMap(); }   // 저장 중이면 그대로
  else closeSheet();
}
const saving = () => !!$('sh').querySelector('[data-a=esave]:disabled,[data-a=ssave]:disabled,[data-a=ownsave]:disabled,[data-a=pltsave]:disabled');
let FAX_BACK = false;
if ([FAX_NONE, XL_NONE].includes(location.hash)) { if (location.hash === XL_NONE) XL_MISS = true; else FAX_MISS = true; try { history.replaceState(history.state, '', '#' + TAB); } catch (e) {} }
window.addEventListener('popstate', () => {
  if ([FAX_NONE, XL_NONE].includes(location.hash)) { FAX_BACK = true; history.back(); FAX_STOP(true); return; }   // 연결 앱이 없어 크롬이 되돌려 보낸 것. 열린 창은 그대로 둠
  if (FAX_BACK) { FAX_BACK = false; return; }
  if (EMB) return;
  if (HW) { clearTimeout(HW); HW = 0; try { history.replaceState(history.state, '', '#' + TAB); } catch (e) {} histSync(); return; }   // 빼면서 옛 주소로 돌아간 것을 지금 탭으로
  if (histNow() >= sheetDepth()) { histSync(); return; }   // 앞으로 가기로 빈 칸에 들어옴
  if (FS === 'up' || !writing()) { stepBack(); histSync(); return; }
  HT = true; if (!histNow()) { try { history.pushState({ sheet: 1 }, ''); } catch (e) {} }
  if (!saving()) askClose();
});
new MutationObserver(() => { fsCheck(); histSync(); }).observe($('sheet'), { attributes: true, attributeFilter: ['class'], childList: true, subtree: true });
for (const ev of ['click', 'input']) document.addEventListener(ev, () => { HT = false; histSync(); }, true);
histSync();   // 창이 열린 채 새로 고침되면 남은 칸을 뺌
function outside() { if (!writing()) { closeSheet(); return; } if (!saving()) askClose(); }   // 저장 중이면 그대로 둠
function closeSheet() { const d = FS === 'direct'; if (cur && cur.cell) ceLeave(); svDrop(); LV = null; xlDrop(); fsSet(''); $('sheet').classList.remove('on'); cur = null; render(); if (d) fsHome(); }
async function refresh() { try { await API.load(); if (!DEMO) SERVER = 'ok'; } catch (e) { msg = '불러오기 실패: ' + (e.message || e); if (!DEMO) SERVER = 'err'; } render(); if (!BOARD) needForms(); }
async function act(fn) { try { await fn(); msg = ''; } catch (e) { msg = '저장 실패: ' + (e.message || e); } const bad = msg; await refresh(); if (bad) { msg = bad; if (!sheetOpen()) toast(bad); } }
async function saveSheet(fn, fix) {   // 저장이 끝난 뒤에만 창을 닫음. 실패하면 적은 내용을 그대로 둠
  const me = cur; shLock(true); shSay('저장 중…');
  try { await fn(); } catch (e) {
    if (fix) fix(); const t = '저장하지 못했어요: ' + ((e && e.message) || e);
    if (cur === me) { shLock(false); shSay(e && e.stale ? '저장하지 않았어요. 창을 연 사이 이 건의 내용이 바뀌었어요. [닫기]를 누르고 새 내용을 본 뒤 다시 고쳐 주세요.' : t + ' · 적은 내용은 그대로 있어요. 다시 [저장]을 눌러 주세요.'); } else toast(t);
    return false;
  }
  msg = ''; if (me && me.edit && draftOf(me.edit.id)) dropDraft(); if (cur === me) { $('sheet').classList.remove('on'); cur = null; }
  await refresh(); return true;
}
// ---- 업무비서 창 안의 출고증(설계 99) ----
let EMB_SIG = null, EMB_SENT = '', EMB_H = 0;
const embJob = () => D.jobs.find(j => String(j.task_id) === EMB);
const embPost = o => { if (INNER) try { window.parent.postMessage({ ledgerSlip: EMB, ...o }, location.origin); } catch (e) {} };
function embTell() {   // 보냄·안 보냄을 업무비서 카드에도 알림. 바뀐 때만
  if (!EMB || D.outsErr) return; const j = embJob(), st = j ? slipSt(j) : ''; if (!j || st === EMB_SENT) return;
  EMB_SENT = st; embPost({ state: st });
}
function embKey(j) {   // 한 장으로 끝나는 건은 그 장을 바로. 여러 장이면 null(고르는 목록)
  if (wholeJob(j)) return wetJob(j) ? '~' : '*';
  const t = tonsOf(j); return t.length === 1 && formOf(t[0]) ? keyIn(j)(t[0]) : null;
}
const embBox = h => { $('app').innerHTML = h; };
const embRe = '<button class="bt" data-a="reload">다시 읽기</button>';
function embDraw() {
  if (sheetOpen() || IMPORTING) return; document.body.classList.remove('eo'); const j = embJob();
  if (SERVER === 'err') { embBox(`<div class="warn" id="emberr">출고증을 못 불러왔어요. 인터넷을 확인해 주세요.</div>${embRe}`); return; }
  if (!j) { embBox(SERVER === 'wait' ? '<p class="lb">불러오는 중…</p>' : `<div class="warn" id="embno">장부앱 진행 업무 목록에 이 출고가 없어요. 장부앱에서 뺐거나 도착이 오래 지난 건이에요.</div>${embRe}`); return; }
  embTell();
  if (chgOf(j)) { embBox(`${chgBox(j)}<div class="lb" id="embchg">먼저 위에서 골라 주세요. 고르면 출고증이 나와요.</div>`); return; }   // 업무비서와 다른 내용으로 보내지 않게
  if (needHard(j).length) { embBox(`${needBox(j)}<div class="lb" id="embneed">먼저 위에서 정해 주세요. 정하면 출고증이 나와요.</div>`); return; }   // 못 읽은 품목·도착일(업무일 설계 99)
  if (FM.st === 'none' || FM.st === 'loading') { embBox('<p class="lb">출고증 양식 확인 중…</p>'); return; }
  if (FM.st === 'err' || !FM.list.length) { embBox(formBar()); return; }
  if (IMPORT_RES && IMPORT_RES.ok === false) embBar('embold', '업무비서의 새 내용을 못 가져왔어요. 아래 출고증이 옛 내용일 수 있어요.');
  embBox(''); document.body.classList.add('eo'); const k = embKey(j);
  if (k) openSlipView(j, k, 'card'); else openSlips(j);
}
const embSig = r => canon([r.details, r.content, r.task_date]);
async function embBase() { try { const { data } = await sb.from('tasks').select('details, content, task_date').eq('id', EMB).maybeSingle(); if (data) EMB_SIG = embSig(data); } catch (e) {} }
function embBar(id, t) {
  if ($(id)) return; const d = document.createElement('div'); d.id = id; d.className = 'warn embbar'; d.setAttribute('role', 'alert'); d.innerHTML = t + embRe; document.body.prepend(d);
}
function embNew(r) {   // 창을 띄워 둔 사이 업무비서에서 이 출고의 내용이 바뀜
  if (!EMB_SIG || ['details', 'content', 'task_date'].some(k => r[k] === undefined) || embSig(r) === EMB_SIG) return;
  embBar('embnew', '업무비서에서 이 출고의 내용이 바뀌었어요. 보내기 전에 다시 읽어 주세요.');
}
if (EMB) {
  document.body.classList.add('emb');
  const tell = () => { const h = Math.ceil(document.body.getBoundingClientRect().height); if (h && h !== EMB_H) { EMB_H = h; embPost({ h }); } };
  if (window.ResizeObserver) new ResizeObserver(tell).observe(document.body); else setInterval(tell, 500);
}
document.addEventListener('click', async e => {
  if (BOARD) return; const b = e.target.closest('[data-a]'); if (!b) return;
  const a = b.dataset.a, job = id => D.jobs.find(j => String(j.id) === String(id));
  if (a === 'tab') { go(b.dataset.v); return; }
  if (a === 'ingo') { bookGo(b.dataset.v); spSee(document.querySelector({ fr: '#frlist .dyi.bad', pl: '#pllist .dyi.bad', jn: '#jnlist .dyi.bad', make: '#npneed>*,#dyneed>*' }[b.dataset.v] || '#none')); return; }
  if (/^(hd|mc)/.test(a)) { dashClick(a, b); return; }
  if (/^hs/.test(a)) { hsClick(a, b); return; }
  if (/^vc/.test(a)) { await vcClick(a, b); return; } if (/^mp/.test(a)) { await mpClick(a, b); return; }
  if (/^rp/.test(a)) { await rpClick(a, b); return; }
  if (a === 'chkgo') { FILTER = '전체'; go('pending', () => { if (PV_CHK[b.dataset.v]) PV.chk = b.dataset.v; }); return; }
  if (/^tw/.test(a)) { await twClick(a, b); return; }
  if (/^cg/.test(a)) { await chgClick(a, b); return; }
  if (/^nd/.test(a)) { await needClick(a, b); return; }
  if (a === 'plt') { const j = job(b.dataset.j); if (j) openPlt(j, b.dataset.i); else await lost(); return; }
  if (a === 'pltsave') { await pltSave(b); return; }
  if (a === 'autoon') { const on = !!b.dataset.v; b.disabled = true; await act(() => API.autoSwitch(on)); if (!msg) toast(on ? '켰어요. 출고가 완료된 건은 저절로 장부에 들어가요.' : '껐어요. 이제 [장부에 넣기]를 눌러야 들어가요.'); return; }
  if (/^al/.test(a)) { await alClick(a, b); return; } if (/^hp/.test(a)) { await hpClick(a, b); return; }
  if (/^bz/.test(a)) { await bzClick(a, b); return; }
  if (a === 'dong') { const j = job(b.dataset.j); if (j) await openDong(j); else await lost(); return; }
  if (a === 'filter') { FILTER = b.dataset.v; PV.open = null; render(); return; }
  if (a === 'pvback' && bookView()) { bxShut(); return; } if (a === 'pvback' && hpFull()) { stepBack(); histSync(); return; }
  if (a.startsWith('pv')) { pvAct(a, b); return; }
  if (a === 'tree') { TREE = !TREE; render(); return; }
  if (a === 'dtog') { if (b.dataset.v === 'laptop') DEMO_LAPTOP = !DEMO_LAPTOP; if (b.dataset.v === 'schema') DEMO_SCHEMA = !DEMO_SCHEMA; if (b.dataset.v === 'reject') { DEMO_REJECT = !DEMO_REJECT; REJ = null; } render(); return; }
  if (a === 'rej') { REJ = { id: b.dataset.j, reason: null }; render(); return; }
  if (a === 'rejr') { if (REJ) REJ.reason = b.dataset.v; render(); return; }
  if (a === 'rejc') { REJ = null; render(); return; }
  if (a === 'rejok') { if (!REJ || !REJ.reason) return; const r = REJ.reason; REJ = null; render(); toast(`시험: '${r}' 사유로 거절했어요. 저장은 안 돼요.`); return; }
  if (a === 'gojob') { const j = job(b.dataset.j); FILTER = '전체'; go('pending', () => { if (j) pvShow(j); }); return; }
  if (a === 'todoall') { TODO_ALL = !TODO_ALL; render(); const e = document.querySelector('.tdmore'); if (e) e.focus({ preventScroll: true }); return; }
  if (a === 'faragain') { FAR.st = ''; FAR.bad = 0; render(); return; }
  if (a === 'histmore') { FAR.hist = FAR.hist < 60 ? 60 : FAR.hist < 400 ? 400 : 3650; render(); return; }
  if (a === 'hf') { HF = b.dataset.v; render(); const e = document.querySelector(`[data-a=hf][data-v=${HF}]`); if (e) e.focus({ preventScroll: true }); return; }
  if (a === 'fs') { fsClick(); return; } if (a === 'fsz') { fsZoom(+b.dataset.v); return; }
  if (a.startsWith('xl')) { await xlClick(a, b); return; }
  if (/^xm/.test(a)) { await xmClick(a, b); return; }
  if (/^up(go|ok|re)$/.test(a)) { upClick(a); return; }
  if (/^xf(see|full|get|send|room|re|g|k|w)$/.test(a)) { await xfClick(a, b); return; }
  if (/^xs(room|pick|cancel|yes|no)$/.test(a)) { await xsClick(a, b); return; }
  if (a.startsWith('dv')) { await dvClick(a, b); return; }
  if (a === 'mxsee') { mxGo({ id: b.dataset.d }, true); return; }
  if (a.startsWith('mx')) { await mxClick(a, b); return; }
  if (a.startsWith('fv')) { await fvClick(a, b); return; }
  if (a.startsWith('rx')) { await rxClick(a, b); return; }
  if (/^ce[a-z]/.test(a)) { await ceClick(a, b); return; }
  if (a.startsWith('jl')) { await jlClick(a, b); return; }
  if (/^rr(day|by|mon|re)$/.test(a)) { rrClick(a, b); return; }
  if (/^sm(co|z|cp|big)$/.test(a)) { await smClick(a, b); return; }
  if (a === 'tlk' || a === 'tlsave') { await tlClick(a, b); return; }
  if (/^cl(mon|bk|re|more|pick|forget|force|cut|all)$/.test(a)) { await clClick(a, b); return; }
  if (a.startsWith('bx')) { await bxClick(a, b); return; }
  if (a.startsWith('mk')) { await mkClick(a, b); return; }
  if (a === 'reset') { S = SEED(); demoSave(); DEMO_LAPTOP = DEMO_SCHEMA = DEMO_REJECT = false; REJ = null; clearTimeout(sigTimer); DEFER = AGAIN = false; setSeen(new Date().toISOString()); try { localStorage.removeItem(FRESH_KEY); } catch (e) {} await refresh(); return; }
  if (a === 'import') { await runImport(false); return; }
  if (a === 'newgo') { FILTER = '전체'; go('pending', () => { PV.chk = 'fresh'; }); return; }
  if (a === 'freshok' || a === 'freshx') { freshOk(b.dataset.v ? b.dataset.v.split(' ') : freshJobs(D.jobs).map(j => String(j.id))); return; }
  if (a === 'freshundo') { freshUndo(); return; }
  if (a === 'reload') { if (NEWVER && upOf(NEWVER)) upSaw(NEWVER); location.reload(); return; }
  if (a === 'install') { const ev = INSTALL_EVT; if (!ev) return; INSTALL_EVT = null; try { await ev.prompt(); const r = await ev.userChoice; INSTALL_MSG = r && r.outcome === 'accepted' ? '설치했어요. 홈 화면의 장부정리 아이콘으로 여세요.' : '설치를 취소했어요. Chrome 메뉴 ⋮ → 홈 화면에 추가로도 설치할 수 있어요.'; } catch (err) { INSTALL_MSG = 'Chrome 메뉴 ⋮ → 홈 화면에 추가(또는 앱 설치)를 눌러 주세요'; } render(); return; }
  if (a === 'newx') { markSeen(); render(); return; }
  if (a === 'dapprove') { if (!DEMO) return; S.q = S.q || []; const k = 'EFGHIJKLMN'[(S.qn = (S.qn || 0) + 1) % 10]; S.q.push({ id: 'jq' + S.qn, task_id: 'dq' + S.qn, company: '회사' + k, factory: null, ship_type: null, load_date: '2026-12-21', arrive_date: '2026-12-23', arrive_time: '오전 9시', dest_addr: '경기 예시시 예시로 ' + S.qn, items: [{ product: '제품A 상도', unit: '톤', qty: 3, pallets: 2, label: '있음' }] }); demoSave(); toast('시험: 업무비서에서 1건 승인했어요.'); signal(); return; }
  if (a === 'lnundo') { b.disabled = true; await act(() => API.learnUndo(b.dataset.u)); if (!msg) toast('원래대로 돌렸어요. 다음부터 이 고침은 안 써요.'); return; }
  if (a === 'lnyes' || a === 'lnno') { b.closest('.lnask').querySelectorAll('button').forEach(x => { x.disabled = true; }); await act(() => API.learnAnswer(b.dataset.j, a === 'lnyes')); if (!msg) toast(a === 'lnyes' ? '기억했어요. 다음 건부터 이렇게 바꿔요.' : '이번만 고친 것으로 할게요.'); return; }
  if (a === 'lnoff' || a === 'lnon') { b.disabled = true; await act(() => API.learnSet(b.dataset.r, a === 'lnon')); if (!msg) toast(a === 'lnon' ? '다시 써요.' : '이제 안 써요. [꺼진 것]에서 되살릴 수 있어요.'); return; }
  if (a === 'lnmore') { LN_OFF = !LN_OFF; render(); return; }
  if (/^dy/.test(a)) { if (a === 'dypick') NP = null; await dayClick(a, b); return; }
  if (/^np/.test(a)) { await npClick(a, b); return; }
  if (a === 'pick') { setPick(b.dataset.p, +b.dataset.q, b.dataset.v); return; }
  if (a === 'pickgo') { await goPick(b); return; }
  if (/^(jn|in(fac|pick|ask|save|drop|kind|own|open|mon|all|edit|quit|take|ans)$)/.test(a)) { await jnClick(a, b); return; }
  if (/^fr/.test(a)) { await frClick(a, b); return; }
  if (/^pl/.test(a)) { await plClick(a, b); return; }
  if (a === 'lview') { const j = job(b.dataset.j); if (j) await openPutView(j); else await lost(); return; }
  if (a === 'lopen') { goLocal(b.dataset.u); shSay(b.dataset.k === 'slip' ? '엑셀을 여는 중이에요. 고친 것은 폴더에만 저장돼요. 카톡에는 고친 파일을 직접 보내 주세요.' : '엑셀을 여는 중이에요. 고치고 저장한 뒤 닫아 주세요. 열어 둔 동안은 새 건을 장부에 안 넣고 기다려요.'); return; }
  if (a === 'lvget') { await getPutFile(b); return; }
  if (a.startsWith('fx')) { await fixClick(a, b); return; }
  if (['outask', 'outno', 'outoff'].includes(a)) {
    const j = job(b.dataset.j); if (!j) { await lost(); return; } if (a !== 'outno' && needStop(j)) return;
    if (a === 'outoff') { b.disabled = true; await outOff(j); return; }
    OUT_ASK = a === 'outask' ? String(j.id) : ''; render(); return;
  }
  if (['lput', 'lputx', 'lputm', 'lputo', 'lputa', 'lputy'].includes(a)) {
    const j = job(b.dataset.j); if (!j) { await lost(); return; }
    if (!['lputx', 'lputm'].includes(a)) { const q = askLeft(j); if (q) { openBook(j, q, '장부에 넣기 전에 이 품목의 장부 이름부터 골라 주세요. 고른 뒤 [장부에 넣기]를 다시 눌러 주세요.'); return; } if (putHold(j, b)) return; }
    const x = putOf(j); b.disabled = true;
    await act(() => a === 'lputx' ? API.putCancel(j.id) : a === 'lputm' ? API.putMark(j.id) : a === 'lputa' || a === 'lputy' ? API.putAlone(j.id, a === 'lputy') : API.putAsk(j.id, a === 'lputo' && x ? x.look : []));
    if (!msg) toast(a === 'lputx' ? '장부에 넣기를 취소했어요.' : a === 'lputm' ? '이미 적은 것으로 표시했어요.' : a === 'lputa' ? '출고내역부터 넣기로 걸었어요. 생산일보는 생산을 적으면 넣어요.' : '장부에 넣기로 걸었어요.');
    return;
  }
  if (a === 'jdel') { const j = job(b.dataset.j); if (j) openRemove(j); else await lost(); return; }
  if (a === 'jdelok') { const id = cur && cur.remove; if (!id) return; $('sheet').classList.remove('on'); cur = null; await act(() => API.removeJob(id)); if (!msg) toast('진행 업무에서 삭제했어요.', id); return; }
  if (a === 'jback') { const id = b.dataset.j; hideToast(); await act(() => API.restoreJob(id)); if (!msg) toast('되살렸어요. 진행 업무 탭에 다시 보여요.'); return; }
  if (a === 'edit') { const j = job(b.dataset.j); if (!j) { await lost(); return; } svDrop(); openEdit(j); return; }
  if (a === 'close') { if (dirty()) askClose(); else closeSheet(); return; }
  if (a === 'askstay') { askOff(); return; }
  if (a === 'askx') { if (cur && cur.edit && draftOf(cur.edit.id)) dropDraft(); closeSheet(); return; }
  if (a === 'edfirst') { if (cur && cur.edit) { putDraft(cur.snap); dropDraft(); const e = $('eddraft'); if (e) e.remove(); } return; }
  if (a === 'names') { if (!DEMO && !uid) return; openNames(); if (NM.st !== 'ok') { await loadNames(); drawNames(); } return; }
  if (a === 'nretry') { await loadNames(); if (cur && cur.names) drawNames(); else render(); return; }
  if (a === 'nkind') { NM.kind = b.dataset.v; NM.adding = null; document.querySelectorAll('[data-a=nkind]').forEach(x => { const on = x.dataset.v === NM.kind; x.classList.toggle('on', on); x.setAttribute('aria-pressed', String(on)); }); drawNames(); return; }
  if (a === 'nadd') { if (NM.saving) return; NM.adding = b.dataset.n; drawNames(true); return; }
  if (a === 'nacancel') { if (NM.saving) return; NM.adding = null; drawNames(); return; }
  if (a === 'nasave') { await saveAlias(); return; }
  if (a === 'nlink') { const m = b.closest('.nmneed'); if (m) openLink(m.dataset.k, m.dataset.t); return; }
  if (a === 'bname') { const f = bnFind(b.dataset.j, b.dataset.i); if (f) openBook(...f); return; }
  if (a === 'bnpick') { await saveBook(b.dataset.n, !!b.dataset.new); return; }
  if (a === 'nfretry') { Object.keys(NF.m).forEach(k => { if (NF.m[k].st === 'err') delete NF.m[k]; }); if (NM.st === 'err') NM.st = 'none'; drawMarks(); await checkNames(); return; }
  if (a === 'lpick') { LK.pick = b.dataset.n; drawLink(); return; }
  if (a === 'lback') { if (LK.saving) return; LK.pick = null; drawLink(); return; }
  if (a === 'lsave') { await saveLink(); return; }
  if (a === 'books') { if (!DEMO && !uid) return; openBooks(); if (BK.st !== 'ok') { await loadBooks(); drawBooks(); } await booksPrimary(); return; }
  if (a === 'bretry') { await loadBooks(); if (cur && cur.books) { drawBooks(); await booksPrimary(); } else render(); return; }
  if (a === 'brefresh') {   // 목록 다시 읽고, updated_at 바뀐 장부 지도만 다시
    BK.mapErr = {}; BK.open = null; await loadBooks(); const P = primaries(), miss = P.filter(x => !(x.id in BK.maps));
    if (miss.length === P.length || BK.pst !== 'ok') { BK.pst = 'none'; drawBooks(); await booksPrimary(); return; }
    drawBooks(); if (P.length <= PRIMARY_MAX) await Promise.all(miss.map(x => loadMaps({ id: x.id }))); drawBooks(); return; }
  if (a === 'bref') { BK.ref = !BK.ref; drawBooks(); if (BK.ref) { const i = $('bq'); if (i) i.focus(); } return; }
  if (a === 'bback') { BK.open = null; drawBooks(); return; }
  if (a === 'bopen') { const id = b.dataset.b; BK.open = id; drawBooks(); const sh = $('sh'); if (sh && sh.scrollTo) sh.scrollTo(0, 0);
    if (!(id in BK.maps)) { await loadMaps({ id }); if (BK.open === id) drawBooks(); } return; }
  if (a === 'bmretry') { if (b.dataset.b) { await loadMaps({ id: b.dataset.b }); } else { BK.pst = 'none'; await booksPrimary(); } drawBooks(); return; }
  if (a === 'settings') { if (!DEMO && !uid) return; openSettings(); return; }
  if (a === 'ssave') {
    const x = readSettings();
    if (x.slip.mode === '실제' && (Ship.CFG.SLIP || {}).mode !== '실제' && b.dataset.sure !== '1') { b.dataset.sure = '1'; b.textContent = '실제 모드로 저장'; $('shMsg').textContent = '실제 모드면 회사·제품 폴더에 새 출고증이 생겨요. 맞으면 한 번 더 눌러 주세요.'; return; }
    const odd = [...$('sh').querySelectorAll('[data-s$=".fax"]')].filter(e => touched(e) && faxOdd(e.value)).map(e => e.value.trim()).join(', ');
    if (odd && b.dataset.fax !== odd) { b.dataset.fax = odd; $('shMsg').textContent = `팩스 번호가 '${odd}' 맞나요? 0으로 시작하는 8~12자리가 보통이에요. 맞으면 [저장]을 한 번 더 눌러 주세요.`; return; }
    await saveSheet(async () => { await API.freshSettings(); await API.saveSettings(readSettings()); }); return; }
  if (a === 'slips') { const j = job(b.dataset.j); if (j) { if (!needStop(j)) openSlips(j); } else await lost(); return; }
  if (a === 'sview' || a === 'ownask') { const j = job(b.dataset.j); if (j) { if (!needStop(j)) await openSlipView(j, b.dataset.i, cur && cur.slips ? 'slips' : 'card'); } else await lost(); return; }
  if (['svoffask', 'svoffno', 'svoffok'].includes(a)) {
    const j = job(b.dataset.j), v = SV, e = $('svoff'); if (!j) { await lost(); return; } if (!e || needStop(j)) return;
    if (a !== 'svoffok') { e.outerHTML = offBox(j, a === 'svoffask'); const f = document.querySelector(a === 'svoffask' ? '[data-a=svoffok]' : '[data-a=svoffask]'); if (f) f.focus(); return; }
    b.disabled = true; await outOff(j); if (SV !== v || !v) return;
    if (slipGate(j)) { const x = $('svoff'); if (x) x.outerHTML = offBox(j); shSay('기록하지 못했어요. 다시 눌러 주세요.'); return; }
    await openSlipView(j, v.key, v.from, v.okNo, v.picks, v.form); if (SV) shSay('출고증을 발송 완료로 기록했어요.'); return;
  }
  if (a === 'svback') { const j = SV && job(SV.j.id), back = SV && SV.from === 'slips'; svDrop(); if (j && back) openSlips(j); else closeSheet(); return; }   // 연 곳으로 돌아감
  if (a === 'fmpick') { if (!FM.busy) $('fmFile').click(); return; }
  if (a === 'fmre') { await needForms(); toast(FM.st === 'ok' ? '양식 목록을 다시 확인했어요.' : '아직 못 불러왔어요. 잠시 뒤 다시 눌러 주세요.'); return; }
  if (a === 'svno') {
    const j = SV && job(SV.j.id), v = $('svno').value.replace(/\s+/g, ' ').trim(), { from, key, picks, form } = SV || {}; if (!j) return;
    if (!v) { $('shMsg').textContent = '현장명을 적어 주세요.'; $('svno').focus(); return; }
    b.disabled = true; $('shMsg').textContent = '저장 중…';
    if (j.site_name !== v) await act(() => API.saveJob(j, { site_name: v }));
    if (!SV || SV.key !== key || String(SV.j.id) !== String(j.id)) return;
    const j2 = job(j.id); if (msg || !j2 || j2.site_name !== v) { b.disabled = false; if ($('shMsg')) $('shMsg').textContent = msg || '저장을 확인하지 못했어요. 다시 눌러 주세요.'; return; }
    await openSlipView(j2, key, from, v, picks, form); return;
  }
  if (a === 'svsite') { const j = SV && job(SV.j.id); if (j) drawSite(j, /^[*~]$/.test(SV.key) ? null : j.items.find((x, i) => itemKey(j, x, i) === SV.key)); return; }
  if (a === 'svprint') { drawPrint(); return; }
  if (a === 'pradd') { const xs = printRead(), P = SV.print; xs.push({ name: '', spec: '', kg: '', rem: '', per: 0, ...(P.refine ? { unit: '' } : {}) }); const s = cur.snap; drawPrint(xs); cur.snap = s; $('pr_name' + (xs.length - 1)).focus(); return; }
  if (a === 'prdel') { const xs = printRead(); xs.splice(+b.dataset.v, 1); const s = cur.snap; drawPrint(xs); cur.snap = s; return; }
  if (a === 'prsave' || a === 'prreset') { await printSave(b, a === 'prreset'); return; }
  if (a === 'svnext') { $('svno').value = b.dataset.v; $('svno').focus(); return; }
  if (a === 'svkeep') { const j = SV && job(SV.j.id); if (j) await openSlipView(j, SV.key, SV.from, SV.okNo, SV.picks, SV.form); return; }
  if (a === 'svpick') { const j = SV && job(SV.j.id); if (j) await openSlipView(j, SV.key, SV.from, SV.okNo, [...document.querySelectorAll('.svpk')].filter(x => x.checked).map(x => x.value)); return; }
  if (a === 'svown') { const j = SV && job(SV.j.id); if (!j) return; const it = /^[*~]$/.test(SV.key) ? null : j.items.find((x, i) => itemKey(j, x, i) === SV.key), xs = [...new Set(ownIn(j, it).map(x => String(x.product).trim()))], f = jobForm(j);
    if (xs.length) drawOwn(j, it, xs, f && j.items.some(x => inNames(f, x.product)) ? f.product : '', true); return; }
  if (a === 'ownsave') { await ownSave(b); return; }
  if (a === 'svform') { const j = SV && job(SV.j.id); if (j) await openSlipView(j, SV.key, SV.from, null, null, b.dataset.v); return; }
  if (a === 'svinv') {   // 참조에 적힌 송장 수량을 '송장 표기' 칸에 저장하고 다시 만듦
    const j = SV && job(SV.j.id), v = b.dataset.v, { key, from, okNo, picks } = SV || {}; if (!j) return;
    b.disabled = true; $('shMsg').textContent = '저장 중…';
    await act(() => API.saveJob(j, { invoice_note: v }));
    if (!SV || SV.key !== key || String(SV.j.id) !== String(j.id)) return;
    const j2 = job(j.id); if (msg || !j2 || j2.invoice_note !== v) { b.disabled = false; if ($('shMsg')) $('shMsg').textContent = msg || '저장을 확인하지 못했어요. 다시 눌러 주세요.'; return; }
    await openSlipView(j2, key, from, okNo, picks); return;
  }
  if (a === 'ckfix') { if ($('ckask')) $('ckask').remove(); const e = $('svck'); if (e) { if (e.scrollIntoView) e.scrollIntoView({ block: 'start' }); e.focus({ preventScroll: true }); } return; }
  if (a === 'ckagain') { const j = SV ? SV.j : cur && cur.slips; if (!j) return; b.disabled = true; try { await API.slipAgain(j.id); toast('다시 보게 했어요. ' + (laptop() === 'off' ? '노트북이 켜지면 봐요.' : '5분 안에 봐요.')); } catch (e) { toast('못 했어요: ' + ((e && e.message) || e)); } await ckLoad(j); return; }
  if (a === 'ckre') { const j = SV ? SV.j : cur && cur.slips; if (j) { b.disabled = true; await ckLoad(j); } return; }
  if (CK_ACT[a] && ckHold(b)) return;
  if (a === 'svkind') { if (SV) { SV.kind = b.dataset.v; SV.tkAgain = null; if ($('ckask')) $('ckask').remove(); shSay(''); drawSend(); } return; }
  if (a === 'svmore') { sendToggle(); return; }
  if (a === 'svfaxopen') { if (SV) { SV.faxOpen = !faxShown(SV); drawFax(); if (SV.faxOpen && $('svfax').scrollIntoView) $('svfax').scrollIntoView({ block: 'nearest' }); } return; }
  if (a === 'svtalk') { await talkSend(b.dataset.v); return; }
  if (a === 'tkcancel') { await talkDo(b, i => API.talkCancel(i)); return; }
  if (a === 'tkyes' || a === 'tkno') { await talkDo(b, i => API.talkAnswer(i, a === 'tkyes')); return; }
  if (a === 'svkakao') { await svSend(b.dataset.v); return; }
  if (a === 'svxl') { await xlSend(); return; }
  if (a === 'adfix') { await thinFix(b); return; }
  if (a === 'svfax') { await faxSend(b.dataset.v); return; }
  if (a === 'faxnote') { if (SV && SV.faxLost && !SV.faxing) await faxNote(SV, SV.faxLost); return; }
  if (a === 'faxcopy') { await faxCopy(); return; }
  if (a === 'faxans') { const j = job(b.dataset.j); if (j) await faxAnswer(j, b.dataset.k, Number(b.dataset.r), b.dataset.v); else await lost(); return; }
  if (a === 'svcopy') { await svCopy(); return; }
  if (a === 'svdown') { await svDown(b.dataset.v); return; }
  if (a === 'sreq' || a === 'sre' || a === 'scancel') {
    const me = cur, j = cur && cur.slips; if (!j) return;
    if (a !== 'scancel' && arrived(j) && b.dataset.sure !== '1') { b.dataset.sure = '1'; b.textContent = '그래도 만들기'; shSay('도착일이 지난 건이에요. 누르면 노트북 폴더에 새 파일이 생겨요. 맞으면 [그래도 만들기]를 눌러 주세요.'); return; }
    shLock(true); await act(() => a === 'scancel' ? API.slipCancel(b.dataset.s) : API.slipRequest(j, a === 'sre', b.dataset.i));
    if (cur !== me) return;   // 그사이 창을 닫았거나 다른 창을 열었으면 그대로 둠
    const j2 = job(j.id); if (!j2) { await lost(); return; }
    openSlips(j2); if (msg) shSay(msg); return;
  }
  if (a === 'dreg') { try { const tok = await API.deviceRegister('노트북'); const el = $('dtok'); el.hidden = false; el.textContent = tok; $('shMsg').textContent = '이 코드는 지금 한 번만 보여요. 노트북 설정 파일에 넣어 주세요.'; D.devices = (await (DEMO ? Promise.resolve(S.devices) : sb.from('ship_devices').select('id, name, created_at, last_seen, revoked_at').then(r => r.data))) || D.devices; } catch (err) { $('shMsg').textContent = '실패: ' + (err.message || err); } return; }
  if (a === 'drevoke') { await act(() => API.deviceRevoke(b.dataset.d)); openSettings(); return; }
  if (a === 'iadd') { $('items').insertAdjacentHTML('beforeend', itemRow({}, $('items').children.length)); askOff(); keepDraft(); return; }
  if (a === 'idel') { b.closest('.it').remove(); askOff(); keepDraft(); return; }
  if (a === 'esave') {
    const r = readEdit(); if (r.two) { $('shMsg').textContent = `공법이 두 가지예요(고른 것 ${r.two.method}, 제품 칸 ${r.two.two}). 하나로 맞춰 주세요.`; return; } if (r.bad) { $('shMsg').textContent = '품목은 제품 이름과 0보다 큰 수량이 있어야 해요.'; return; }
    const j = cur.edit; if (await saveSheet(() => API.saveJob(j, r.patch, r.items, j.version), () => r.items.forEach((o, i) => { if (o.id) r.rows[i].querySelector('[data-f=id]').value = o.id; })) && !msg && !cur) { const j2 = job(j.id); if (j2 && needRemake(j2)) { openSlips(j2, '저장했어요. 앞서 만든 출고증과 내용이 달라졌어요.'); $('sh').scrollTop = 0; $('sheet').scrollTop = 0; } }   // 고친 뒤 할 일을 바로 보임
    return;
  }
  if (a === 'login') {
    const em = $('em').value.trim(); if (!em) return;
    const { error } = await sb.auth.signInWithOtp({ email: em, options: { shouldCreateUser: false, emailRedirectTo: location.origin + location.pathname } });
    $('lmsg').textContent = error ? '보내기 실패: ' + error.message : '메일로 로그인 링크를 보냈어요. 이 기기에서 링크를 열어 주세요.'; return;
  }
});
document.addEventListener('keydown', e => { if ((e.key === 'Enter' || e.key === ' ') && e.target && e.target.matches && e.target.matches('tr[data-a]')) { e.preventDefault(); e.target.click(); } if (e.key === 'Escape' && sheetOpen()) { if (FS === 'up') fsSet(''); else outside(); } if (e.key === 'Enter' && e.target && e.target.id === 'nalias') { e.preventDefault(); saveAlias(); } });
document.addEventListener('change', e => { if (e.target && e.target.id === 'xlsheet') xlSheet(e.target.value); });
document.addEventListener('change', e => { const t = e.target; if (t && t.dataset && t.dataset.pick) setPick(t.dataset.pick, +t.dataset.q, t.value); });
document.addEventListener('change', e => { if (e.target && e.target.id === 'fmFile' && e.target.files[0]) { putForms(e.target.files[0]); e.target.value = ''; } });
document.addEventListener('input', e => { if (e.target && e.target.id === 'nq' && !NM.saving) { NM.q = e.target.value; NM.adding = null; drawNames(); }
  setDay(e); setIn(e); setFreight(e);
  if (e.target && e.target.id === 'lq' && LK) { LK.q = e.target.value; const el = $('llist'); if (el) el.innerHTML = linkList(); }
  if (e.target && e.target.id === 'bnq' && BN && !BN.saving) { BN.q = e.target.value; const el = $('bnlist'); if (el) el.innerHTML = bnList(); }
  if (e.target && e.target.id === 'bq') { BK.q = e.target.value; const el = $('brlist'); if (el) { const q = nkey(BK.q), hits = refs().filter(b => !q || nkey(b.rel_path).includes(q));
    el.innerHTML = (hits.slice(0, 50).map(bookRow).join('') || '<div class="lb">찾는 장부가 없어요.</div>') + (hits.length > 50 ? `<div class="lb" id="bmore">${hits.length - 50}개 더 있어요 · 더 좁혀 찾아 주세요</div>` : ''); } } });
let downOut = false;   // 창 안에서 글을 끌어 고르다 바깥에서 뗀 것은 바깥 누름이 아님
$('sheet').addEventListener('pointerdown', e => { downOut = e.target.id === 'sheet'; });
$('sheet').addEventListener('click', e => { if (e.target.id === 'sheet' && downOut) outside(); downOut = false; });
$('sh').addEventListener('input', e => { if (cur && cur.print) printType(e.target); const r = cur && cur.edit && e.target.closest('.it'), k = r && e.target.dataset.f; if (k === 'product' || k === 'method' || k === 'unit') typedFill(r, k !== 'unit'); if (writing()) { askOff(); keepDraft(); ownCount(); } });
$('sh').addEventListener('change', () => { if (writing()) keepDraft(); });

// ---- 윈도우 출고 대시보드(설계 80)가 읽는 것. 쓰기 없음. 화면은 board.js ----
const BL = { at: 0, err: '', busy: null, again: false, out: false, day: '', carAt: 0, make: [], makeBad: false };   // at 출고 건을 제대로 읽은 때 · out 로그인 풀림 · carAt 배차를 읽은 때
const BOARD_JOB = 'id, task_id, company, factory, ship_type, load_date, load_time, arrive_date, arrive_time, site_name, invoice_note, ship_no, created_at, ship_items(id, line_no, product, unit, qty, pallets, lid_color)';   // 받는 분·전화·주소·메모는 안 읽음(boardPeek)
const boardKept = () => { try { return Object.keys(localStorage).some(k => /^sb-.*-auth-token$/.test(k) && localStorage.getItem(k)); } catch (e) { return true; } };   // 로그인 기록이 남아 있으면 풀린 것이 아니라 못 이은 것(인터넷 끊김)
function boardOut() { D.jobs = []; D.outs = []; D.puts = []; D.chg = null; D.cars = null; D.devices = []; HS.key = ''; HS.r = null; BL.make = []; BL.out = true; }
async function boardRead() {
  const since = new Date(Date.now() - 14 * 864e5).toISOString().slice(0, 10);
  const [jobs, st, devs] = await Promise.all([sb.from('ship_jobs').select(BOARD_JOB).is('hidden_at', null).or(`arrive_date.gte.${since},arrive_date.is.null`).order('load_date'), sb.from('ship_settings').select('data'), sb.from('ship_devices').select('id, name, last_seen, revoked_at')]);
  for (const r of [jobs, st, devs]) if (r.error) throw r.error;
  if (!(st.data || []).length) throw new Error('서버가 빈 답을 줬어요');   // 로그인 없이 읽으면 오류 대신 빈 답이 옴. '상차 없음'으로 보이면 안 됨
  SETTINGS = st.data[0].data || {}; Ship.setConfig(SETTINGS); D.devices = devs.data;
  D.jobs = jobs.data.map(j => ({ ...j, ...timeOf(j), items: (j.ship_items || []).sort((a, b) => a.line_no - b.line_no) }));
  const ids = D.jobs.map(j => j.id), noName = D.jobs.filter(j => !String(j.site_name || '').trim());
  if (noName.length) { const { data, error } = await sb.from('ship_jobs').select('id, dest_addr').in('id', noName.map(j => j.id)); if (error) throw error; noName.forEach(j => { j.dest_addr = String((data.find(x => x.id === j.id) || {}).dest_addr || '').split(' ').slice(0, 2).join(' '); }); }   // 현장명이 빈 건만 주소 앞 두 마디(이름 대신)
  D.outs = D.outs.filter(x => ids.includes(x.job_id));
  await Promise.all([readOuts(ids), loadPuts(), loadChg(), loadCars()]);
}
const boardMakes = async () => {   // 통화·문자에서 나온 생산 날짜(업무비서 생산 현황). 읽기만
  const { data, error } = await sb.from('prod_events').select('item_id, at, created_at, act, due, prod_items(side, party, product)').is('void_at', null).gte('at', new Date(Date.now() - 60 * 864e5).toISOString()).order('at', { ascending: false }).order('created_at', { ascending: false }).limit(1000);
  if (error) throw error; return data || [];
};
function makePlan(rows, today) {   // rows 새것부터. 제품·거래처마다 날짜가 적힌 마지막 것. 마지막 지시가 보류·취소·완료면 뺌(그 뒤에 재개·변경이 오면 다시 보임)
  const by = new Map(), out = new Map(); rows.forEach(x => { if (!by.has(x.item_id)) by.set(x.item_id, []); by.get(x.item_id).push(x); });
  by.forEach(l => { const i = l.findIndex(x => x.due), x = l[i], p = x && x.prod_items; if (!p || x.due < today || ['보류', '취소', '완료'].includes((l.find(y => !['메모', '확인'].includes(y.act)) || {}).act)) return;
    const k = x.due + '|' + String(p.product).replace(/\s/g, ''), f = p.side === 'factory' && dashFacs().includes(p.party) ? p.party : ''; if (!out.has(k)) out.set(k, { day: x.due, name: p.product, fs: [] }); if (f && !out.get(k).fs.includes(f)) out.get(k).fs.push(f); });
  return [...out.values()].sort((a, b) => a.day.localeCompare(b.day) || a.name.localeCompare(b.name, 'ko'));
}
function boardLoad() {   // 한 번에 하나. 읽는 중에 온 신호는 끝난 뒤 한 번 더
  if (BL.busy) { BL.again = true; return BL.busy; } if (!DEMO && (!uid || document.visibilityState === 'hidden')) return Promise.resolve();
  lastAuto = Date.now();
  return BL.busy = (async () => {
    try {
      if (DEMO) { if (window.__demoBoardBad) throw new Error(window.__demoBoardBad); await API.load(); } else await boardRead();
      if (!DEMO && !(await sb.auth.getSession()).data.session) throw new Error('로그인을 새로 받지 못했어요');
      BL.at = Date.now(); BL.err = ''; BL.out = false; BL.day = kstToday(); if (!DEMO) SERVER = 'ok'; if (D.cars && !D.cars.bad.length) BL.carAt = BL.at;
      try { BL.make = makePlan(DEMO ? S.prod || [] : await boardMakes(), kstToday()); BL.makeBad = false; } catch (e) { BL.make = []; BL.makeBad = true; }
    } catch (e) {
      BL.err = (e && e.message) || String(e); if (!DEMO) { SERVER = 'err'; if (!boardKept()) { uid = null; boardOut(); } }
    }
  })().finally(() => { BL.busy = null; render(); if (hsOn()) hsLoad(); if (BL.again) { BL.again = false; signal(); } });
}
async function boardPeek(id) {   // [보기]를 눌렀을 때만 그 건의 사람·주소를 읽음. 들고 있는 것은 board.js(30초)
  const j = D.jobs.find(x => String(x.id) === String(id)); if (!j) throw new Error('이 건이 목록에서 빠졌어요');
  if (DEMO) { const x = S.jobs.find(y => y.id === j.id) || {}, t = (S.cars || []).find(y => y.id === j.task_id); return { addr: x.dest_addr, who: x.receiver, tel: x.phone, note: x.note, cars: boardCars(t) }; }
  const [a, t] = await Promise.all([sb.from('ship_jobs').select('dest_addr, receiver, phone, note').eq('id', j.id).single(), j.task_id ? sb.from('tasks').select('dispatch').eq('id', j.task_id).maybeSingle() : { data: null }]);
  if (a.error) throw a.error; return { addr: a.data.dest_addr, who: a.data.receiver, tel: a.data.phone, note: a.data.note, cars: t.error ? null : boardCars(t.data) };
}
function boardCars(t) { const d = (t && t.dispatch) || {}; return !['완료', '재확인'].includes(d.state) ? [] : (Array.isArray(d.cars) && d.cars.length ? d.cars : [d]).filter(carKey).map(c => ({ plate: c.plate, driver: c.driver || c.name, phone: c.phone })); }
async function boardStart() {
  Object.assign(BOARD, { esc, tm, D, BL, NM, SK, Ship, kstToday, addDay, mdOf, hdName, tonSum, tonsText, itemLines, qtyName, jobName, dashFacs, facTone, carOf, carAhead, firstJobs, slipSt, putChip, putMode, arriveMin, hsCalc, hsShort, hsGroup, hsTags, hsBook, bookErr: t => { const m = BX.bk[t], { b } = skFind(t); return m && m.err && b && m.bad === bxKey(b) ? m.err : ''; }, hsClick, skFind, bxCos, bxN, laptop, load: boardLoad, peek: boardPeek, __try: fn => CloudAPI.rpc(fn, {}), ver: () => NEWVER, app: APP_VERSION, biseo: BISEO_URL });
  const lost = () => { if (boardKept()) { BL.err = '로그인을 새로 받지 못했어요'; SERVER = 'err'; } else boardOut(); };
  if (!DEMO && !uid) lost();
  if (!DEMO) sb.auth.onAuthStateChange((ev, s) => { if (s && !uid) { setTimeout(() => location.reload(), 0); return; } if (ev === 'SIGNED_OUT') { uid = null; boardOut(); render(); } if (ev === 'TOKEN_REFRESHED') { TOKOFF = 0; if (SERVER === 'err') signal(); } });
  BOARD.start(); render();
  if (!DEMO && !uid) { setInterval(async () => { try { if ((await sb.auth.getSession()).data.session) location.reload(); } catch (e) {} }, 15e3); return; }
  await boardLoad(); if (!DEMO && uid) listenTasks();
  setInterval(() => { if (!DEMO && !uid) { sb.auth.getSession().then(r => { if (r.data.session) location.reload(); }).catch(() => {}); return; } if (document.visibilityState !== 'hidden' && (Date.now() - lastAuto >= POLL_MS || BL.day && BL.day !== kstToday())) boardLoad(); }, 15e3);
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && Date.now() - lastAuto > BACK_MS) boardLoad(); });
}

// ---- [비서](설계 136): 글·말로 묻고, 잘못된 것을 찾아 고침. AI는 서버 함수 ledger-ai(무료 Gemini)가 불러 주고, 장부를 읽고 셈하고 표를 그리는 일은 여기서 함. 고치기는 전부터 있던 길로만, 준이 누를 때만 ----
const HP_STEP = 6, HP_MS = 40e3, HP_CARD = 10 * 60e3, HP_HI = [['오늘 생산·출고', '오늘 생산이랑 출고'], ['남은 일정', '남은 일정'], ['지금 재고', '지금 재고'], ['안 들어간 것', '안 들어간 것']];
const hpYmd = v => /^20\d\d-\d\d-\d\d$/.test(v || '') && !isNaN(Date.parse(v)), hpIn = (d, a, b) => !!d && d >= a && d <= b;
const hpSleep = ms => new Promise(r => setTimeout(r, ms)), hpErr = e => (e && e.message) || String(e), hpSpan = (a, b) => a === b ? Ship.md(a) : `${Ship.md(a)}~${Ship.md(b)}`, hpCo = co => (bxCos().find(x => x[0] === co) || ['', ''])[1];
async function loadHelper() {   // SQL 069 없음 포함: 그때는 메뉴가 안 보임
  if (BOARD || EMB || !window.Helper) return; try { const r = await API.hpList(); HP.ok = true; HP.on = !!r.on; HP.left = r.left; if (!HP.busy && !HP.wait) { HP.talk = r.talk || HP.talk || null; if (r.talk || !HP.ms.length) HP.ms = (r.rows || []).map(x => ({ ...x, data: x.data || {} })); } } catch (e) { HP.ok = false; HP.err = hpErr(e); }
}
async function hpStart() { const want = HP.want; HP.want = false; await loadHelper(); if (!hpOn()) return; if (want && !sheetOpen() && TAB === 'home') { go('helper'); return; } if (!sheetOpen() && !picking()) render(); }
// 대화는 서버에도 남김(90일). 못 남겨도 지금 대화는 이어짐
function hpPut(fn) { HP.wait++; HP.q = HP.q.then(fn).then(() => { HP.lost = false; }, () => { HP.lost = true; }).then(() => { HP.wait--; }); }
function hpSay(who, body, data = {}) { const m = { id: newId(), who, body, data, at: new Date().toISOString() }, t = HP.talk = HP.talk || newId(); HP.ms.push(m); hpPut(() => API.hpAdd(t, [{ id: m.id, who, body, data }])); hpDraw(true); return m; }
function hpSave(m) { hpPut(() => API.hpSet(m.id, m.body, m.data)); hpDraw(); }
// ---- 표식: 이번 물음에서 읽은 줄만. AI는 이것으로만 가리킬 수 있음 ----
const hpRow = (g, c, o = {}) => { const ref = '#a' + ++HP.n; HP.ref.set(ref, g); return { ref, g, c: c.map(x => x == null ? '' : String(x)), ...o }; };
async function hpInBook(from, to, q) {   // 원료총괄표·입고대장 엑셀에서 '입고량' 칸에 수가 있는 날짜 줄만. 시트 이름이 곧 원료 이름
  const rows = [], tot = new Map(), note = [], seen = []; await hpFiles(); const n = (/(\d)호사/.exec(q || '') || [])[1];
  for (const tag of ['i1', 'i0', 'i3', 'i4']) { const b = skAll(tag).find(x => x.has); if (!b) continue; const nm = xcLabel(SK.list, b); let bk; try { bk = await xlBook(b); } catch (e) { note.push(`${nm}을 못 읽었어요(${hpErr(e)})`); continue; } seen.push(nm); await hpSleep(0);
    for (const s of b.sheets.length ? b.sheets.map(x => x.sheet).filter(z => bk.names.includes(z)) : bk.names) { const S = hpSheet(bk, s), T = S && [...S.top], qc = T && T.find(x => /^입고(수)?량/.test(hpSq(x[1]))); if (!qc) continue; const at = re => (T.find(x => re.test(hpSq(x[1]))) || [])[0], ic = at(/제품명|액상명|품명/), mc = at(/^비고/), fc = at(/공장/), cc = at(/회사명|업체/);
      const ds = [...S.rows].map(([r, cs]) => [r, (cs.find(c => c.d) || {}).d]).filter(x => x[1]).sort((x, y) => x[0] - y[0]), odd = new Set(ds.filter(([, d], i) => ds.slice(i + 1).filter(y => y[1] < addDay(d, -40)).length >= 3).map(x => x[0])), bad = [];   // 아래에 훨씬 앞선 날짜가 이어지면 해를 잘못 적은 줄
      for (const [r, cs] of S.rows) { const d = (cs.find(c => c.d) || {}).d, g = z => (cs.find(c => c.c === z) || {}).t || '', v = Number(g(qc[0]).replace(/,/g, '')); if (!d || !hpIn(d, from, to) || !v) continue; const item = ic ? g(ic) : s; if (!hpHit([item, s, g(cc), g(fc), g(mc), tag === 'i0' ? '' : '원료'], q) && !(n && new RegExp('(^|\\D)' + n + '호').test(s))) continue; if (odd.has(r)) { bad.push(r); continue; }
        const u = tag !== 'i0' ? 'kg' : /말/.test(qc[1]) ? '말' : /지대/.test(s) ? '장' : '', k = item + '|' + u; tot.set(k, (tot.get(k) || 0) + v); rows.push([d, hpRow({ k: 'cell', rel: b.rel, sheet: s, r }, [Ship.md(d), g(fc), item, hpQ(v, u), g(cc), [g(mc), `엑셀 ${nm} ${s} ${r}행`].filter(Boolean).join(' · ')], { hot: [5] })]); }  if (bad.length) note.push(`${nm} ${s}의 ${bad[0]}~${bad.at(-1)}행 ${bad.length}줄은 줄 차례로 보아 해를 잘못 적은 것 같아 안 셈`); } }
  rows.sort((x, y) => x[0].localeCompare(y[0])); if (seen.length) note.unshift(`${hpSpan(from, to)}은 원재료 장부 엑셀(${seen.join(', ')})에서도 찾아봤음${rows.length ? '' : ' · 입고로 적힌 줄이 없음'}`); return { rows: rows.map(x => x[1]), sum: [...tot].map(([k, v]) => `${k.split('|')[0]} ${hpQ(v, k.split('|')[1])}`), note };
}
const hpAlias = w => { const k = Helper.keyOf(w), out = []; for (const n of NM.names) { const al = NM.aliases.filter(a => a.name_id === n.id).map(a => a.alias); if ([n.name, ...al].some(x => Helper.keyOf(x) === k)) out.push(n.name, ...al); } return out; };
const hpHit = (fs, q) => !q || Helper.match(fs.filter(Boolean), q, hpAlias);
async function hpFiles() { if (!SK.list || skStale(60e3)) { await skList(); Object.values(DV.m).forEach(m => { m.tried = ''; }); } if (!SK.list) throw new Error(SK.err || '장부 목록을 못 불러왔어요'); }
async function hpTill(ok, ms = 15e3) { const t = Date.now(); while (!ok()) { if (Date.now() - t > ms) return false; await hpSleep(120); } return true; }   // 다른 화면이 읽는 중이면 끝나기를 기다림
async function hpFar(d) { const n = Math.min(3650, daysAgo(d) + 1); if (DEMO || n <= FAR.n) return; HP.far = Math.max(HP.far, n); await API.load(); }
async function hpOut(note) {   // 월별 출고내역 → {a: 줄들, b: 줄들}
  const out = {}; try { await hpFiles(); await Promise.all(bxCos().map(([co]) => dvRead('out', co))); } catch (e) { note.push(`엑셀 출고내역을 못 읽어 앱 기록만 봤어요(${hpErr(e)})`); return out; }
  for (const [co, n] of bxCos()) { await hpTill(() => !dvState('out', co).wait || !!dvState('out', co).bad); const st = dvState('out', co); if (st.rows) out[co] = st.rows; else if (st.bad && SK.list.some(b => b.tag === co + '0')) note.push(`${n} 출고내역 엑셀을 못 읽었어요(${st.bad})`); } return out;
}
const hpSh = s => { const m = /^(20\d\d)0?(\d{1,2})$/.exec(String(s || '').trim()); return m && +m[2] >= 1 && +m[2] <= 12 ? `${m[1]}년 ${+m[2]}월(${s})` : s; };   // 2026012 → 2026년 12월(2026012)
const HPR = new WeakMap();
function hpRed(bk, sheet, r, skip = []) {   // 그 줄의 빨간 글씨(준 1/2: 늘 함께 읽음). skip = 이미 적은 글
  if (!bk || !bk.names.includes(sheet)) return []; let m = HPR.get(bk); if (!m) HPR.set(bk, m = new Map());
  if (!m.has(sheet)) { const by = new Map(), sty = bk.styles(), t = bk.cells(sheet), red = s => { const c = /(?:^|;)color:#([0-9a-f]{6})/i.exec((sty[s] || {}).css || ''); if (!c) return false; const [R, G, B] = [0, 2, 4].map(i => parseInt(c[1].slice(i, i + 2), 16)); return R > 170 && G < 90 && B < 90; }; if (t) for (const x of t.cells.values()) if (x.k && x.v !== '' && red(x.s)) (by.get(x.r) || by.set(x.r, []).get(x.r)).push([x.c, XlRead.says(x.v, (sty[x.s] || {}).f || 'General', bk.y1904)]); m.set(sheet, by); }
  return (m.get(sheet).get(r) || []).sort((a, b) => a[0] - b[0]).map(x => String(x[1]).replace(/\s+/g, ' ').trim()).filter(t => t && !skip.some(s => String(s).includes(t)));
}
const hpBk = (co, q) => { const b = dvOwn(dvState('out', co), q.sheet); return (Object.values(DV.m).find(m => m.rel === b.rel && m.book) || {}).book; }, hpMemo = (co, q) => [q.note, ...hpRed(hpBk(co, q), q.sheet, q.r, [q.note, q.item, q.place, q.no, q.site, q.who])].filter(Boolean).join(' · ');
function hpPairs(R) {   // 앱의 출고 건 ↔ 월별 출고내역 줄. 한 줄은 한 건에만. → {by: Map(건 → {co, l}), used}
  const by = new Map(), used = new Set(), K = Helper.keyOf, near = (a, b) => !a || !b || Math.abs(Date.parse(a) - Date.parse(b)) <= 10 * 864e5, first = (putCfg().companies || [])[0] || '', ix = {};
  for (const [co, rows] of Object.entries(R)) { const no = new Map(), day = new Map(); for (const q of rows) { const k = DayBook.noKey(q.no); if (k) (no.get(k) || no.set(k, []).get(k)).push(q); (day.get(q.arr) || day.set(q.arr, []).get(q.arr)).push(q); } ix[co] = { no, day }; }
  for (const weak of [false, true]) for (const j of D.jobs) {
    if (by.has(j)) continue; const co = in2(j) ? 'b' : first && String(j.company || '').trim().startsWith(first) ? 'a' : '', x = ix[co]; if (!x) continue;
    const nos = [...nosOf(j), ...(SlipMake.siteNoOk(j.site_name) ? [String(j.site_name).trim()] : []), ((putOf(j) || {}).result || {}).no].filter(Boolean).map(DayBook.noKey); let l = [];
    if (!weak) l = [...new Set(nos.flatMap(n => x.no.get(n) || []))].filter(q => !used.has(q) && near(q.arr, j.arrive_date));
    else if (j.arrive_date) for (const it of j.items || []) { const q = (x.day.get(j.arrive_date) || []).find(y => !used.has(y) && !l.includes(y) && K(y.item) === K(it.book_name || it.product) && hpKg(y.qty, y.unit) === hpKg(it.qty, it.unit)); if (q) l.push(q); }
    if (l.length) { l.forEach(q => used.add(q)); by.set(j, { co, l }); }
  }
  return { by, used };
}
const hpKg = (q, u) => q == null ? null : /^톤$/.test(u || '') ? Math.round(q * 1e6) / 1e3 : /^kg$/i.test(u || '') ? +q : `${+q}${u}`, hpTon = (q, u) => /^kg$/i.test(u || '') && q >= 1000 ? [q / 1000, '톤'] : [q, u], hpQ = (q, u) => { if (q == null) return ''; const [n, w] = hpTon(q, u); return `${bxN(n)}${w || ''}`; };
const hpSum = l => Helper.total(l.map(([n, u, q]) => { const [v, w] = hpTon(q, u); return [n, w, v]; })).map(([n, u, q]) => `${n} ${bxN(q)}${u}`), hpAll = l => Helper.total(l.map(([, u, q]) => { const [v, w] = hpTon(q, u); return ['전체', w, v]; })).map(([, u, q]) => `${bxN(q)}${u}`).join(', ');
const hpSums = l => l.length ? [`전체 ${hpAll(l)}`, ...hpSum(l)] : [];
const HP_SLIP = { '안 보냄': '아직 안 보냄', 바뀜: '다시 보내야 함', '받아 둠': '보낸 기록 없음', 전부터: '기록 없음', 보냄: '보냄' };
function hpPutSay(j, x) {   // 장부 칸: 엑셀 파일에서 찾은 것이 먼저
  const c = putChip(j), q = x && x.l[0]; if (q) { const odd = (j.items || []).some(i => !x.l.some(y => hpKg(y.qty, y.unit) === hpKg(i.qty, i.unit))); return `들어감(${hpCo(x.co)} ${hpSh(q.sheet)} ${q.r}행)${odd ? ` · 엑셀 수량은 ${x.l.map(y => hpQ(y.qty, y.unit)).join(', ')}` : ''}${c && c[0] === 'am' ? ' · ' + c[1] : ''}`; }
  return c ? c[1] : putOn(j) ? (j.load_date || '') < kstToday() ? '아직 안 들어감' : '나간 뒤에 들어감' : '저절로 넣는 회사가 아님';
}
// ---- 읽기 도구. 모두 {title, unit, cols, rows, sum, note, m: 폰에서 보일 칸} ----
const HPT = {
  async ships(a) {
    const t = kstToday(), from = hpYmd(a.from) ? a.from : a.q ? addDay(t, -60) : t, to = hpYmd(a.to) ? a.to : a.q ? addDay(t, 60) : from, arr = a.by === '도착', by = arr ? 'arrive_date' : 'load_date', note = [], rows = [], tot = [];
    await hpFar(addDay(from, -7)); const R = await hpOut(note), P = hpPairs(R), jobs = D.jobs.filter(j => hpIn(j[by], from, to)).sort((x, y) => String(x[by]).localeCompare(String(y[by])));
    for (const j of jobs) { const x = P.by.get(j), c = carOf(j); if (!hpHit([j.company, j.site_name, j.dest_addr, j.factory && facName(j.factory), j.factory, j.ship_type, j.ship_no, ...(j.items || []).flatMap(i => [i.product, i.book_name]), ...nosOf(j), ...(x ? x.l.flatMap(q => [q.no, q.place, q.item]) : [])], a.q)) continue;
      const S = stepsOf(j), end = S && (S.find(y => y.k === 'done') || {}).st === 'on'; if (c.k !== '취소') for (const i of j.items || []) tot.push([i.product, i.unit, Number(i.qty)]);
      rows.push(hpRow({ k: 'job', id: j.id, x: x && { w: x.co, sheet: x.l[0].sheet, r: x.l[0].r } }, [j.load_date ? Ship.md(j.load_date) : '미정', j.arrive_date ? `${Ship.md(j.arrive_date)}${j.arrive_time ? ' ' + j.arrive_time : ''}` : '미정', `${j.company || '회사 미정'} · ${j.site_name || (j.dest_addr || '하차지 미정').split(' ').slice(0, 2).join(' ')}`, jobItems(j), j.factory ? facName(j.factory) : '미정', `${c.t}${end ? ' · 출고 완료' : ''}`, HP_SLIP[slipSt(j)] || slipSt(j), hpPutSay(j, x), [x ? [...new Set(x.l.map(q => hpMemo(x.co, q)).filter(Boolean))].join(' · ') : '', j.invoice_note && `송장 표기 ${j.invoice_note}`, j.note].filter(Boolean).join(' · ')], { hot: [8] })); }
    for (const [co, l] of Object.entries(R)) for (const q of l) { if (P.used.has(q) || !hpIn(arr ? q.arr : q.ship || q.arr, from, to) || q.qty == null || !hpHit([hpCo(co), q.item, q.place, q.no, q.site, q.from, q.note], a.q)) continue; tot.push([q.item, q.unit, q.qty]);
      rows.push(hpRow({ k: 'out', w: co, sheet: q.sheet, r: q.r }, [q.ship ? Ship.md(q.ship) : '미정', q.arr ? Ship.md(q.arr) : '미정', `${hpCo(co)} · ${q.no || q.site || q.place.split(' ').slice(0, 2).join(' ')}`, `${q.item} ${hpQ(q.qty, q.unit)}`, q.from, '', '', `들어감(${hpCo(co)} ${hpSh(q.sheet)} ${q.r}행)`, hpMemo(co, q)], { hot: [8] })); }
    const no = rows.filter(r => r.g.k === 'job' && !/^들어감/.test(r.c[7])).length; if (rows.length) note.push(`장부에 들어간 것 ${rows.length - no}건, 아직 안 들어간 것 ${no}건`); if (from < '2026-12-01') note.push('2026년 11월까지의 결산은 마무리됨');
    return { title: `${hpSpan(from, to)} ${arr ? '도착' : '상차'} 출고${a.q ? ` · ${a.q}` : ''}`, unit: '건', cols: ['상차', '도착', '업체 · 현장', '품목', '공장', '배차', '출고증', '장부', '비고·빨간 글씨'], m: [0, 2, 3, 7], rows, sum: hpSums(tot), note };
  },
  async plan(a) {
    const t = kstToday(), from = hpYmd(a.from) ? a.from : t, to = hpYmd(a.to) ? a.to : addDay(from, 14), l = [], n = { 출고: 0, 생산: 0, 입고: 0 }, tot = [];
    const add = (day, k, fac, who, text, st, g) => { if (!hpIn(day, from, to) || !hpHit([k, fac && facName(fac), fac, who, text], a.q)) return; n[k]++; l.push([day, hpRow(g, [Ship.md(day), k, fac ? facName(fac) : '', who || '', text, st])]); };
    for (const j of nowJobs()) { const c = carOf(j), S = stepsOf(j), end = S && (S.find(y => y.k === 'done') || {}).st === 'on', was = l.length; if (end || c.k === '취소') continue; const late = j.load_date && j.load_date < from && j.arrive_date >= from; add(late ? j.arrive_date : j.load_date || j.arrive_date, '출고', j.factory, jobName(j), `${jobItems(j)} · ${j.load_date ? `${Ship.md(j.load_date)} 상차` : '상차일 미정'}, ${j.arrive_date ? `${Ship.md(j.arrive_date)}${j.arrive_time ? ' ' + j.arrive_time : ''} 도착` : '도착일 미정'}`, `${c.t}, 출고증 ${HP_SLIP[slipSt(j)] || ''}`, { k: 'job', id: j.id }); if (l.length > was) for (const i of j.items || []) tot.push([i.product, i.unit, Number(i.qty)]); }
    for (const x of waitOf().makes) add(x.day, '생산', x.factory, x.company, x.product ? `${x.product}${x.text && !x.text.includes(x.product) ? ` · ${x.text}` : x.text && x.text !== x.product ? ` · ${x.text}` : ''}` : x.text, x.day > t ? '생산 예정' : '생산일보에 안 적음', { k: 'go', v: 'pending' });
    for (const x of inq().asks.filter(y => y.ask === '예정')) { const v = x.now || x.base || x.mine || {}; add(v.day, '입고', v.factory, v.maker, `${v.item || '입고'}${v.qty == null ? '' : ' ' + inQty(v)}`, '들어올 예정', { k: 'go', v: 'in' }); }
    const miss = nowJobs().filter(j => !j.load_date && !j.arrive_date).length; l.sort((x, y) => x[0].localeCompare(y[0]));
    return { title: `${hpSpan(from, to)} 남은 일정${a.q ? ` · ${a.q}` : ''}`, unit: '건', cols: ['날짜', '일', '공장', '업체 · 현장', '내용', '상태'], m: [0, 1, 3, 4], rows: l.map(x => x[1]), sum: [`출고 ${n.출고}건, 생산 ${n.생산}건, 입고 ${n.입고}건`, ...(tot.length ? [`출고 예정 수량 ${hpSum(tot).join(', ')}`] : [])], note: miss ? [`날짜가 안 정해진 출고 ${miss}건은 빠졌어요`] : [], n };
  },
  async makes(a) {
    const t = kstToday(), from = hpYmd(a.from) ? a.from : a.q ? addDay(t, -60) : t, to = hpYmd(a.to) ? a.to : a.q ? t : from, note = [], l = [], tot = [], K = Helper.keyOf, done = x => ['들어감', '이미 있음'].includes(x.status);
    const app = D.daysBad ? [] : D.days.filter(x => x.kind === '생산' && x.status !== '취소' && !x.cancel_requested && hpIn(String(x.day).slice(0, 10), from, to)), seen = new Set(), X = []; if (D.daysBad) note.push('앱에 적은 생산을 못 읽었어요');
    try { await hpFiles(); await Promise.all(bxCos().map(([co]) => dvRead('make', co))); for (const [co, n] of bxCos()) { await hpTill(() => !dvState('make', co).wait || !!dvState('make', co).bad); const st = dvState('make', co); if (st.rows) X.push([co, st.rows.filter(q => hpIn(q.day, from, to))]); else if (st.bad && SK.list.some(b => b.tag === co + '2')) note.push(`${n} 생산일보를 못 읽었어요(${st.bad})`); } } catch (e) { note.push(`생산일보 엑셀을 못 읽어 앱에 적은 것만 봤어요(${hpErr(e)})`); }
    for (const [co, rows] of X) for (const q of rows) {
      const u = q.unit || 'kg', same = x => (dyIn2(x) ? 'b' : 'a') === co && String(x.day).slice(0, 10) === q.day && !seen.has(x.id), at = x => ((x.result || {}).lines || []).some(y => y.sheet === q.sheet && Number(y.kg) === q.qty), x = app.find(y => same(y) && done(y) && at(y)) || app.find(y => same(y) && done(y) && K(y.product) === K(q.item) && hpKg(y.qty, y.unit) === hpKg(q.qty, u)); if (x) seen.add(x.id);
      if (!hpHit([hpCo(co), q.item, q.factory && facName(q.factory), q.factory, q.sheet, x && x.product], a.q)) continue; tot.push([q.item, u, q.qty]);
      l.push([q.day, hpRow(x ? { k: 'day', id: x.id, x: { w: co, sheet: q.sheet, r: q.r } } : { k: 'mk', w: co, sheet: q.sheet, r: q.r }, [Ship.md(q.day), hpCo(co), q.factory ? facName(q.factory) : '', q.item, hpQ(q.qty, u), `들어감(${q.sheet} ${q.r}행)`, [x && x.memo, ...hpRed((DV.m[co + '2'] || {}).book, q.sheet, q.r, [x && x.memo])].filter(Boolean).join(' · ')], { hot: [6] })]);
    }
    let w = 0; for (const x of app) { if (seen.has(x.id) || !hpHit([hpCo(dyIn2(x) ? 'b' : 'a'), x.product, facName(x.factory), x.factory], a.q)) continue; tot.push([x.product, x.unit, Number(x.qty)]); w++;
      l.push([String(x.day).slice(0, 10), hpRow({ k: 'day', id: x.id }, [Ship.md(x.day), hpCo(dyIn2(x) ? 'b' : 'a'), facName(x.factory), x.product, hpQ(Number(x.qty), x.unit), done(x) ? '들어갔다고 하는데 엑셀에서 못 찾음' : `아직 안 들어감(${stWord(x.status)})${(x.reasons || [])[0] ? ' · ' + x.reasons[0] : ''}`, x.memo], { hot: [6] })]); }
    const plan = waitOf().makes.filter(x => hpIn(x.day, from, to)).length; if (w) note.push(`엑셀에 아직 없는 것 ${w}줄`); if (plan) note.push(`업무비서에서 승인됐는데 생산일보에 안 적은 생산 ${plan}건이 따로 있음(계획이라 여기에 안 더함)`); l.sort((x, y) => x[0].localeCompare(y[0]));
    return { title: `${hpSpan(from, to)} 생산${a.q ? ` · ${a.q}` : ''}`, unit: '줄', cols: ['날짜', '회사', '공장', '제품', '생산량', '장부', '비고'], m: [0, 2, 3, 4], rows: l.map(x => x[1]), sum: hpSums(tot), note };
  },
  async ins(a) {
    const t = kstToday(), from = hpYmd(a.from) ? a.from : a.q ? addDay(t, -60) : t, to = hpYmd(a.to) ? a.to : a.q ? t : from, l = JN().ins.filter(x => hpIn(x.day, from, to) && hpHit([x.item, x.maker, facName(x.factory), x.factory, inKind(x), x.memo], a.q)).sort((x, y) => x.day.localeCompare(y.day)), wait = inq().asks.filter(x => x.ask !== '예정').length;
    const first = JN().ins.reduce((m, x) => x.day < m ? x.day : m, t), end = l.length ? [to, addDay(first, -1)].sort()[0] : to, B = from <= end ? await hpInBook(from, end, a.q) : { rows: [], sum: [], note: [] };
    return { title: `${hpSpan(from, to)} 입고${a.q ? ` · ${a.q}` : ''}`, unit: '줄', cols: ['날짜', '공장', '품목', '수량', '업체', '비고'], m: [0, 1, 2, 3], rows: [...B.rows, ...l.map(x => hpRow({ k: 'in', id: x.id }, [Ship.md(x.day), facName(x.factory), x.item, inQty(x), x.maker, x.memo], { hot: [5] }))], sum: [...B.sum, ...hpSum(l.map(x => [x.item, x.unit, Number(x.qty)]))], note: [D.jnBad ? '입고 기록을 못 읽었어요' : '', ...B.note, wait ? `업무비서에서 온 입고 가운데 정할 것 ${wait}건` : ''].filter(Boolean) };
  },
  async stock(a) {
    const note = []; await hpFiles(); if (NM.st !== 'ok') await loadNames(); await Promise.all(bxCos().map(([co]) => bkRead(co + '2'))); await hpTill(() => bxCos().every(([co]) => !(BX.bk[co + '2'] || {}).busy)); const R = hsCalc(); if (!R || !R.rows) throw new Error((R && R.err) || NM.err || (BX.bk.a2 || {}).err || '생산일보를 못 읽었어요');
    const rows = []; for (const [co, l] of Object.entries(R.rows)) for (const x of l) { if (a.q ? !hpHit([x.name, hpCo(co), x.f && facName(x.f), x.f], a.q) : !hsLive(x)) continue; rows.push(hpRow({ k: 'mk', w: co, sheet: x.sheet }, [hpCo(co), x.name, x.f ? facName(x.f) : '공장 구분 없음', bxN(x.now) + x.u, x.go ? bxN(x.go) + x.u : '', x.late ? bxN(x.late) + x.u : '', bxN(x.left) + x.u, [x.short && '부족', x.ask && `확인 필요 ${bxN(x.ask)}${x.u}`].filter(Boolean).join(' · ')], { hot: [7] })); }
    const at = skFind('a2').b; note.push('남을 양 = 지금 재고 - 나갈 것 - 장부에 없는 출고. 앞으로 생산할 것은 안 더함'); if (at) note.push(`${tm(at.file_at)}에 저장한 생산일보 기준`); if (R.late.length) note.push(`상차가 지났는데 생산일보에 없는 출고 ${R.late.length}건을 뺐음`); if (R.ask.length + R.lost.length) note.push(`확인이 필요해 아직 안 뺀 출고 ${R.ask.length + R.lost.length}건`);
    return { title: `지금 재고${a.q ? ` · ${a.q}` : ''}`, unit: '줄', cols: ['회사', '제품', '공장', '지금 재고', '나갈 것', '장부에 없는 출고', '남을 양', '확인'], m: [1, 2, 3, 6], rows, sum: rows.some(r => r.c[7].includes('부족')) ? [`부족한 것 ${rows.filter(r => r.c[7].includes('부족')).length}줄`] : [], note, short: rows.filter(r => r.c[7].includes('부족')).map(r => r.c[1]) };
  },
  async freight(a, o) {
    const t = kstToday(), from = hpYmd(a.from) ? a.from : a.q ? addDay(t, -90) : t, to = hpYmd(a.to) ? a.to : a.q ? t : from, arr = a.by === '도착', note = [], rows = []; let sum = 0, n = 0, no = 0; await hpFiles(); const F = fvList(); await Promise.all(F.map(fvRead)); await hpTill(() => F.every(b => !(FV.m[b.rel] || {}).busy));
    for (const x of fvBooks()) { if (!x.f) { if (x.bad) note.push(`${x.month} 운반비 장부를 못 읽었어요(${x.bad})`); continue; } for (const q of x.f.sheets.all.rows) { if (!hpIn(arr ? q.arr : q.ship || q.arr, from, to) || !hpHit([q.co, q.item, q.no, q.route, q.by, q.memo, q.car], a.q)) continue; if (q.fare != null) { sum += q.fare; n++; } else no++;
      const c = [q.ship ? Ship.md(q.ship) : '', q.arr ? Ship.md(q.arr) : '', q.co, q.item, q.no, q.route, q.tons, q.car, q.fare != null ? bxN(q.fare) + '원' : q.fareText || '빈칸', q.by, q.memo]; rows.push(hpRow({ k: 'fr', w: x.id, sheet: q.sheet, r: q.r }, c, { hot: [10], say: c.map((v, i) => i === 7 && v ? '●차번호' : i === 8 && !o.money ? q.fare != null || q.fareText ? '적힘' : '빈칸' : v) })); } }
    if (from < addDay(t, -100)) note.push('앱에서는 최근 석 달 운반비 장부만 봐요'); if (no) note.push(`공급가액이 빈 줄 ${no}개(정산 전이면 정상)`);
    return { title: `${hpSpan(from, to)} ${arr ? '도착' : '상차'} 운반비${a.q ? ` · ${a.q}` : ''}`, unit: '줄', cols: ['상차', '도착', '업체', '제품', '번호', '구간', '톤수', '차량', '공급가액', '물류', '비고'], m: [0, 3, 4, 8], rows, sum: n ? [`공급가액 ${n}줄 ${bxN(sum)}원`] : [], sumSay: n && !o.money ? [`공급가액이 적힌 줄 ${n}개`] : null, note };
  },
  async journal(a) {
    const t = kstToday(), from = hpYmd(a.from) ? a.from : addDay(t, -7), to = hpYmd(a.to) ? a.to : t, l = JN().rows.filter(x => hpIn((x.days || []).at(-1) || x.day, from, to) && hpHit([x.file, x.sheet, x.status], a.q)).sort((x, y) => String(y.day).localeCompare(String(x.day)));
    return { title: `${hpSpan(from, to)} 일일생산일지·업무일지`, unit: '줄', cols: ['날짜', '일지', '시트', '상태', '까닭'], m: [0, 1, 3, 4], rows: l.map(x => hpRow({ k: 'jn', id: x.id }, [Ship.md(x.day), x.file, x.sheet, stWord(x.status), (x.reasons || []).join(' / ')])), sum: [], note: [D.jnBad ? '일지 기록을 못 읽었어요' : '', jnStuck().length ? `확인할 일지 ${jnStuck().length}건` : ''].filter(Boolean) };
  },
  async stuck(a) {   // 안 들어갔거나 멈춘 것. 앱이 아는 것 + 서버 알림(068)
    const rows = [], got = new Set(), J = id => D.jobs.find(j => j.id === id), add = (g, day, where, what, st, why, act, say) => { if (!hpHit([where, what, why], a.q)) return; const c = [day ? Ship.md(day) : '', where, what, st, why || '', act || '']; rows.push(hpRow(g, c, say ? { say: c.map((v, i) => i === 4 ? say : v) } : {})); };
    for (const x of D.al && D.al.rows || []) { if (x.mute) continue; got.add(x.job_id); const j = J(x.job_id); add(j ? { k: 'job', id: j.id } : { k: 'go', v: 'home' }, j && j.load_date, x.place, x.title, '안 들어감', x.why, x.act); }
    for (const x of putStops()) if (!got.has(x.job_id)) { got.add(x.job_id); const j = J(x.job_id); add({ k: 'job', id: j.id }, j.load_date, '생산일보·출고내역', `${jobName(j)} ${jobItems(j)}`, stWord(x.status), [...(x.reasons || []), ...(x.look || [])].join(' / '), '그 건을 열어 확인'); }
    for (const x of (D.auto && D.auto.on && D.auto.rows || []).filter(y => y.st !== '넣기')) if (!got.has(x.job_id) && J(x.job_id)) { got.add(x.job_id); const j = J(x.job_id); add({ k: 'job', id: j.id }, j.load_date, '출고내역', `${jobName(j)} ${jobItems(j)}`, '저절로 안 넣고 기다림', x.why); }
    for (const x of [...dayStuck(), ...dayShort()].filter(y => y.kind === '생산' || !got.has(y.job_id))) add({ k: 'day', id: x.id }, x.day, '생산일보', `${x.kind === '생산' ? '생산' : '출고'} ${x.product || dyGoods(x)} ${x.qty != null ? dyQty(x) : ''}`, stWord(x.status), [...(x.reasons || []), ...(x.look || [])].join(' / '));
    for (const x of D.fix.need || []) { const j = J(x.job_id); add(j ? { k: 'job', id: j.id } : { k: 'go', v: 'home' }, j && j.load_date, '장부에 넣은 뒤 바뀐 건', j ? `${jobName(j)} ${jobItems(j)}` : fixItems(x.old), x.need === '빼기' ? '장부에서 뺄 것' : '장부도 고칠 것', fixDiff(x.old, x.new).map(y => `${y[0]} ${y[1]} → ${y[2]}`).join(', '), '', hpDiff(x)); }
    for (const x of fixDays()) add({ k: 'fix', id: x.id }, null, '생산일보 고치기', fixTitle(x), stWord(x.status), (x.reasons || []).join(' / '));
    for (const x of frStuck()) if (!got.has(x.id)) add({ k: 'frq', id: x.id }, x.load_date, '운반비 장부', frTitle(x), stWord(frSt(x)), (x.reasons || []).join(' / ')); for (const x of plStuck()) if (!got.has(x.id)) add({ k: 'pl', id: x.id }, x.load_date, plName(), plTitle(x), stWord(x.status), [...(x.reasons || []), ...(x.look || [])].join(' / '));
    for (const x of jnStuck()) add({ k: 'jn', id: x.id }, x.day, x.file, x.sheet, stWord(x.status), (x.reasons || []).join(' / ')); for (const x of ceStuck()) add({ k: 'ce', id: x.id }, null, '칸 고치기', `${mkBook(x.rel)} ${x.sheet} ${Object.keys(x.cells).join(', ')}`, stWord(x.status), (x.reasons || []).join(' / '));
    for (const x of (D.ed || ED0()).rows.filter(y => ['확인 필요', '실패'].includes(y.status))) add({ k: 'ed', id: x.id }, null, `${x.kind} 줄 고치기`, `${x.key.no || ''} ${x.key.item || ''}`.trim(), stWord(x.status), (x.reasons || []).join(' / '));
    const nd = nowJobs().map(j => [j, needWhy(j)]).filter(x => x[1].length); for (const [j, w] of nd) add({ k: 'job', id: j.id }, j.load_date, '진행 업무', `${jobName(j)} ${jobItems(j)}`, '확인 필요', w.map(x => x.text).join(' / '));
    return { title: `안 들어갔거나 확인할 것${a.q ? ` · ${a.q}` : ''}`, unit: '건', cols: ['날짜', '곳', '무엇', '상태', '까닭', '할 일'], m: [1, 2, 4], rows, sum: [], note: [D.al && D.al.at && Date.now() - Date.parse(D.al.at) > 20 * 60e3 ? '서버의 5분 점검이 늦어지고 있음' : '', laptop() === 'off' ? '노트북이 꺼져 있어 엑셀에 넣는 일은 켜진 뒤에 됨' : '', D.putsBad ? '장부 상태를 못 읽었어요' : ''].filter(Boolean) };
  },
  async why(a) {
    const g = HP.ref.get(a.ref); if (!g) throw new Error('모르는 표식이에요. ships 나 stuck 으로 먼저 찾아야 해요'); const rows = [], note = [], add = (n, v) => { if (v) rows.push(hpRow(g, [n, v])); };
    if (g.k === 'day') { const x = D.days.find(y => y.id === g.id); if (!x) throw new Error('없어진 줄이에요'); add('생산', `${Ship.md(x.day)} ${facName(x.factory)} ${x.product} ${dyQty(x)}`); add('생산일보', stWord(x.status)); add('까닭', (x.reasons || []).join(' / ')); add('비슷한 줄', (x.look || []).join(' / ')); add('들어간 곳', ((x.result || {}).lines || []).map(l => `${l.sheet} ${l.row}행`).join(', ')); return { title: '생산 한 줄', unit: '줄', cols: ['무엇', '내용'], m: [0, 1], rows, sum: [], note }; }
    const R = await hpOut(note); let j = g.k === 'job' && D.jobs.find(x => x.id === g.id), x = null; if (g.k === 'job') { if (!j) throw new Error('목록에서 빠진 건이에요'); x = hpPairs(R).by.get(j); } else if (g.k === 'out') { const q = (R[g.w] || []).find(y => y.sheet === g.sheet && y.r === g.r); if (q) x = { co: g.w, l: [q] }; } else throw new Error('출고·생산 줄만 자세히 볼 수 있어요');
    if (j) { const p = putOf(j), au = autoRow(j), c = carOf(j), S = stepsOf(j), f = fixNeed(j.id), fr = FR().rows.find(y => y.id === j.id), pl = PL().rows.find(y => y.id === j.id), gate = slipGate(j);
      add('건', `${jobName(j)} · ${jobItems(j)} · ${j.load_date ? Ship.md(j.load_date) : '미정'} 상차, ${j.arrive_date ? Ship.md(j.arrive_date) : '미정'} ${j.arrive_time || ''} 도착 · ${j.factory ? facName(j.factory) : '공장 미정'}`); if (S) add('진행', S.map(y => `${y.nm}${y.nm2} ${y.t}`).join(', ')); add('배차', `${c.t}${c.why ? ' · ' + c.why : ''}`); add('출고증', `${HP_SLIP[slipSt(j)] || slipSt(j)}${!gate ? '' : p && ['들어감', '이미 있음'].includes(p.status) ? gate === '바뀜' ? ' · 보낸 출고증과 지금 내용이 조금 다름' : '' : ' · 이것 때문에 장부에 못 넣음'}`);
      add('장부에 넣기', p ? `${stWord(p.status)}${(p.reasons || []).length ? ' · ' + p.reasons.join(' / ') : ''}${(p.look || []).length ? ' · 비슷한 줄: ' + p.look.join(' / ') : ''} (${tm(p.updated_at)})` : putOn(j) ? '아직 안 넣음' : '저절로 넣는 회사가 아님'); if (au) add('저절로 넣기', au.st === '넣기' ? '곧 넣음' : au.why); else if (!p && S) add('저절로 넣기', '출고 6단계가 모두 끝나면 넣음');
      add('아직 확인할 것', needWhy(j).map(y => y.text).join(' / ')); if (f) add('장부와 달라진 것(장부 → 지금)', hpDiff(f) || f.need); if (fr) add('운반비 장부', `${stWord(frSt(fr))}${(fr.reasons || []).length ? ' · ' + fr.reasons.join(' / ') : ''}`); if (pl) add(plName(), `${stWord(pl.status || '대기')}${(pl.reasons || []).length ? ' · ' + pl.reasons.join(' / ') : ''}`); add('참조·송장 표기', [j.note, j.invoice_note].filter(Boolean).join(' / ')); }
    if (x) { for (const q of x.l) add(`엑셀 ${hpCo(x.co)} 출고내역 ${hpSh(q.sheet)} 시트 ${q.r}행`, `${q.item} ${hpQ(q.qty, q.unit)} · 번호 ${q.no || '없음'} · ${q.ship ? Ship.md(q.ship) : '미정'} 상차, ${q.arr ? Ship.md(q.arr) : '미정'} 도착 · 비고·빨간 글씨: ${hpMemo(x.co, q) || '없음'}`);
      try { const need = new Set(x.l.flatMap(q => [dxPick(x.co + '1', q), dxFac(q) ? dxPick('p', q) : null]).filter(b => b && b.has)); await Promise.all([...need].map(dxRead)); await hpTill(() => [...need].every(b => !(DX.m[b.rel] || {}).busy)); const st = dvState('out', x.co), m = dxDay(x.co, st, x.l); for (const tag of m.tags.slice(1)) { const o = dxOne(m, x.l, tag); if (o) add(tag === 'p' ? dxName(tag) : `${hpCo(x.co)} ${dxName(tag)}`, o.s === '있음' ? `있음(${o.r}행)` : o.s === '다름' ? `다르게 적힘: ${o.why}${o.r ? ` (${o.r}행)` : ''}` : `${o.s}${o.why ? ' · ' + o.why : ''}`); } } catch (e) { note.push('다른 출고내역과는 못 견줬어요: ' + hpErr(e)); } }
    else if (j && putOn(j)) add('엑셀 출고내역', '그 번호·날짜·수량의 줄을 못 찾음'); return { title: `${j ? jobName(j) : x ? x.l[0].no || x.l[0].item : ''} 자세히`, unit: '줄', cols: ['무엇', '내용'], m: [0, 1], rows, sum: [], note };
  },
  async book_find(a, o) {
    const q = String(a.q || '').trim(), from = hpYmd(a.from) ? a.from : '', to = hpYmd(a.to) ? a.to : from; if (!q && !from) throw new Error('찾을 낱말이나 날짜가 있어야 해요'); await hpFiles(); const all = SK.list.filter(b => b.has && b.tag !== 'x'), nm = b => xcLabel(SK.list, b), rows = [], note = [], t0 = Date.now(), newest = (x, y) => String(y.file_at || '').localeCompare(String(x.file_at || ''));
    let l = a.book ? all.filter(b => Helper.match([nm(b), b.name], a.book)).sort(newest) : []; if (a.book && !l.length) l = all.filter(b => Helper.match([b.rel], a.book)).sort(newest).slice(0, 4); if (!l.length) { if (a.book) note.push(`'${a.book}' 장부를 못 찾아 자주 쓰는 장부에서 찾았음`); l = ['a0', 'a1', 'b0', 'b1', 'p', 'a2', 'b2', 'f0'].map(t => skAll(t).find(b => b.has)).filter(Boolean); } if (a.skip) l = l.filter(b => !a.skip.includes(nm(b))); const cut = l.slice(8); l = l.slice(0, 8);
    for (const b of l) { if (Date.now() - t0 > 20e3) { note.push('시간이 길어져 여기까지만 찾았음'); break; } let bk; try { bk = await xlBook(b); } catch (e) { note.push(`${nm(b)}을 못 읽었어요(${hpErr(e)})`); continue; } await hpSleep(0);
      for (const s of b.sheets.length ? b.sheets.map(x => x.sheet).filter(n => bk.names.includes(n)) : bk.names) { const S = hpSheet(bk, s); if (!S) continue; for (const [r, cs] of [...S.rows].reverse()) { if (r === S.head) continue; if (from && !cs.some(c => hpIn(c.d, from, to))) continue; if (q && !hpHit(cs.flatMap(c => c.d ? [c.t, mdOf(c.d), `${+c.d.slice(5, 7)}월${+c.d.slice(8)}일`] : [c.t]), q)) continue;
        const cell = (c, L) => `${L ? c.a + '열 ' : ''}${S.top.get(c.c) || (L ? '' : c.a + '열')} ${L ? hpHide(S.top.get(c.c), c.t, o.money) : c.t}${c.red ? '(빨간 글씨)' : ''}`.trim(); rows.push(hpRow({ k: 'cell', rel: b.rel, sheet: s, r }, [nm(b), s, `${r}행`, cs.slice(0, 20).map(c => cell(c)).join(' · ')], { say: [nm(b), s, `${r}행`, cs.slice(0, 20).map(c => cell(c, true)).join('; ')] })); if (rows.length > 400) break; } if (rows.length > 400) break; } if (rows.length > 400) { note.push('400줄이 넘어 그만 찾았음. 더 좁혀야 함'); break; } }
    if (cut.length) note.push(`장부 ${cut.length}개는 안 봤음`); return { title: `엑셀에서 찾기 · ${[q, from && hpSpan(from, to)].filter(Boolean).join(' ')}`, unit: '줄', cols: ['장부', '시트', '행', '내용'], m: [0, 2, 3], rows, sum: [], saw: l.map(nm), note: [`본 장부: ${l.map(nm).join(', ') || '없음'}`, ...note] };
  },
  async history(a) {
    await loadMarks(); const from = hpYmd(a.from) ? a.from : '', to = hpYmd(a.to) ? a.to : kstToday(), l = mkOf().rows.filter(x => (!from || hpIn(mkDay(x.at), from, to)) && hpHit([mkBook(x.rel), x.sheet, x.cell, x.was, x.now, x.why], a.q));
    return { title: `엑셀에서 고친 곳${from ? ` · ${hpSpan(from, to)}` : ''}${a.q ? ` · ${a.q}` : ''}`, unit: '칸', cols: ['언제', '장부', '시트·칸', '전', '후', '까닭'], m: [0, 2, 3, 4], rows: l.slice(0, 200).map(x => hpRow({ k: 'cell', rel: x.rel, sheet: x.sheet, r: +(/\d+$/.exec(x.cell || '') || [0])[0] }, [tm(x.at), mkBook(x.rel), `${x.sheet} ${x.cell}`, x.was ?? '빈칸', x.now ?? '빈칸', x.why])), sum: [], note: l.length > 200 ? [`모두 ${l.length}칸 가운데 최근 200칸`] : [] };
  },
};
const HP_WHO = /받는사람|인수자|기사|성명|이름|담당|연락처|전화|휴대폰|계좌|예금주|차량|차번호/, HP_WON = /공급가|운임|금액|단가|운반비|비용|부가세|세액/, hpHide = (head, t, money) => { const k = hpSq(head); return !t ? t : HP_WHO.test(k) ? '●가림' : !money && HP_WON.test(k) ? '●금액' : t; };
const hpDiff = f => fixDiff(f.old, f.new).map(y => `${y[0]} ${hpHide(y[0], String(y[1] ?? ''))} → ${hpHide(y[0], String(y[2] ?? ''))}`).join(', ');
const HPS = new WeakMap();
function hpSheet(bk, s) {   // 시트를 줄마다 보이는 글로 → {head 머리글 줄, top: Map(열 → 머리글), rows: Map(행 → [{c, a, t, d 날짜, red}])}
  let m = HPS.get(bk); if (!m) HPS.set(bk, m = new Map()); if (m.has(s)) return m.get(s); const t = bk.cells(s), sty = bk.styles(); if (!t) { m.set(s, null); return null; } const rows = new Map();
  for (const x of t.cells.values()) { if (!x.k || x.v === '' || t.hideR.has(x.r) || t.hideC.has(x.c)) continue; const f = (sty[x.s] || {}).f || 'General', v = XlRead.says(x.v, f, bk.y1904); if (!String(v).trim()) continue; (rows.get(x.r) || rows.set(x.r, []).get(x.r)).push({ c: x.c, a: XlRead.colName(x.c), t: String(v).replace(/\s+/g, ' ').trim(), n: x.k === 'n', d: typeof x.v === 'number' && /^\d{4}-\d\d-\d\d/.test(v) ? v.slice(0, 10) : '' }); }
  const order = [...rows].sort((a, b) => a[0] - b[0]); let head = 0; for (const [r, l] of order) { l.sort((a, b) => a.c - b.c); if (!head && r <= 20 && l.length >= 3 && l.every(c => !c.n)) head = r; } const top = new Map((rows.get(head) || []).map(c => [c.c, c.t.replace(/(.) (?=.( |$))/g, '$1')])), out = { head, top, rows: new Map(order) };
  for (const [r, l] of order) { const red = hpRed(bk, s, r); if (red.length) l.forEach(c => { c.red = red.includes(c.t); }); } m.set(s, out); return out;
}
// ---- 고치기: AI는 줄(표식)과 새 글만 말함. 지금 값은 여기서 엑셀을 다시 읽어 채우고, 누를 때 한 번 더 읽어 같을 때만 내보냄 ----
const HPF = { out: [['no', /^(출고|송장)?번호$/], ['note2', /송장표기/], ['note', /^비고란?$|메모|특이사항/], ['place', /납품장소|하차지|도착지|주소/], ['site', /^현장명?$/], ['who', /받는사람|인수자/], ['phone', /연락처|전화/], ['from', /^상차지$/]], fr: [['no', /^(출고|송장)?번호$/], ['memo', /비고|메모/], ['car', /^차량(번호)?$|차번호/], ['tons', /^톤수$|^톤$/], ['fare', /공급가|운임|금액|^운반비$|비용/]] };
const HPJ = [['qty', '수량', /수량|톤수|말수|몇톤|몇말/], ['product', '품목', /품목|제품/], ['load_date', '상차일', /상차일|상차날짜|출고일/], ['arrive_date', '도착일', /도착일|도착날짜|하차일|납품일/], ['arrive_time', '도착 시간', /도착시간|시간|시각/], ['factory', '공장', /공장/], ['site_name', '현장명', /현장|공사명/], ['dest_addr', '하차지', /하차지|도착지|주소|납품장소/], ['company', '회사', /회사|업체/], ['ship_type', '종류', /종류|구분/], ['receiver', '인수자', /인수자|받는사람/], ['phone', '전화', /전화|연락처/], ['invoice_note', '송장 표기', /송장표기/], ['note', '참조', /참조/]];
const hpSq = t => String(t ?? '').replace(/\s/g, ''), hpCut = (t, n = 60) => { t = String(t ?? '').replace(/\s+/g, ' '); return t.length > n ? t.slice(0, n - 1) + '…' : t; };
function hpDate(v) {   // 2027-01-05 · 1/5 · 1월 5일 → 오늘에 가장 가까운 해
  const t = String(v || '').trim(), t0 = kstToday(), y0 = +t0.slice(0, 4); if (hpYmd(t)) return t; const m = /^(?:(\d{4}|\d\d)\s*[-./년]\s*)?(\d{1,2})\s*[-./월]\s*(\d{1,2})\s*일?\.?$/.exec(t); if (!m) return ''; const mk = y => `${y}-${m[2].padStart(2, '0')}-${m[3].padStart(2, '0')}`, ok = d => hpYmd(d) && new Date(Date.parse(d)).toISOString().slice(0, 10) === d;
  return (m[1] ? [+m[1] < 100 ? 2000 + +m[1] : +m[1]] : [y0 - 1, y0, y0 + 1]).map(mk).filter(ok).sort((a, b) => Math.abs(Date.parse(a) - Date.parse(t0)) - Math.abs(Date.parse(b) - Date.parse(t0)))[0] || '';
}
const hpFac = v => { const k = hpSq(v).replace(/공장$/, ''); return !k ? '' : Object.keys(Ship.CFG.FACTORY || {}).find(f => hpSq(f) === k || hpSq(facName(f)).replace(/공장$/, '') === k) || ''; };
function hpNum(v, unit, to) {   // '24톤'·24 → 그 제품 단위의 수. 못 바꾸면 null
  const m = /^([\d,]+(?:\.\d+)?)\s*(톤|t|kg|㎏|킬로|말|세트|포|포대|장|톤백|box)?$/i.exec(String(v ?? '').trim()); let n = m && qtyOf(m[1]); if (n == null) return null; const N = { t: '톤', T: '톤', '㎏': 'kg', KG: 'kg', Kg: 'kg', 킬로: 'kg', 포대: '포' }, u = N[m[2]] || m[2] || N[unit] || unit || to; if (!to || u === to) return n;
  if (u === 'kg' && to === '톤') return n / 1000; if (u === '톤' && to === 'kg') return n * 1000; return null;
}
const hpNo = (say, o = {}) => ({ say, ...o }), hpPvOf = (rel, sheet, head, rs, o = {}) => ({ rel, sheet, rows: [...new Set([head, Math.min(...rs) - 1, ...rs, Math.max(...rs) + 1])].filter((r, i) => r > 0 && (i === 0 || r > head)), on: rs, set: {}, red: [], ...o });
const hpWarn = (v, it) => { const l = Helper.strange(v, [HP.said, ...HP.got.map(x => JSON.stringify([x.rows.map(r => r.c), x.sum]))]); return l.length ? `말씀이나 자료에 없던 숫자(${l.join(', ')})가 들어 있어요. 맞는지 봐 주세요.` : ''; };
function hpTidy(L) {   // AI가 칸과 값을 섞어 말한 것을 나눔: 도착 = 날짜·시각, 품목 '가 15톤' = 수량, 제품 '가(톤)' = 가
  const out = []; for (const x of L) { if (x.product) x.product = String(x.product).replace(/\s*[(\[](톤|말|세트|포|kg|장)[)\]]$/i, ''); const t = hpSq(x.field), v = String(x.value ?? '').trim(); if (x.value === undefined || !x.g || x.g.k !== 'job' && x.g.k !== 'out') { out.push(x); continue; }
    const m = /^(도착|상차|하차|출고)(일|일시|날짜|시간|시각)?$/.exec(t), w = v.replace(/\([월화수목금토일]\)/g, ' ').replace(/(에|으로|로)?\s*(도착|상차|하차)$/, '').trim(), day = (/(?:20\d\d\s*[-./년]\s*)?\d{1,2}\s*[-./월]\s*\d{1,2}\s*일?/.exec(w) || [''])[0].trim(), tm0 = w.replace(day, '').trim();
    if (m && (day || /시|:|분/.test(w))) { const arr = m[1] !== '상차' && m[1] !== '출고'; if (day) out.push({ ...x, field: arr ? '도착일' : '상차일', value: day }); if (tm0 && arr && /\d/.test(tm0)) out.push({ ...x, field: '도착 시간', value: tm0 }); continue; }
    const j = x.g.k === 'job' && D.jobs.find(y => y.id === x.g.id), q = /^(품목|제품)(명)?$/.test(t) && j && /^(?:(.*?\S)\s*)?([\d,]+(?:\.\d+)?)\s*(톤|말|세트|포|kg)$/i.exec(v), it = q && (j.items || []).filter(y => !q[1] || [y.product, y.book_name].filter(Boolean).some(n => Helper.keyOf(n) === Helper.keyOf(q[1]))); if (q && it.length) { out.push({ ...x, field: '수량', value: q[2] + q[3], unit: q[3], product: q[1] || x.product }); continue; }
    const P = j && /^(품목|제품|수량)(명)?$/.test(t) && /[,·+/]/.test(v) ? v.split(/\s*[,·+/]\s*(?=\D)/).map(z => /^(.*?\S)\s*([\d,]+(?:\.\d+)?)\s*(톤|말|세트|포|kg)$/i.exec(z)) : [], I = P.length > 1 && P.every(Boolean) ? P.map(z => (j.items || []).filter(y => [y.product, y.book_name].filter(Boolean).some(n => Helper.keyOf(n) === Helper.keyOf(z[1])))) : [];
    if (I.length && I.length === (j.items || []).length && I.every(z => z.length === 1)) { const n = P.map((z, i) => [z, I[i][0]]).filter(([z, y]) => Number(z[2].replace(/,/g, '')) !== Number(y.qty) || z[3] !== y.unit); if (n.length) { for (const [z] of n) out.push({ ...x, field: '수량', value: z[2] + z[3], unit: z[3], product: z[1] }); continue; } }
    out.push(x); } return out;
}
async function hpFresh(k, w) {   // 줄을 다시 읽음: 카드를 만들 때와 누를 때 모두. 목록이 새로우면 바뀐 파일만 내려받음
  if (k === 'out') { await Promise.all(bxCos().map(([co]) => dvRead('out', co))); await hpTill(() => !dvState('out', w).wait || !!dvState('out', w).bad); const st = dvState('out', w); if (st.bad || !st.rows) throw new Error(`출고내역 엑셀을 못 읽었어요(${st.bad || '늦음'})`); return; } const F = fvList(); await Promise.all(F.map(fvRead)); await hpTill(() => F.every(b => !(FV.m[b.rel] || {}).busy)); const x = fvBooks().find(y => y.id === w); if (x && (x.bad || !x.f)) throw new Error(`운반비 장부를 못 읽었어요(${x.bad || '늦음'})`);
}
async function hpPlan(fix) {   // → {card, sig, send} 또는 {say, picks, go}
  const L = fix.items = hpTidy(fix.items); if (L.length > 20) return hpNo('한 번에 20칸까지 고칠 수 있어요. 나눠서 말해 주세요.'); if (fix.act === '되돌리기') return hpUndo(fix); if (fix.act === '생산 적기') return hpMake(fix); if (fix.act === '입고 적기') return hpIn1(fix);
  if (L.some(x => !x.g)) return hpNo('어느 줄인지 못 찾았어요. 날짜나 현장, 번호를 함께 말해 주세요.'); await hpFiles(); const k = L[0].g.k;
  if (fix.act === '취소' || fix.act === '장부에 넣기' || fix.act === '다시 하기') return L.length > 1 ? hpNo('이 일은 한 건씩 해요. 어느 것부터 할까요?') : hpActs(fix, L[0].g);
  if (L.some(x => x.value === undefined)) return hpNo('무엇으로 바꿀지 못 알아들었어요. 새로 적을 글을 말해 주세요.'); if (L.some(x => /^\s*[=＝]/.test(x.value))) return hpNo('= 로 시작하는 글은 엑셀이 식으로 읽어서 못 넣어요.');
  if (L.some(x => x.g.k !== k)) return hpNo('종류가 다른 줄은 나눠서 고쳐요. 한 가지씩 말해 주세요.');
  if (k === 'day') return hpDayFix(fix); if (k === 'in') return hpInFix(fix);
  if (k === 'job') { const book = L.every(x => !/송장표기|상차지.*엑셀/.test(hpSq(x.field)) && HPF.out.some(([f, re]) => ['no', 'note', 'note2', 'from'].includes(f) && re.test(hpSq(x.field))) || /^[A-P]$/.test(x.field || '')); return book ? hpJobBook(fix) : hpJobFix(fix); }
  if (k === 'out' || k === 'fr') {
    await hpFresh(k, L[0].g.w); const fs = L.map(x => hpField(k, x)); if (fs.every(f => f)) return hpLine(fix, k, fs);
    if (k === 'out' && L.length === 1) { const P = hpPairs(await hpOut([])), g = L[0].g, j = D.jobs.find(y => P.by.has(y) && P.by.get(y).l.some(q => P.by.get(y).co === g.w && q.sheet === g.sheet && q.r === g.r)); if (j && HPJ.some(y => y[2].test(hpSq(L[0].field)))) { L[0].g = { k: 'job', id: j.id, x: { ...g } }; return hpJobFix(fix); } }
    return hpCells(fix, L.map(x => ({ rel: k === 'fr' ? x.g.w : dvOwn(dvState('out', x.g.w), x.g.sheet).rel, sheet: x.g.sheet, r: x.g.r, it: x })));
  }
  if (k === 'mk' && L[0].g.r) return hpCells(fix, L.map(x => ({ rel: skFind(x.g.w + '2').b.rel, sheet: x.g.sheet, r: x.g.r, it: x, made: true })));
  if (k === 'cell') return hpCells(fix, L.map(x => ({ rel: x.g.rel, sheet: x.g.sheet, r: x.g.r, it: x })));
  return hpNo('이 줄은 여기서 바로 못 고쳐요. 그 화면을 열어 드릴게요.', { go: { t: '그 화면 열기', g: L[0].g } });
}
function hpField(k, x) {   // 말한 칸 → 줄 고치기의 칸. 비고가 둘이면 '?'
  const t = hpSq(x.field), q = (rxRow([k, x.g.w, x.g.sheet, x.g.r].join('|')) || {}).q; if (!q || !q.top || !q.top.cols) return ''; if (/^[A-Z]{1,2}$/.test(t)) return Object.keys(q.top.cols).find(f => q.top.cols[f] === t) || ''; const f = (HPF[k].find(y => y[1].test(t)) || [])[0]; if (!f) return '';
  if (f === 'note') return q.top.cols.note1 && q.top.cols.note2 ? /특이/.test(t) ? 'note2' : '?' : q.top.cols.note1 ? 'note1' : q.top.cols.note2 ? 'note2' : ''; return q.top.cols[f] ? f : '';
}
async function hpLine(fix, k, fs) {   // 출고내역·운반비의 줄 고치기(설계 90): 여러 장부가 함께 바뀜
  await loadEdits(); if (!edOn()) return hpNo('장부 고치기가 꺼져 있어서 못 고쳐요.'); const L = fix.items, g = L[0].g; if (L.some(x => x.g.w !== g.w || x.g.sheet !== g.sheet || x.g.r !== g.r)) return hpNo('줄이 여러 개예요. 한 줄씩 고쳐 드릴게요. 어느 줄부터 할까요?');
  const x = rxRow([k, g.w, g.sheet, g.r].join('|')); if (!x) return hpNo('그 줄을 엑셀에서 못 찾았어요. 다시 찾아 달라고 말해 주세요.'); const { q, b } = x; if (q.ed && q.ed.status === '교체중') return hpNo('이 줄은 지금 엑셀에 넣는 중이에요. 끝난 뒤에 다시 말해 주세요.'); const lab = f => rxLabel(k, q, f).replace(/<\/?small>/g, '');
  const ask = fs.indexOf('?'); if (ask >= 0) { const t = f => `${lab(f)} · ${rxOf(k, q, f) ? `지금 '${hpCut(rxOf(k, q, f), 20)}'` : '빈칸'}`; return hpNo('비고 칸이 둘이에요. 어느 칸에 적을까요?', { picks: ['note1', 'note2'].map(f => ({ t: t(f), fix: { ...fix, items: L.map((y, i) => i === ask ? { ...y, field: q.top.cols[f] } : y) } })) }); }
  const sets = {}, was = {}, rows = [], warn = [], pv = hpPvOf(b.rel, q.sheet, q.top.head, x.g.map(y => y.r));
  for (const [i, f] of fs.entries()) { const v = String(L[i].value).replace(/\s+/g, ' ').trim(), old = rxOf(k, q, f); if (v.length > 200) return hpNo('한 칸에 200자까지 적을 수 있어요.'); if (rxSame(rxShow(f, v), rxShow(f, rxNow(k, q, f)))) continue; sets[f] = v; was[f] = old; rows.push({ n: lab(f), was: rxShow(f, old), now: rxShow(f, v), hot: !!RX_HOT[f] && isHot(v, RX_HOT[f]) });
    for (const p of f === 'no' ? x.g : [q]) { pv.set[q.top.cols[f] + p.r] = rxShow(f, v) || '(비움)'; if (RX_HOT[f] && isHot(v, RX_HOT[f])) pv.red.push(q.top.cols[f] + p.r); } warn.push(hpWarn(v)); if (f === 'fare' && v && DayBook.edFare(v) == null) warn.push('공급가액이 숫자가 아니라 합계에 안 들어가요.'); if (f === 'no') warn.push(k === 'fr' ? '번호는 운반비 장부에서만 바뀌어요.' : '이미 만든 출고증과 일지에는 옛 번호가 남아요.'); }
  if (!rows.length) return hpNo(q.ed ? '이미 그렇게 고치기로 걸려 있어요.' : '이미 그렇게 적혀 있어요.');
  const also = k === 'out' ? [g.w === 'a' ? '총 출고내역 파일의 같은 줄' : '업체별 출고내역 파일의 같은 줄', ...('no' in sets && q.no ? ['생산일보와 운반비의 같은 번호', ...(/공주|^빌드/.test(q.from) ? ['공주 공장 출고내역의 같은 번호'] : [])] : [])] : ['운반비 장부 세 시트의 같은 줄'];
  return { card: { act: '바꾸기', title: `${[q.ship && Ship.md(q.ship) + ' 상차', q.item, q.qty != null && hpQ(q.qty, q.unit), q.no || '번호 없음'].filter(Boolean).join(' · ')}`, where: `${k === 'out' ? hpCo(g.w) + ' 출고내역' : '운반비 장부'} ${hpSh(q.sheet)} ${q.r}행`, rows, also, warn: warn.filter(Boolean), pv, btn: '엑셀에 넣기', word: rows.length === 1 && !('fare' in sets) && !('tons' in sets) && !hpWarn(Object.values(sets)[0]), test: D.ed.mode === '시험' },
    sig: JSON.stringify([rows, rxSig(k, q)]), send: async () => { const key = q.ed ? q.ed.key : DayBook.edKey(k, b.rel, q), r = await API.editPut({ kind: DayBook.ED_KIND[k].kind, book: k === 'out' ? g.w : null, key, was, sets }); await loadEdits(); const e = r && r.id ? r : D.ed.rows.find(y => JSON.stringify(y.key) === JSON.stringify(key) && !['취소', '들어감'].includes(y.status)) || {}; return { k: 'ed', id: e.id }; } };
}
const HP_COL = { 수량: ['수량', '생산', '생산량', '출고'], 생산량: ['생산', '생산량', '수량'], 날짜: ['날짜', '일자', '일'], 비고: ['비고', '메모', '특이사항'], 금액: ['금액', '공급가액', '공급가'], 번호: ['송장번호', '출고번호', '번호'], 제품: ['제품', '품목', '품명'], 품목: ['품목', '제품', '품명'] };
function hpCol(S, x, cells) {   // 말한 칸 → 열 글자들(하나여야 고침)
  const t = hpSq(x.field).toUpperCase().replace(/열$/, ''), m = /^([A-Z]{1,2})(\d*)$/.exec(t); if (m) return [m[1]]; const top = [...S.top].map(([c, n]) => [XlRead.colName(c), Helper.keyOf(n)]), K = s => Helper.keyOf(s), names = HP_COL[t] || [t];
  for (const n of names) { const l = top.filter(y => y[1] === K(n)); if (l.length) return l.map(y => y[0]); } return top.filter(y => y[1] && K(t) && y[1].includes(K(t))).map(y => y[0]);
}
async function hpCells(fix, list) {   // 그 밖의 칸(설계 124)
  await loadCells(); if (!ceOn()) return hpNo('칸 고치기가 꺼져 있어서 못 고쳐요.'); const { rel, sheet } = list[0]; if (list.some(x => x.rel !== rel || x.sheet !== sheet)) return hpNo('한 번에 한 시트만 고칠 수 있어요. 시트마다 나눠서 말해 주세요.');
  const b = (SK.list || []).find(x => x.rel === rel); if (!b || !b.has) return hpNo('그 엑셀이 아직 안 올라왔어요. 노트북이 켜져 있으면 몇 분 뒤에 돼요.'); const bk = await xlBook(b), t = bk.cells(sheet), S = t && hpSheet(bk, sheet); if (!S) return hpNo('그 시트를 못 읽었어요.'); const held = ceD().rows.find(x => x.rel === rel && x.sheet === sheet && CE_OPEN.includes(x.status)); if (held && held.status === '교체중') return hpNo('이 시트는 지금 엑셀에 넣는 중이에요. 끝난 뒤에 다시 말해 주세요.');
  const keep = [CE.b, CE.bk]; let m; CE.b = b; CE.bk = bk; try { m = ceCells(sheet); } finally { [CE.b, CE.bk] = keep; } const sty = bk.styles(), rs = [...new Set(list.map(x => x.r))], pv = hpPvOf(rel, sheet, S.head || 0, rs), rows = [], warn = [], cells = {}; let text = true;
  for (const [i, x] of list.entries()) {
    const cs = hpCol(S, x.it, m), at = c => XlRead.colName(c.c) + c.r; if (!cs.length) return hpNo(`'${x.it.field || '그 칸'}' 칸을 못 찾았어요. 이 시트의 칸은 ${[...S.top].slice(0, 16).map(([c, n]) => `${XlRead.colName(c)} ${n}`).join(', ')}이에요. 어느 칸인가요?`);
    const says = a => { const c = m.get(a); return c && c.k ? XlRead.says(c.v, (sty[c.s] || {}).f || 'General', bk.y1904) : ''; }; if (cs.length > 1) return hpNo(`'${x.it.field}' 칸이 ${cs.length}개예요. 어느 칸에 적을까요?`, { picks: cs.slice(0, 4).map(c => ({ t: `${c}열 · ${says(c + x.r) ? `지금 '${hpCut(says(c + x.r), 20)}'` : '빈칸'}`, fix: { ...fix, items: fix.items.map((y, n) => n === i ? { ...y, field: c } : y) } })) });
    let a = cs[0] + x.r; const p = cePos(a), mg = t.merges.find(y => p.r >= y.a.r && p.r <= y.b.r && p.c >= y.a.c && p.c <= y.b.c); if (mg) a = at(mg.a); if (cells[a]) return hpNo('같은 칸이 두 번 들어 있어요. 다시 말해 주세요.'); const c = m.get(a), f = (c && sty[c.s] || {}).f || 'General'; if (c && c.f) return hpNo(`${sheet} ${a} 칸은 식으로 계산하는 칸이라 못 고쳐요. 계산에 들어가는 칸을 고치면 저절로 바뀌어요.`); if (c && (c.k === 'e' || c.k === 'b')) return hpNo(`${a} 칸은 앱에서 못 고쳐요. 노트북 엑셀에서 고쳐 주세요.`);
    const was = !c || !c.k ? null : c.v; let raw = String(x.it.value); if (typeof was === 'number' && XlRead.kindOf(f) === 'num') raw = raw.replace(/(\d)\s*(원|kg|㎏|톤|말|세트|포|장)$/i, (s, d, u) => { if (/톤/.test(u) && Math.abs(was) >= 100) return s; return d; }); const v = x.it.raw !== undefined ? { now: x.it.raw, say: XlRead.says(x.it.raw, f, bk.y1904), kind: typeof x.it.raw === 'number' ? 'num' : 'text' } : XlRead.value(raw, was, f, { today: ceToday(), y1904: bk.y1904 }); if (v.why) return hpNo(`${a} 칸: ${v.why}`);
    if (typeof was === 'number' && v.kind === 'text' && v.now != null) return hpNo(`${a} 칸은 숫자 칸이에요(지금 ${says(a)}). 숫자만 다시 말해 주세요.`); if (ceEq(v.now, ((held || {}).cells || {})[a] ? held.cells[a].now : was)) continue; const n = S.top.get(cePos(a).c) || '';
    if (v.kind !== 'text' || typeof was === 'number') text = false; cells[a] = { was, now: v.now, say: [ceSay(says(a)), ceSay(v.say)] }; rows.push({ n: `${n} ${a}`.trim(), was: says(a), now: v.say, hot: /비고|메모|특이/.test(n) && isHot(v.say, 'memo') }); pv.set[a] = v.say || '(비움)'; if (rows.at(-1).hot) pv.red.push(a); warn.push(v.warn, x.it.raw === undefined && hpWarn(raw)); if (!S.top.size) warn.push('머리글이 없는 시트예요. 칸이 맞는지 아래 엑셀에서 봐 주세요.');
  }
  if (!rows.length) return hpNo('이미 그렇게 적혀 있어요.'); const near = XlRead.near(m, [...new Set(Object.keys(cells).map(a => cePos(a).r))]);
  return { card: { act: '바꾸기', title: `${xcLabel(SK.list, b)}`, where: `${sheet} ${rs.map(r => r + '행').join(', ')}`, rows, also: [], warn: [...new Set([...warn.filter(Boolean), ceNote(b)])], pv, btn: '엑셀에 넣기', word: text && rows.length === 1 && rows[0].was === '' && !warn.some(Boolean), test: ceD().mode === '시험' },
    sig: JSON.stringify([rows, near]), send: async () => { await API.cellPut({ rel, sheet, cells, near }); await loadCells(); const e = ceD().rows.find(x => x.rel === rel && x.sheet === sheet && CE_OPEN.includes(x.status)) || {}; return { k: 'ce', id: e.id }; } };
}
function hpJobBook(fix) {   // 출고 건의 번호·비고: 엑셀 줄이 있으면 그 줄, 없으면 적어서 넣기
  const L = fix.items, g = L[0].g, j = D.jobs.find(x => x.id === g.id); if (L.some(x => x.g.id !== g.id)) return hpNo('건이 여러 개예요. 한 건씩 고쳐 드릴게요. 어느 것부터 할까요?');
  if (g.x) { const M = L.map(x => ({ ...x, g: { k: 'out', ...g.x } })); return hpPlan({ ...fix, items: M }); } if (!j) return hpNo('그 건이 목록에서 빠졌어요.');
  const no = L.find(x => /번호/.test(hpSq(x.field))), note = L.find(x => !/번호/.test(hpSq(x.field))); return hpJobPut(fix, j, no && String(no.value).trim(), note && String(note.value).trim());
}
const hpJobTitle = j => `${jobName(j)} · ${jobItems(j)} · ${j.load_date ? Ship.md(j.load_date) : '미정'} 상차`, hpJobGo = (j, t = '그 건 보기') => ({ go: { t, g: { k: 'job', id: j.id } } });
function hpJobPut(fix, j, no, note) {   // 장부에 넣기
  const p = putOf(j), gate = slipGate(j), n = fixNeed(j.id); if (n && fixOn() && no === undefined && note === undefined) { if (gate) return hpNo(`출고증이 '${HP_SLIP[gate] || gate}' 상태라 아직 장부를 못 고쳐요. 출고증부터 보내 주세요.`, hpJobGo(j)); return hpFixAsk(j, n); }
  if (p && ['들어감', '이미 있음'].includes(p.status)) return hpNo(`이미 장부에 들어가 있어요(${tm(p.updated_at)}).`, hpJobGo(j)); if (p && ['처리중', '교체중'].includes(p.status)) return hpNo('지금 장부에 넣는 중이에요.'); if (!putOn(j)) return hpNo('이 회사는 앱이 장부에 넣는 회사가 아니에요.', hpJobGo(j));
  if (gate) return hpNo(gate === '업무 바뀜' ? '업무비서에서 내용이 바뀐 건이에요. 먼저 그 건에서 맞는 내용을 골라 주세요.' : `출고증이 '${HP_SLIP[gate] || gate}' 상태라 아직 못 넣어요. 출고증을 보낸 뒤에 넣을 수 있어요.`, hpJobGo(j)); if (p && (p.look || []).length) return hpNo('장부에 비슷한 줄이 있어서 준이 골라야 해요. 그 건을 열어 맞는 줄을 골라 주세요.', hpJobGo(j));
  const rows = [['번호', no], ['비고', note]].filter(x => x[1] !== undefined).map(([k, v]) => ({ n: k, was: '아직 없음', now: v, hot: k === '비고' && isHot(v, 'memo') }));
  return { card: { act: '장부에 넣기', title: hpJobTitle(j), where: in2(j) ? `${hpCo('b')} 생산일보·출고내역` : `${hpCo('a')} 생산일보·출고내역`, rows, also: [], warn: [p && p.status === '확인 필요' ? `앞서 멈춘 까닭: ${(p.reasons || []).join(' / ')}` : '', (j.load_date || '') > kstToday() ? '아직 상차일 전이에요. 상차한 뒤에 들어가요.' : '', note && hpWarn(note)].filter(Boolean), btn: '장부에 넣기', word: false, test: putMode(j) === '시험' },
    sig: JSON.stringify([j.version, p && p.status, rows]), send: async () => { if (rows.length) await API.putWith(j.id, no || '', note ?? null, []); else await API.putAsk(j.id, []); await loadPuts(); return { k: 'put', id: j.id }; } };
}
const hpFixAsk = (j, n) => ({ card: { act: '장부도 고치기', title: hpJobTitle(j), where: '이미 장부에 넣은 건', rows: fixDiff(n.old, n.new).map(([k, a, b]) => ({ n: k, was: a, now: b })), also: ['생산일보·출고내역과 그 건이 든 장부'], warn: [], btn: n.need === '빼기' ? '장부에서 빼기' : '장부에도 고치기', word: false, test: D.fix.mode === '시험' }, sig: JSON.stringify([n.old, n.new, n.need]), send: async () => { await API.fixAsk(j.id); await loadFixes(); return { k: 'fx', id: j.id }; } });
function hpItem(it, x, f, v) {   // 건 안의 어느 품목인지. '가 몰탈'이 '가 프라이머'에도 걸리므로 꼭 같은 이름을 먼저 봄
  if (x.at != null) return it[x.at] ? [x.at] : []; const all = it.map((y, i) => i), K = Helper.keyOf, nm = i => [it[i].product, it[i].book_name].filter(Boolean), q = String(x.product || '').replace(/\s*[\d,.]+\s*(톤|말|세트|포|kg|장)$/i, '');
  if (q) { const a = all.filter(i => nm(i).some(n => K(n) === K(q))); return a.length ? a : all.filter(i => Helper.match(nm(i), q, hpAlias)); }
  const u = f === 'qty' && (x.unit || (/(톤|말|세트|포|kg|장)$/i.exec(v) || [])[1]), a = u ? all.filter(i => it[i].unit === u) : []; return a.length === 1 ? a : [];
}
function hpJobFix(fix) {   // 출고 건의 수량·날짜·품목…: [수정] 창에 채워서 열기. 저장은 준이 누름
  const L = fix.items, j = D.jobs.find(x => x.id === L[0].g.id); if (!j) return hpNo('그 건이 목록에서 빠졌어요.'); if (L.some(x => x.g.id !== j.id)) return hpNo('건이 여러 개예요. 한 건씩 고쳐 드릴게요. 어느 것부터 할까요?'); const rows = [], set = [], warn = [];
  for (const x of L) {
    const t = hpSq(x.field), f = HPJ.find(y => y[2].test(t)), v = String(x.value).trim(); if (!f) return hpNo(`출고 건에서 '${x.field || '그 칸'}'은(는) 못 고쳐요. 수량·품목·상차일·도착일·시간·공장·현장명·하차지·인수자·참조를 고칠 수 있어요.`);
    if (f[0] === 'qty' || f[0] === 'product') { const it = j.items || [], c = it.length === 1 ? [0] : hpItem(it, x, f[0], v); if (c.length !== 1) return hpNo(`이 건에는 품목이 ${it.length}개예요(${jobItems(j)}). 어느 품목을 고칠까요?`, { picks: it.slice(0, 4).map(y => ({ t: `${y.product} ${y.qty}${y.unit}`, fix: { ...fix, items: L.map(z => z === x ? { ...z, product: y.product, at: it.indexOf(y) } : z) } })) }); const y = it[c[0]];
      if (f[0] === 'qty') { const n = hpNum(v, x.unit, y.unit); if (n == null) return hpNo(`수량을 ${y.unit} 단위 숫자로 다시 말해 주세요(지금 ${y.qty}${y.unit}).`); if (n === Number(y.qty)) continue; rows.push({ n: `${y.product} 수량`, was: `${y.qty}${y.unit}`, now: `${bxN(n)}${y.unit}` }); set.push([c[0], 'qty', String(n)]); warn.push(hpWarn(String(n) + y.unit)); }
      else { if (v === y.product) continue; const [me, pr] = splitMethod(v); rows.push({ n: '품목', was: y.product, now: v }); set.push([c[0], 'method', me], [c[0], 'product', pr]); } continue; }
    const date = /_date$/.test(f[0]), to = date ? hpDate(v) : f[0] === 'factory' ? hpFac(v) : v; if ((date || f[0] === 'factory') && !to) return hpNo(`${f[1]}을(를) 못 알아들었어요('${v}'). 다시 말해 주세요.`); if (f[0] === 'ship_type' && to && !['당착', '야상', '월도착'].includes(to)) return hpNo('종류는 당착·야상·월도착 가운데 하나예요.'); if (String(j[f[0]] || '') === to) continue; const say = z => !z ? '' : date ? Ship.md(z) : f[0] === 'factory' ? facName(z) : z;
    rows.push({ n: f[1], was: say(j[f[0]]), now: say(to) }); set.push([null, f[0], to]);
  }
  if (!rows.length) return hpNo('이미 그렇게 되어 있어요.'); const p = putOf(j), inn = p && ['들어감', '이미 있음'].includes(p.status); if (outsOf(j).length) warn.push('이미 보낸 출고증이 있어요. 출고증에 찍히는 내용이면 다시 보내야 해요.'); if (inn) warn.push('장부에 이미 들어간 건이에요. 저장하면 이어서 장부도 고칠지 물어요.');
  return { card: { act: '수정 창', title: hpJobTitle(j), where: '앱의 출고 건', rows, also: [], warn: warn.filter(Boolean), btn: '수정 창에 채워서 열기', word: false, open: true }, sig: JSON.stringify([j.version, rows]), send: async () => { openEdit(j); for (const [i, k, v] of set) { const e = i == null ? $('e_' + k) : $('sh').querySelector(`.it[data-i="${i}"] [data-f="${k}"]`); if (e) { e.value = v; for (const ev of ['input', 'change']) e.dispatchEvent(new Event(ev, { bubbles: true })); } } return { k: 'job', id: j.id }; } };
}
function hpGoods(x) {   // 생산 제품 찾기 → {p} 또는 {say, picks}
  const fac = hpFac(x.factory), all = dyAll(), co = x.company && dayBooks().find(b => Helper.match([b[1]], x.company) || Helper.match([x.company], bookShort(b[1]))), L = all.filter(y => (!fac || y.f === fac) && (!co || y.b === co[0])); if (!x.product) return hpNo('어느 제품을 만든 건가요?'); const K = Helper.keyOf, al = hpAlias(x.product).map(K); let l = L.filter(y => K(y.p) === K(x.product)); if (!l.length) l = L.filter(y => al.includes(K(y.p))); if (!l.length) l = L.filter(y => Helper.match([y.p], x.product, hpAlias));
  if (!l.length) { const near = L.map(y => ({ ...y, r: nameRank(y.p, x.product) })).filter(y => y.r < 9).sort((a, b) => a.r - b.r).slice(0, 4); return { say: near.length ? `'${x.product}'은(는) 생산 제품 목록에 그대로 없어요. 이 가운데 있나요?` : `'${x.product}'은(는) 생산일보에 없는 제품이에요. 새 제품은 [장부] > 생산에서 넣어 주세요.`, near }; } return l.length > 1 ? { say: `'${x.product}'이(가) 여러 곳에 있어요. 어느 것인가요?`, near: l.slice(0, 6) } : { p: l[0] };
}
function hpMakePv(p) { const co = p.b ? 'b' : 'a', st = dvState('make', co), k = Helper.keyOf(p.p), l = (st.rows || []).filter(q => Helper.keyOf(q.item) === k && (!q.factory || q.factory === p.f)), q = l.reduce((m, y) => !m || y.r > m.r ? y : m, null), b = skFind(co + '2').b, bk = (DV.m[co + '2'] || {}).book; if (!q || !b || !bk) return null; const S = hpSheet(bk, q.sheet); return hpPvOf(b.rel, q.sheet, (S || {}).head || 0, [q.r], { on: [], rows: [...new Set([(S || {}).head || 0, q.r - 2, q.r - 1, q.r])].filter(r => r > 0), last: true }); }
async function hpMake(fix) {
  const t = kstToday(), rows = [], out = [], warn = []; let pv = null; await loadDays(); if (D.daysBad || dayMode() === '끔' || !dayBooks().length) return hpNo('생산 적기가 꺼져 있거나 못 읽었어요.'); try { await hpFiles(); await Promise.all(bxCos().map(([co]) => dvRead('make', co))); } catch (e) { /* 미리보기만 빠짐 */ }
  for (const [i, x] of fix.items.entries()) {
    const day = x.day ? hpDate(x.day) : t; if (!day || day > t || day < DAY_MIN) return hpNo('생산한 날은 오늘까지예요. 날짜를 다시 말해 주세요.'); const r = hpGoods(x); if (r.say) return hpNo(r.say, { picks: (r.near || []).map(y => ({ t: `${y.b || dayBooks().length > 1 ? dyPlace(y.b, y.f) + ' · ' : facName(y.f) + ' · '}${y.p}`, fix: { ...fix, items: fix.items.map((z, n) => n === i ? { ...z, product: y.p, factory: y.f, company: (dayBooks().find(b => b[0] === y.b) || [])[1] } : z) } })) });
    const n = hpNum(x.qty, x.unit, r.p.u); if (n == null) return hpNo(`${r.p.p} 수량을 ${r.p.u} 단위로 다시 말해 주세요.`); if (n * DAY_KG[r.p.u] > 500000) return hpNo('수량이 너무 커요. 다시 봐 주세요.'); x.id = x.id || newId();
    const row = { id: x.id, day, factory: r.p.f, product: r.p.p, qty: n, unit: r.p.u, memo: String(x.value || '').slice(0, 200), ...(r.p.b ? { book: r.p.b } : {}) }; out.push(row); rows.push({ n: `${Ship.md(day)} ${dyPlace(r.p.b, r.p.f)}`, was: '', now: `${r.p.p} ${bxN(n)}${r.p.u}`, add: true }); pv = pv || hpMakePv(r.p);
    const same = D.days.filter(y => y.kind === '생산' && y.status !== '취소' && y.id !== x.id && String(y.day).slice(0, 10) === day && dyIn2(y) === !!r.p.b && y.factory === r.p.f && y.product === r.p.p); if (same.length) warn.push(`그날 ${r.p.p} ${same.map(y => dyQty(y)).join(', ')}을 이미 적었어요. 더 만든 것일 때만 넣으세요.`); if (n * DAY_KG[r.p.u] > 100000) warn.push('100톤이 넘어요. 수량이 맞는지 봐 주세요.'); if (day < addDay(t, -60)) warn.push('60일이 지난 날짜예요.'); warn.push(hpWarn(`${n}${r.p.u}`));
  }
  return { card: { act: '생산 적기', title: '생산 적기', where: '생산일보', rows, also: ['생산일보 원본 엑셀'], warn: [...new Set(warn.filter(Boolean))], pv, btn: '생산 적기', word: false, test: out.some(r => (r.book ? D.dayMode2 : D.dayMode) === '시험') }, sig: JSON.stringify(rows), send: async () => { await API.dayAdd(out); await loadDays(); return { k: 'day', ids: out.map(r => r.id), act: 'add' }; } };
}
function hpIn1(fix) {
  const t = kstToday(), rows = [], out = [], warn = []; if (D.jnBad) return hpNo('입고 기록을 못 읽어서 지금은 못 적어요.');
  for (const [i, x] of fix.items.entries()) {
    const day = x.day ? hpDate(x.day) : t, fac = hpFac(x.factory); if (!day || day > t || day < DAY_MIN) return hpNo('들어온 날은 오늘까지예요. 날짜를 다시 말해 주세요.'); if (!x.product) return hpNo('무엇이 들어왔나요?'); const K = Helper.keyOf, all = inKnown(), pick = (y, f = fac) => ({ ...fix, items: fix.items.map((z, n) => n === i ? { ...z, product: y, factory: f } : z) }); let l = all.filter(y => K(y.n) === K(x.product)); if (!l.length) l = all.filter(y => Helper.match([y.n], x.product, hpAlias));
    if (l.length > 1) return hpNo(`'${x.product}'이(가) 여러 개예요. 어느 것인가요?`, { picks: l.slice(0, 6).map(y => ({ t: y.n, fix: pick(y.n) })) }); const it = l[0]; if (!it) return hpNo(`'${x.product}'은(는) 입고에 적은 적이 없는 것이에요. 이름이 맞으면 [장부] > 입고에서 처음 한 번 적어 주세요.`, { go: { t: '입고 화면 열기', g: { k: 'go', v: 'in' } } });
    if (!fac) return hpNo('어느 공장에 들어왔나요?', { picks: Object.keys(Ship.CFG.FACTORY || {}).map(f => ({ t: facName(f), fix: pick(it.n, f) })) }); const unit = x.unit || it.u, n = hpNum(x.qty, unit, GI_UNIT.includes(it.u) ? it.u : unit), u = GI_UNIT.includes(it.u) ? it.u : unit; if (n == null || n > 1e7 || !GI_UNIT.includes(u)) return hpNo(`${it.n} 수량을 ${it.u || '단위와 함께'}로 다시 말해 주세요.`); x.id = x.id || newId();
    const row = { id: x.id, day, factory: fac, item: it.n, maker: it.m || '', qty: n, unit: u, memo: String(x.value || '').slice(0, 200), kind: it.k }; out.push(row); rows.push({ n: `${Ship.md(day)} ${facName(fac)}`, was: '', now: `${it.n} ${bxN(n)}${u}${it.m ? ` (${it.m})` : ''}`, add: true }); if (JN().ins.some(y => y.id !== x.id && y.day === day && y.factory === fac && y.item === it.n)) warn.push(`그날 ${it.n} 입고가 이미 적혀 있어요. 더 들어온 것일 때만 넣으세요.`); warn.push(hpWarn(`${n}${u}`));
  }
  return { card: { act: '입고 적기', title: '입고 적기', where: '앱의 입고 기록(일지·원료 장부가 읽음)', rows, also: [], warn: [...new Set(warn.filter(Boolean))], btn: '입고 적기', word: false }, sig: JSON.stringify(rows), send: async () => { await API.inAdd(out); await loadJournals(); return { k: 'in', ids: out.map(r => r.id), act: 'add' }; } };
}
const hpDayPv = x => { const l = ((x.result || {}).lines || []).filter(y => y.sheet && y.row), b = l.length && skFind((dyIn2(x) ? 'b' : 'a') + '2').b; return b ? { rel: b.rel, sheet: l[0].sheet, rows: [...new Set(l.filter(y => y.sheet === l[0].sheet).flatMap(y => [+y.row - 1, +y.row, +y.row + 1]))].filter(r => r > 0), on: l.map(y => +y.row), set: {}, red: [], head: true } : null; };
async function hpDayFix(fix) {   // 앱에 적은 생산 한 줄
  await loadDays(); const L = fix.items, x = D.days.find(y => y.id === L[0].g.id); if (!x || x.cancel_requested || x.status === '취소') return hpNo('그 생산은 이미 빠졌어요.'); if (x.kind !== '생산') return hpNo('출고에서 온 줄이에요. 그 출고 건에서 고쳐 주세요.'); if (L.some(y => y.g.id !== x.id)) return hpNo('생산이 여러 줄이에요. 한 줄씩 고쳐 드릴게요.'); if (['처리중', '교체중'].includes(x.status)) return hpNo('지금 생산일보에 넣는 중이에요. 끝난 뒤에 다시 말해 주세요.'); const fr = fixRow(x.id); if (fr && FX_WAIT.includes(fr.status)) return hpNo('이 생산은 이미 고치는 중이에요.');
  const row = { day: String(x.day).slice(0, 10), factory: x.factory, product: x.product, qty: Number(x.qty), unit: x.unit, memo: x.memo || '' }, was = { ...row }, rows = [], warn = [], say = (k, a, b) => rows.push({ n: k, was: a, now: b });
  for (const y of L) { const t = hpSq(y.field), v = String(y.value).trim(); if (/수량|생산량|몇/.test(t)) { const n = hpNum(v, y.unit, x.unit); if (n == null || n * DAY_KG[x.unit] > 500000) return hpNo(`수량을 ${x.unit} 단위로 다시 말해 주세요.`); if (n !== row.qty) { say('생산량', bxN(row.qty) + x.unit, bxN(n) + x.unit); row.qty = n; warn.push(hpWarn(`${n}${x.unit}`)); } }
    else if (/날짜|생산일|^일$/.test(t)) { const d = hpDate(v); if (!d || d > kstToday() || d < DAY_MIN) return hpNo('생산한 날은 오늘까지예요. 날짜를 다시 말해 주세요.'); if (d !== row.day) { say('날짜', Ship.md(row.day), Ship.md(d)); row.day = d; } } else if (/비고|메모/.test(t)) { if (v !== row.memo) { rows.push({ n: '비고', was: row.memo, now: v, hot: isHot(v, 'memo') }); row.memo = v.slice(0, 200); } }
    else if (/제품|품목|공장/.test(t)) { const r = hpGoods({ product: /공장/.test(t) ? row.product : v, factory: /공장/.test(t) ? v : y.factory || row.factory, company: (dayBooks().find(b => b[0] === (x.book && dyIn2(x) ? x.book : '')) || [])[1] }); if (r.say) return hpNo(r.say, { picks: (r.near || []).map(z => ({ t: `${facName(z.f)} · ${z.p}`, fix: { ...fix, items: L.map(w => w === y ? { ...w, field: '제품', value: z.p, factory: z.f } : w) } })) }); if (r.p.u !== x.unit) return hpNo(`${r.p.p}은(는) ${r.p.u} 단위라 그대로 못 바꿔요. 지우고 새로 적어 주세요.`); if (r.p.p !== row.product) say('제품', row.product, r.p.p); if (r.p.f !== row.factory) say('공장', facName(row.factory), facName(r.p.f)); row.product = r.p.p; row.factory = r.p.f; } else return hpNo('생산에서는 날짜·제품·공장·생산량·비고를 고칠 수 있어요. 어느 것을 고칠까요?'); }
  if (!rows.length) return hpNo('이미 그렇게 적혀 있어요.'); const inn = x.status === '들어감'; return { card: { act: '바꾸기', title: dayTitle(x), where: inn ? '생산일보에 들어간 줄' : '아직 생산일보에 안 들어간 줄', rows, also: inn ? ['생산일보 원본 엑셀'] : [], warn: [...new Set(warn.filter(Boolean))], pv: hpDayPv(x), btn: '고치기', word: false, test: dyMode(x) === '시험' }, sig: JSON.stringify([rows, x.status, x.updated_at]), send: async () => { await API.fixDay(x.id, row); await Promise.all([loadDays(), loadFixes()]); return { k: 'day', ids: [x.id], act: 'fix', inn, was }; } };
}
function hpInFix(fix) {
  const L = fix.items, x = JN().ins.find(y => y.id === L[0].g.id); if (!x) return hpNo('그 입고는 이미 지워졌어요.'); if (L.some(y => y.g.id !== x.id)) return hpNo('입고가 여러 줄이에요. 한 줄씩 고쳐 드릴게요.'); const row = { day: x.day, factory: x.factory, item: x.item, maker: x.maker || '', qty: Number(x.qty), unit: x.unit, memo: x.memo || '', kind: inKind(x) }, was = { ...row }, rows = [], warn = [], say = (k, a, b) => rows.push({ n: k, was: a, now: b });
  for (const y of L) { const t = hpSq(y.field), v = String(y.value).trim(); if (/수량|몇/.test(t)) { const n = hpNum(v, y.unit, x.unit); if (n == null || n > 1e7) return hpNo(`수량을 ${x.unit} 단위로 다시 말해 주세요.`); if (n !== row.qty) { say('수량', inQty(x), bxN(n) + x.unit); row.qty = n; warn.push(hpWarn(`${n}${x.unit}`)); } } else if (/날짜|입고일|^일$/.test(t)) { const d = hpDate(v); if (!d || d > kstToday() || d < DAY_MIN) return hpNo('들어온 날은 오늘까지예요.'); if (d !== row.day) { say('날짜', Ship.md(row.day), Ship.md(d)); row.day = d; } } else if (/공장/.test(t)) { const f = hpFac(v); if (!f) return hpNo('공장 이름을 못 알아들었어요.'); if (f !== row.factory) { say('공장', facName(row.factory), facName(f)); row.factory = f; } }
    else if (/비고|메모/.test(t)) { if (v !== row.memo) { rows.push({ n: '비고', was: row.memo, now: v, hot: isHot(v, 'memo') }); row.memo = v.slice(0, 200); } } else if (/업체|회사|제조/.test(t)) { if (v !== row.maker) { say('업체', row.maker, v); row.maker = v.slice(0, 60); } } else if (/품목|제품/.test(t)) { const l = inKnown().filter(z => Helper.keyOf(z.n) === Helper.keyOf(v)), m = l.length ? l : inKnown().filter(z => Helper.match([z.n], v, hpAlias)); if (m.length !== 1) return hpNo(m.length ? '맞는 품목이 여러 개예요. 어느 것인가요?' : '입고에 적은 적이 없는 품목이에요.', { picks: m.slice(0, 6).map(z => ({ t: z.n, fix: { ...fix, items: L.map(w => w === y ? { ...w, value: z.n } : w) } })) }); if (m[0].n !== row.item) { say('품목', row.item, m[0].n); row.item = m[0].n; row.kind = m[0].k; } } else return hpNo('입고에서는 날짜·공장·품목·수량·업체·비고를 고칠 수 있어요. 어느 것을 고칠까요?'); }
  return !rows.length ? hpNo('이미 그렇게 적혀 있어요.') : { card: { act: '바꾸기', title: inText(x), where: '앱의 입고 기록', rows, also: [], warn: [...new Set(warn.filter(Boolean))], btn: '고치기', word: false }, sig: JSON.stringify([rows, x.at]), send: async () => { await API.inEdit(x.id, { id: x.id, ...row }, x.at || null); await loadJournals(); return { k: 'in', ids: [x.id], act: 'fix', was }; } };
}
async function hpActs(fix, g) {   // 취소 · 장부에 넣기 · 다시 하기
  const act = fix.act, mk = (title, where, btn, res, run, o = {}) => ({ card: { act, title, where, rows: [], also: [], warn: [], btn, word: false, ...o }, sig: JSON.stringify([title, res, o.sig]), send: async () => { await run(); return res; } }), go = (say, t) => hpNo(say, { go: { t: t || '그 화면 열기', g } });
  if (g.k === 'out' && act !== '취소') return hpNo('이미 엑셀에 들어가 있는 줄이에요.'); if (g.k === 'job') { const j = D.jobs.find(x => x.id === g.id); if (!j) return hpNo('그 건이 목록에서 빠졌어요.'); return act === '취소' ? go('출고 건을 빼는 일은 그 건의 [삭제]에서 해요. 열어 드릴까요?', '그 건 보기') : hpJobPut(fix, j); }
  if (act === '장부에 넣기') { if (g.k !== 'day') return go('이 줄은 여기서 장부에 못 넣어요.'); }
  if (g.k === 'day') { await loadDays(); const x = D.days.find(y => y.id === g.id); if (!x || x.status === '취소' || x.cancel_requested) return hpNo('그 줄은 이미 빠졌어요.'); if (['처리중', '교체중'].includes(x.status)) return hpNo('지금 생산일보에 넣는 중이에요. 끝난 뒤에 다시 말해 주세요.'); const inn = x.status === '들어감';
    if (act === '취소') { if (x.kind !== '생산') return go('출고에서 온 줄이에요. 그 출고 건에서 빼 주세요.'); return mk(dayTitle(x), inn ? '생산일보에 들어간 줄' : '아직 생산일보에 안 들어간 줄', '생산 빼기', { k: 'day', ids: [x.id], act: 'cut', inn }, async () => { inn ? await API.fixDay(x.id, null) : await API.dayCancel(x.id); await Promise.all([loadDays(), loadFixes()]); }, { warn: [inn ? '생산일보 원본에서도 그 생산이 지워지고 재고가 바뀌어요.' : ''].filter(Boolean), also: inn ? ['생산일보 원본 엑셀'] : [], pv: hpDayPv(x), sig: x.updated_at, rows: [{ n: '생산', was: `${x.product} ${dyQty(x)}`, now: '', cut: true }] }); }
    if (inn || x.status === '이미 있음') return hpNo('이미 생산일보에 들어가 있어요.'); if ((x.look || []).length) return go('생산일보에 비슷한 줄이 있어서 준이 골라야 해요.'); return mk(dayTitle(x), '생산일보', '다시 넣기', { k: 'day', ids: [x.id], act: 'add' }, async () => { await API.dayAsk(x.id, [], false); await loadDays(); }, { warn: (x.reasons || []).map(t => '앞서 멈춘 까닭: ' + t), sig: x.updated_at }); }
  if (act === '취소') {
    if (g.k === 'in') { const x = JN().ins.find(y => y.id === g.id); return x ? mk(inText(x), '앱의 입고 기록', '입고 빼기', { k: 'in', ids: [x.id], act: 'cut' }, async () => { await API.inDrop(x.id); await loadJournals(); }, { rows: [{ n: '입고', was: `${x.item} ${inQty(x)}`, now: '', cut: true }] }) : hpNo('그 입고는 이미 지워졌어요.'); }
    if (g.k === 'ed') return mk('걸어 둔 줄 고치기', '장부', '고치기 취소', { k: 'ed', id: g.id }, async () => { await API.editCancel(g.id); await loadEdits(); }); if (g.k === 'ce') return mk('걸어 둔 칸 고치기', '장부', '고치기 취소', { k: 'ce', id: g.id }, async () => { await API.cellCancel(g.id); await loadCells(); }); return hpNo('엑셀에 들어간 줄을 통째로 지우는 일은 못 해요. 칸의 글을 바꾸거나 비우는 것은 할 수 있어요.');
  }
  const R = { jn: ['일지 다시 적기', () => API.journalAsk(g.id), loadJournals], frq: ['운반비 다시 넣기', () => API.freightAsk(g.id), loadFreights], pl: ['공주 공장 장부 다시 넣기', () => API.plantAsk(g.id), loadPlants], ed: ['줄 고치기 다시 하기', () => API.editRetry(g.id), loadEdits], ce: ['칸 고치기 다시 하기', () => API.cellRetry(g.id), loadCells], fix: ['장부 고치기 다시 하기', () => API.fixRetry(g.id, []), loadFixes] }[g.k]; if (!R) return go('이 줄은 여기서 다시 못 걸어요.');
  const x = { jn: JN().rows, frq: FR().rows, pl: PL().rows, ed: (D.ed || ED0()).rows, ce: ceD().rows, fix: D.fix.rows }[g.k].find(y => y.id === g.id); if (!x) return hpNo('그 줄은 이미 없어졌어요.'); if (!['확인 필요', '실패', '사본만', '취소', '안 넣음'].includes(x.status)) return hpNo(`지금 '${stWord(x.status)}' 상태라 다시 걸 것이 없어요.`); if ((x.look || []).length) return go('비슷한 줄이 있어서 준이 골라야 해요.');
  return mk({ jn: () => `${x.file} ${Ship.md(x.day)}`, frq: () => frTitle(x), pl: () => plTitle(x), ed: () => `${x.key.no || ''} ${x.key.item || ''}`, ce: () => `${mkBook(x.rel)} ${x.sheet}`, fix: () => x.job_id ? '장부에 넣은 건 고치기' : fixTitle(x) }[g.k]().trim(), '노트북이 이어서 함', R[0], { k: g.k, id: g.id }, async () => { await R[1](); await R[2](); }, { warn: (x.reasons || []).map(t => '앞서 멈춘 까닭: ' + t), sig: x.updated_at });
}
async function hpUndo(fix) {   // 방금 고친 것. 그 뒤에 또 바뀌었으면 멈춤
  const m = [...HP.ms].reverse().find(x => x.id === fix.mid || (!fix.mid && x.data && x.data.card && x.data.card.res && ['걸림', '들어감', '확인'].includes(x.data.card.st) && !x.data.card.undone)); if (!m) return hpNo('이 대화에서 되돌릴 것을 못 찾았어요. 어느 것을 되돌릴지 말해 주세요.'); fix.mid = m.id; const c = m.data.card, r = c.res, late = '그 뒤에 또 바뀌어서 저절로 안 되돌려요. 지금 내용을 보고 말해 주세요.', done = p => { if (p.card) { p.card.act = '되돌리기'; p.card.undo = m.id; p.card.word = false; if (p.card.btn === '엑셀에 넣기') p.card.btn = '되돌리기'; } return p; };
  const cut = (run, title) => ({ card: { act: '되돌리기', title, where: c.where, rows: (c.rows || []).map(x => ({ n: x.n, was: x.now, now: x.was })), also: [], warn: [], btn: '되돌리기', word: false, undo: m.id }, sig: title, send: run });
  if (r.k === 'ed') { await hpFiles(); await loadEdits(); const e = D.ed.rows.find(x => x.id === r.id); if (!e) return hpNo('이미 취소된 것이에요.'); if (e.status === '교체중') return hpNo('지금 엑셀에 넣는 중이에요. 끝난 뒤에 되돌려 주세요.'); if (e.status !== '들어감') return cut(async () => { await API.editCancel(e.id); await loadEdits(); return { k: 'ed', id: e.id, off: true }; }, '걸어 둔 고치기 취소');
    const k = e.kind === '출고' ? 'out' : 'fr', all = []; if (k === 'out') { const R = await hpOut([]); for (const [w, l] of Object.entries(R)) for (const q of l) if (q.last && q.last.id === e.id) all.push([w, q]); } else { await Promise.all(fvList().map(fvRead)); for (const x of fvBooks()) if (x.f) for (const q of x.f.sheets.all.rows) if (q.last && q.last.id === e.id) all.push([x.id, q]); } if (all.length !== 1) return hpNo(late); const [w, q] = all[0]; if (Object.entries(e.sets).some(([f, v]) => !rxSame(rxShow(f, rxOf(k, q, f)), rxShow(f, v)))) return hpNo(late);
    return done(await hpLine({ act: '바꾸기', items: Object.keys(e.sets).map(f => ({ g: { k, w, sheet: q.sheet, r: q.r }, value: e.was[f] || '' })) }, k, Object.keys(e.sets))); }
  if (r.k === 'ce') { await hpFiles(); await loadCells(); const x = ceD().rows.find(y => y.id === r.id); if (!x) return hpNo('이미 취소된 것이에요.'); if (x.status === '교체중') return hpNo('지금 엑셀에 넣는 중이에요. 끝난 뒤에 되돌려 주세요.'); if (x.status !== '들어감') return cut(async () => { await API.cellCancel(x.id); await loadCells(); return { k: 'ce', id: x.id, off: true }; }, '걸어 둔 고치기 취소'); const d = (x.result || {}).done || []; if (!d.length) return hpNo('되돌릴 칸을 못 찾았어요. [칸 고치기]에서 되돌려 주세요.');
    const b = (SK.list || []).find(y => y.rel === x.rel), bk = b && b.has && await xlBook(b), keep = [CE.b, CE.bk]; if (!bk) return hpNo('엑셀을 못 읽었어요.'); let mm; CE.b = b; CE.bk = bk; try { mm = ceCells(x.sheet); } finally { [CE.b, CE.bk] = keep; } const at = d.map(y => [[y.cell, y.from].find(a => a && ceEq(ceVal(mm.get(a)), y.now)), y]); if (at.some(y => !y[0])) return hpNo(late);
    return done(await hpCells({ act: '바꾸기', items: [] }, at.map(([a, y]) => ({ rel: x.rel, sheet: x.sheet, r: cePos(a).r, it: { field: a.replace(/\d+$/, ''), value: String(y.was ?? ''), raw: y.was ?? null } })))); }
  if (r.k === 'day') { await loadDays(); const l = r.ids.map(id => D.days.find(x => x.id === id)).filter(x => x && x.status !== '취소' && !x.cancel_requested); if (r.act === 'cut') return hpNo('뺀 생산은 다시 적어야 해요. 날짜·제품·수량을 말해 주시면 적을게요.'); if (!l.length) return hpNo('이미 빠진 생산이에요.'); if (l.some(x => ['처리중', '교체중'].includes(x.status))) return hpNo('지금 생산일보에 넣는 중이에요. 끝난 뒤에 되돌려 주세요.'); const sg = l.map(x => x.updated_at).join();
    const p = r.act === 'fix' ? cut(async () => { await API.fixDay(l[0].id, r.was); await Promise.all([loadDays(), loadFixes()]); return { k: 'day', ids: [l[0].id], act: 'fix', inn: l[0].status === '들어감', was: null }; }, '생산 고친 것 되돌리기') : cut(async () => { for (const x of l) x.status === '들어감' ? await API.fixDay(x.id, null) : await API.dayCancel(x.id); await Promise.all([loadDays(), loadFixes()]); return { k: 'day', ids: l.map(x => x.id), act: 'cut', inn: l.some(x => x.status === '들어감') }; }, '적은 생산 빼기'); p.sig += sg; return p; }
  if (r.k === 'in') { const x = JN().ins.find(y => y.id === r.ids[0]); if (r.act === 'cut') return hpNo('뺀 입고는 다시 적어야 해요. 말해 주시면 적을게요.'); if (!x) return hpNo('이미 빠진 입고예요.'); return r.act === 'fix' ? cut(async () => { await API.inEdit(x.id, { id: x.id, ...r.was }, x.at || null); await loadJournals(); return { k: 'in', ids: [x.id], act: 'fix', was: null }; }, '입고 고친 것 되돌리기') : cut(async () => { for (const id of r.ids) await API.inDrop(id); await loadJournals(); return { k: 'in', ids: r.ids, act: 'cut' }; }, '적은 입고 빼기'); }
  return hpNo('이것은 여기서 못 되돌려요. 그 건을 열어 고쳐 주세요.', r.k === 'put' || r.k === 'fx' || r.k === 'job' ? { go: { t: '그 건 보기', g: { k: 'job', id: r.id } } } : {});
}
// ---- 묻고 답하기 ----
const HP_WHY = { 꺼짐: '비서가 꺼져 있어요. [설정]에서 켤 수 있어요.', 한도: '오늘 쓸 수 있는 무료 AI 몫을 다 썼어요(오후 4~5시쯤 다시 채워져요). 아래 단추로 묻는 것은 지금도 돼요.', 잠시: '무료 AI가 지금 바빠요. 1분쯤 뒤에 다시 말해 주세요. 아래 단추로 묻는 것은 지금도 돼요.', 늦음: 'AI 답이 너무 늦어요. 잠시 뒤에 다시 말해 주세요.', 막힘: 'AI가 지금 답을 못 줘요. 잠시 뒤에 다시 말해 주세요.', 열쇠: '서버에 AI 열쇠가 없어요.', 서버: '서버에서 문제가 생겼어요. 잠시 뒤에 다시 말해 주세요.', 로그인: '로그인을 다시 해 주세요.', 연결: '인터넷 연결을 확인해 주세요.', 김: '읽은 것이 너무 많아요. 날짜나 이름으로 좁혀 말해 주세요.', 모양: '못 알아들었어요. 다르게 말해 주세요.' };
const HP_DOING = { ships: '출고를 보는 중', plan: '남은 일정을 보는 중', makes: '생산을 보는 중', ins: '입고를 보는 중', stock: '재고를 세는 중', freight: '운반비를 보는 중', journal: '일지를 보는 중', stuck: '안 들어간 것을 찾는 중', why: '까닭을 찾는 중', book_find: '엑셀에서 찾는 중', history: '고친 곳을 보는 중' };
const hpNow = () => { const d = new Date(Date.now() + 9 * 3600e3); return `${kstToday()}(${'일월화수목금토'[d.getUTCDay()]}) ${String(d.getUTCHours()).padStart(2, '0')}:${String(d.getUTCMinutes()).padStart(2, '0')}`; };
function hpDays() {   // 날짜 말 풀이. AI가 셈하다 틀리지 않게
  const t = kstToday(), w = (new Date(t + 'T00:00:00Z').getUTCDay() + 6) % 7, mon = addDay(t, -w), y = +t.slice(0, 4), m = +t.slice(5, 7), end = (a, b) => new Date(Date.UTC(a, b, 0)).toISOString().slice(0, 10), mk = (a, b) => `${a}-${String(b).padStart(2, '0')}-01`, pm = m === 1 ? [y - 1, 12] : [y, m - 1], nm = m === 12 ? [y + 1, 1] : [y, m + 1], d = n => `${addDay(t, n)}(${'일월화수목금토'[new Date(addDay(t, n) + 'T00:00:00Z').getUTCDay()]})`;
  return `날짜 말 풀이: 그끄제 ${d(-3)}, 그제 ${d(-2)}, 어제 ${d(-1)}, 오늘 ${d(0)}, 내일 ${d(1)}, 모레 ${d(2)}, 글피 ${d(3)}, 지난주 ${addDay(mon, -7)}~${addDay(mon, -1)}, 이번 주 ${mon}~${addDay(mon, 6)}, 다음 주 ${addDay(mon, 7)}~${addDay(mon, 13)}, 지난달 ${mk(...pm)}~${end(...pm)}, 이번 달 ${mk(y, m)}~${end(y, m)}, 다음 달 ${mk(...nm)}~${end(...nm)}`;
}
function hpInfo() {   // AI가 이름을 알아듣게. 사람 이름·전화는 없음
  const l = [hpDays(), `회사(장부): ${bxCos().map(x => x[1]).filter(Boolean).join(', ')}`, `공장: ${Object.keys(Ship.CFG.FACTORY || {}).map(facName).join(', ')}`], by = new Map(); for (const x of dyAll()) { const k = dyPlace(x.b, x.f); (by.get(k) || by.set(k, []).get(k)).push(`${x.p} [${x.u}]`); } for (const [k, v] of by) l.push(`생산 제품 ${k}: ${v.join(', ')}`);
  const al = NM.aliases.slice(0, 120).map(a => { const n = NM.names.find(x => x.id === a.name_id); return n && Helper.keyOf(n.name) !== Helper.keyOf(a.alias) ? `${a.alias}=${n.name}` : ''; }).filter(Boolean); if (al.length) l.push(`별칭: ${al.join(', ')}`); if (SK.list) l.push(`엑셀 장부: ${[...new Set(SK.list.filter(b => b.has && b.tag !== 'x').map(b => xcLabel(SK.list, b)))].slice(0, 40).join(', ')}`);
  l.push(`노트북: ${{ on: '켜짐', off: '꺼짐' }[laptop()] || '모름'}`); return l.join('\n').slice(0, 6000);
}
const hpBrief = m => { const d = m.data || {}, c = d.card; return [m.body, ...(d.tb || []).slice(0, 2).map(t => `(표: ${t.title} ${t.n ?? t.rows.length}${t.unit || ''}${t.rows.length ? ' · ' + t.rows.slice(0, 3).map(r => (r.y || r.c).filter(Boolean).join(' ')).join(' / ') : ''})`), d.picks ? `(고를 것: ${d.picks.join(' / ')})` : '', c ? `(카드: ${c.act} · ${c.title} · ${c.where} · ${c.rows.map(r => `${r.n} ${r.was || '빈칸'} → ${r.now || '비움'}`).join(', ')} · ${HP_ST[c.st] || c.st})` : ''].filter(Boolean).join(' '); };
const hpTalk = () => HP.ms.slice(0, -1).slice(-10).map(m => ({ w: m.who, t: Helper.mask(hpBrief(m)).slice(0, 1200) }));
const hpTb = x => ({ title: x.title, unit: x.unit, cols: x.cols, m: x.m, n: x.rows.length, sum: x.sum, note: x.note, at: new Date().toISOString(), rows: x.rows.slice(0, 60).map(r => ({ g: r.g, c: r.c.map(t => hpCut(t, 400)), ...(r.hot ? { hot: r.hot } : {}), ...(r.say ? { y: r.say.map(t => hpCut(t, 120)) } : {}) })) });
function hpClean(t) { return Helper.week(String(t || ''), kstToday()).replace(/\s*[([]?#a\d+[)\]]?/g, '').replace(/\s*[([]r\d+[)\]]/g, '').replace(/\*\*/g, '').replace(/\n{3,}/g, '\n\n').trim(); }
function hpPlain(name, x, t) {   // AI 없이 하는 답
  const n = x.rows.length, s = (x.sum || [])[0] || ''; if (name === 'ships') return n ? `${t || ''} 상차 출고는 ${n}건이에요. ${s.replace(/^전체 /, '모두 ')}${s ? '이에요.' : ''}` : `${t || ''} 상차하는 출고는 없어요.`; if (name === 'makes') return n ? `${t || ''} 생산은 ${n}줄이에요. ${s.replace(/^전체 /, '모두 ')}${s ? '이에요.' : ''}` : `${t || ''} 적힌 생산은 아직 없어요.`;
  if (name === 'plan') return n ? `앞으로 2주 남은 일정이에요. ${s}이에요.` : '앞으로 2주 동안 남은 일정이 없어요.'; if (name === 'stock') return n ? `지금 재고예요. ${x.short && x.short.length ? `모자랄 수 있는 것은 ${[...new Set(x.short)].slice(0, 6).join(', ')}이에요.` : '나갈 것에 비해 모자란 것은 없어요.'}` : '재고가 있는 제품을 못 찾았어요.'; return n ? `안 들어갔거나 확인할 것이 ${n}건 있어요.` : '안 들어간 것도, 확인할 것도 없어요.';
}
const hpLive = () => HP.ms.filter(m => m.data && m.data.card && m.data.card.st === '물음' && HP.live.has(m.id));
function hpDrop(st = '지남') { for (const m of HP.ms) if (m.data && m.data.card && m.data.card.st === '물음') { m.data.card.st = st; HP.live.delete(m.id); hpSave(m); } }
const hpSeen = m => { const e = document.querySelector(`#hpms [data-m="${m.id}"] .hpc`); if (!e) return false; const r = e.getBoundingClientRect(); return !r.height || (r.bottom > 0 && r.top < (window.innerHeight || 1e9)); };
async function hpAsk(text, voice) {
  text = String(text || '').trim().slice(0, 2000); if (!text || HP.busy || !hpOn()) return; HP.text = ''; const i = $('hpi'); if (i) { i.value = ''; hpGrow(i); } const live = hpLive(), seen = live.length === 1 && hpSeen(live[0]); hpSay('나', text); HP.pick = new Map(HP.pick);
  if (live.length && Helper.isStop(text)) { hpDrop('그만둠'); hpEnd(hpSay('비서', '안 고쳤어요. 장부는 그대로예요.'), voice); return; }
  if (Helper.isGo(text)) { const m = live[0]; if (live.length === 1 && seen && m.data.card.word) { if (voice) { hpCount(m); return; } await hpPress(m.id); return; } hpEnd(hpSay('비서', live.length === 1 ? '수량·금액·날짜처럼 중요한 것은 카드의 단추를 눌러야 나가요. 카드에서 확인하고 눌러 주세요.' : live.length ? '기다리는 카드가 여러 개예요. 고칠 카드의 단추를 눌러 주세요.' : '지금 기다리는 카드가 없어요. 무엇을 고칠지 말해 주세요.'), voice); return; }
  const lp = HP.ms.at(-2), pf = lp && lp.who === '비서' && lp.data && lp.data.picks && HP.pick.get(lp.id), pi = pf ? Helper.picked(text, lp.data.picks) : -1; if (pi >= 0) { HP.pick.delete(lp.id); HP.busy = '고칠 자리를 확인하는 중'; hpDraw(true); let m = null; try { m = await hpCard(pf[pi], '이렇게 고칠까요?'); } finally { HP.busy = ''; hpDraw(true); } if (m) hpEnd(m, voice); return; }
  const run = ++HP.run; HP.busy = '생각하는 중'; HP.ref = new Map(); HP.n = 0; HP.got = []; HP.said = [text, ...HP.ms.filter(m => m.who === '나').slice(-6).map(m => m.body)].join('\n'); hpDraw(true); let m = null;
  try { const q = Helper.quick(text, kstToday(), addDay); m = q ? await hpQuick(q) : await hpThink(text, run); } catch (e) { m = hpSay('비서', '못 했어요: ' + hpErr(e)); } if (HP.run === run) { HP.busy = ''; hpDraw(true); } if (m) hpEnd(m, voice);
}
const hpEnd = (m, voice) => { if (HP.read) hpRead(m.body); };
async function hpTool(c, o) {
  if (c.name !== 'why' && !c.q && c.ref && !/^#/.test(c.ref)) c = { ...c, q: c.ref }; const k = HP_DOING[c.name] || ''; HP.busy = k; hpDraw(); let x = null; if (c.name === 'book_find' && c.q && /운반비/.test(c.book || '')) { x = await HPT.freight({ q: c.q }, o); if (!x.rows.length) x = null; } if (!x) x = await HPT[c.name](c, o); if (!x.rows.length && c.q && (c.from || c.to) && ['ships', 'makes', 'ins', 'freight'].includes(c.name)) { const y = await HPT[c.name]({ ...c, from: '', to: '' }, o); if (y.rows.length) { y.note = [`말한 날짜(${hpSpan(c.from || c.to, c.to || c.from)})에는 없어서 날짜를 넓혀 찾음`, ...new Set([...(c.name === 'ins' ? x.note || [] : []), ...(y.note || [])])]; x = y; } }
  if (!x.rows.length && c.name === 'book_find' && c.book) { const y = await HPT.book_find({ ...c, book: '', skip: x.saw }, o); y.note = [`'${c.book}'에는 없어서 자주 쓰는 장부에서 다시 찾음`, ...(y.note || [])]; x = y; }
  HP.got.push(x); return x; }
async function hpQuick(q) { const say = [], tb = []; for (const c of q) { try { const x = await hpTool(c, {}); say.push(hpPlain(c.name, x, c.t)); if (x.rows.length) tb.push(hpTb(x)); } catch (e) { say.push(`${{ ships: '출고를', makes: '생산을', plan: '일정을', stock: '재고를', stuck: '안 들어간 것을' }[c.name]} 못 읽었어요: ${hpErr(e)}`); } } return hpSay('비서', say.join('\n'), tb.length ? { tb } : {}); }
async function hpThink(text, run) {
  if (HP.left === 0) return hpSay('비서', HP_WHY.한도); const t0 = Date.now(), steps = [], talk = hpTalk(), money = Helper.money(text), body = () => ({ now: hpNow(), info: hpInfo(), talk, ask: Helper.mask(text), steps, note }); let note = '', again = 0, reread = 0, fr = 0, more = 0, waited = false, r = null; if (NM.st !== 'ok') try { await loadNames(); } catch (e) { /* 별칭 없이 */ }
  const cut = () => { const tb = HP.got.filter(x => x.rows.length).slice(-3).map(hpTb); return tb.length ? { tb } : {}; };
  for (;;) {
    if (HP.run !== run) return null; HP.busy = steps.length ? '답을 쓰는 중' : '생각하는 중'; hpDraw(); r = await API.hpAsk(body()); if (HP.run !== run) return null; if (r.left != null) HP.left = r.left;
    if (!r.ok) { if (r.why === '잠시' && !waited && (r.wait || 20) <= 25 && Date.now() - t0 < 20e3) { waited = true; HP.busy = '무료 AI가 바빠서 잠깐 기다리는 중'; hpDraw(); await hpSleep((r.wait || 20) * 1000); continue; } if (r.why === '한도') HP.left = 0; const d = cut(); return hpSay('비서', d.tb ? `여기까지 읽었어요. ${HP_WHY[r.why] || HP_WHY.막힘}` : HP_WHY[r.why] || HP_WHY.막힘, d); }
    if ((r.calls || []).length) {
      if (steps.length >= HP_STEP || Date.now() - t0 > HP_MS) { const d = cut(); return hpSay('비서', d.tb ? '시간이 길어져서 여기까지만 봤어요. 날짜나 이름으로 좁혀 말하면 더 정확해요.' : '찾지 못했어요. 날짜나 이름을 함께 말해 주세요.', d); }
      const out = []; for (const c of r.calls) { const k = 'r' + (HP.got.length + 1); try { const x = await hpTool(c, { money }), y = { ...x, sum: x.sumSay || x.sum }; out.push(Helper.pack(k, y)); } catch (e) { out.push(`[못 읽음] ${c.name}: ${Helper.mask(hpErr(e))}`); } if (HP.run !== run) return null; } steps.push({ calls: r.calls, out: out.join('\n\n') }); note = ''; continue;
    }
    if (r.fix && !['생산 적기', '입고 적기', '되돌리기'].includes(r.fix.act) && r.fix.items.some(x => !HP.ref.get(x.ref)) && steps.length < HP_STEP && !reread++) { note = '고칠 줄의 표식이 이번 자료에 없다. 앞 대화에 나온 건이라도 읽기 도구로 그 줄을 다시 찾아 표식을 얻은 뒤 fix 를 내라.'; continue; }
    const won = /운반비|운임|공급가/, used = steps.flatMap(z => z.calls.map(c => c.name)), two = r.fix && r.fix.items.some(x => won.test(x.field || '') && ['job', 'out'].includes((HP.ref.get(x.ref) || {}).k));
    if (steps.length < HP_STEP && !fr && (two || !r.fix && won.test(text) && Helper.askFix(text) && !used.includes('freight'))) { fr++; note = '운반비 금액은 출고 건이 아니라 운반비 장부에 있다. freight 도구로 그 줄을 날짜 없이 q 만으로 찾아 표식을 얻고 답하라.'; continue; }
    if (!r.fix && !steps.length && !more && talk.length > 1 && Helper.askFix(text)) { more++; note = '앞 대화에서 이야기하던 건을 고쳐 달라는 말일 수 있다. 앞 대화의 업체·현장·번호·날짜로 읽기 도구를 불러 그 줄을 찾고, 하나로 정해지면 fix 를 내라. 앞 대화로도 정해지지 않을 때만 다시 물어라.'; continue; }
    const say = hpClean(r.text), src = [body().info, body().now, text, HP.said, ...talk.map(x => x.t), ...steps.map(s => s.out)], bad = Helper.strange(say, src); if (bad.length && !again++) { note = `앞의 답에 자료에 없는 숫자(${bad.join(', ')})가 있었다. 자료에 적힌 숫자만 써서 다시 답하라.`; continue; }
    const pick = (r.show || []).map(k => HP.got[+k.slice(1) - 1]).filter((x, i, l) => x && x.rows.length && l.indexOf(x) === i), tb = (pick.length ? pick : !r.fix && HP.got.length === 1 && HP.got[0].rows.length ? [HP.got[0]] : bad.length ? HP.got.filter(x => x.rows.length).slice(-3) : []).map(hpTb), d = tb.length ? { tb } : {};
    if (r.fix) { const fix = { act: r.fix.act, why: hpCut(r.fix.why, 160), items: r.fix.items.map(x => ({ ...x, g: x.ref ? HP.ref.get(x.ref) : undefined })) }; HP.busy = '고칠 자리를 확인하는 중'; hpDraw(); return hpCard(fix, bad.length || Helper.did(say) ? '이렇게 고칠까요? 카드에서 확인해 주세요.' : say, pick.length ? d : {}); }
    if (bad.length) return hpSay('비서', d.tb ? '숫자를 확인하지 못해 표로 보여 드려요.' : '확인된 숫자로 답하지 못했어요. 날짜나 이름을 함께 다시 물어봐 주세요.', d); const fake = Helper.did(say) && Helper.askFix(text) && !HP.got.some(x => /고친 곳/.test(x.title));
    return hpSay('비서', fake ? '아직 아무것도 안 바뀌었어요. 어느 줄의 무엇을 어떻게 바꿀지 다시 말해 주시면 카드로 보여 드릴게요.' : say || '무슨 뜻인지 못 알아들었어요. 다르게 말해 주세요.', d);
  }
}
async function hpCard(fix, text, d = {}) {   // 카드 만들기. 못 만들면 까닭이나 고를 단추
  let p; try { p = await hpPlan(fix); } catch (e) { p = hpNo('고칠 자리를 확인하지 못했어요: ' + hpErr(e)); } if (p.say) { const m = hpSay('비서', p.say, { ...d, ...(p.picks && p.picks.length ? { picks: p.picks.map(x => x.t) } : {}), ...(p.go ? { go: p.go } : {}) }); if (p.picks && p.picks.length) HP.pick.set(m.id, p.picks.map(x => x.fix)); return m; }
  hpDrop(); const c = { st: '물음', by: new Date(Date.now() + HP_CARD).toISOString(), why: fix.why || '', ...p.card }, m = { body: text || '이렇게 고칠까요?', data: { ...d, card: c } }, x = hpSay('비서', m.body, m.data); HP.live.set(x.id, { fix, sig: p.sig, at: Date.now() }); hpDraw(true); return x;
}
function hpCount(m) {   // 말로 들은 "고쳐라": 5초 뒤에. 그 사이 [멈춤]
  const c = m.data.card; c.cnt = 5; clearInterval(HP.cnt); hpDraw(true); HP.cnt = setInterval(() => { if (c.st !== '물음' || c.cnt == null) { clearInterval(HP.cnt); return; } if (--c.cnt > 0) { hpDraw(); return; } clearInterval(HP.cnt); delete c.cnt; hpPress(m.id); }, 1000);
}
async function hpPress(id) {   // [고치기]: 엑셀을 새로 읽어 카드와 같을 때만. 한 카드는 한 번만
  const m = HP.ms.find(x => x.id === id), L = HP.live.get(id), c = m && m.data.card; if (!c || c.st !== '물음') return; delete c.cnt; if (!L || Date.now() - L.at > HP_CARD) { c.st = '지남'; HP.live.delete(id); hpSave(m); return; } if (L.busy) return; L.busy = true; c.st = '확인 중'; hpDraw();
  let p; try { SK.at = 0; p = await hpPlan(L.fix); } catch (e) { L.busy = false; c.st = '물음'; c.err = '지금 장부를 다시 못 읽었어요: ' + hpErr(e) + ' 한 번 더 눌러 주세요.'; hpDraw(); return; }
  if (p.say || p.sig !== L.sig) { HP.live.delete(id); c.st = '멈춤'; c.err = p.say || '카드를 만든 뒤에 그 줄이 바뀌었어요. 아무것도 안 고쳤어요. 지금 내용으로 다시 말해 주세요.'; hpSave(m); return; }
  try { c.res = await p.send(); delete c.err; } catch (e) { L.busy = false; c.st = '물음'; c.err = '못 걸었어요: ' + hpErr(e); hpDraw(true); return; }
  HP.live.delete(id); c.st = c.open ? '열림' : '걸림'; c.sent = new Date().toISOString(); if (c.undo) { const o = HP.ms.find(x => x.id === c.undo); if (o && o.data.card) { o.data.card.undone = true; hpSave(o); } } hpCheck(m); hpSave(m); hpDraw(true); if (HP.read && !c.open) hpRead(hpStSay(c));
}
// ---- 결과: 노트북이 넣었는지 보고 나서만 '들어갔어요' ----
const HP_ST = { 물음: '아직 안 누름', 지남: '안 누르고 지나감', 그만둠: '안 고침', 멈춤: '멈춤', 걸림: '엑셀에 넣기를 기다림', 들어감: '들어감', 확인: '확인 필요', 시험: '시험(사본에만)', 취소: '취소함', 열림: '수정 창을 엶', '확인 중': '확인하는 중' };
function hpCheck(m) {   // 카드의 지금 상태를 앱이 읽은 것에서. 바뀌었으면 true
  const c = m.data.card, r = c && c.res; if (!r || !['걸림', '확인', '열림'].includes(c.st)) return false; const was = JSON.stringify([c.st, c.say]), to = (s, x = {}) => { if (['들어감', '이미 있음'].includes(s)) { c.st = '들어감'; c.done = x.done_at || x.updated_at || new Date().toISOString(); c.say = ((x.result || {}).miss || []).concat((x.result || {}).kept || []).join(' / '); } else if (['확인 필요', '실패'].includes(s)) { c.st = '확인'; c.say = (x.reasons || []).concat(x.look || []).join(' / '); } else if (s === '사본만') c.st = '시험'; else if (s === '취소') { c.st = r.off ? '들어감' : '취소'; c.done = c.done || new Date().toISOString(); } else { c.st = '걸림'; c.say = s === '생산 대기' ? (x.reasons || []).join(' / ') : ''; } };
  if (r.k === 'ed') { const x = (D.ed || ED0()).rows.find(y => y.id === r.id); to(x ? x.status : D.ed && D.ed.mode !== '끔' ? '취소' : c.st, x); } else if (r.k === 'ce') { const x = ceD().rows.find(y => y.id === r.id); to(x ? x.status : ceOn() ? '취소' : c.st, x); if (x && x.status === '들어감' && c.pv) { const d = (x.result || {}).done || [], rs = [...new Set(d.map(y => cePos(y.cell).r))]; if (rs.length && rs.join() !== (c.pv.on || []).join()) c.pv = hpPvOf(x.rel, x.sheet, c.pv.rows[0] < rs[0] ? c.pv.rows[0] : 0, rs, { mint: d.map(y => y.cell) }); } }
  else if (r.k === 'put') { const x = D.puts.find(y => y.job_id === r.id); if (x) to(x.status, x); } else if (r.k === 'fx') { const x = fixRow(r.id); if (x) to(x.status, x); else if (!fixNeed(r.id)) to('취소'); } else if (r.k === 'in') { c.st = '들어감'; c.done = c.done || new Date().toISOString(); }
  else if (r.k === 'day' && !D.daysBad) { const l = r.ids.map(id => D.days.find(x => x.id === id)), f = r.ids.map(id => D.fix.rows.find(x => x.day_id === id)).filter(Boolean); if (r.act === 'cut') { if (!r.inn || l.every(x => !x || x.status === '취소')) to('들어감'); else if (f.length) to(f[0].status, f[0]); } else if (r.inn) { if (f.length) to(f[0].status, f[0]); } else { const bad = l.find(x => x && ['확인 필요', '실패'].includes(x.status)), all = l.filter(Boolean); if (bad) to(bad.status, bad); else if (all.length && all.every(x => ['들어감', '이미 있음'].includes(x.status))) { to('들어감', all[0]); c.pv = hpDayPv(all[0]) || c.pv; } else if (all.length && all.every(x => x.status === '사본만')) to('사본만'); } }
  else if (['jn', 'frq', 'pl', 'fix'].includes(r.k)) { const x = { jn: JN().rows, frq: FR().rows, pl: PL().rows, fix: D.fix.rows }[r.k].find(y => y.id === r.id); if (x) to(x.status, x); }
  else if (r.k === 'job' && !sheetOpen() && !c.next) { const n = fixNeed(r.id), j = D.jobs.find(y => y.id === r.id); if (n && j && fixOn() && n.need !== '빼기' && !slipGate(j)) { c.next = true; hpCard({ act: '장부에 넣기', items: [{ g: { k: 'job', id: j.id } }] }, '수정한 내용이 저장됐어요. 장부에 이미 들어간 건이라 장부도 고쳐야 해요. 장부에도 고칠까요?'); } else if (j && c.rows.length && c.ver != null && j.version !== c.ver) { c.st = '들어감'; c.done = new Date().toISOString(); } if (c.ver == null && j) c.ver = j.version; }
  return JSON.stringify([c.st, c.say]) !== was;
}
const HP_LOAD = { ed: () => loadEdits(), ce: () => loadCells(), day: () => Promise.all([loadDays(), loadFixes()]), put: () => loadPuts(), fx: () => loadFixes(), fix: () => loadFixes(), jn: () => loadJournals(true), frq: () => loadFreights(), pl: () => loadPlants(), job: () => loadFixes() };
async function hpWatch() {   // 걸어 둔 것만 15초마다(30분 지나면 2분마다)
  if (HP.poll || !hpOn() || document.visibilityState === 'hidden' || !(DEMO || uid)) return; const now = Date.now(), l = HP.ms.filter(m => m.data && m.data.card && m.data.card.res && ['걸림', '확인', '열림'].includes(m.data.card.st) && now - Date.parse(m.data.card.sent || m.at) < (m.data.card.st === '걸림' ? 3 * 864e5 : 36e5)); if (!l.length) { if (hpLive().some(m => now - HP.live.get(m.id).at > HP_CARD)) hpDrop(); return; } if (l.every(m => now - Date.parse(m.data.card.sent || m.at) > 30 * 60e3) && now - HP.polled < 120e3) return; HP.poll = true; HP.polled = now;
  try { await Promise.all([...new Set(l.map(m => m.data.card.res.k))].map(k => HP_LOAD[k] && HP_LOAD[k]())); let any = false; for (const m of l) if (hpCheck(m)) { any = true; hpSave(m); const c = m.data.card; if (TAB !== 'helper' && ['들어감', '확인', '시험'].includes(c.st)) toast(`비서: ${hpCut(c.title, 30)} · ${c.st === '확인' ? '엑셀에 못 넣고 멈췄어요' : c.st === '시험' ? '사본에만 넣어 봤어요' : '들어갔어요'}`); } if (any) { HP.pv.clear(); SK.at = 0; await skList(); await loadMarks(); hpDraw(); if (TAB !== 'helper' && !sheetOpen() && !picking()) render(); } } catch (e) { /* 다음 차례에 */ } finally { HP.poll = false; }
}
if (!BOARD) setInterval(hpWatch, 15e3);
// ---- 말하기·읽어 주기(크롬·안드로이드의 무료 기능) ----
const HP_REC = window.SpeechRecognition || window.webkitSpeechRecognition;
function hpMic() {
  if (HP.rec) { const r = HP.rec; HP.rec = null; try { r.stop(); } catch (e) {} hpTools(); return; } if (!HP_REC || HP.busy) return; if (window.speechSynthesis) speechSynthesis.cancel(); const r = HP.rec = new HP_REC(); let last = ''; r.lang = 'ko-KR'; r.interimResults = true; r.continuous = false; r.maxAlternatives = 1;
  r.onresult = e => { let t = '', fin = false; for (const x of e.results) { t += x[0].transcript; fin = x.isFinal; } last = t.trim(); const i = $('hpi'); if (i) { i.value = last; hpGrow(i); } HP.text = last; if (fin) { HP.rec = null; try { r.stop(); } catch (x) {} hpTools(); hpAsk(last, true); last = ''; } };
  r.onerror = e => { const k = e.error; if (HP.rec === r) HP.rec = null; HP.say = k === 'not-allowed' || k === 'service-not-allowed' ? '마이크가 막혀 있어요. 브라우저의 이 사이트 설정에서 마이크를 허용해 주세요.' : k === 'no-speech' ? '말소리를 못 들었어요. 다시 눌러 말해 주세요.' : k === 'aborted' ? '' : '말을 못 받아 적었어요. 글로 적어 주세요.'; hpTools(); }; r.onend = () => { if (HP.rec === r) { HP.rec = null; hpTools(); } };
  HP.say = ''; try { r.start(); } catch (e) { HP.rec = null; HP.say = '마이크를 못 켰어요.'; } hpTools();
}
function hpRead(t) { if (!window.speechSynthesis || !t) return; try { speechSynthesis.cancel(); const u = new SpeechSynthesisUtterance(String(t).replace(/[●·]/g, ' ').slice(0, 400)); u.lang = 'ko-KR'; u.rate = 1.1; speechSynthesis.speak(u); } catch (e) {} }
// ---- 화면 ----
function hpStSay(c) {
  const off = laptop() === 'off'; return c.st === '걸림' ? c.say ? `기다리는 중이에요. ${c.say}` : off ? '걸어 뒀어요. 노트북이 꺼져 있어서, 켜지면 들어가요.' : '걸어 뒀어요. 노트북이 몇 분 안에 넣고, 들어가면 여기에 알려 드려요.' : c.st === '들어감' ? `✓ ${c.done ? tm(c.done) + ' ' : ''}${c.act === '입고 적기' ? '적었어요' : c.undo ? '되돌렸어요' : c.act === '취소' ? '뺐어요' : c.act === '수정 창' ? '저장됐어요' : c.res && ['ed', 'ce', 'put', 'fx', 'day'].includes(c.res.k) ? '엑셀에 들어갔어요' : '됐어요'}${c.say ? ` · 같이 못 고친 곳: ${c.say}` : ''}` : c.st === '확인' ? `멈췄어요. 장부는 그대로예요. ${c.say || ''}` : c.st === '시험' ? '시험이라 사본에만 넣었어요. 원본은 그대로예요.' : c.st === '취소' ? '취소했어요.' : c.st === '열림' ? '수정 창에 새 값을 채웠어요. [저장]을 눌러야 바뀌어요.' : c.st === '지남' ? '시간이 지나거나 새로 물어서 끝난 카드예요. 아무것도 안 바뀌었어요. 고치려면 다시 말해 주세요.' : c.st === '그만둠' ? '안 고쳤어요.' : c.st === '확인 중' ? '지금 장부와 맞는지 확인하는 중…' : '';
}
function hpCardHtml(m) {
  const c = m.data.card, ask = c.st === '물음', live = ask && HP.live.has(m.id), v = (t, hot) => t === '' || t == null ? '빈칸' : hot ? `<span class="memo">${esc(t)}</span>` : esc(t), st = ask && !live ? '지남' : c.st, say = hpStSay({ ...c, st });
  return `<div class="hpc s${{ 물음: 1, '확인 중': 1, 걸림: 2, 들어감: 3, 확인: 4, 멈춤: 4 }[st] || 0}" role="group" aria-label="${esc(c.act)}"><div class="top"><b>${esc(c.title)}</b><span class="chip ${{ 들어감: 'ok', 확인: 'am', 멈춤: 'am' }[st] || ''}" style="margin-left:auto">${esc(st === '물음' ? c.act : HP_ST[st] || st)}</span></div><div class="lb">${esc(c.where)}</div>
  ${c.rows.length ? `<div class="hdf">${c.rows.map(r => `<span>${esc(r.n)}</span><span>${r.add ? `<b class="nw">${v(r.now)}</b>` : r.cut ? `<s>${v(r.was)}</s> → <b class="nw">뺌</b>` : `<s>${v(r.was)}</s> → <b class="nw">${v(r.now, r.hot)}</b>`}</span>`).join('')}</div>` : ''}${c.also && c.also.length ? `<div class="lb">함께 바뀌는 곳: ${c.also.map(esc).join(', ')}</div>` : ''}${c.why && ask ? `<div class="lb">까닭: ${esc(c.why)}</div>` : ''}
  ${ask && c.warn && c.warn.length ? `<div class="warn">${c.warn.map(t => `<div>${esc(t)}</div>`).join('')}</div>` : ''}${ask && c.test ? '<div class="lb">지금은 시험이라 사본에만 넣어요.</div>' : ''}${c.err ? `<div class="warn" role="alert">${esc(c.err)}</div>` : ''}${say && !(c.err && st === '멈춤') ? `<div class="${st === '들어감' ? 'hok' : st === '확인' ? 'warn' : 'lb'}" role="status">${esc(say)}</div>` : ''}
  ${live ? c.cnt ? `<div class="btns"><button class="bt br" data-a="hpstop" data-v="${m.id}">멈춤</button><button class="bt bp" data-a="hpfix" data-v="${m.id}">${c.cnt}초 뒤에 나가요 · 바로 하기</button></div>` : `<div class="btns"><button class="bt" data-a="hpno" data-v="${m.id}">그만두기</button><button class="bt bp" data-a="hpfix" data-v="${m.id}">${esc(c.btn)}</button></div>` : ''}${st === '들어감' && !c.undone && !c.undo && c.res && ['ed', 'ce', 'day', 'in'].includes(c.res.k) && c.res.act !== 'cut' || st === '걸림' && c.res && ['ed', 'ce'].includes(c.res.k) && !c.undo ? `<div class="chips"><button class="bt sm" data-a="hpundo" data-v="${m.id}">${st === '걸림' ? '취소' : '되돌리기'}</button></div>` : ''}${st === '확인' && c.res ? `<div class="chips"><button class="bt sm" data-a="hpre" data-v="${m.id}">다시 해 보기</button></div>` : ''}${c.undone ? '<div class="lb">되돌리기로 걸었어요.</div>' : ''}
  ${c.pv ? `<div class="hpx"><div class="rxh2"><b>엑셀 미리보기</b><span class="lb">${esc(c.pv.sheet)}${c.pv.last ? ' · 지금 마지막 줄' : ask ? ' · 민트색 칸이 바뀌어요' : ''}</span><button class="bt sm" data-a="hpxl" data-v="${m.id}">전체 보기</button></div><div data-pv="${m.id}">${HP.pv.get(m.id) || '<div class="lb">실제 엑셀 줄을 불러오는 중…</div>'}</div></div>` : ''}</div>`;
}
function hpTable(m, t, i) {
  const all = HP.more.has(m.id + i), k = LAY ? t.cols.map((_, n) => n) : t.m || t.cols.map((_, n) => n), col = k.filter(n => t.rows.some(r => r.c[n])), rows = all ? t.rows : t.rows.slice(0, 12), rest = LAY ? [] : t.cols.map((_, n) => n).filter(n => !k.includes(n)), cell = (r, n) => (r.hot || []).includes(n) ? hotT(r.c[n], 'mix') : esc(r.c[n]), go = r => r.g && hpCan(r.g);
  return `<div class="hpt"><div class="lb"><b>${esc(t.title)}</b> ${t.n ?? t.rows.length}${esc(t.unit || '')}</div><div class="tblw"><table class="tbl"><thead><tr>${col.map(n => `<th>${esc(t.cols[n])}</th>`).join('')}</tr></thead><tbody>${rows.map((r, y) => `<tr>${col.map((n, x) => `<td>${!x && go(r) ? `<button class="hpl" data-a="hpgo" data-v="${m.id}|${i}|${y}" title="그 자리로 가기">${cell(r, n) || '보기'}</button>` : cell(r, n)}${x === col.length - 1 ? rest.filter(q => (r.hot || []).includes(q) && r.c[q]).map(q => `<div class="hpb">${cell(r, q)}</div>`).join('') : ''}</td>`).join('')}</tr>`).join('')}</tbody></table></div>${t.rows.length > 12 ? `<button class="bt sm" data-a="hpmore" data-v="${m.id + i}">${all ? '접기' : `${t.rows.length - 12}줄 더 보기`}</button>` : ''}${(t.n || 0) > t.rows.length ? `<div class="lb">앞의 ${t.rows.length}줄만 보여요. 좁혀서 물어보면 나머지도 볼 수 있어요.</div>` : ''}
  ${(t.sum || []).length ? `<div class="hps">${t.sum.map(esc).join(' · ')}</div>` : ''}<div class="lb">${[...(t.note || []), `${tm(t.at)}에 읽음`].map(esc).join(' · ')}</div></div>`;
}
const hpCan = g => ['job', 'out', 'mk', 'fr', 'cell', 'day', 'in', 'jn', 'frq', 'pl', 'ce', 'ed', 'fix', 'go'].includes(g.k);
function hpMsg(m) {
  if (m.who === '나') return `<div class="hpm" data-m="${m.id}">${esc(m.body)}</div>`; const d = m.data || {}, pk = HP.pick.get(m.id);
  return `<div class="hpa" data-m="${m.id}"><p>${esc(m.body).replace(/\n/g, '<br>')}</p>${(d.tb || []).map((t, i) => hpTable(m, t, i)).join('')}${d.picks && pk ? `<div class="chips">${d.picks.map((t, i) => `<button class="fc" data-a="hppick" data-v="${m.id}" data-i="${i}">${esc(t)}</button>`).join('')}</div>` : ''}${d.go ? `<div class="chips"><button class="bt sm" data-a="hpgo" data-v="${m.id}|go">${esc(d.go.t)}</button></div>` : ''}${d.card ? hpCardHtml(m) : ''}</div>`;
}
function hpView() { return `<section id="hpv" class="hpw" aria-label="비서"><div id="hpms" role="log" aria-live="polite"></div><div class="hpf"><div id="hpq" class="chips"></div><div class="hpi"><textarea id="hpi" rows="1" maxlength="2000" aria-label="비서에게 할 말" placeholder="무엇이든 말해 주세요" enterkeyhint="send" autocomplete="off"></textarea><span id="hptools"></span></div></div></section>`; }
function hpGrow(i) { i.style.height = 'auto'; i.style.height = Math.min(150, i.scrollHeight || 24) + 'px'; }
const hpSvg = d => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${d}"/></svg>`;
function hpTools() { const e = $('hptools'); if (!e) return; const h = `${HP_REC ? `<button class="hmic${HP.rec ? ' on' : ''}" data-a="hpmic" aria-label="${HP.rec ? '그만 듣기' : '말하기'}" aria-pressed="${!!HP.rec}">${hpSvg('M12 3a3 3 0 00-3 3v6a3 3 0 006 0V6a3 3 0 00-3-3zM6 11a6 6 0 0012 0M12 17v4')}</button>` : ''}${HP.busy ? '<button class="hsnd st" data-a="hpquit" aria-label="그만두기">■</button>' : `<button class="hsnd" data-a="hpsend" aria-label="보내기">${hpSvg('M12 19V5M6 11l6-6 6 6')}</button>`}`; if (e._h !== h) { e._h = h; e.innerHTML = h; }
  const q = $('hpq'), g = HP.say ? `<div class="warn" role="alert" style="flex:1 0 100%">${esc(HP.say)}</div>` : '', k = g + (HP.rec ? '<span class="lb" role="status">듣고 있어요. 말씀하세요.</span>' : '<span class="hpk">' + HP_HI.map(([t, v]) => `<button class="fc" data-a="hpq" data-v="${esc(v)}">${esc(t)}</button>`).join('') + `</span><span class="hpo">${HP.ms.length ? `<button class="hpl" data-a="hpnew">새 대화</button><button class="hpl" data-a="hpwipe">${HP.wipe ? '정말 지우기' : '이 대화 지우기'}</button>` : ''}${window.speechSynthesis ? `<button class="hpl" data-a="hpread" aria-pressed="${HP.read}">읽어 주기 ${HP.read ? '끄기' : '켜기'}</button>` : ''}</span>`); if (q._h !== k) { q._h = k; q.innerHTML = k; } }
function hpDraw(down) {   // 대화만 다시 그림. 적는 칸은 안 건드림
  const e = $('hpms'); if (!e || TAB !== 'helper') return; const i = $('hpi'); if (!i._on) { i._on = true; i.value = HP.text; i.oninput = () => { HP.text = i.value; HP.say = ''; hpGrow(i); hpTools(); }; i.onkeydown = k => { if (k.key === 'Enter' && !k.shiftKey && !k.isComposing && k.keyCode !== 229) { k.preventDefault(); hpAsk(i.value); } }; hpGrow(i); }
  const h = (HP.ms.length ? HP.ms.map(hpMsg).join('') : `<div class="hpa"><p>오늘 일이나 장부를 물어보세요. 잘못된 것은 "○○ 비고를 이렇게 고쳐"처럼 말하면, 바뀔 내용을 먼저 보여 드리고 누르실 때만 고쳐요.</p><div class="lb">묻는 글과 찾은 장부 줄은 구글의 무료 AI로 보내요. 전화번호·차량번호는 가리고 보내요.</div></div>`) + (HP.busy ? `<div class="hpa hpb2" role="status"><span class="dots" aria-hidden="true"></span>${esc(HP.busy)}…</div>` : '') + (HP.lost ? '<div class="lb">대화를 서버에 저장하지 못했어요. 지금 화면에는 그대로 있어요.</div>' : '') + (HP.left != null && HP.left <= 20 ? `<div class="lb">오늘 AI에게 물을 수 있는 횟수가 ${HP.left}번 남았어요.</div>` : '');
  if (e._h !== h) { const f = document.activeElement, key = f && e.contains(f) && f.dataset.a ? `[data-a="${f.dataset.a}"][data-v="${String(f.dataset.v||'').replace(/"/g,'')}"]` : '', sc = [...e.querySelectorAll('.tblw,.rxxl')].map(x => x.scrollLeft); e._h = h; e.innerHTML = h; [...e.querySelectorAll('.tblw,.rxxl')].forEach((x, n) => { if (sc[n]) x.scrollLeft = sc[n]; }); if (key && !down) { const b = e.querySelector(key); if (b) b.focus({ preventScroll: true }); } } hpTools(); hpPv(); if (down) hpDown();
}
function hpDown() { const go = () => { try { const l = $('hpms') && $('hpms').lastElementChild; if (!l) return; const box = document.scrollingElement || document.documentElement, r = l.getBoundingClientRect(), last = HP.ms.at(-1); if (last && last.who === '비서' && !HP.busy && r.height > window.innerHeight * .6) window.scrollTo(0, Math.max(0, box.scrollTop + r.top - 80)); else window.scrollTo(0, box.scrollHeight); } catch (e) {} }; go(); setTimeout(go, 60); }
async function hpPv() {   // 카드의 실제 엑셀 줄. 한 번 만든 것은 기억
  for (const el of document.querySelectorAll('#hpms [data-pv]')) { const id = el.dataset.pv, m = HP.ms.find(x => x.id === id), c = m && m.data.card; if (!c || !c.pv || HP.pv.has(id) || HP.pvb.has(id)) continue; HP.pvb.add(id); let h; try { if (!SK.list) await skList(); const b = (SK.list || []).find(x => x.rel === c.pv.rel); if (!b || !b.has) throw new Error('엑셀이 아직 안 올라왔어요'); const bk = await xlBook(b), S = c.pv.head && hpSheet(bk, c.pv.sheet), ask = ['물음', '확인 중', '걸림'].includes(c.st), P = c.pv, rows = S && S.head ? [...new Set([S.head, ...P.rows])].filter(r => r >= S.head) : P.rows.filter(r => r > 0), t = XlRead.table(bk, P.sheet, { rows, set: ask ? P.set || {} : {}, red: P.red || [], on: P.on || [] }); h = t ? `<div class="rxxl" tabindex="0" aria-label="실제 엑셀 줄 미리보기">${t.html}</div>` : '<div class="lb">그 줄이 비어 있어요.</div>'; } catch (e) { h = `<div class="lb">미리보기를 못 만들었어요: ${esc(hpErr(e))}</div>`; } HP.pvb.delete(id); HP.pv.set(id, h); const now = document.querySelector(`#hpms [data-pv="${id}"]`); if (now) { now.innerHTML = h; $('hpms')._h = ''; const at = (c.pv.mint || Object.keys(c.pv.set || {}))[0], n = now.querySelector('.rxn') || at && now.querySelector(`[data-ref="${at}"]`), x = now.querySelector('.rxxl'); if (n && x && n.getBoundingClientRect) { const a = n.getBoundingClientRect(), q = x.getBoundingClientRect(); if (a.left < q.left || a.right > q.right) x.scrollLeft += a.left - q.left - Math.max(20, (q.width - a.width) / 2); } } }
}
async function hpGo(g) {   // 표·카드에서 그 자리로
  const xl = async (rel, sheet, r) => { let n = r; try { const b = (SK.list || []).find(x => x.rel === rel), t = b && (await xlBook(b)).cells(sheet); if (t) for (const c of t.cells.values()) if (c.k && c.r > n) n = c.r; } catch (e) {} await openXl({ full: true, rel, sheet, at: r ? r / n : 0 }); }; if (!SK.list) await skList();
  if (g.k === 'job') { const j = D.jobs.find(x => x.id === g.id); if (j && nowJobs().includes(j)) { FILTER = '전체'; go('pending', () => pvShow(j)); return; } if (g.x) return hpGo({ k: 'out', ...g.x }); if (j) { openEdit(j); return; } toast('그 건이 목록에서 빠졌어요.'); return; }
  if (g.k === 'out') { const b = dvOwn(dvState('out', g.w), g.sheet); if (b) await xl(b.rel, g.sheet, g.r); return; } if (g.k === 'mk') { const b = skFind(g.w + '2').b; if (b) await xl(b.rel, g.sheet, g.r || 0); return; } if (g.k === 'fr') return xl(g.w, g.sheet, g.r); if (g.k === 'cell') return xl(g.rel, g.sheet, g.r);
  if (g.k === 'day') { const x = D.days.find(y => y.id === g.id); if (x) await openPutView(null, x); return; } if (g.k === 'ce') { const x = ceD().rows.find(y => y.id === g.id); if (x) await openCells(x.rel, x.sheet); return; } if (g.k === 'go') { if (g.v === 'in') bookGo('in'); else go(g.v); return; } bookGo({ in: 'in', jn: 'jn', frq: 'fr', pl: 'pl', ed: 'out', fix: 'make' }[g.k]);
}
async function hpClick(a, b) {
  const v = b.dataset.v, m = HP.ms.find(x => x.id === String(v || '').split('|')[0]); if (a !== 'hpwipe' && HP.wipe) { HP.wipe = false; hpTools(); }
  if (a === 'hpopen') { HP.from = TAB; go('helper'); return; } if (a === 'hpswitch') { const on = !!v; b.disabled = true; try { await API.hpSwitch(on); await loadHelper(); hpTabs(); toast(on ? '비서를 켰어요.' : '비서를 껐어요.'); } catch (e) { toast('못 바꿨어요: ' + hpErr(e)); } render(); return; }
  if (a === 'hpsend') { await hpAsk($('hpi').value); return; } if (a === 'hpq') { await hpAsk(v); return; } if (a === 'hpmic') { hpMic(); return; } if (a === 'hpquit') { HP.run++; HP.busy = ''; hpSay('비서', '그만뒀어요.'); return; } if (a === 'hpread') { HP.read = !HP.read; try { localStorage.setItem('ledger_hp_read', HP.read ? '1' : ''); } catch (e) {} if (!HP.read && window.speechSynthesis) speechSynthesis.cancel(); hpTools(); return; }
  if (a === 'hpnew') { if (HP.busy) return; hpDrop(); HP.talk = null; HP.ms = []; HP.pick.clear(); hpDraw(true); return; } if (a === 'hpwipe') { if (HP.busy) return; if (!HP.wipe) { HP.wipe = true; hpTools(); return; } const t = HP.talk; HP.wipe = false; try { await HP.q; if (t) await API.hpWipe(t); HP.talk = null; HP.ms = []; HP.live.clear(); HP.pick.clear(); toast('이 대화를 지웠어요. 고친 기록은 [기록]에 남아 있어요.'); } catch (e) { toast('못 지웠어요: ' + hpErr(e)); } hpDraw(true); return; }
  if (a === 'hpmore') { HP.more.has(v) ? HP.more.delete(v) : HP.more.add(v); hpDraw(); return; } if (!m) return;
  if (a === 'hpfix') { clearInterval(HP.cnt); await hpPress(m.id); } else if (a === 'hpno') { m.data.card.st = '그만둠'; HP.live.delete(m.id); hpSave(m); } else if (a === 'hpstop') { clearInterval(HP.cnt); delete m.data.card.cnt; hpDraw(); }
  else if (a === 'hppick') { const f = (HP.pick.get(m.id) || [])[+b.dataset.i]; if (!f || HP.busy) return; HP.pick.delete(m.id); hpSay('나', m.data.picks[+b.dataset.i]); HP.busy = '고칠 자리를 확인하는 중'; hpDraw(true); try { await hpCard(f, '이렇게 고칠까요?'); } finally { HP.busy = ''; hpDraw(true); } }
  else if (a === 'hpundo') { if (HP.busy) return; HP.busy = '되돌릴 것을 확인하는 중'; hpDraw(); try { await hpCard({ act: '되돌리기', mid: m.id, items: [{}] }, '이렇게 되돌릴까요?'); } finally { HP.busy = ''; hpDraw(true); } }
  else if (a === 'hpre') { const r = m.data.card.res, g = { ed: 1, ce: 1, jn: 1, frq: 1, pl: 1, fix: 1 }[r.k] ? { k: r.k, id: r.id } : r.k === 'day' ? { k: 'day', id: r.ids[0] } : { k: 'job', id: r.id }; if (HP.busy) return; HP.busy = '확인하는 중'; hpDraw(); try { await hpCard({ act: '다시 하기', items: [{ g }] }, '다시 걸까요?'); } finally { HP.busy = ''; hpDraw(true); } }
  else if (a === 'hpxl') { const P = m.data.card.pv; fsFrom(b); await hpGo({ k: 'cell', rel: P.rel, sheet: P.sheet, r: (P.on || [])[0] || P.rows.at(-1) }); } else if (a === 'hpgo') { const [, i, y] = v.split('|'), g = i === 'go' ? m.data.go.g : ((m.data.tb[+i] || { rows: [] }).rows[+y] || {}).g; if (g) await hpGo(g); }
}
function hpTabs() { const i = TABS.findIndex(x => x[0] === 'helper'); if (hpOn() && i < 0) TABS.splice(TABS.findIndex(x => x[0] === 'history') + 1, 0, ['helper', '비서']); else if (!hpOn() && i >= 0) { TABS.splice(i, 1); if (TAB === 'helper') TAB = 'home'; } }
const hpSet = () => !HP.ok ? '' : `<div class="cd" id="hpset"><div class="top"><b>비서(AI에게 묻고 고치기)</b><span class="chip ${HP.on ? 'ok' : ''}" style="margin-left:auto">${HP.on ? '켜짐' : '꺼짐'}</span></div><div class="lb">구글의 무료 AI를 써요. 돈은 안 들고, 하루 150번까지 물을 수 있어요. 묻는 글과 찾은 장부 줄(업체·제품·현장·수량)이 구글로 가고, 구글이 제품 개선에 쓸 수 있어요. 전화번호·차량번호는 가려요. 고치기는 카드의 단추를 누를 때만 나가요.</div><button class="bt ${HP.on ? '' : 'bp'}" data-a="hpswitch" data-v="${HP.on ? '' : '1'}">${HP.on ? '끄기' : '켜기'}</button></div>`;

(async () => {
  if (!BOARD) window.addEventListener('storage', e => { if (e.key === SEEN_KEY || e.key === FRESH_KEY) render(); });
  try { if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => {}); } catch (e) {}
  try { if ('serviceWorker' in navigator && !BOARD && !EMB) navigator.serviceWorker.addEventListener('message', async e => { const k = e.data && e.data.al; if (!k || !DEMO && !uid) return; await loadAlerts(); if (k === 'open' && !sheetOpen()) go('home'); else if (!sheetOpen() && !picking()) render(); }); } catch (e) {}
  if (!DEMO || /[?&]demo\b/.test(location.search)) { setTimeout(checkVersion, 3000); if (!BOARD && !EMB) upLoad(); setInterval(checkVersion, 10 * 60e3); document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') checkVersion(); }); }
  if (!BOARD && !getSeen()) setSeen(new Date().toISOString());
  if (DEMO) { try { S = JSON.parse(localStorage.getItem(KEY)) || SEED(); } catch (e) { S = SEED(); } await (BOARD ? boardStart() : refresh()); if (!BOARD) hpStart(); return; }
  sb = window.supabase.createClient(CFG.supabaseUrl, CFG.anonKey, { auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true }, global: { fetch: authFetch } });
  const { data } = await sb.auth.getSession();
  uid = data.session && data.session.user ? data.session.user.id : null;
  if (BOARD) { await boardStart(); return; }
  if (!data.session && EMB) { embBox(`<div class="warn" id="emblogin">장부앱에 로그인이 안 돼 있어요. 장부앱을 열어 한 번 로그인한 뒤 다시 읽어 주세요.</div><a class="bt" href="./" target="_blank" rel="noopener" style="text-align:center;text-decoration:none">장부앱 열기</a>${embRe}`); return; }
  if (!data.session) {
    $('app').innerHTML = `<section class="cd login"><b style="font-size:18px">로그인</b><div class="lb">업무비서와 같은 계정이에요. 메일로 받은 링크를 이 기기에서 열면 로그인돼요.</div>
    <label for="em" class="lb">이메일</label><input id="em" type="email" autocomplete="email"><button class="bt bp" data-a="login">로그인 링크 받기</button><div class="lb" id="lmsg" role="status"></div></section>`;
    if (standalone()) $('lmsg').textContent = '메일 링크가 Chrome에서 열리면 거기서 로그인된 뒤 이 앱으로 돌아오세요. 앱이 저절로 다시 확인해요.';
    sb.auth.onAuthStateChange((ev, s) => { if (s) location.reload(); });
    document.addEventListener('visibilitychange', async () => { if (document.visibilityState !== 'visible') return; const r = await sb.auth.getSession(); if (r.data && r.data.session) location.reload(); });
    return;
  }
  sb.auth.onAuthStateChange(ev => { if (ev === 'TOKEN_REFRESHED') { TOKOFF = 0; if (SERVER === 'err') signal(); } });   // 로그인을 새로 받는 순간 못 읽은 화면을 다시(콜백 안에서 sb 를 부르지 않음)
  if (EMB) embBase();
  await runImport(true);
  listenTasks();
  if (EMB) return;
  hpStart();
  setInterval(() => { if (document.visibilityState !== 'hidden') autoImport(); }, POLL_MS);
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && Date.now() - lastAuto > BACK_MS) autoImport(); });
})();
function listenTasks() {
  // 업무비서 승인 = tasks 에 새 줄(또는 갱신). 내 것만, 출고·생산만 신호로 씀. 가져오기 자체는 서버 함수가 내 것만 처리.
  sb.channel('ledger-' + uid).on('postgres_changes', { event: '*', schema: 'public', table: 'tasks', filter: 'owner_id=eq.' + uid }, p => {
    if (p.eventType === 'DELETE') return;
    const r = p.new || {};
    if (r.owner_id && r.owner_id !== uid) return;
    if (r.category && !['출고', '생산'].includes(r.category)) return;
    if (EMB) { if (String(r.id) === EMB) embNew(r); return; }
    signal();
  }).subscribe(st => {
    const was = RT;
    RT = st === 'SUBSCRIBED' ? 'on' : (st === 'CHANNEL_ERROR' || st === 'TIMED_OUT' || st === 'CLOSED') ? 'off' : RT;
    if (st === 'SUBSCRIBED' && rtOnce && was !== 'on') signal();   // 다시 붙으면 끊긴 사이 놓친 것 확인
    if (st === 'SUBSCRIBED') rtOnce = true;
    if (was !== RT && TAB === 'settings') render();
  });
}
}
