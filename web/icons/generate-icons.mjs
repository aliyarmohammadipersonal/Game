// Generates Tiny Us PWA icons (192, 512, apple-touch 180) as PNGs with no dependencies.
// Run: node web/icons/generate-icons.mjs
import zlib from "node:zlib";
import fs from "node:fs";
import path from "node:path";

const OUT = path.dirname(new URL(import.meta.url).pathname);

function crc32(buf) {
  let c = ~0;
  for (let i = 0; i < buf.length; i++) {
    c ^= buf[i];
    for (let k = 0; k < 8; k++) c = (c >>> 1) ^ (0xedb88320 & -(c & 1));
  }
  return (~c) >>> 0;
}

function chunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const typeBuf = Buffer.from(type, "ascii");
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
  return Buffer.concat([len, typeBuf, data, crc]);
}

function makePNG(size, draw) {
  const w = size, h = size;
  const raw = Buffer.alloc(h * (1 + w * 4));
  for (let y = 0; y < h; y++) {
    raw[y * (1 + w * 4)] = 0; // filter: none
    for (let x = 0; x < w; x++) {
      const [r, g, b, a] = draw(x, y, w, h);
      const o = y * (1 + w * 4) + 1 + x * 4;
      raw[o] = r; raw[o + 1] = g; raw[o + 2] = b; raw[o + 3] = a;
    }
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(h, 4);
  ihdr[8] = 8; ihdr[9] = 6; ihdr[10] = 0; ihdr[11] = 0; ihdr[12] = 0;
  const idat = zlib.deflateSync(raw);
  const png = Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk("IHDR", ihdr),
    chunk("IDAT", idat),
    chunk("IEND", Buffer.alloc(0))
  ]);
  return png;
}

// Cozy sunset gradient background.
function bg(x, y, w, h) {
  const t = y / h;
  const top = [58, 38, 92];     // deep purple
  const bot = [255, 138, 140];  // warm pink
  const r = Math.round(top[0] + (bot[0] - top[0]) * t);
  const g = Math.round(top[1] + (bot[1] - top[1]) * t);
  const b = Math.round(top[2] + (bot[2] - top[2]) * t);
  return [r, g, b, 255];
}

// Heart test: classic implicit heart curve.
function inHeart(cx, cy, s, x, y) {
  const nx = (x - cx) / s;
  const ny = (y - cy) / s;
  const v = Math.pow(nx * nx + ny * ny - 1, 3) - nx * nx * ny * ny * ny;
  return v <= 0;
}

function blend(dst, src) {
  const a = src[3] / 255;
  return [
    Math.round(dst[0] * (1 - a) + src[0] * a),
    Math.round(dst[1] * (1 - a) + src[1] * a),
    Math.round(dst[2] * (1 - a) + src[2] * a),
    dst[3]
  ];
}

function drawIcon(x, y, w, h) {
  let c = bg(x, y, w, h);
  // soft glow
  const cx = w / 2, cy = h / 2;
  // big white heart
  const s = w * 0.34;
  if (inHeart(cx, cy + h * 0.06, s, x, y)) c = blend(c, [255, 246, 240, 255]);
  // inner pink heart
  if (inHeart(cx, cy + h * 0.06, s * 0.52, x, y)) c = blend(c, [255, 122, 162, 255]);
  // two little cat ears (triangles) on top of heart
  const earColor = [42, 33, 64, 255];
  const ex1 = cx - s * 0.5, ex2 = cx + s * 0.5, ey = cy - s * 0.55;
  const earW = s * 0.16, earH = s * 0.22;
  if (y >= ey && y <= ey + earH) {
    const frac = (y - ey) / earH;
    if (Math.abs(x - ex1) <= earW * frac) c = blend(c, earColor);
    if (Math.abs(x - ex2) <= earW * frac) c = blend(c, earColor);
  }
  return c;
}

for (const [name, size] of [["icon-192.png", 192], ["icon-512.png", 512], ["apple-touch-icon.png", 180]]) {
  const png = makePNG(size, (x, y, w, h) => drawIcon(x, y, w, h));
  fs.writeFileSync(path.join(OUT, name), png);
  console.log("wrote", name, size + "x" + size, png.length, "bytes");
}
