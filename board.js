/* 윈도우 출고 대시보드(설계 80). 보기만: 자료 읽기와 셈은 app.js, 여기는 그리기만. 서버로 쓰는 것은 app.js 의 authFetch 가 막음 */
{
const B = window.LEDGER_BOARD = {}, $ = id => document.getElementById(id), FKEY = 'ledger_board_factory';
const PEEK_MS = 30e3, IDLE_MS = 600e3, STALE_MS = 300e3, DAY_MAX = 8, MINI_MAX = 6, TODO_MAX = 6;
const MINI = window.matchMedia('(max-width:759px),(max-height:479px)');
let PT = 0, F = '전체', sel = null, open = false, more = {}, peek = null, touched = 0, last = '', now = () => Date.now();
try { F = localStorage.getItem(FKEY) || F; } catch (e) {}

const WD = '일월화수목금토', wd = s => WD[new Date(s + 'T00:00:00Z').getUTCDay()], md = s => `${+s.slice(5, 7)}/${+s.slice(8)}(${wd(s)})`;
const kst = t => new Date(t + 9 * 3600e3).toISOString(), hm = t => { const [h, m] = kst(t).slice(11, 16).split(':').map(Number); return `${h < 12 ? '오전' : '오후'} ${h % 12 || 12}시${m ? ` ${m}분` : ''}`; }, at = t => (kst(t).slice(0, 10) === B.kstToday() ? '' : md(kst(t).slice(0, 10)) + ' ') + kst(t).slice(11, 16);
const pc = f => ({ f1: 'dj', f2: 'gj' })[B.facTone(f)] || '', see = j => F === '전체' || !j.factory || j.factory === F;   // 공장이 빈 건은 어느 쪽에서도 보임
const siteOf = j => j.site_name || String(j.dest_addr || '').split(' ').slice(0, 2).join(' ') || '현장 미정', tons = l => B.tonSum(Array.isArray(l) ? l : [l]), ton = l => { const n = tons(l); return n ? B.tonsText(n) : ''; };
const badge = j => { const x = B.carOf(j); return `<span class="b ${x.c}">${B.esc(x.t)}</span>`; };
const carRow = j => (B.D.cars && B.D.cars.by[j.task_id]) || null, plts = j => { const l = (j.items || []).filter(i => !['말', '세트'].includes(i.unit)); return l.length && l.every(i => Number(i.pallets) > 0) ? l.reduce((a, i) => a + Number(i.pallets), 0) : 0; };
const split = l => F !== '전체' ? `<span class="${pc(F)}">${B.esc(F)}</span>` : B.dashFacs().map(f => `<span class="${pc(f)}">${B.esc(f)} ${l.filter(j => j.factory === f).length}</span>`).concat(l.some(j => !B.dashFacs().includes(j.factory)) ? [`공장 미정 ${l.filter(j => !B.dashFacs().includes(j.factory)).length}`] : []).join(' · ');
const ORDER = ['다시', '전', '확인', '요청'], ord = j => { const i = ORDER.indexOf(B.carOf(j).k); return i < 0 ? 9 : i; };
const onDay = (J, d) => J.filter(j => j.load_date === d).sort((a, b) => ord(a) - ord(b) || (a.arrive_date || '9').localeCompare(b.arrive_date || '9') || B.arriveMin(a) - B.arriveMin(b));
const arrive = j => `${j.arrive_date ? (j.arrive_date === j.load_date ? '' : md(j.arrive_date) + ' ') : '도착일 미정 '}${B.esc(j.arrive_time || '시간 없음')} 도착`;

/** 한 번 그릴 자료 모음 */
function model() {
  const D = B.D, T = B.kstToday(), J = D.jobs.filter(see), first = B.firstJobs(J), A = B.carAhead(J), k = A.map(j => B.carOf(j).k), n = (...w) => k.filter(x => w.includes(x)).length;
  const end = B.addDay(T, 5), R = B.hsCalc(), rows = R && R.rows ? Object.entries(R.rows).flatMap(([c, l]) => l.map(x => ({ ...x, c }))).filter(x => (x.now || x.go || x.late || x.ask) && (F === '전체' || !x.f || x.f === F)) : [];
  return { T, J, first, today: onDay(J, T), soon: J.filter(j => j.load_date > T && j.load_date <= end), far: J.filter(j => j.load_date > end).length, nod: J.filter(j => !j.load_date).length, wait: n('전', '다시'), ask: n('요청'), look: n('확인'), dead: n('불가'), noCar: A.length > 0 && n('불가') === A.length,
    waitToday: A.filter(j => j.load_date === T && ['전', '다시'].includes(B.carOf(j).k)).length, R, rows, short: rows.filter(x => x.short), stk: stockState(R), makes: B.BL.make.filter(m => F === '전체' || !m.fs.length || m.fs.includes(F)) };
}
function stockState(R) {   // {bad: 못 읽은 까닭들, wait: 읽는 중, at: 가장 오래된 장부의 저장 때, late: 장부에 없는 출고, no: 안 뺀 출고}
  const bad = [], ats = []; let wait = false;
  if (!B.SK.list) { if (B.SK.err) bad.push(`생산일보를 못 읽음 · ${B.SK.err}`); else wait = true; }
  else B.hsTags().forEach(([c, t]) => { const { b } = B.skFind(t), nm = (B.bxCos().find(x => x[0] === c) || ['', ''])[1], m = B.hsBook(t);
    if (!b || !b.has) bad.push(`${nm} 생산일보를 못 읽음 · ${(b && b.why) || '노트북이 아직 안 올렸어요'}`); else { if (b.file_at) ats.push(Date.parse(b.file_at)); if (!m) { const e = B.bookErr(t); if (e) bad.push(`${nm} 생산일보를 못 읽음 · ${e}`); else wait = true; } } });
  if (B.NM.st === 'err') bad.push(`제품 이름표를 못 읽음 · ${B.NM.err}`); if (R && R.err) bad.push(`남을 양을 셈하지 못함 · ${R.err}`);
  if (B.SK.list && B.SK.err) bad.push('새로 저장했는지 확인하지 못했어요');
  return { bad, wait: wait || !bad.length && !(R && R.rows), at: ats.length ? Math.min(...ats) : 0, late: R && R.rows ? R.late.length : 0, no: R && R.rows ? R.ask.length + R.lost.length : 0, ok: !!(R && R.rows) };
}
const nowBox = M => { const f = M.first.l[0], note = M.first.note;
  return f ? `<button class="now" data-b="job" data-v="${B.esc(f.j.id)}"><span class="k">${f.j.load_date === M.T ? '지금 먼저 할 일' : `${md(f.j.load_date)} 상차 전까지 할 일`}</span><b>${B.esc(siteOf(f.j))} · ${B.esc(f.t)}</b><span>${B.esc(f.w)}${M.first.l.length > 1 ? ` · 그 밖에 ${M.first.l.length - 1}건` : ''}${note ? ` · ${note}` : ''}</span></button>`
    : `<div class="now"><span class="k">지금 먼저 할 일</span><b>${note || '급한 일이 없습니다'}</b></div>`; };
const num = (n, u, s = '') => `<p class="v">${n}<small>${u}${s ? ' ' + s : ''}</small></p>`, non = t => `<p class="v q">${t}</p>`;
const stockNum = M => M.stk.ok ? `<p class="v ${M.short.length ? 'red' : ''}">${M.short.length}<small>개 제품</small></p>` : non(M.stk.wait ? '읽는 중' : '확인 불가');
const lap = () => B.laptop() === 'off';

function syncHtml(M) {
  const D = B.D, carBad = !D.cars || D.cars.bad.length;
  return `<span>장부앱 <b>${B.BL.at ? at(B.BL.at) : '-'}</b></span><span class="${carBad ? 'bad' : ''}">업무비서 <b>${carBad ? '배차 확인 불가' : at(B.BL.carAt)}</b></span><span class="${lap() || M.stk.bad.length ? 'bad' : ''}">재고 <b>${M.stk.at ? at(M.stk.at) + ' 장부' : M.stk.wait ? '읽는 중' : '확인 불가'}${lap() ? ' · 노트북 꺼짐' : ''}</b></span>`;
}
function card(j) {
  const x = carRow(j), p = plts(j);
  return `<button class="c ${B.facTone(j.factory)}" data-b="job" data-v="${B.esc(j.id)}" aria-pressed="${String(sel) === String(j.id)}"><span class="r"><b class="${pc(j.factory)}">${B.esc(j.factory || '공장 미정')} ${B.esc(j.ship_type || '')}</b>${badge(j)}</span><strong>${B.esc(siteOf(j))} ${ton(j)}</strong><p>${(j.items || []).map(i => B.esc(B.qtyName(i))).join(', ') || '품목 없음'}</p>${p || x ? `<p>${[p ? `${p}빠렛` : '', x ? `차 ${x.need}대` : ''].filter(Boolean).join(' · ')}</p>` : ''}<p>${arrive(j)}</p></button>`;
}
function week(M) {
  return [0, 1, 2, 3, 4, 5].map(i => { const d = B.addDay(M.T, i), q = i ? onDay(M.J, d) : M.today, all = more[d], cut = all ? q : q.slice(0, DAY_MAX);
    return `<div class="day ${i ? i === 1 ? 'n' : '' : 't'}"><h3>${i ? md(d) : `<em>오늘 ${md(d)}</em>`}<span>${q.length ? `${q.length}건 ${ton(q)}` : ''}</span></h3><div class="cs">${cut.map(card).join('') || '<p class="none">상차 없음</p>'}${q.length > DAY_MAX ? `<button class="more" data-b="more" data-v="${d}">${all ? '접기' : `+${q.length - DAY_MAX}건 더`}</button>` : ''}</div></div>`; }).join('');
}
function steps(j) {   // [이름, 됐는지, 덧붙일 말]
  const c = B.carOf(j), s = B.D.outsErr ? '확인 불가' : B.slipSt(j), p = B.D.putsBad ? ['', '장부 확인 불가'] : B.putChip(j), test = B.putMode(j) === '시험';
  return [['발주', true, ''], ['배차', c.k === '확정', c.k === '확정' ? '' : c.t.replace('배차 ', '')], ['출고증', s === '보냄', s === '보냄' ? '' : s === '전부터' ? '기록 없음' : s], ['장부', !!p && p[0] === 'ok', p ? p[0] === 'ok' ? '' : p[1].replace('장부 ', '') : test ? '시험 중' : '아직']];
}
function detail(j) {
  if (!j) return '<h2>출고 건</h2><p class="none">보일 건이 없습니다.</p>';
  const st = steps(j), nx = st.findIndex(s => !s[1]), c = B.carOf(j), x = carRow(j), P = peek && peek.id === String(j.id) ? peek : null, v = P && P.data, dash = t => B.esc(t || '적힌 것 없음');
  return `<h2>${B.esc(siteOf(j))} <span class="${pc(j.factory)}">${B.esc(j.factory || '공장 미정')}</span></h2><ul class="st">${st.map((s, i) => `<li class="${s[1] ? 'y' : i === nx ? 'x' : ''}">${s[0]}${s[2] ? `<br>${B.esc(s[2])}` : ''}</li>`).join('')}</ul><dl>
  <dt>제품</dt><dd>${(j.items || []).map(i => `<b>${B.esc(B.qtyName(i))}</b>${[i.pallets ? `${i.pallets}빠렛` : '', i.lid_color].filter(Boolean).length ? ` (${B.esc([i.pallets ? `${i.pallets}빠렛` : '', i.lid_color].filter(Boolean).join(', '))})` : ''}`).join('<br>') || '품목 없음'}</dd>
  <dt>상차</dt><dd>${j.load_date ? md(j.load_date) : '날짜 미정'}${j.ship_type ? ` · ${B.esc(j.ship_type)}` : ''}</dd>${j.load_time ? `<dt>상차 시각</dt><dd>${B.esc(j.load_time)}</dd>` : ''}<dt>도착</dt><dd>${j.arrive_date ? md(j.arrive_date) : '날짜 미정'} ${B.esc(j.arrive_time || '시간 없음')}</dd>
  <dt>차량</dt><dd>${B.esc(c.t)}${x ? ` · ${x.need}대 필요` : ''}${c.why ? `<br><span class="note">${B.esc(c.why)}</span>` : ''}</dd><dt>회사</dt><dd>${B.esc(j.company || '회사 미정')}</dd><dt>출고번호</dt><dd>${B.esc(j.ship_no || '아직 없음')}</dd>${j.invoice_note ? `<dt>송장 표기</dt><dd>${B.esc(j.invoice_note)}</dd>` : ''}</dl>
  <div class="pk">${v ? `<dl><dt>도착지</dt><dd>${dash(v.addr)}</dd><dt>받는 분</dt><dd>${dash([v.who, v.tel].filter(Boolean).join(' '))}</dd><dt>기사</dt><dd>${v.cars == null ? '못 읽었어요' : v.cars.map(y => B.esc([y.plate, y.driver, y.phone].filter(Boolean).join(' · '))).join('<br>') || '붙은 차 없음'}</dd>${v.note ? `<dt>메모</dt><dd>${B.esc(v.note)}</dd>` : ''}</dl><div><button class="lk" data-b="hide">가리기</button> <span class="note">30초 뒤 저절로 가려져요</span></div>`
    : `<div><button class="lk" data-b="peek" ${P && P.busy ? 'disabled' : ''}>${P && P.busy ? '읽는 중…' : '보기'}</button> <span class="note">${P && P.err ? `못 읽었어요 · ${B.esc(P.err)}` : '주소, 받는 분, 전화, 기사, 차량번호, 메모는 가려 두었어요'}</span></div>`}</div>`;
}
function stock(M) {   // 회사마다 표 하나, 제품마다 한 줄, 공장을 나란히. 큰 숫자 = 남을 양(12/31 준이 고른 모양). 움직임이 없는 제품은 접어 둠
  const N = B.bxN, fs = F === '전체' ? B.dashFacs() : [F], live = x => x.short || x.ask || x.go || x.late, all = g => [...Object.values(g.at || {}).flat(), ...(g.etc || []), ...(g.wet || [])], rk = g => all(g).some(x => x.short) ? 0 : all(g).some(x => x.ask) ? 1 : 2;
  const G = Object.fromEntries(B.hsTags().map(([c]) => { const g = B.hsGroup(M.rows.filter(x => x.c === c), fs); return [c, [...g.dry, ...g.wet.map(x => ({ name: x.name, wet: [x] }))]]; })), flat = Object.values(G).flat(), rest = flat.filter(g => !all(g).some(live)).length;
  const val = x => { const sub = [x.go || x.late ? `재고 ${N(x.now)}` : '', x.go ? `나갈 것 ${N(x.go)}` : '', x.late ? `<em>장부에 없는 출고 ${N(x.late)}</em>` : '', x.ask ? `<em>확인 필요 ${N(x.ask)}(안 뺌)</em>` : ''].filter(Boolean).join(' · '); return `<b class="sv ${x.short ? 'red' : ''}">${N(x.left)}<small>${x.u}</small></b>${x.short ? ' <span class="b rd">부족</span>' : ''}${sub ? `<span class="ss">${sub}</span>` : ''}`; };
  const row = g => `<tr><th scope="row">${B.esc(g.name)}${(g.etc || []).map(x => `<span class="ss">${B.esc(x.f)} ${N(x.left)}${x.u}</span>`).join('')}</th>${g.wet ? `<td colspan="${fs.length}">${g.wet.map(val).join('<br>')}</td>` : fs.map(f => `<td>${g.at[f].map(val).join('<br>') || '-'}</td>`).join('')}</tr>`;
  const tbl = ([c, t]) => { const l = G[c].filter(g => more.stk || all(g).some(live)).sort((a, b) => rk(a) - rk(b)), { b } = B.skFind(t), nm = (B.bxCos().find(x => x[0] === c) || ['', ''])[1]; if (!B.hsBook(t)) return '';
    return `<table class="sk"><thead><tr><th scope="col">${B.esc(nm)} <span class="note">${b && b.file_at ? at(Date.parse(b.file_at)) + ' 장부' : ''}</span></th>${fs.map(f => `<th scope="col" class="${pc(f)}">${B.esc(f)}</th>`).join('')}</tr></thead><tbody>${l.map(row).join('') || `<tr><td colspan="${fs.length + 1}" class="note">나갈 것이 있는 제품이 없습니다</td></tr>`}</tbody></table>`; };
  return `<div class="hd"><h2>제품 재고</h2><span class="note">큰 숫자는 남을 양(재고에서 나갈 것을 뺀 것). 앞으로 생산할 것은 안 더했어요</span></div>${lap() ? `<p class="warn">노트북이 꺼져 있어 ${M.stk.at ? at(M.stk.at) + '까지의' : '앞서 올린'} 장부 기준이에요</p>` : ''}${M.stk.bad.map(t => `<p class="warn">${B.esc(t)} <button class="lk" data-b="stkre">다시</button></p>`).join('')}${M.stk.no ? `<p class="warn">어느 재고인지 몰라 안 뺀 출고 ${M.stk.no}건 · 장부앱 홈에서 볼 수 있어요</p>` : ''}${M.stk.wait ? '<p class="none">생산일보를 읽는 중…</p>' : ''}
  ${M.stk.ok ? B.hsTags().map(tbl).join('') : ''}${M.stk.ok && rest > 0 ? `<button class="more" style="margin-top:8px" data-b="more" data-v="stk">${more.stk ? '접기' : `움직임이 없는 ${rest}개 제품도 보기`}</button>` : ''}`;
}
function todo(M) {
  const l = M.first.l, cut = more.todo ? l : l.slice(0, TODO_MAX);
  return `<h2>챙길 일 ${l.length}건</h2>${M.first.note ? `<p class="warn">${M.first.note}</p>` : ''}<div class="td" style="margin-top:8px">${cut.map(x => `<button class="li" data-b="job" data-v="${B.esc(x.j.id)}"><b>${x.j.load_date === M.T ? '오늘' : md(x.j.load_date)}</b><span>${B.esc(siteOf(x.j))} · ${B.esc(x.t)}<small>${B.esc(x.j.factory || '공장 미정')} ${ton(x.j)} · ${B.esc(x.w)}</small></span></button>`).join('') || '<p class="none">없음</p>'}</div>${l.length > TODO_MAX ? `<button class="more" data-b="more" data-v="todo">${more.todo ? '접기' : `그 밖에 ${l.length - TODO_MAX}건`}</button>` : ''}
  <h2 class="sp">생산 예정</h2>${B.BL.makeBad ? '<p class="warn">생산 예정을 못 읽었어요</p>' : `<ul class="td">${M.makes.map(m => `<li><b>${m.day === M.T ? '오늘' : md(m.day)}</b><span>${B.esc(m.name)} ${m.fs.map(f => `<span class="${pc(f)}">${B.esc(f)}</span>`).join(' ')}</span></li>`).join('') || '<li><span></span><span>없음</span></li>'}</ul><p class="note">통화와 문자에서 나온 날짜예요. 재고에는 안 더했어요</p>`}`;
}
// 창 크기·자리(앱 창일 때만): 크롬이 --app 창의 자리를 안 기억하는 때가 있어 직접 적어 둠. 작은 모양과 큰 모양을 따로
const APPWIN = window.matchMedia('(display-mode: standalone)').matches, WKEY = 'ledger_board_window', wget = () => { try { return JSON.parse(localStorage.getItem(WKEY)) || {}; } catch (e) { return {}; } };
const box4 = () => [screenX, screenY, outerWidth, outerHeight], okBox = b => Array.isArray(b) && b.length === 4 && b.every(Number.isFinite) && b[2] >= 200 && b[3] >= 200 && b[0] > -20000 && b[1] > -20000;
function wsave() { if (!APPWIN || document.visibilityState === 'hidden') return; const b = box4(), w = wget(), k = MINI.matches ? 'mini' : 'full'; if (!okBox(b) || w.last === k && String(w[k]) === String(b)) return; try { localStorage.setItem(WKEY, JSON.stringify({ ...w, [k]: b, last: k })); } catch (e) {} }
function wput(b) { if (!okBox(b)) return; try { window.resizeTo(b[2], b[3]); window.moveTo(b[0], b[1]); } catch (e) {} }
function wswap() {   // [작게]/[크게]: 전에 쓰던 자리로, 처음이면 오른쪽 위를 그대로 두고 크기만
  wsave(); const w = wget(), to = MINI.matches ? 'full' : 'mini', [x, y, ow] = box4(), W = to === 'mini' ? 400 : Math.min(1600, screen.availWidth), H = to === 'mini' ? 680 : Math.min(1040, screen.availHeight), L = screen.availLeft || 0, T = screen.availTop || 0;
  wput(okBox(w[to]) ? w[to] : [Math.max(L, Math.min(x + ow - W, L + screen.availWidth - W)), Math.max(T, Math.min(y, T + screen.availHeight - H)), W, H]);
}
const SWAP = () => APPWIN ? `<button class="lk" data-b="swap">${MINI.matches ? '크게' : '작게'}</button>` : '';
const LINKS = () => `<a class="lk" href="./" target="_blank" rel="noopener">장부앱</a><a class="lk" href="${B.biseo}" target="_blank" rel="noopener">업무비서</a>${SWAP()}`;
function full(M) {
  const d = M.T, j = B.D.jobs.find(x => String(x.id) === String(sel)), carSub = [`오늘 상차 ${M.waitToday}건`, M.ask ? `답 없음 ${M.ask}` : '', M.look ? `차 확인 ${M.look}` : '', M.dead ? `확인 불가 ${M.dead}` : ''].filter(Boolean).join(' · ');
  return `<header><div class="w"><h1>${+d.slice(5, 7)}월 ${+d.slice(8)}일 ${wd(d)}요일</h1><span class="clock">${hm(now())}</span><div class="seg" role="group" aria-label="공장 고르기">${['전체', ...B.dashFacs()].map(x => `<button data-b="fac" data-v="${B.esc(x)}" aria-pressed="${F === x}">${B.esc(x)}</button>`).join('')}</div><div class="sync">${syncHtml(M)}${LINKS()}</div></div></header>
  <div class="top">${nowBox(M)}<div><p class="k">오늘 상차</p>${num(M.today.length, '건', ton(M.today))}<p>${split(M.today)}</p></div><div><p class="k">내일부터 5일 상차</p>${num(M.soon.length, '건', ton(M.soon))}<p>${split(M.soon)}</p></div>
  <div><p class="k">배차 전</p>${M.noCar ? non('확인 불가') : num(M.wait, '건')}<p>${M.noCar ? '업무비서 배차를 못 읽었어요' : carSub}</p></div><div><p class="k">재고 부족</p>${stockNum(M)}<p>${M.stk.ok ? M.stk.bad.length ? '일부 장부를 못 읽었어요' : `안 뺀 출고 ${M.stk.no}건` : ''}</p></div></div>
  <section><div class="w"><div class="hd"><h2>오늘부터 6일 상차</h2><span class="note">카드를 누르면 아래에 자세히 나옵니다. ${B.dashFacs().map(f => `<span class="${pc(f)}">${{ f1: '파랑', f2: '분홍' }[B.facTone(f)] || ''}은 ${B.esc(f)}</span>`).join(', ')}${M.far ? ` · 그 뒤 상차 ${M.far}건` : ''}${M.nod ? ` · 상차일이 빈 건 ${M.nod}건` : ''}</span></div><div class="week">${week(M)}</div></div></section>
  <section class="low"><div class="w three"><div>${detail(j)}</div><div>${stock(M)}</div><div>${todo(M)}</div></div></section>`;
}
function mini(M) {
  const d = M.T, j = open && B.D.jobs.find(x => String(x.id) === String(sel)), nx = M.today.length ? null : M.J.filter(x => x.load_date > d).map(x => x.load_date).sort()[0], L = nx ? onDay(M.J, nx) : M.today, bad = lap() || M.stk.bad.length || !B.D.cars || B.D.cars.bad.length;
  const head = `<div class="mh"><h1>${md(d)}</h1><span class="clock">${hm(now())}</span><span class="note" style="margin-inline-start:auto">${B.BL.at ? at(B.BL.at) + ' 읽음' : ''}</span>${SWAP()}</div>${F !== '전체' ? `<p class="note"><span class="${pc(F)}">${B.esc(F)}</span>만 보는 중 <button class="lk" data-b="fac" data-v="전체">전체 보기</button></p>` : ''}`;
  if (j) return `<div class="mini">${head}<div><button class="lk" data-b="back">‹ 돌아가기</button></div><div class="box">${detail(j)}</div></div>`;
  return `<div class="mini">${head}${nowBox(M)}
  <div class="box"><div class="tw"><span class="k">${nx ? `오늘 상차 없음 · 다음은 ${md(nx)}` : '오늘 상차'}</span><span class="note">${L.length ? split(L) : ''}</span></div><p class="n">${L.length}<small>건 ${ton(L)}</small></p><ul class="ml">${L.slice(0, more.mini ? 99 : MINI_MAX).map(x => `<li><button data-b="job" data-v="${B.esc(x.id)}"><span><i class="${B.facTone(x.factory)}"></i>${B.esc(siteOf(x))} ${ton(x)}</span>${badge(x)}</button></li>`).join('')}</ul>${L.length > MINI_MAX ? `<button class="more" data-b="more" data-v="mini">${more.mini ? '접기' : `+${L.length - MINI_MAX}건 더`}</button>` : ''}</div>
  <div class="two"><div class="box"><span class="k">배차 전</span><p class="n">${M.noCar ? '<small>확인 불가</small>' : `${M.wait}<small>건</small>`}</p><span class="note">${[M.ask ? `답 없음 ${M.ask}` : '', M.look ? `차 확인 ${M.look}` : '', !M.noCar && M.dead ? `확인 불가 ${M.dead}` : ''].filter(Boolean).join(' · ') || (M.wait ? `오늘 ${M.waitToday}건` : '')}</span></div>
  <div class="box"><span class="k">재고 부족</span><p class="n ${M.short.length ? 'red' : ''}">${M.stk.ok ? `${M.short.length}<small>개</small>` : `<small>${M.stk.wait ? '읽는 중' : '확인 불가'}</small>`}</p><span class="note">${M.short.slice(0, 4).map(x => `${B.esc(x.name)} ${B.bxN(-x.left)}${x.u}`).join('<br>')}${M.short.length > 4 ? `<br>그 밖에 ${M.short.length - 4}개` : ''}</span></div></div>
  ${bad ? `<p class="warn">${[!B.D.cars || B.D.cars.bad.length ? '배차를 못 읽은 건이 있어요' : '', lap() ? `노트북 꺼짐, 재고는 ${M.stk.at ? at(M.stk.at) : '앞서 올린'} 장부 기준` : '', M.stk.bad[0] && !lap() ? B.esc(M.stk.bad[0]) : ''].filter(Boolean).join(' · ')}</p>` : ''}</div>`;
}
function page() {
  const L = B.BL;
  if (L.out) { drop(); sel = null; }
  if (L.out) return `<div class="big0"><h2>로그인이 풀렸어요</h2><p>장부앱을 열어 로그인하면 여기도 저절로 이어져요.</p><a class="lk" href="./" target="_blank" rel="noopener">장부앱 열기</a></div>`;
  if (!L.at) return L.err ? `<div class="big0"><h2 class="red">출고 자료를 못 읽었어요</h2><p>${B.esc(L.err)}</p><button class="lk" data-b="re">다시</button></div>` : '<div class="big0"><p>불러오는 중…</p></div>';
  const M = model(), stale = L.err || now() - L.at > STALE_MS || now() < L.at - 60e3, load = L.busy && !L.err, was = `${at(L.at)} 내용`;
  if (sel == null || !B.D.jobs.some(j => String(j.id) === String(sel) && see(j))) { const f = M.first.l[0] || { j: M.today[0] || M.J.filter(j => j.load_date > M.T).sort((a, b) => a.load_date.localeCompare(b.load_date))[0] }; sel = f.j ? f.j.id : null; if (peek) drop(); }
  const ban = stale ? `<div class="ban ${load ? 'wait' : ''}" role="alert">${load ? `새로 읽는 중이에요. 아래는 ${was}이에요` : `새로 못 읽고 있어요. 아래는 ${was}이에요 <span style="font-weight:400">${B.esc(L.err || '')}</span> <button class="lk" data-b="re">다시</button>`}</div>` : '';
  return `${ban}<div class="${stale ? 'old' : ''}">${MINI.matches ? mini(M) : full(M)}</div>`;
}
function draw() {   // 바뀐 때만 갈아 끼움. 누르던 자리(키보드)와 스크롤은 그대로
  if (!B.D) return; if (peek && peek.until && now() >= peek.until) drop(); const v = B.ver(), box = $('b'); if (v && !peek && fresh(v)) return;
  const h = page(); if (h === last) return; last = h;
  const f = document.activeElement, k = f && box.contains(f) && f.dataset ? [f.dataset.b, f.dataset.v] : null, y = window.scrollY; box.innerHTML = h;
  if (k && k[0]) { const e = [...box.querySelectorAll('[data-b]')].find(x => x.dataset.b === k[0] && x.dataset.v === k[1]); if (e) e.focus({ preventScroll: true }); } if (window.scrollY !== y) window.scrollTo(0, y);
}
function fresh(v) {   // 새 판: 적는 칸이 없으니 저절로 새로 고침. 새 파일이 아직 안 퍼졌으면 되풀이하지 않게 30분에 한 번만
  try { const [w, t] = JSON.parse(sessionStorage.getItem('ledger_board_ver') || '["",0]'); if (w === v && now() - t < 30 * 60e3) return false; sessionStorage.setItem('ledger_board_ver', JSON.stringify([v, now()])); } catch (e) { return false; }
  location.reload(); return true;
}
const drop = () => { clearTimeout(PT); peek = null; };
async function look() {
  const p = peek = { id: String(sel), busy: true }; draw();
  try { const d = await B.peek(p.id); if (peek !== p) return; p.data = d; } catch (e) { if (peek !== p) return; p.err = (e && e.message) || String(e); }
  p.busy = false; if (p.data) p.until = now() + PEEK_MS; if (p.data) PT = setTimeout(() => { if (peek === p) { drop(); draw(); } }, PEEK_MS); draw();
}
document.addEventListener('click', e => {
  const b = e.target.closest && e.target.closest('[data-b]'); if (!b || !B.D) return; const a = b.dataset.b, v = b.dataset.v; touched = now();
  if (a === 'job') { if (String(sel) !== v) drop(); sel = v; open = true; }
  else if (a === 'back') { open = false; drop(); }
  else if (a === 'fac') { F = v; try { localStorage.setItem(FKEY, v); } catch (x) {} }
  else if (a === 'more') more[v] = !more[v];
  else if (a === 'peek') { look(); return; }
  else if (a === 'hide') drop();
  else if (a === 're') { B.load(); }
  else if (a === 'swap') { wswap(); return; }
  else if (a === 'stkre') { B.hsClick('hsre'); }
  draw();
});
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') { drop(); draw(); } });
Object.assign(B, { draw, start() {
  if (F !== '전체' && !B.dashFacs().includes(F)) F = '전체'; MINI.addEventListener('change', draw); if (APPWIN) { const w = wget(), b = w[w.last]; if (okBox(b) && String(b) !== String(box4())) wput(b); let t = 0; window.addEventListener('resize', () => { clearTimeout(t); t = setTimeout(wsave, 500); }); }
  setInterval(() => { if (document.visibilityState === 'hidden') return; wsave(); if (touched && now() - touched > IDLE_MS) { touched = 0; sel = null; open = false; more = {}; drop(); } draw(); }, 5e3);   // 시계, 자정, 10분 동안 안 누르면 처음 모습으로
} });
}
