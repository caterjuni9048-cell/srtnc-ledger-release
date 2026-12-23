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
  function cleanAddr(addr, site) {
    const key = x => str(x).replace(/[\s()]/g, '');
    const src = str(addr), want = key(site);
    let out = src;
    if (want) {
      out = out.replace(/\s*\(([^()]*)\)/g, (m, g) => key(g) === want ? '' : m);
      const b = out.split(',');
      out = [b[0]].concat(b.slice(1).filter(x => key(x) !== want)).join(',');
    }
    out = out.replace(new RegExp('\\s*' + DONG.source, 'g'), '').trim();
    return fillSido(out || src, src);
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
  const ymd = s => { const m = /^(\d{4})-(\d\d)-(\d\d)$/.exec(str(s)); if (!m) throw new SlipStop('도착 날짜가 없습니다'); return new Date(Date.UTC(+m[1], m[2] - 1, +m[3])); };
  const longDate = s => { const d = ymd(s); return `${d.getUTCMonth() + 1}월 ${d.getUTCDate()}일 ${DOW[d.getUTCDay()]}요일`; };
  const shortDate = s => { const d = ymd(s); return `${d.getUTCMonth() + 1}월 ${d.getUTCDate()}일`; };
  const comma = n => str(n).replace(/\B(?=(\d{3})+(?!\d))/g, ',');

  /** 건 내용 → 칸 이름별 값(엑셀에 쓸 값 v, 보이는 글 t) */
  function values(job, item, lay) {
    const miss = [['현장명', job.site_name], ['하차지', job.dest_addr], ['인수자', job.receiver], ['도착 날짜', job.arrive_date]].filter(x => !str(x[1]).trim()).map(x => x[0]);
    if (miss.length) throw new SlipStop('빈 칸: ' + miss.join(', '));
    if (item.unit !== '톤' || !(Number(item.qty) > 0)) throw new SlipStop('앱에서는 톤 제품만 만들 수 있습니다');
    const kg = Math.round(Number(item.qty) * 1000), bags = kg / 25;
    if (!Number.isInteger(bags)) throw new SlipStop('25kg 포로 나누어 떨어지지 않습니다');
    const f = lay.fields.find(x => x.key === 'addr' && x.half === 0), sep = lay.fields.some(x => x.key === 'note');
    let addr = cleanAddr(job.dest_addr, job.site_name);
    addr = breakAddr(addr, f.wrap_pt, f.sz);
    const asks = /연락요망/.test(addr.replace(/\s/g, ''));
    if (!sep && !asks) addr += '\n' + NOTE;
    const T = t => ({ v: t, t });
    return {
      date: T(longDate(job.arrive_date)), site: T(str(job.site_name)), addr: T(addr), note: T(NOTE), sdate: T(shortDate(job.arrive_date)),
      time: T(job.ship_type === '당착' ? '당일' : str(job.arrive_time)), receiver: T(str(job.receiver)), phone: T(str(job.phone)),
      qty: { v: kg, t: comma(kg) }, bags: { v: bags, t: bags + '포' }, total: { v: kg, t: comma(kg) + ' kg' },
      _sheet: sheetName(job.site_name, 1, job.dest_addr), _warn: hasSido(addr) ? [] : ['주소에 시·도 없음 — 확인 필요'],
    };
  }

  /** 파일 이름(노트북 프로그램과 같은 순서, 번호만 뺌) */
  function fileName(maker, short, item, job) {
    const d = ymd(job.arrive_date), tail = job.ship_type === '당착' ? '당착' : DOW[d.getUTCDay()] + '도착';
    return [...(maker && maker !== short ? [maker] : []), short, Number(item.qty) + item.unit, str(job.site_name), str(job.arrive_date).replace(/-/g, ''), tail].join('_').replace(/[\\/:*?"<>|\r\n\t]/g, '');
  }

  // ---- 자리 잡기: PDF와 그림이 같이 씀 ----
  // 돋움 글자 폭(엑셀 PDF에서 잰 값). 칸에 맞춰 줄이는 크기를 엑셀과 같게
  const DOTUM = { ' ': .334, ',': .375, '(': .375, ')': .375, k: .51, g: .598, C: .721, S: .639, K: .656, V: .602, '-': .584, '~': .583 };
  const BOLD = 0.025;   // 굵은 글자 테두리(글자 크기 대비)
  const emW = t => [...t].reduce((s, c) => s + (c.codePointAt(0) > 0x2E7F ? 1 : DOTUM[c] || .583), 0);
  /** 한 줄을 글자마다 나눠 돋움 간격으로: draw(글자, x, 가로 배율). wide(글자)=쓰는 글꼴의 폭(1pt) */
  function eachGlyph(i, wide, draw) {
    let x = i.cx - emW(i.t) * i.pt / 2;
    for (const c of i.t) {
      const adv = emW(c) * i.pt, own = wide(c) * i.pt, sx = c.codePointAt(0) > 0x2E7F || !own ? 1 : Math.min(1.13, adv / own);
      draw(c, x + (adv - own * sx) / 2, sx); x += adv;
    }
  }
  /** 그릴 글자 목록 [{t, cx, y, pt, bold}] — 좌표는 PDF 포인트(왼쪽 아래가 0) */
  function place(vals, lay) {
    const out = [];
    for (const f of lay.fields) {
      const lines = vals[f.key].t.split('\n').filter(x => x !== ''), n = lines.length;
      if (!n) continue;
      const room = f.w - 3.7;
      let pt = f.sz >= 10 || f.sz < 9 ? Math.round(f.sz * 0.996 * 100) / 100 : f.sz;
      const w = Math.max(...lines.map(emW));
      if (w * pt > room) {
        if (!f.shrink) throw new SlipStop(`칸보다 깁니다: ${lines.join(' ')}`);
        pt = Math.floor(room / w / 0.12 + 1e-6) * 0.12;   // 엑셀이 줄이는 크기 단위(실제 PDF에서 잼)
        if (pt < 5) throw new SlipStop(`글자가 너무 작아집니다: ${lines.join(' ')}`);
      }
      const k = f.y.length, pitch = f.sz * 1.2533, mid = f.y.reduce((a, b) => a + b, 0) / k;   // 9pt 줄 간격 11.28
      if (n > 1 && !f.wrap) throw new SlipStop('한 줄 칸에 두 줄은 못 넣습니다');
      const low = f.valign === 'bottom' ? f.y[k - 1] : f.valign === 'top' ? f.y[0] - (n - 1) * pitch : mid - (n - 1) / 2 * pitch;
      const lift = f.shrink && f.pt !== f.sz ? (f.pt - pt) * 0.43 : 0;   // 줄인 글자는 가운데 높이를 맞춤
      lines.forEach((t, i) => out.push({ t, cx: f.cx, y: low + (n - 1 - i) * pitch + lift, pt, bold: f.bold, key: f.key }));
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
  /** 한 칸의 값만 바꿈. 서식 번호와 수식은 그대로, 수식 칸은 계산된 값도 같이 씀 */
  function setCell(xml, ref, v) {
    const re = new RegExp(`<c r="${ref}"([^>]*?)(?:/>|>([\\s\\S]*?)</c>)`), m = re.exec(xml);
    if (!m) throw new SlipStop('양식에 칸이 없습니다: ' + ref);
    const attr = m[1].replace(/\s+t="[^"]*"/, ''), f = /<f[\s\S]*?(?:<\/f>|\/>)/.exec(m[2] || ''), num = typeof v === 'number';
    const body = f ? `<c r="${ref}"${attr}${num ? '' : ' t="str"'}>${f[0]}<v>${esc(v)}</v></c>`
      : num ? `<c r="${ref}"${attr}><v>${v}</v></c>` : v === '' ? `<c r="${ref}"${attr}/>` : `<c r="${ref}"${attr} t="inlineStr"><is><t xml:space="preserve">${esc(v)}</t></is></c>`;
    return xml.slice(0, m.index) + body + xml.slice(m.index + m[0].length);
  }
  async function makeXlsx(tpl, lay, vals, mark) {
    const files = await unzip(tpl), get = n => files.find(f => f.name === n), dec = f => new TextDecoder().decode(f.data), put = (f, s) => { f.data = new TextEncoder().encode(s); };
    const sh = get('xl/worksheets/sheet1.xml'), wb = get('xl/workbook.xml');
    let x = dec(sh);
    for (const f of lay.fields) x = setCell(x, f.cell, vals[f.key].v);
    put(sh, x);
    const old = esc(lay.sheet), now = esc(vals._sheet), q = s => s.replace(/'/g, "''");
    let w = dec(wb);
    if (!w.includes(`name="${old}"`)) throw new SlipStop('양식의 탭 이름이 자리표와 다릅니다');
    w = w.replace(`name="${old}"`, () => `name="${now}"`).split(`'${q(old)}'!`).join(`'${q(now)}'!`).split(`>${old}!`).join(`>'${q(now)}'!`);
    w = /<calcPr[^>]*>/.test(w) ? w.replace(/<calcPr([^>]*?)(\/?)>/, (m, a, s) => `<calcPr${a.replace(/\s+fullCalcOnLoad="[^"]*"/, '')} fullCalcOnLoad="1"${s}>`) : w.replace('</workbook>', '<calcPr fullCalcOnLoad="1"/></workbook>');
    put(wb, w);
    const app = get('docProps/app.xml'); if (app) put(app, dec(app).split(old).join(now));
    const cu = get('docProps/custom.xml'); if (cu && mark) put(cu, dec(cu).replace(/(<vt:lpwstr>)[^<]*(<\/vt:lpwstr>)/, (m, a, b) => a + esc(mark) + b));
    return zip(files);
  }

  // ---- PDF(pdf-lib + fontkit 이 있을 때) ----
  async function makePdf(base, fontBytes, items, lib, fontkit) {
    const doc = await lib.PDFDocument.load(base); doc.registerFontkit(fontkit);
    const font = await doc.embedFont(fontBytes, { subset: true }), page = doc.getPages()[0];
    for (const i of items) {
      page.pushOperators(lib.pushGraphicsState());
      if (i.bold) page.pushOperators(lib.setTextRenderingMode(lib.TextRenderingMode.FillAndOutline), lib.setLineWidth(i.pt * BOLD), lib.setStrokingRgbColor(0, 0, 0));
      eachGlyph(i, c => font.widthOfTextAtSize(c, 1000) / 1000, (c, x, sx) => {
        page.pushOperators(lib.setCharacterSqueeze(sx * 100)); page.drawText(c, { x, y: i.y, size: i.pt, font });
      });
      page.pushOperators(lib.popGraphicsState());
    }
    doc.setTitle('출고증'); doc.setProducer(''); doc.setCreator('');
    return doc.save();
  }
  /** 미리보기: 바탕 그림 위에 같은 자리로 */
  function drawPreview(ctx, img, items, lay, family) {
    const z = lay.dpi / 72; ctx.drawImage(img, 0, 0); ctx.fillStyle = ctx.strokeStyle = '#000'; ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic'; ctx.lineJoin = 'round';
    for (const i of items) {
      ctx.font = `${i.pt * z}px "${family}"`;
      ctx.lineWidth = i.pt * z * BOLD;
      eachGlyph(i, c => ctx.measureText(c).width / (i.pt * z), (c, x, sx) => {
        ctx.save(); ctx.translate(x * z, (lay.page[1] - i.y) * z); ctx.scale(sx, 1); ctx.fillText(c, 0, 0); if (i.bold) ctx.strokeText(c, 0, 0); ctx.restore();
      });
    }
  }

  const api = { SlipStop, hasSido, fillSido, cleanAddr, regionName, sheetName, breakAddr, longDate, shortDate, values, fileName, place, unzip, zip, setCell, makeXlsx, makePdf, drawPreview, NOTE };
  if (typeof module === 'object' && module.exports) module.exports = api; else root.SlipMake = api;
})(typeof window !== 'undefined' ? window : globalThis);
