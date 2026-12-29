/*
QR codes for Abroad's invitation links, from Ledger's encoder: small,
self-contained and offline (byte mode, error correction level M,
versions 1-10, so up to about 210 characters).
*/
var qrEncode = (function () {
  var EXP = [], LOG = [];
  (function () {
    var x = 1, i;
    for (i = 0; i < 255; i++) { EXP[i] = x; LOG[x] = i; x <<= 1; if (x & 256) x ^= 0x11d; }
    for (i = 255; i < 512; i++) EXP[i] = EXP[i - 255];
  })();
  function gmul(a, b) { return (a === 0 || b === 0) ? 0 : EXP[LOG[a] + LOG[b]]; }

  function rsRemainder(data, n) {
    var gen = [1], i, j;
    for (i = 0; i < n; i++) {
      var next = [];
      for (j = 0; j <= gen.length; j++) next.push(0);
      for (j = 0; j < gen.length; j++) { next[j] ^= gen[j]; next[j + 1] ^= gmul(gen[j], EXP[i]); }
      gen = next;
    }
    var res = [];
    for (i = 0; i < n; i++) res.push(0);
    data.forEach(function (b) {
      var factor = b ^ res.shift();
      res.push(0);
      for (var k = 0; k < n; k++) res[k] ^= gmul(gen[k + 1], factor);
    });
    return res;
  }

  // [group blocks as [count, dataCodewordsPerBlock]], EC codewords per block
  var SPECS = [null,
    { ec: 10, blocks: [[1, 16]] }, { ec: 16, blocks: [[1, 28]] }, { ec: 26, blocks: [[1, 44]] },
    { ec: 18, blocks: [[2, 32]] }, { ec: 24, blocks: [[2, 43]] }, { ec: 16, blocks: [[4, 27]] },
    { ec: 18, blocks: [[4, 31]] }, { ec: 22, blocks: [[2, 38], [2, 39]] }, { ec: 22, blocks: [[3, 36], [2, 37]] },
    { ec: 26, blocks: [[4, 43], [1, 44]] }
  ];
  var ALIGN = [null, [], [6, 18], [6, 22], [6, 26], [6, 30], [6, 34], [6, 22, 38], [6, 24, 42], [6, 26, 46], [6, 28, 50]];

  function formatBits(ecBits, mask) {
    var data = (ecBits << 3) | mask, rem = data << 10;
    for (var i = 4; i >= 0; i--) if ((rem >> (i + 10)) & 1) rem ^= 0x537 << i;
    return ((data << 10) | rem) ^ 0x5412;
  }
  function versionBits(v) {
    var rem = v << 12;
    for (var i = 5; i >= 0; i--) if ((rem >> (i + 12)) & 1) rem ^= 0x1F25 << i;
    return (v << 12) | rem;
  }

  function maskHit(m, r, c) {
    switch (m) {
      case 0: return (r + c) % 2 === 0;
      case 1: return r % 2 === 0;
      case 2: return c % 3 === 0;
      case 3: return (r + c) % 3 === 0;
      case 4: return (Math.floor(r / 2) + Math.floor(c / 3)) % 2 === 0;
      case 5: return (r * c) % 2 + (r * c) % 3 === 0;
      case 6: return ((r * c) % 2 + (r * c) % 3) % 2 === 0;
      default: return ((r + c) % 2 + (r * c) % 3) % 2 === 0;
    }
  }

  function penalty(m) {
    var size = m.length, score = 0, r, c, dark = 0;
    function lineScore(line) {
      var s = 0, run = 1, i;
      for (i = 1; i <= line.length; i++) {
        if (i < line.length && line[i] === line[i - 1]) run++;
        else { if (run >= 5) s += 3 + (run - 5); run = 1; }
      }
      var str = line.map(function (b) { return b ? '1' : '0'; }).join('');
      ['00001011101', '10111010000'].forEach(function (p) {
        var at = str.indexOf(p);
        while (at !== -1) { s += 40; at = str.indexOf(p, at + 1); }
      });
      return s;
    }
    for (r = 0; r < size; r++) {
      score += lineScore(m[r]);
      var col = [];
      for (c = 0; c < size; c++) { col.push(m[c][r]); if (m[r][c]) dark++; }
      score += lineScore(col);
    }
    for (r = 0; r < size - 1; r++) for (c = 0; c < size - 1; c++) {
      if (m[r][c] === m[r][c + 1] && m[r][c] === m[r + 1][c] && m[r][c] === m[r + 1][c + 1]) score += 3;
    }
    var total = size * size;
    score += (Math.ceil(Math.abs(dark * 20 - total * 10) / total) - 1) * 10;
    return score;
  }

  function build(version, codewords) {
    var size = 17 + 4 * version, mod = [], fn = [], r, c, i;
    for (r = 0; r < size; r++) {
      mod.push([]); fn.push([]);
      for (c = 0; c < size; c++) { mod[r].push(false); fn[r].push(false); }
    }
    function setFn(rr, cc, dark) { mod[rr][cc] = dark; fn[rr][cc] = true; }
    for (i = 0; i < size; i++) { setFn(6, i, i % 2 === 0); setFn(i, 6, i % 2 === 0); }
    function finder(r0, c0) {
      for (var dr = -1; dr <= 7; dr++) for (var dc = -1; dc <= 7; dc++) {
        var rr = r0 + dr, cc = c0 + dc;
        if (rr < 0 || rr >= size || cc < 0 || cc >= size) continue;
        var dist = Math.max(Math.abs(dr - 3), Math.abs(dc - 3));
        setFn(rr, cc, dist !== 2 && dist !== 4);
      }
    }
    finder(0, 0); finder(0, size - 7); finder(size - 7, 0);
    var pos = ALIGN[version], last = pos.length - 1;
    pos.forEach(function (pr, ai) {
      pos.forEach(function (pc, aj) {
        if ((ai === 0 && aj === 0) || (ai === 0 && aj === last) || (ai === last && aj === 0)) return;
        for (var dr = -2; dr <= 2; dr++) for (var dc = -2; dc <= 2; dc++) setFn(pr + dr, pc + dc, Math.max(Math.abs(dr), Math.abs(dc)) !== 1);
      });
    });
    function formatCells() {
      var a = [], b = [];
      for (i = 0; i < 15; i++) {
        if (i <= 5) a.push([i, 8]); else if (i === 6) a.push([7, 8]); else if (i === 7) a.push([8, 8]);
        else if (i === 8) a.push([8, 7]); else a.push([8, 14 - i]);
        if (i < 8) b.push([8, size - 1 - i]); else b.push([size - 15 + i, 8]);
      }
      return [a, b];
    }
    var fc = formatCells();
    fc[0].concat(fc[1]).forEach(function (p) { setFn(p[0], p[1], false); });
    setFn(size - 8, 8, true);
    if (version >= 7) {
      var vb = versionBits(version);
      for (i = 0; i < 18; i++) {
        var bit = ((vb >> i) & 1) === 1, a2 = size - 11 + (i % 3), b2 = Math.floor(i / 3);
        setFn(b2, a2, bit); setFn(a2, b2, bit);
      }
    }
    var bits = [];
    codewords.forEach(function (cw) { for (var k = 7; k >= 0; k--) bits.push((cw >> k) & 1); });
    var idx = 0;
    for (var right = size - 1; right >= 1; right -= 2) {
      if (right === 6) right = 5;
      for (var vert = 0; vert < size; vert++) {
        for (var j = 0; j < 2; j++) {
          var cc2 = right - j, upward = ((right + 1) & 2) === 0, rr2 = upward ? size - 1 - vert : vert;
          if (!fn[rr2][cc2] && idx < bits.length) mod[rr2][cc2] = bits[idx++] === 1;
        }
      }
    }
    var best = null, bestPen = Infinity;
    for (var mk = 0; mk < 8; mk++) {
      var copy = mod.map(function (row) { return row.slice(); });
      for (r = 0; r < size; r++) for (c = 0; c < size; c++) if (!fn[r][c] && maskHit(mk, r, c)) copy[r][c] = !copy[r][c];
      var fb = formatBits(0, mk);
      for (i = 0; i < 15; i++) {
        var bv = ((fb >> i) & 1) === 1;
        copy[fc[0][i][0]][fc[0][i][1]] = bv;
        copy[fc[1][i][0]][fc[1][i][1]] = bv;
      }
      var pen = penalty(copy);
      if (pen < bestPen) { best = copy; bestPen = pen; }
    }
    return best;
  }

  function encode(text) {
    var bytes = Array.prototype.slice.call(new TextEncoder().encode(text));
    var version, spec, dataCw = 0, ccBits;
    for (version = 1; version <= 10; version++) {
      spec = SPECS[version];
      dataCw = spec.blocks.reduce(function (s, g) { return s + g[0] * g[1]; }, 0);
      ccBits = version < 10 ? 8 : 16;
      if (4 + ccBits + bytes.length * 8 <= dataCw * 8) break;
    }
    if (version > 10) throw new Error('qr_too_long');
    var bits = [];
    function push(val, len) { for (var k = len - 1; k >= 0; k--) bits.push((val >> k) & 1); }
    push(4, 4); push(bytes.length, ccBits);
    bytes.forEach(function (b) { push(b, 8); });
    var cap = dataCw * 8;
    push(0, Math.min(4, cap - bits.length));
    while (bits.length % 8) bits.push(0);
    var padBytes = [0xEC, 0x11], pi = 0;
    while (bits.length < cap) push(padBytes[pi++ % 2], 8);
    var data = [], i, j;
    for (i = 0; i < bits.length; i += 8) { var v = 0; for (j = 0; j < 8; j++) v = (v << 1) | bits[i + j]; data.push(v); }
    var blocks = [], off = 0;
    spec.blocks.forEach(function (g) {
      for (var k = 0; k < g[0]; k++) { blocks.push({ data: data.slice(off, off + g[1]) }); off += g[1]; }
    });
    blocks.forEach(function (b) { b.ec = rsRemainder(b.data, spec.ec); });
    var maxLen = Math.max.apply(null, blocks.map(function (b) { return b.data.length; })), out = [];
    for (i = 0; i < maxLen; i++) blocks.forEach(function (b) { if (i < b.data.length) out.push(b.data[i]); });
    for (i = 0; i < spec.ec; i++) blocks.forEach(function (b) { out.push(b.ec[i]); });
    return build(version, out);
  }
  encode._rs = rsRemainder;
  encode._formatBits = formatBits;
  encode._versionBits = versionBits;
  return encode;
})();

export function qrSvg(text) {
  var m = qrEncode(text), n = m.length, quiet = 4, d = '';
  for (var r = 0; r < n; r++) for (var c = 0; c < n; c++) if (m[r][c]) d += 'M' + (c + quiet) + ',' + (r + quiet) + 'h1v1h-1z';
  var box = n + 2 * quiet;
  return '<svg viewBox="0 0 ' + box + ' ' + box + '" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="QR-kod" shape-rendering="crispEdges">' +
    '<rect width="' + box + '" height="' + box + '" fill="#fff"/><path d="' + d + '" fill="#000"/></svg>';
}

