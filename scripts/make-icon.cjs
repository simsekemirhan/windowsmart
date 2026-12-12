// MOG Desktop simgesini (PNG) kodla üretir - dış araç gerekmez.
const zlib = require('zlib');
const fs = require('fs');
const path = require('path');

const crcTable = (() => { const t = []; for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
const crc32 = (b) => { let c = 0xffffffff; for (const x of b) c = crcTable[(c ^ x) & 0xff] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
function chunk(type, data) {
  const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
  const td = Buffer.concat([Buffer.from(type), data]);
  const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(td));
  return Buffer.concat([len, td, crc]);
}
function png(w, h, rgba) {
  const raw = Buffer.alloc((w * 4 + 1) * h);
  for (let y = 0; y < h; y++) { raw[y * (w * 4 + 1)] = 0; rgba.copy(raw, y * (w * 4 + 1) + 1, y * w * 4, (y + 1) * w * 4); }
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(h, 4); ihdr[8] = 8; ihdr[9] = 6;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', zlib.deflateSync(raw, { level: 9 })), chunk('IEND', Buffer.alloc(0))]);
}
// işaretli mesafe: yuvarlatılmış dikdörtgen (birim: 0..512)
const sdRect = (px, py, x0, y0, x1, y1, r) => {
  const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, hx = (x1 - x0) / 2 - r, hy = (y1 - y0) / 2 - r;
  const dx = Math.abs(px - cx) - hx, dy = Math.abs(py - cy) - hy;
  return Math.hypot(Math.max(dx, 0), Math.max(dy, 0)) + Math.min(Math.max(dx, dy), 0) - r;
};
function render(size) {
  const buf = Buffer.alloc(size * size * 4);
  const s = 512 / size;
  const panels = [[92, 92, 302, 250, 0.96], [322, 92, 420, 330, 0.72], [92, 272, 302, 420, 0.72], [322, 352, 420, 420, 0.5]];
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const px = (x + 0.5) * s, py = (y + 0.5) * s, aa = s * 0.75;
    const d = sdRect(px, py, 16, 16, 496, 496, 112);
    const cov = Math.min(1, Math.max(0, 0.5 - d / aa));
    if (cov <= 0) continue;
    const t = (px + py) / 1024;
    let r = 37 + (139 - 37) * t, g = 99 + (92 - 99) * t, b = 235 + (246 - 235) * t;
    for (const [x0, y0, x1, y1, a] of panels) {
      const pd = sdRect(px, py, x0, y0, x1, y1, 26);
      const pc = Math.min(1, Math.max(0, 0.5 - pd / aa)) * a;
      r = r + (255 - r) * pc; g = g + (255 - g) * pc; b = b + (255 - b) * pc;
    }
    const i = (y * size + x) * 4;
    buf[i] = r; buf[i + 1] = g; buf[i + 2] = b; buf[i + 3] = Math.round(cov * 255);
  }
  return png(size, size, buf);
}
const root = path.join(__dirname, '..');
fs.mkdirSync(path.join(root, 'build'), { recursive: true });
fs.mkdirSync(path.join(root, 'electron', 'assets'), { recursive: true });
fs.writeFileSync(path.join(root, 'build', 'icon.png'), render(512));
fs.writeFileSync(path.join(root, 'electron', 'assets', 'icon.png'), render(256));
fs.writeFileSync(path.join(root, 'electron', 'assets', 'tray.png'), render(32));
console.log('Simgeler üretildi.');
