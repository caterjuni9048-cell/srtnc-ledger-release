/* 옛 엑셀(.xls) 읽기(설계 95). 값과 보이는 모양만 꺼내 xlread.js 의 book 과 같은 꼴로 돌려줌: XlRead.table 로 그대로 그림. 식·매크로는 읽지도 돌리지도 않음. 화면 코드 없음: 시험은 tests/makercmp.test.js */
(function (root) {
  'use strict';
  const X = typeof module === 'object' && module.exports ? require('./xlread.js') : root.XlRead;
  const BAD = '엑셀 파일을 읽지 못했어요', MAXC = 400, MAXR = 20000;
  const isXls = u => u.length > 512 && [0xD0, 0xCF, 0x11, 0xE0, 0xA1, 0xB1, 0x1A, 0xE1].every((b, i) => u[i] === b);

  /** 묶음 파일(OLE)에서 'Workbook' 흐름 꺼내기. 고리를 돌면 멈춤 */
  function stream(u) {
    const v = new DataView(u.buffer, u.byteOffset, u.byteLength), ss = 1 << v.getUint16(30, true), ms = 1 << v.getUint16(32, true); if (![512, 4096].includes(ss) || ms !== 64) throw new Error(BAD);
    const sec = n => { const a = (n + 1) * ss; if (n < 0 || a + ss > u.length + ss - 1) throw new Error(BAD); return a; }, n4 = ss / 4, fat = [], dif = [], cap = Math.ceil(u.length / ss) + 1;
    for (let i = 0; i < 109; i++) dif.push(v.getInt32(76 + i * 4, true));
    for (let d = v.getInt32(68, true), k = 0; d >= 0; k++) { if (k > cap) throw new Error(BAD); const a = sec(d); for (let i = 0; i < n4 - 1; i++) dif.push(v.getInt32(a + i * 4, true)); d = v.getInt32(a + (n4 - 1) * 4, true); }
    for (const d of dif) if (d >= 0) { const a = sec(d); for (let i = 0; i < n4; i++) fat.push(a + i * 4 + 4 <= u.length ? v.getInt32(a + i * 4, true) : -1); }
    const chain = (s, table, max) => { const l = []; for (; s >= 0; s = table[s] ?? -2) { if (l.length > max) throw new Error(BAD); l.push(s); } return l; };
    const join = (l, size, at, src) => { const o = new Uint8Array(l.length * size); l.forEach((n, i) => { const a = at(n); o.set(src.subarray(a, Math.min(a + size, src.length)), i * size); }); return o; };
    const big = s => join(chain(s, fat, cap), ss, sec, u), dir = big(v.getInt32(48, true)), dv = new DataView(dir.buffer), cut = v.getUint32(56, true); let root_ = null, wb = null;
    for (let p = 0; p + 128 <= dir.length; p += 128) {
      const n = dv.getUint16(p + 64, true); if (n < 2 || n > 64) continue; let name = ''; for (let i = 0; i < n - 2; i += 2) name += String.fromCharCode(dv.getUint16(p + i, true));
      const e = { s: dv.getInt32(p + 116, true), z: dv.getUint32(p + 120, true) }; if (dir[p + 66] === 5) root_ = e; else if (dir[p + 66] === 2 && (name === 'Workbook' || (name === 'Book' && !wb))) wb = e;
    }
    if (!wb) throw new Error(BAD); if (wb.z >= cut) return big(wb.s).subarray(0, wb.z); if (!root_) throw new Error(BAD);
    const mini = big(root_.s), mf = big(v.getInt32(60, true)), mv = new DataView(mf.buffer), mfat = Array.from({ length: mf.length / 4 }, (_, i) => mv.getInt32(i * 4, true)); return join(chain(wb.s, mfat, mfat.length + 1), 64, n => n * 64, mini).subarray(0, wb.z);
  }

  const rk = n => { let x; if (n & 2) x = n >> 2; else { const b = new DataView(new ArrayBuffer(8)); b.setInt32(0, n & ~3); x = b.getFloat64(0); } return n & 1 ? x / 100 : x; };
  /** 글자표(SST). 글이 여러 조각(CONTINUE)에 걸치면 조각마다 글자 폭 표시가 다시 나옴 */
  function sst(parts) {
    let p = 0, o = 8; const out = [], V = parts.map(d => new DataView(d.buffer, d.byteOffset, d.byteLength)), total = V[0].getUint32(4, true);
    const step = () => { while (p < parts.length && o >= parts[p].length) { p++; o = 0; } return p < parts.length; }, skip = n => { while (n > 0 && step()) { const k = Math.min(n, parts[p].length - o); o += k; n -= k; } };
    while (out.length < total && step()) {
      const n = V[p].getUint16(o, true); let f = parts[p][o + 2]; o += 3; const runs = f & 8 ? V[p].getUint16(o, true) : 0; if (f & 8) o += 2; const ext = f & 4 ? V[p].getUint32(o, true) : 0; if (f & 4) o += 4;
      let s = '', left = n; while (left > 0) { if (o >= parts[p].length) { p++; o = 0; if (p >= parts.length) break; f = parts[p][o++]; } const w = f & 1 ? 2 : 1, k = Math.min(left, Math.floor((parts[p].length - o) / w)); if (!k) { o = parts[p].length; continue; } for (let i = 0; i < k; i++) s += String.fromCharCode(w === 2 ? V[p].getUint16(o + i * 2, true) : parts[p][o + i]); o += k * w; left -= k; }
      out.push(s); skip(runs * 4 + ext);
    }
    return out;
  }
  const PAL = '000000FFFFFFFF000000FF000000FFFFFF00FF00FF00FFFF800000008000000080808000800080008080C0C0C08080809999FF993366FFFFCCCCFFFF660066FF80800066CCCCCCFF000080FF00FFFFFF0000FFFF800080800000008080000000FF00CCFFCCFFFFCCFFCCFFFF9999CCFFFF99CCCC99FFFFCC993366FF33CCCC99CC00FFCC00FF9900FF6600666699969696003366339966003300333300993300993366333399333333'.match(/.{6}/g);
  const FMT = { 0: 'General', 1: '0', 2: '0.00', 3: '#,##0', 4: '#,##0.00', 9: '0%', 10: '0.00%', 14: 'yyyy-mm-dd', 15: 'd-mmm-yy', 16: 'd-mmm', 17: 'mmm-yy', 20: 'h:mm', 21: 'h:mm:ss', 22: 'yyyy-mm-dd h:mm', 37: '#,##0', 38: '#,##0', 39: '#,##0.00', 40: '#,##0.00', 41: '#,##0', 42: '#,##0', 43: '#,##0.00', 44: '#,##0.00', 49: '@' };

  function book(bytes) {
    if (!isXls(bytes)) throw new Error('엑셀 파일을 읽지 못했어요(깨졌거나 .xls 가 아니에요)');
    const u = stream(bytes), v = new DataView(u.buffer, u.byteOffset, u.byteLength), R = []; for (let p = 0; p + 4 <= u.length;) { const t = v.getUint16(p, true), n = v.getUint16(p + 2, true); if (p + 4 + n > u.length) break; R.push([t, p + 4, n, p]); p += 4 + n; }
    if (!R.length || R[0][0] !== 0x809 || v.getUint16(R[0][1], true) !== 0x600) throw new Error('너무 옛날 엑셀이라 못 읽어요. 엑셀에서 열어 .xlsx 로 저장한 뒤 올려 주세요');
    const at = new Map(R.map((r, i) => [r[3], i])), short = (p, n, w) => { let s = ''; for (let i = 0; i < n; i++) s += String.fromCharCode(w ? v.getUint16(p + i * 2, true) : u[p + i]); return s; }, str2 = p => short(p + 3, v.getUint16(p, true), u[p + 2] & 1);
    const sheets = [], fonts = [], xfs = [], nf = { ...FMT }, pal = PAL.slice(); let words = [], y1904 = false;
    for (let i = 0; i < R.length; i++) {
      const [t, p, n] = R[i]; if (t === 0x0A) break;
      if (t === 0x2F) throw new Error('비밀번호가 걸린 엑셀이에요. 비밀번호를 풀고 올려 주세요');
      else if (t === 0x85) { if (u[p + 5] === 0) sheets.push({ name: short(p + 8, u[p + 6], u[p + 7] & 1), pos: v.getUint32(p, true), hid: (u[p + 4] & 3) > 0 }); }
      else if (t === 0x22) y1904 = v.getUint16(p, true) === 1;
      else if (t === 0x31) fonts.push({ z: v.getUint16(p, true) / 20, i: !!(v.getUint16(p + 2, true) & 2), c: v.getUint16(p + 4, true), b: v.getUint16(p + 6, true) >= 600, u: u[p + 10] > 0, n: short(p + 16, u[p + 14], u[p + 15] & 1) });
      else if (t === 0x41E) nf[v.getUint16(p, true)] = str2(p + 2);
      else if (t === 0xE0) xfs.push({ f: v.getUint16(p, true), n: v.getUint16(p + 2, true), a: u[p + 6], e: v.getUint32(p + 10, true), g: v.getUint32(p + 14, true), k: v.getUint16(p + 18, true) });
      else if (t === 0x92) { const c = v.getUint16(p, true); for (let k = 0; k < c && k < 56; k++) pal[k] = [0, 1, 2].map(j => u[p + 2 + k * 4 + j].toString(16).padStart(2, '0')).join(''); }
      else if (t === 0xFC) { const l = [u.subarray(p, p + n)]; while (R[i + 1] && R[i + 1][0] === 0x3C) { i++; l.push(u.subarray(R[i][1], R[i][1] + R[i][2])); } words = sst(l); }
    }
    if (!sheets.length) throw new Error(BAD); const memo = new Map();
    const cells = name => {
      if (memo.has(name)) return memo.get(name); const s = sheets.find(x => x.name === name); if (!s) return null; const out = new Map(), hideR = new Set(), hideC = new Set(), width = {}, high = {}, merges = []; let usual = 8.4, depth = 0, last = null;
      const put = (r, c, x, k, val) => { if (r >= MAXR || c >= MAXC) return; const o = { r: r + 1, c: c + 1, s: x, k: k === 's' && val === '' ? '' : k, v: val, f: '' }; out.set(X.colName(c + 1) + (r + 1), o); last = o; };
      for (let i = at.get(s.pos); i != null && i < R.length; i++) {
        const [t, p, n] = R[i]; if (t === 0x809) { depth++; continue; } if (t === 0x0A) { if (--depth < 1) break; continue; } if (depth !== 1) continue;   // 안에 든 그래프는 건너뜀
        const r = n >= 6 ? v.getUint16(p, true) : 0, c = n >= 6 ? v.getUint16(p + 2, true) : 0, x = n >= 6 ? v.getUint16(p + 4, true) : 0;
        if (t === 0xFD) put(r, c, x, 's', words[v.getUint32(p + 6, true)] ?? ''); else if (t === 0x203) put(r, c, x, 'n', v.getFloat64(p + 6, true)); else if (t === 0x27E) put(r, c, x, 'n', rk(v.getInt32(p + 6, true)));
        else if (t === 0xBD) for (let k = 0; 4 + k * 6 + 6 <= n - 2; k++) put(r, c + k, v.getUint16(p + 4 + k * 6, true), 'n', rk(v.getInt32(p + 6 + k * 6, true)));
        else if (t === 0x204) put(r, c, x, 's', str2(p + 6)); else if (t === 0x201) put(r, c, x, '', ''); else if (t === 0xBE) for (let k = 0; 4 + k * 2 + 2 <= n - 2; k++) put(r, c + k, v.getUint16(p + 4 + k * 2, true), '', '');
        else if (t === 0x205) put(r, c, x, u[p + 7] ? 'e' : 'b', u[p + 7] ? '#' : u[p + 6] === 1);
        else if (t === 0x06) { if (v.getUint16(p + 12, true) !== 0xFFFF) put(r, c, x, 'n', v.getFloat64(p + 6, true)); else { const k = u[p + 6]; put(r, c, x, k === 0 ? 's' : k === 1 ? 'b' : k === 2 ? 'e' : '', k === 1 ? u[p + 8] === 1 : k === 2 ? '#' : ''); } }
        else if (t === 0x207 && last) { last.v = str2(p); last.k = last.v ? 's' : ''; }
        else if (t === 0xE5) for (let k = 0, m = v.getUint16(p, true); k < m; k++) { const q = p + 2 + k * 8; merges.push({ a: { r: v.getUint16(q, true) + 1, c: v.getUint16(q + 4, true) + 1 }, b: { r: v.getUint16(q + 2, true) + 1, c: v.getUint16(q + 6, true) + 1 } }); }
        else if (t === 0x7D) for (let k = v.getUint16(p, true); k <= Math.min(v.getUint16(p + 2, true), MAXC); k++) { width[k + 1] = v.getUint16(p + 4, true) / 256; if (v.getUint16(p + 8, true) & 1) hideC.add(k + 1); }
        else if (t === 0x208) { const h = v.getUint16(p + 6, true), f = v.getUint16(p + 12, true); if (!(h & 0x8000)) high[r + 1] = (h & 0x7FFF) / 20; if (f & 0x20) hideR.add(r + 1); } else if (t === 0x55) usual = v.getUint16(p, true) + .7;
      }
      const o = { cells: out, hideR, hideC, width, high, merges, usual }; memo.set(name, o); return o;
    };
    const color = i => i >= 8 && i < 64 ? '#' + pal[i - 8] : '', EDGE = [0, 'thin', 'medium', 'thin', 'thin', 'thick', 'thin', 'thin', 'medium', 'thin', 'medium', 'thin', 'medium', 'medium'], WIDE = { thin: '.5pt solid', medium: '1pt solid', thick: '1.5pt solid' };
    let sty = null; const styles = () => sty = sty || xfs.map(x => {
      const f = fonts[x.f > 3 ? x.f - 1 : x.f] || {}, al = { 1: 'left', 2: 'center', 3: 'right', 6: 'center' }[x.a & 7], bg = (x.g >>> 26) === 1 ? color(x.k & 127) : '', fc = color(f.c);
      const css = [f.b && 'font-weight:bold', f.i && 'font-style:italic', f.u && 'text-decoration:underline', fc && `color:${fc}`, f.z && `font-size:${f.z}pt`, f.n && `font-family:'${f.n.replace(/[^\w가-힣 -]/g, '')}'`, bg && `background-color:${bg}`, al && `text-align:${al}`, `vertical-align:${['top', 'middle'][x.a >> 4 & 7] || 'bottom'}`, ...['left', 'right', 'top', 'bottom'].map((k, i) => { const e = EDGE[x.e >>> i * 4 & 15]; return e && `border-${k}:${WIDE[e]} #000`; })].filter(Boolean).join(';');
      return { f: nf[x.n] ?? 'General', css };
    });
    return { names: sheets.map(s => s.name), hidden: sheets.filter(s => s.hid).map(s => s.name), links: [], y1904, cells, styles };
  }
  const api = { isXls, book };
  if (typeof module === 'object' && module.exports) module.exports = api; else root.XlsRead = api;
})(typeof self !== 'undefined' ? self : this);
