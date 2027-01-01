/* 엑셀 파일에서 한 시트를 읽어 붙여넣을 표로 만듦(설계 71). 값만 읽고 식은 안 넣음. 화면 코드 없음: 시험은 tests/xlread.test.js */
(function (root) {
  'use strict';
  const un = s => String(s).replace(/&(?:#x([0-9a-f]+)|#(\d+)|(lt|gt|amp|quot|apos));/gi, (_, h, d, n) => h ? String.fromCodePoint(parseInt(h, 16)) : d ? String.fromCodePoint(+d) : { lt: '<', gt: '>', amp: '&', quot: '"', apos: "'" }[n.toLowerCase()]);
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const at = s => { const o = {}; for (const m of String(s || '').matchAll(/([\w:]+)="([^"]*)"/g)) o[m[1]] = un(m[2]); return o; };
  const texts = s => [...String(s || '').replace(/<rPh\b[\s\S]*?<\/rPh>/g, '').matchAll(/<t\b[^>]*?(?:\/>|>([\s\S]*?)<\/t>)/g)].map(m => un(m[1] || '')).join('').replace(/_x([0-9A-F]{4})_/g, (_, h) => String.fromCharCode(parseInt(h, 16)));
  const colNo = a => [...a].reduce((n, c) => n * 26 + c.charCodeAt(0) - 64, 0);
  const colName = n => { let s = ''; for (; n; n = (n - 1 - (n - 1) % 26) / 26) s = String.fromCharCode(65 + (n - 1) % 26) + s; return s; };
  const pos = ref => { const m = /^\$?([A-Z]+)\$?(\d+)$/.exec(ref); return m && { c: colNo(m[1]), r: +m[2] }; };
  const yes = v => v === '1' || v === 'true';

  // ---- 서식 ----
  const BUILTIN = { 0: 'General', 1: '0', 2: '0.00', 3: '#,##0', 4: '#,##0.00', 9: '0%', 10: '0.00%', 11: '0.00E+00', 14: 'yyyy-mm-dd', 15: 'd-mmm-yy', 16: 'd-mmm', 17: 'mmm-yy', 18: 'h:mm AM/PM', 19: 'h:mm:ss AM/PM', 20: 'h:mm', 21: 'h:mm:ss', 22: 'yyyy-mm-dd h:mm', 37: '#,##0', 38: '#,##0', 39: '#,##0.00', 40: '#,##0.00', 41: '_-* #,##0_-;-* #,##0_-;_-* "-"_-;_-@_-', 42: '#,##0', 43: '_-* #,##0.00_-;-* #,##0.00_-;_-* "-"??_-;_-@_-', 44: '#,##0.00', 45: 'mm:ss', 46: '[h]:mm:ss', 47: 'mm:ss.0', 49: '@' };
  const bare = f => f.replace(/"[^"]*"|\\.|_.|\*.|\[(?!h|m|s)[^\]]*\]/gi, '');
  const kindOf = f => { const b = bare(f.split(';')[0]); return b.trim() === '@' ? 'text' : /[ymdhs]/i.test(b.replace(/general/gi, '')) ? (/[yd]/i.test(b) || (/m/i.test(b) && !/[hs]/i.test(b)) ? (/[hs]/i.test(b) ? 'both' : 'day') : 'time') : 'num'; };
  const z2 = n => String(n).padStart(2, '0');
  const dateOf = (v, y1904) => { const d = new Date(Math.round((v + (y1904 ? 1462 : 0) - 25569 + (!y1904 && v < 60 ? 1 : 0)) * 864e5)); return isNaN(d) ? null : { y: d.getUTCFullYear(), mo: d.getUTCMonth() + 1, d: d.getUTCDate(), h: d.getUTCHours(), mi: d.getUTCMinutes(), s: d.getUTCSeconds(), w: d.getUTCDay() }; };
  const num = v => String(+(+v).toPrecision(15));   // 0.1+0.2 같은 꼬리를 엑셀처럼 15자리에서 자름
  const comma = s => { const [a, b] = s.split('.'); return a.replace(/\B(?=(\d{3})+$)/g, ',') + (b ? '.' + b : ''); };
  /** 엑셀이 화면에 보이는 글에 가깝게: 쉼표·자릿수·퍼센트·붙인 글("말")·날짜 */
  function show(v, f, y1904) {
    const k = kindOf(f); if (k === 'text') return num(v);
    if (k !== 'num') {
      const t = dateOf(v, y1904); if (!t) return num(v); const day = `${t.y}-${z2(t.mo)}-${z2(t.d)}`, clock = `${t.h}:${z2(t.mi)}`;
      if (/F800/i.test(f)) return `${t.y}년 ${t.mo}월 ${t.d}일 ${'일월화수목금토'[t.w]}요일`;
      if (k === 'time') return /\[h/i.test(f) ? `${Math.floor(v * 24 + 1e-9)}:${z2(t.mi)}` : clock;
      if (k === 'day' && /[가-힣]/.test(f)) { let mon = true; return f.split(';')[0].replace(/\[[^\]]*\]/g, '').replace(/"([^"]*)"|\\(.)|_.|\*.|(y+|m+|d+|a{3,4})/gi, (x, q, e, c) => { if (q != null) return q; if (e) return e; if (!c) return ''; const l = c.toLowerCase(), n = l.length; return l[0] === 'y' ? (n > 2 ? t.y : z2(t.y % 100)) : l[0] === 'm' ? (n > 1 ? z2(t.mo) : t.mo) : l[0] === 'a' ? '일월화수목금토'[t.w] + (n > 3 ? '요일' : '') : n > 3 ? '일월화수목금토'[t.w] + '요일' : n > 2 ? '일월화수목금토'[t.w] : n > 1 ? z2(t.d) : t.d; }).trim(); }
      return k === 'both' ? `${day} ${clock}` : day;
    }
    const part = f.split(';'), neg = v < 0 && part.length > 1, p = v === 0 && part.length > 2 ? part[2] : neg ? part[1] : part[0];
    const lit = s => s.replace(/\[[^\]]*\]|_.|\*./g, '').replace(/"([^"]*)"|\\(.)/g, (_, a, b) => a ?? b), core = p.replace(/"[^"]*"|\\.|\[[^\]]*\]|_.|\*./g, x => ' '.repeat(x.length)), m = /general|[#0?][#0?,.]*%?/i.exec(core);
    if (!m) return lit(p).trim() || '';
    let s; if (/general/i.test(m[0])) s = num(neg ? -v : v);
    else {
      const pct = /%/.test(core), dec = (/\.([0#?]+)/.exec(m[0]) || ['', ''])[1], x = Math.abs(v) * (pct ? 100 : 1); s = (+num(x)).toFixed(Math.min(dec.length, 10)); const must = dec.replace(/[#?]+$/, '').length;
      while (s.includes('.') && s.split('.')[1].length > must && /0$/.test(s)) s = s.slice(0, -1); s = s.replace(/\.$/, ''); if (/,/.test(m[0])) s = comma(s); if (pct && !/%$/.test(m[0])) s += ''; if (/%$/.test(m[0])) s += '%'; if (v < 0 && !neg && +s.replace(/[,%]/g, '')) s = '-' + s;
    }
    return (lit(p.slice(0, m.index)) + s + lit(p.slice(m.index + m[0].length))).trim();
  }
  const clr = (a, th) => {   // 색: rgb 또는 테마 색(+밝기)
    if (!a) return ''; const o = at(a); let h = o.rgb ? o.rgb.slice(-6) : o.theme != null ? th[+o.theme] : ''; if (!/^[0-9a-f]{6}$/i.test(h || '')) return '';
    const t = +o.tint || 0; return '#' + [0, 2, 4].map(i => { const x = parseInt(h.slice(i, i + 2), 16); return z2(Math.round(t < 0 ? x * (1 + t) : x + (255 - x) * t).toString(16)); }).join('');
  };
  const kids = (xml, tag, kid) => { const m = new RegExp(`<${tag}\\b[^>]*>([\\s\\S]*?)</${tag}>`).exec(xml); return m ? [...m[1].matchAll(new RegExp(`<${kid}\\b[^>]*?(?:/>|>[\\s\\S]*?</${kid}>)`, 'g'))].map(x => x[0]) : []; };
  function styles(xml, theme) {
    const nm = {}; for (const m of xml.matchAll(/<numFmt\b([^>]*)\/?>/g)) { const a = at(m[1]); nm[a.numFmtId] = a.formatCode; }
    const g = [...String(theme || '').matchAll(/<a:(dk1|lt1|dk2|lt2|accent[1-6])>[\s\S]*?(?:lastClr|srgbClr val)="([0-9A-Fa-f]{6})"/g)].reduce((o, m) => { o[m[1]] = o[m[1]] || m[2]; return o; }, {}), th = ['lt1', 'dk1', 'lt2', 'dk2', 'accent1', 'accent2', 'accent3', 'accent4', 'accent5', 'accent6'].map(k => g[k]);
    const one = (x, re) => (re.exec(x) || [])[1];
    const fonts = kids(xml, 'fonts', 'font').map(x => ({ b: /<b(?:\/>| val="1")/.test(x), i: /<i(?:\/>| val="1")/.test(x), u: /<u[\s/>]/.test(x), c: clr(one(x, /<color\b([^>]*)>/), th), z: +at(one(x, /<sz\b([^>]*)>/)).val || 0, n: at(one(x, /<name\b([^>]*)>/)).val || '' }));
    const fills = kids(xml, 'fills', 'fill').map(x => /patternType="solid"/.test(x) ? clr(one(x, /<fgColor\b([^>]*)>/), th) : '');
    const edge = kids(xml, 'borders', 'border').map(x => ['left', 'right', 'top', 'bottom'].map(k => { const a = one(x, new RegExp(`<${k}\\b([^>]*)>`)), s = at(a).style; return s && s !== 'none' ? `${/medium/i.test(s) ? 'medium' : s === 'thick' ? 'thick' : 'thin'}` : ''; }));
    const wide = { thin: '.5pt solid', medium: '1pt solid', thick: '1.5pt solid' };
    return kids(xml, 'cellXfs', 'xf').map(x => {
      const a = at(/<xf\b([^>]*)/.exec(x)[1]), al = at(one(x, /<alignment\b([^>]*)>/)), f = fonts[+a.fontId || 0] || {}, e = edge[+a.borderId || 0] || [], bg = fills[+a.fillId || 0];
      const css = [f.b && 'font-weight:bold', f.i && 'font-style:italic', f.u && 'text-decoration:underline', f.c && `color:${f.c}`, f.z && `font-size:${f.z}pt`, f.n && `font-family:'${f.n.replace(/[^\w가-힣 -]/g, '')}'`, bg && `background-color:${bg}`, /center|left|right/i.test(al.horizontal || '') && `text-align:${/center/i.test(al.horizontal) ? 'center' : al.horizontal}`, `vertical-align:${{ top: 'top', center: 'middle' }[al.vertical] || 'bottom'}`, ...['left', 'right', 'top', 'bottom'].map((k, i) => e[i] && `border-${k}:${wide[e[i]]} #000`)].filter(Boolean).join(';');
      return { f: nm[a.numFmtId] ?? BUILTIN[a.numFmtId] ?? 'General', css };
    });
  }

  // ---- 파일 ----
  const dec = new TextDecoder();
  function book(files) {   // files = SlipMake.unzip 이 준 [{name, data}]
    const by = new Map(files.map(f => [f.name, f])), get = n => by.has(n) ? dec.decode(by.get(n).data) : '';
    const rels = part => { const i = part.lastIndexOf('/'), d = part.slice(0, i), o = {}; for (const m of get(`${d}/_rels/${part.slice(i + 1)}.rels`).matchAll(/<Relationship\b([^>]*)>/g)) { const a = at(m[1]); let t = a.Target; if (a.TargetMode !== 'External') { const p = t[0] === '/' ? [] : d.split('/'); for (const s of t.replace(/^\//, '').split('/')) s === '..' ? p.pop() : p.push(s); t = p.join('/'); } o[a.Id] = t; } return o; };
    const wb = get('xl/workbook.xml'); if (!wb) throw new Error('엑셀 파일을 읽지 못했어요');
    const r = rels('xl/workbook.xml'), sheets = new Map(); for (const m of wb.matchAll(/<sheet\b([^>]*)>/g)) { const a = at(m[1]); if (r[a['r:id']]) sheets.set(a.name, r[a['r:id']]); }
    let sst = null; const S = () => sst = sst || [...get('xl/sharedStrings.xml').matchAll(/<si\b[^>]*?(?:\/>|>([\s\S]*?)<\/si>)/g)].map(m => texts(m[1]));
    const y1904 = yes(at((/<workbookPr\b([^>]*)>/.exec(wb) || [])[1]).date1904), links = [...wb.matchAll(/<externalReference\b([^>]*)>/g)].map(m => { const p = r[at(m[1])['r:id']], own = p && at((/<externalBook\b([^>]*)>/.exec(get(p)) || [])[1])['r:id'], t = p && rels(p)[own]; let u = t || ''; try { u = decodeURIComponent(u); } catch (e) {} return u.split(/[\\/]/).pop(); });
    const memo = new Map();
    const cells = name => {   // 칸마다 {r, c, s, k: 'n'|'s'|'b'|'e'|'', v, f}
      if (memo.has(name)) return memo.get(name); const part = sheets.get(name); if (!part) return null; const xml = get(part), out = new Map(), hideR = new Set(), hideC = new Set(), width = {};
      for (const m of xml.matchAll(/<col\b([^>]*)>/g)) { const a = at(m[1]); for (let c = +a.min; c <= Math.min(+a.max, 400); c++) { if (yes(a.hidden)) hideC.add(c); if (a.width) width[c] = +a.width; } }
      const body = (/<sheetData\b[^>]*>([\s\S]*?)<\/sheetData>/.exec(xml) || [])[1] || '', high = {};
      for (const m of body.matchAll(/<row\b([^>]*?)(?:\/>|>([\s\S]*?)<\/row>)/g)) {
        const ra = at(m[1]); if (yes(ra.hidden)) hideR.add(+ra.r); if (ra.ht) high[+ra.r] = +ra.ht;
        for (const q of (m[2] || '').matchAll(/<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
          const a = at(q[1]), p = pos(a.r), vm = /<v\b[^>]*>([\s\S]*?)<\/v>/.exec(q[2] || ''), fm = /<f\b([^>]*?)(?:\/>|>([\s\S]*?)<\/f>)/.exec(q[2] || ''), fa = fm ? at(fm[1]) : {}, raw = vm ? un(vm[1]) : '';
          const x = { r: p.r, c: p.c, s: +a.s || 0, k: '', v: '', f: fm ? un(fm[2] || '') || '?' : '' }; if (fa.t === 'shared') x.si = fa.si;   // '?' = 묶음 식의 뒤쪽 칸(식 글이 없음). si = 같은 묶음의 번호
          if (a.t === 's') { x.k = 's'; x.v = S()[+raw] ?? ''; } else if (a.t === 'inlineStr') { x.k = 's'; x.v = texts(q[2]); } else if (a.t === 'str') { x.k = 's'; x.v = raw; } else if (a.t === 'b') { x.k = 'b'; x.v = raw === '1'; } else if (a.t === 'e') { x.k = 'e'; x.v = raw; } else if (a.t === 'd') { x.k = 's'; x.v = raw; } else if (raw !== '') { x.k = 'n'; x.v = +raw; }
          if (x.k === 's' && x.v === '') x.k = ''; out.set(a.r, x);
        }
      }
      const merges = [...xml.matchAll(/<mergeCell\b[^>]*ref="([A-Z]+\d+):([A-Z]+\d+)"/g)].map(m => ({ a: pos(m[1]), b: pos(m[2]) })), usual = +at((/<sheetFormatPr\b([^>]*)>/.exec(xml) || [])[1]).defaultColWidth || 8.4;
      const o = { cells: out, hideR, hideC, width, high, merges, usual }; memo.set(name, o); return o;
    };
    let sty = null; return { names: [...sheets.keys()], links, y1904, cells, styles: () => sty = sty || styles(get('xl/styles.xml'), get([...by.keys()].find(n => /^xl\/theme\//.test(n)) || '')) };
  }
  const LINK = /^\+?'?\[(\d+)\]([^'!]+)'?!(\$?[A-Z]+\$?\d+)$/, SAME = /^\+?(\$?[A-Z]+\$?\d+)(?:([*/])(\d+(?:\.\d+)?))?$/;
  const hits = (f, ref) => { const p = pos(ref); for (const m of f.replace(/"[^"]*"/g, '').matchAll(/(^|[^A-Za-z!\]'])(\$?[A-Z]{1,3}\$?\d+)(?::(\$?[A-Z]{1,3}\$?\d+))?(?![\w(!])/g)) { const a = pos(m[2]), b = m[3] ? pos(m[3]) : a; if (p.c >= Math.min(a.c, b.c) && p.c <= Math.max(a.c, b.c) && p.r >= Math.min(a.r, b.r) && p.r <= Math.max(a.r, b.r)) return true; } return false; };
  /** 다른 장부를 그대로 가리키는 칸을 그 장부의 지금 값으로. find(파일 이름) → book 또는 null. 돌려줌 {fixed: [칸], unknown: [칸], stale: [칸]} */
  async function follow(b, sheet, find) {
    const t = b.cells(sheet), res = { fixed: [], unknown: [], stale: [] }, dirty = [];
    for (const [ref, x] of t.cells) {
      if (!/\[\d+\]/.test(x.f)) continue; const m = LINK.exec(x.f); let y = null;
      if (m && b.links[+m[1] - 1]) { const o = await find(b.links[+m[1] - 1]), s = o && o.cells(m[2]); y = s && s.cells.get(m[3].replace(/\$/g, '')); }
      if (!y || !['n', 's'].includes(y.k)) { res.unknown.push(ref); continue; }
      if (y.k !== x.k || y.v !== x.v) { x.k = y.k; x.v = y.v; dirty.push(ref); } res.fixed.push(ref);
    }
    for (let i = 0; i < dirty.length; i++) for (const [ref, x] of t.cells) {   // 그 칸을 쓰는 식: 그대로/곱하기/나누기만 따라 바꿈
      if (!x.f || /\[\d+\]/.test(x.f) || !hits(x.f, dirty[i])) continue; const m = SAME.exec(x.f), y = m && t.cells.get(m[1].replace(/\$/g, ''));
      if (!y || y.k !== 'n' || (m[2] === '/' && !+m[3])) { if (!res.stale.includes(ref)) res.stale.push(ref); continue; }
      const v = !m[2] ? y.v : m[2] === '*' ? y.v * +m[3] : y.v / +m[3]; if (x.k !== 'n' || x.v !== v) { x.k = 'n'; x.v = v; if (!dirty.includes(ref)) dirty.push(ref); }
    }
    return res;
  }
  /** 시트 → {html, text, rows, cols}. 글자가 하나도 없으면 null.
      o.rows = 그 행들만(화면에 보일 조각: 엑셀에 보이는 글로 적음), o.set = {칸: 새 글} 적힌 것처럼 보이고 표시함, o.red = 그 가운데 빨간 글씨로 적힐 칸들, o.on = 눈에 띄게 할 행들
      o.edit = {n} 칸을 고치는 화면(설계 124): 모든 칸에 자리 이름, 줄 번호와 열 글자, 아래 빈 줄 10·오른쪽 빈 열 2. 줄이 많으면 맨 위 6줄과 마지막 n줄만(cut = 안 보인 줄 수). o.cls = {칸: 표시} */
  function table(b, sheet, o = {}) {
    const t = b.cells(sheet); if (!t) throw new Error('그 시트가 엑셀 파일에 없어요'); const sty = b.styles();
    let r1 = 1e9, r2 = 0, c1 = 1e9, c2 = 0; const grow = (r, c) => { r1 = Math.min(r1, r); r2 = Math.max(r2, r); c1 = Math.min(c1, c); c2 = Math.max(c2, c); };
    const only = o.rows && new Set(o.rows), ed = o.edit, view = only || ed, put = new Map(Object.entries(o.set || {})), on = new Set(o.on || []); for (const k of put.keys()) { const p = pos(k); grow(p.r, p.c); }
    for (const x of t.cells.values()) if (x.k && !t.hideR.has(x.r) && !t.hideC.has(x.c) && (!only || only.has(x.r))) grow(x.r, x.c); if (!r2) { if (!ed) return null; r2 = c2 = 1; }
    for (const m of t.merges) { const x = t.cells.get(colName(m.a.c) + m.a.r); if (x && x.k && m.b.r - m.a.r < 500 && m.b.c - m.a.c < 100 && (!only || only.has(m.a.r))) grow(only ? m.a.r : m.b.r, m.b.c); }
    if (ed) { r1 = c1 = 1; r2 += 10; c2 += 2; while (c2 < 8) c2++; }
    let R = [], cut = 0; const C = []; for (let r = r1; r <= r2; r++) if (only ? only.has(r) : !t.hideR.has(r)) R.push(r); for (let c = c1; c <= c2; c++) if (!t.hideC.has(c)) C.push(c);
    if (ed && ed.n && R.length > ed.n + 6) { cut = R.length - ed.n - 6; R = R.slice(0, 6).concat(R.slice(-ed.n)); }
    const top = new Map(), under = new Set();
    for (const m of t.merges) { const rs = R.filter(r => r >= m.a.r && r <= m.b.r), cs = C.filter(c => c >= m.a.c && c <= m.b.c); if (!rs.length || !cs.length) continue; top.set(rs[0] + ',' + cs[0], { from: colName(m.a.c) + m.a.r, last: colName(m.b.c) + m.b.r, rs: rs.length, cs: cs.length }); rs.forEach(r => cs.forEach(c => { if (r !== rs[0] || c !== cs[0]) under.add(r + ',' + c); })); }
    const px = c => Math.round((t.width[c] ?? t.usual) * 7 + 5), text = [], html = [];
    for (const r of R) {
      const tx = [], td = [];
      for (const c of C) {
        const k = r + ',' + c; if (under.has(k)) { tx.push(''); continue; } const m = top.get(k), x = t.cells.get(m ? m.from : colName(c) + r), st = x && sty[x.s] || { f: 'General', css: '' }, ref = m ? m.from : colName(c) + r; let shown = '', cell = '', fmt = '';
        if (x && x.k === 'n') {
          const kd = kindOf(st.f); shown = show(x.v, st.f, b.y1904); fmt = st.f;
          if (kd === 'num' || kd === 'text') cell = /%/.test(bare(st.f)) ? num(x.v * 100) + '%' : num(x.v);   // 엑셀이 숫자로 읽는 글. 보이는 모양은 서식(mso-number-format)이 정함
          else { const d = dateOf(x.v, b.y1904); cell = !d ? num(x.v) : kd === 'time' ? (x.v < 1 ? `${d.h}:${z2(d.mi)}:${z2(d.s)}` : (fmt = 'General', num(x.v))) : `${d.y}-${z2(d.mo)}-${z2(d.d)}${kd === 'both' ? ` ${d.h}:${z2(d.mi)}:${z2(d.s)}` : ''}`; }
        } else if (x && x.k) { shown = cell = x.k === 'b' ? (x.v ? 'TRUE' : 'FALSE') : String(x.v); if (x.k === 's' && /^[\s'"(]*[-+=.\d]|^[@]|%$/.test(cell)) fmt = '@'; }   // 글인데 숫자·날짜·식으로 읽힐 만한 것은 글로 못 박음
        if (view) { cell = put.has(ref) ? put.get(ref) : shown; fmt = ''; }
        const e = m && sty[(t.cells.get(m.last) || {}).s], side = e ? (e.css.match(/border-(?:right|bottom):[^;]+/g) || []).join(';') : '';   // 합친 칸의 오른쪽·아래 선은 마지막 칸이 가짐
        const css = [st.css, side, x && x.k === 'n' && !/text-align/.test(st.css) ? 'text-align:right' : '', view ? '' : 'white-space:nowrap', fmt && fmt !== 'General' ? `mso-number-format:'${fmt.replace(/[\\#,;@%:/]/g, '\\$&').replace(/"/g, '\\0022').replace(/'/g, '\\0027')}'` : ''].filter(Boolean).join(';');
        tx.push(/[\t\n"]/.test(shown) ? `"${shown.replace(/"/g, '""')}"` : shown);
        td.push(`<td${m && m.cs > 1 ? ` colspan="${m.cs}"` : ''}${m && m.rs > 1 ? ` rowspan="${m.rs}"` : ''}${view ? ` data-ref="${ref}"${(k => k ? ` class="${k}"` : '')([put.has(ref) && !(ed && (o.cls || {})[ref]) ? 'rxn' : '', (o.red || []).includes(ref) ? 'xred' : '', ed && x && x.f ? 'cf' : '', (o.cls || {})[ref] || ''].filter(Boolean).join(' '))}` : ''} style="${esc(css)}">${esc(cell).replace(/\r?\n/g, '<br style="mso-data-placement:same-cell">')}</td>`);
      }
      text.push(tx.join('\t').replace(/\t+$/, '')); html.push(`<tr${view ? ` data-r="${r}"` : ''}${on.has(r) ? ' class="rxo"' : ''}${t.high[r] ? ` style="height:${t.high[r]}pt"` : ''}>${ed ? `<th>${r}</th>` : ''}${td.join('')}</tr>`);
      if (cut && html.length === 6) html.push(`<tr class="cecut"><th></th><td colspan="${C.length}"></td></tr>`);
    }
    return { rows: R.length, cols: C.length, cut, last: r2 - (ed ? 10 : 0), text: text.join('\r\n'), html: `<table style="border-collapse:collapse;table-layout:fixed;width:${C.reduce((n, c) => n + px(c), ed ? 46 : 0)}px"><colgroup>${ed ? '<col style="width:46px">' : ''}${C.map(c => `<col width="${px(c)}" style="width:${px(c)}px">`).join('')}</colgroup>${ed ? `<thead><tr><th></th>${C.map(c => `<th>${colName(c)}</th>`).join('')}</tr></thead>` : ''}<tbody>${html.join('')}</tbody></table>` };
  }
  // ---- 칸 고치기(설계 124): 글 → 엑셀에 적을 값. 화면 코드 없음 ----
  const serial = (y, m, d, y1904) => { const t = new Date(Date.UTC(y, m - 1, d)); return t.getUTCFullYear() === y && t.getUTCMonth() === m - 1 && t.getUTCDate() === d ? t / 864e5 + 25569 - (y1904 ? 1462 : 0) : null; };
  const clockOf = t => { const m = /^(오전|오후)?\s*(\d{1,2})\s*[:시]\s*(?:(\d{1,2})\s*분?)?$/.exec(t); if (!m || +m[2] > 24 || +(m[3] || 0) > 59) return null; const h = m[1] ? +m[2] % 12 + (m[1] === '오후' ? 12 : 0) : +m[2]; return (h * 60 + +(m[3] || 0)) / 1440; };
  function dayIn(t, near, y1904) {   // 2026-12-29 · 26.12.29 · 12/29 · 12월 29일 (요일은 버림)
    t = t.replace(/\s*\(?[일월화수목금토](?:요일)?\)?$/, x => /요일|\(/.test(x) ? '' : x).trim(); let m = /^(\d{4}|\d{2})\s*[-./년]\s*(\d{1,2})\s*[-./월]\s*(\d{1,2})\s*[일.]?$/.exec(t); if (m) return serial(+m[1] < 100 ? 2000 + +m[1] : +m[1], +m[2], +m[3], y1904);
    m = /^(\d{1,2})\s*[-./월]\s*(\d{1,2})\s*[일.]?$/.exec(t); if (!m) return null; const y = dateOf(near, y1904).y;
    return [y - 1, y, y + 1].map(q => serial(q, +m[1], +m[2], y1904)).filter(v => v != null).sort((a, b) => Math.abs(a - near) - Math.abs(b - near))[0] ?? null;   // 해를 안 적으면 near 에 가장 가까운 해(12/31 옆의 1/2 는 새해)
  }
  const lits = f => [...f.split(';')[0].matchAll(/"([^"]+)"/g)].map(m => m[1].trim()).filter(Boolean);
  function numIn(t, f) {   // 쉼표·퍼센트·서식이 붙이는 글("말")은 떼고. 숫자가 아니면 null
    t = t.trim(); for (const l of lits(f)) { if (t.endsWith(l)) t = t.slice(0, -l.length).trim(); else if (t.startsWith(l)) t = t.slice(l.length).trim(); }
    const m = /^([-+]?)(\d{1,3}(?:,\d{3})+|\d+)?(\.\d+)?\s*(%?)$/.exec(t); if (!m || (!m[2] && !m[3]) || /^0\d/.test(m[2] || '')) return null;   // 010… 은 글
    const v = +(m[1] + (m[2] || '0').replace(/,/g, '') + (m[3] || '')); return m[4] || /%/.test(bare(f)) ? +num(v / 100) : v;
  }
  /** 사람이 읽는 그 칸의 글(바뀌기 전·뒤를 보일 때). 날짜는 늘 2026-12-29 모양 */
  function says(v, f, y1904) {
    if (v == null || v === '') return ''; if (typeof v !== 'number') return String(v); const k = kindOf(f); if (k !== 'day' && k !== 'both') return show(v, f, y1904);
    const d = dateOf(v, y1904); return d ? `${d.y}-${z2(d.mo)}-${z2(d.d)}${k === 'both' && (d.h || d.mi) ? ` ${d.h}:${z2(d.mi)}` : ''}` : num(v);
  }
  /** 고치는 칸에 처음 보일 글 */
  const typed = (v, f, y1904) => { if (typeof v !== 'number') return v == null ? '' : String(v); const k = kindOf(f); return k === 'num' ? /%/.test(bare(f)) ? num(v * 100) + '%' : /,/.test(bare(f)) ? comma(num(v)) : num(v) : k === 'text' ? num(v) : k === 'time' ? show(v, 'h:mm', y1904) : says(v, f, y1904); };
  /** 적은 글 → {now 숫자·글·null, say, kind: 'num'|'day'|'time'|'text'|'', warn} 또는 {why}. was = 지금 값, as = 준이 고른 종류('n' 숫자로·'s' 글로), today = 오늘(엑셀 날짜 숫자. 빈칸에 해 없이 적은 날짜에 씀) */
  function value(text, was, f, o = {}) {
    const t = String(text ?? '').replace(/\r/g, '').replace(/^[ \t\n]+|[ \t\n]+$/g, ''), k = kindOf(f), isN = typeof was === 'number', done = (now, kind, warn) => ({ now, kind, say: says(now, f, o.y1904), ...(warn ? { warn } : {}) });
    if (t === '') return done(null, ''); if (/^[=＝]/.test(t)) return { why: '= 로 시작하는 글은 엑셀이 식으로 읽어서 못 넣어요.' }; if (t.length > 2000) return { why: '한 칸에 2,000자까지 적을 수 있어요.' };
    const asText = (!o.as && typeof was === 'string' && was !== '') || o.as === 's' || k === 'text', lost = isN ? '숫자였던 칸이 글이 돼요. 합계에 안 들어가요.' : '';
    if (asText) return done(t, 'text', lost);
    if (k === 'day' || k === 'both') {
      const c = k === 'both' && /^(.*\S)\s+((?:오전|오후)?\s*\d{1,2}\s*[:시].*)$/.exec(t), v = dayIn(c ? c[1] : t, isN ? was : o.today, o.y1904), h = c ? clockOf(c[2]) : 0;
      if (v != null && h != null) return done(v + (c ? h : isN && k === 'both' ? was - Math.floor(was) : 0), 'day');
      return numIn(t, 'General') != null || isN ? { why: '날짜 칸이에요. 12/29 나 2026-12-29 처럼 적어 주세요.' } : done(t, 'text', '날짜 칸인데 글로 들어가요. 날짜는 12/29 처럼 적어 주세요.');
    }
    if (k === 'time') { const v = clockOf(t); if (v != null) return done(v, 'time'); return done(t, 'text', lost || '시각 칸인데 글로 들어가요.'); }
    const v = numIn(t, f); if (v != null) return Math.abs(v) > 1e15 ? { why: '숫자가 너무 커요.' } : done(v, 'num');
    return o.as === 'n' ? { why: '숫자로 읽을 수 없는 글이에요.' } : done(t, 'text', lost);
  }
  /** 그 줄과 위아래 가장 가까운 글 있는 줄: [[-k, 글], [0, 글], [+m, 글]]. 글 = [[열, 값]…], 식·참거짓·오류는 뺌. 노트북이 줄이 밀렸는지 보는 데 씀. cells = {칸: {r, c, k, v, f}} */
  function near(cells, rows) {
    const by = new Map(); for (const x of cells.values()) if (!x.f && (x.k === 'n' || x.k === 's') && x.v !== '') { if (!by.has(x.r)) by.set(x.r, []); by.get(x.r).push([x.c, x.v]); }
    for (const l of by.values()) l.sort((a, b) => a[0] - b[0]); const all = [...by.keys()].sort((a, b) => a - b), out = {};
    for (const r of rows) { const up = all.filter(y => y < r).pop(), dn = all.find(y => y > r); out[r] = [up ? [up - r, by.get(up)] : null, [0, by.get(r) || []], dn ? [dn - r, by.get(dn)] : null]; }
    return out;
  }
  const api = { book, table, follow, show, colName, colNo, says, typed, value, near, kindOf };
  if (typeof module === 'object' && module.exports) module.exports = api; else root.XlRead = api;
})(typeof self !== 'undefined' ? self : this);
