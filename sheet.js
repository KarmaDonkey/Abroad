/*
  Abroad's emergency sheet (nödblad) as a PDF, made on the device.

  Each A4 page is drawn on a canvas with the device's own fonts, so every
  script (Thai, Korean, Swedish) comes out right, and is put in the PDF as a
  JPEG picture. No outside service is used. The text cannot be selected in
  the PDF, but it can be read and printed anywhere.

  A model is a list of blocks:
    { t: 'h1', text }            big title
    { t: 'sub', text }           a line under the title
    { t: 'h2', text }            section heading
    { t: 'entry', label, lines } a label with one or more value lines;
                                 lines are { text, style: 'value'|'loc'|'small'|'warn' }
    { t: 'note', text }          running text
    { t: 'page' }                start a new page
*/

const W = 1240, H = 1754;            // A4 at 150 dpi
const M = 96;                         // margin
const FOOT = 70;                      // room for the footer
const FONT = '-apple-system, "Segoe UI", Roboto, "Noto Sans", "Noto Sans Thai", Tahoma, Arial, sans-serif';
const STYLE = {
  h1: { size: 56, weight: 700, color: '#111', gap: 10 },
  sub: { size: 26, weight: 400, color: '#444', gap: 6 },
  h2: { size: 36, weight: 700, color: '#0b5d57', gap: 14, before: 34 },
  label: { size: 24, weight: 600, color: '#555', gap: 4 },
  value: { size: 34, weight: 600, color: '#111', gap: 6 },
  loc: { size: 32, weight: 500, color: '#0b3d8c', gap: 6 },
  small: { size: 24, weight: 400, color: '#555', gap: 6 },
  warn: { size: 24, weight: 500, color: '#8a4b00', gap: 6 },
  note: { size: 26, weight: 400, color: '#222', gap: 8 }
};

function font(s) { return s.weight + ' ' + s.size + 'px ' + FONT; }
function lineH(s) { return Math.round(s.size * 1.3); }

// Words, or for scripts without spaces (Thai) the words Intl.Segmenter finds.
function tokens(text) {
  if (typeof Intl !== 'undefined' && Intl.Segmenter) {
    return Array.from(new Intl.Segmenter(undefined, { granularity: 'word' }).segment(text), (x) => x.segment);
  }
  return text.split(/(\s+)/);
}

export function wrap(ctx, text, width) {
  const out = [];
  String(text || '').split('\n').forEach((para) => {
    let line = '';
    tokens(para).forEach((tok) => {
      const next = line + tok;
      if (ctx.measureText(next).width <= width) { line = next; return; }
      if (line.trim()) out.push(line.trimEnd());
      line = tok.trimStart();
      // A single word wider than the line: break it by characters.
      while (ctx.measureText(line).width > width && line.length > 1) {
        let n = line.length;
        while (n > 1 && ctx.measureText(line.slice(0, n)).width > width) n--;
        out.push(line.slice(0, n));
        line = line.slice(n);
      }
    });
    out.push(line.trimEnd());
  });
  return out;
}

// Lays the blocks out on pages: a list of pages, each a list of draw steps.
export function layout(ctx, blocks) {
  const pages = [[]];
  let y = M;
  const width = W - 2 * M;
  const bottom = H - M - FOOT;
  function newPage() { pages.push([]); y = M; }
  function measure(style, text, indent) {
    ctx.font = font(style);
    return wrap(ctx, text, width - (indent || 0)).map((t) => ({ t, style, h: lineH(style) }));
  }
  blocks.forEach((b) => {
    if (b.t === 'page') { if (pages[pages.length - 1].length) newPage(); return; }
    let rows = [], before = 0, keepNext = 0;
    if (b.t === 'entry') {
      rows = measure(STYLE.label, b.label || '');
      (b.lines || []).forEach((l) => { if (l && l.text) rows = rows.concat(measure(STYLE[l.style] || STYLE.value, l.text)); });
      before = 18;
    } else {
      const s = STYLE[b.t] || STYLE.note;
      rows = measure(s, b.text || '');
      before = s.before || 0;
      if (b.t === 'h2') keepNext = 140; // a heading is not left alone at the bottom
    }
    let h = rows.reduce((a, r) => a + r.h + r.style.gap, 0);
    const onTop = y === M;
    if (!onTop && y + before + h + keepNext > bottom) newPage();
    if (y !== M) y += before;
    rows.forEach((r) => {
      if (y + r.h > bottom) newPage(); // a very long entry carries on over the page
      pages[pages.length - 1].push({ text: r.t, style: r.style, y });
      y += r.h + r.style.gap;
    });
    if (b.t === 'h2') {
      pages[pages.length - 1].push({ rule: true, y: y - 4 });
      y += 8;
    }
  });
  return pages;
}

function drawPage(canvas, steps, footer) {
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, W, H);
  ctx.textBaseline = 'top';
  steps.forEach((s) => {
    if (s.rule) { ctx.fillStyle = '#c9dcd9'; ctx.fillRect(M, s.y, W - 2 * M, 3); return; }
    ctx.font = font(s.style); ctx.fillStyle = s.style.color;
    ctx.fillText(s.text, M, s.y);
  });
  ctx.font = font(STYLE.small); ctx.fillStyle = '#777';
  ctx.fillText(footer, M, H - M + 10);
}

function toJpeg(canvas) {
  return new Promise((resolve, reject) => {
    canvas.toBlob((b) => (b ? b.arrayBuffer().then((buf) => resolve(new Uint8Array(buf)), reject) : reject(new Error('jpeg'))), 'image/jpeg', 0.82);
  });
}

// PDF text string in UTF-16BE, so the title can hold any letters.
function pdfText(s) {
  let hex = 'FEFF';
  for (const ch of String(s)) {
    const cp = ch.codePointAt(0);
    const units = cp > 0xffff ? [0xd800 + ((cp - 0x10000) >> 10), 0xdc00 + ((cp - 0x10000) & 0x3ff)] : [cp];
    units.forEach((u) => { hex += u.toString(16).padStart(4, '0').toUpperCase(); });
  }
  return '<' + hex + '>';
}

// A PDF with one full-page JPEG per page.
export function buildPdf(jpegs, title) {
  const enc = new TextEncoder();
  const parts = [], offsets = [];
  let size = 0;
  const add = (x) => { const b = typeof x === 'string' ? enc.encode(x) : x; parts.push(b); size += b.length; };
  const n = jpegs.length;
  // 1 catalog, 2 pages, 3 info, then per page: page, content, image
  const pageObj = (i) => 4 + i * 3;
  add('%PDF-1.4\n'); add(new Uint8Array([37, 226, 227, 207, 211, 10])); // binary marker
  const obj = (num, body) => { offsets[num] = size; add(num + ' 0 obj\n'); body(); add('\nendobj\n'); };
  obj(1, () => add('<< /Type /Catalog /Pages 2 0 R >>'));
  obj(2, () => add('<< /Type /Pages /Count ' + n + ' /Kids [' + jpegs.map((_, i) => pageObj(i) + ' 0 R').join(' ') + '] >>'));
  obj(3, () => add('<< /Title ' + pdfText(title) + ' /Producer (Abroad) >>'));
  const pw = 595.28, ph = 841.89;
  jpegs.forEach((jpg, i) => {
    const p = pageObj(i);
    obj(p, () => add('<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ' + pw + ' ' + ph + '] /Resources << /XObject << /Im0 ' + (p + 2) + ' 0 R >> >> /Contents ' + (p + 1) + ' 0 R >>'));
    const content = 'q ' + pw + ' 0 0 ' + ph + ' 0 0 cm /Im0 Do Q';
    obj(p + 1, () => add('<< /Length ' + content.length + ' >>\nstream\n' + content + '\nendstream'));
    obj(p + 2, () => {
      add('<< /Type /XObject /Subtype /Image /Width ' + W + ' /Height ' + H + ' /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ' + jpg.length + ' >>\nstream\n');
      add(jpg); add('\nendstream');
    });
  });
  const total = 4 + n * 3;
  const xref = size;
  let x = 'xref\n0 ' + total + '\n0000000000 65535 f \n';
  for (let i = 1; i < total; i++) x += String(offsets[i]).padStart(10, '0') + ' 00000 n \n';
  add(x + 'trailer\n<< /Size ' + total + ' /Root 1 0 R /Info 3 0 R >>\nstartxref\n' + xref + '\n%%EOF\n');
  return new Blob(parts, { type: 'application/pdf' });
}

// blocks -> PDF Blob. footer(i, n) gives each page's footer text.
export async function makeSheetPdf(blocks, title, footer) {
  const canvas = document.createElement('canvas');
  canvas.width = W; canvas.height = H;
  const pages = layout(canvas.getContext('2d'), blocks);
  const jpegs = [];
  for (let i = 0; i < pages.length; i++) {
    drawPage(canvas, pages[i], footer(i + 1, pages.length));
    jpegs.push(await toJpeg(canvas));
  }
  return { blob: buildPdf(jpegs, title), pages: pages.length };
}
