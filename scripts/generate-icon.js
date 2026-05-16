const { PNG } = require('pngjs');
const fs = require('fs');
const path = require('path');

const SIZE = 256;
const cx = SIZE / 2;
const cy = SIZE / 2;
const r = 100;

const png = new PNG({ width: SIZE, height: SIZE });

function setPixel(x, y, r, g, b, a) {
  const idx = (y * SIZE + x) * 4;
  png.data[idx] = r;
  png.data[idx + 1] = g;
  png.data[idx + 2] = b;
  png.data[idx + 3] = a;
}

function dist(x1, y1, x2, y2) {
  return Math.sqrt((x1 - x2) ** 2 + (y1 - y2) ** 2);
}

// Fill transparent background
for (let y = 0; y < SIZE; y++) {
  for (let x = 0; x < SIZE; x++) {
    setPixel(x, y, 0, 0, 0, 0);
  }
}

const accentR = 0, accentG = 120, accentB = 215;
const darkR = 40, darkG = 44, darkB = 52;

// Shield body
const topY = 30, botY = 210;
const midX = cx;

for (let row = topY; row <= botY; row++) {
  const t = (row - topY) / (botY - topY);
  const halfW = Math.round(100 - t * 15);
  for (let col = midX - halfW; col <= midX + halfW; col++) {
    const mix = t;
    const rr = Math.round(accentR * (1 - mix) + darkR * mix);
    const gg = Math.round(accentG * (1 - mix) + darkG * mix);
    const bb = Math.round(accentB * (1 - mix) + darkB * mix);
    setPixel(col, row, rr, gg, bb, 255);
  }
}

// Inner lighter area
const innerTop = 55, innerBot = 185;
for (let row = innerTop; row <= innerBot; row++) {
  const t = (row - innerTop) / (innerBot - innerTop);
  const halfW = Math.round(80 - t * 10);
  for (let col = midX - halfW; col <= midX + halfW; col++) {
    const rr = Math.round(60 + 80 * (1 - t));
    const gg = Math.round(100 + 60 * (1 - t));
    const bb = Math.round(180 + 40 * (1 - t));
    if (dist(col + 0.5, row + 0.5, midX, row) <= halfW) {
      setPixel(col, row, rr, gg, bb, 255);
    }
  }
}

// Database cylinder
const dbTop = 95, dbBot = 170, dbW = 50;
for (let row = dbTop; row <= dbBot; row++) {
  for (let col = midX - dbW; col <= midX + dbW; col++) {
    if (dist(col + 0.5, row + 0.5, midX, row) <= dbW) {
      const shade = 1 - (row - dbTop) / (dbBot - dbTop);
      const rr = Math.round(255 * (0.3 + 0.4 * shade));
      const gg = Math.round(255 * (0.3 + 0.4 * shade));
      const bb = Math.round(255 * (0.3 + 0.4 * shade));
      setPixel(col, row, rr, gg, bb, 230);
    }
  }
}

// Cylinder lines
for (let row = 110; row <= 155; row += 15) {
  for (let col = midX - dbW; col <= midX + dbW; col++) {
    if (dist(col + 0.5, row + 0.5, midX, row) <= dbW) {
      setPixel(col, row, 255, 255, 255, 60);
    }
  }
}

// Checkmark
const chkY = 75;
for (let i = 0; i < 6; i++) {
  for (let dx = -2; dx <= 2; dx++) {
    for (let dy = -2; dy <= 2; dy++) {
      const x = Math.round(midX - 25 + i * 10 + dx);
      const y = Math.round(chkY + i * 3 + dy);
      if (x >= 0 && x < SIZE && y >= 0 && y < SIZE) {
        setPixel(x, y, 63, 185, 80, 255);
      }
    }
  }
}

const pngBuf = PNG.sync.write(png);
const buildDir = path.join(__dirname, '..', 'build');

// Write PNG
fs.mkdirSync(buildDir, { recursive: true });
fs.writeFileSync(path.join(buildDir, 'icon.png'), pngBuf);

// Build ICO from PNG data
// ICO header: reserved(2) + type(2) + count(2)
const icoHeader = Buffer.alloc(6);
icoHeader.writeUInt16LE(0, 0);     // reserved
icoHeader.writeUInt16LE(1, 2);     // type: ICO
icoHeader.writeUInt16LE(1, 4);     // count: 1

// ICO directory entry: 16 bytes
const entry = Buffer.alloc(16);
entry.writeUInt8(0, 0);   // width (0 = 256)
entry.writeUInt8(0, 1);   // height (0 = 256)
entry.writeUInt8(0, 2);   // colors
entry.writeUInt8(0, 3);   // reserved
entry.writeUInt16LE(1, 4);  // planes
entry.writeUInt16LE(32, 6); // bpp
entry.writeUInt32LE(pngBuf.length, 8);  // size
entry.writeUInt32LE(22, 12); // offset (6 + 16)

const icoBuf = Buffer.concat([icoHeader, entry, pngBuf]);
fs.writeFileSync(path.join(buildDir, 'icon.ico'), icoBuf);

// Also write a smaller 32x32 PNG for the tray
const smallPng = new PNG({ width: 32, height: 32 });
for (let y = 0; y < 32; y++) {
  for (let x = 0; x < 32; x++) {
    const srcX = Math.floor(x * SIZE / 32);
    const srcY = Math.floor(y * SIZE / 32);
    const idx = (srcY * SIZE + srcX) * 4;
    const si = (y * 32 + x) * 4;
    smallPng.data[si] = png.data[idx];
    smallPng.data[si + 1] = png.data[idx + 1];
    smallPng.data[si + 2] = png.data[idx + 2];
    smallPng.data[si + 3] = png.data[idx + 3];
  }
}
fs.writeFileSync(path.join(buildDir, 'icon-small.png'), PNG.sync.write(smallPng));

console.log('Icons generated in ' + buildDir);
