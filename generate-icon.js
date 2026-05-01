// Postinstall: generates assets/icon.png using only Node.js built-ins (no extra deps)
const zlib = require('zlib');
const fs = require('fs');
const path = require('path');

const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = (c & 1) ? (0xEDB88320 ^ (c >>> 1)) : (c >>> 1);
    t[n] = c;
  }
  return t;
})();

function crc32(buf) {
  let crc = 0xFFFFFFFF;
  for (const b of buf) crc = CRC_TABLE[(crc ^ b) & 0xFF] ^ (crc >>> 8);
  return (crc ^ 0xFFFFFFFF) >>> 0;
}

function pngChunk(type, data) {
  const lenBuf = Buffer.alloc(4);
  lenBuf.writeUInt32BE(data.length);
  const td = Buffer.concat([Buffer.from(type, 'ascii'), data]);
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(td));
  return Buffer.concat([lenBuf, td, crcBuf]);
}

function makePNG(size, pixelFn) {
  const rows = [];
  for (let y = 0; y < size; y++) {
    rows.push(0); // filter byte: None
    for (let x = 0; x < size; x++) {
      const [r, g, b, a] = pixelFn(x, y);
      rows.push(r, g, b, a);
    }
  }
  const compressed = zlib.deflateSync(Buffer.from(rows), { level: 9 });

  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  ihdr[10] = ihdr[11] = ihdr[12] = 0;

  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), // PNG signature
    pngChunk('IHDR', ihdr),
    pngChunk('IDAT', compressed),
    pngChunk('IEND', Buffer.alloc(0)),
  ]);
}

// Bitcoin orange circle on transparent background
const SIZE = 32;
const png = makePNG(SIZE, (x, y) => {
  const cx = SIZE / 2, cy = SIZE / 2;
  const dx = x - cx + 0.5, dy = y - cy + 0.5;
  const dist = Math.sqrt(dx * dx + dy * dy);
  if (dist <= SIZE / 2 - 1) return [0xF7, 0x93, 0x1A, 255]; // #F7931A bitcoin orange
  if (dist <= SIZE / 2)     return [0xF7, 0x93, 0x1A, 128]; // soft edge
  return [0, 0, 0, 0]; // transparent
});

const assetsDir = path.join(__dirname, 'assets');
if (!fs.existsSync(assetsDir)) fs.mkdirSync(assetsDir, { recursive: true });
fs.writeFileSync(path.join(assetsDir, 'icon.png'), png);
console.log('✓ BTC Advisor icon created (assets/icon.png)');
