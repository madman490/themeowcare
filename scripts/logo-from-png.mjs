// Turns the logo artwork (an RGB PNG on solid black) into transparent, cropped PNGs for the site.
// Usage: node scripts/logo-from-png.mjs <source.png>
// Writes public/brand/meowork-logo.png (full size) and meowork-logo@600.png / @300 (smaller copies).
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { inflateSync, deflateSync } from "node:zlib";

const src = process.argv[2];
if (!src) { console.error("usage: node scripts/logo-from-png.mjs <source.png>"); process.exit(1); }

// ---- minimal PNG reader (8-bit RGB/RGBA, not interlaced) ----
function readPng(buf) {
  let p = 8, w = 0, h = 0, type = 0, idat = [];
  while (p < buf.length) {
    const len = buf.readUInt32BE(p), kind = buf.toString("ascii", p + 4, p + 8), data = buf.subarray(p + 8, p + 8 + len);
    if (kind === "IHDR") { w = data.readUInt32BE(0); h = data.readUInt32BE(4); if (data[8] !== 8 || data[12] !== 0) throw new Error("only 8-bit, non-interlaced PNGs"); type = data[9]; }
    if (kind === "IDAT") idat.push(data);
    if (kind === "IEND") break;
    p += 12 + len;
  }
  const bpp = type === 6 ? 4 : type === 2 ? 3 : 0;
  if (!bpp) throw new Error("only RGB or RGBA PNGs");
  const raw = inflateSync(Buffer.concat(idat)), stride = w * bpp, out = Buffer.alloc(w * h * 4);
  let prev = Buffer.alloc(stride);
  for (let y = 0; y < h; y++) {
    const f = raw[y * (stride + 1)], line = Buffer.from(raw.subarray(y * (stride + 1) + 1, (y + 1) * (stride + 1)));
    for (let x = 0; x < stride; x++) {
      const a = x >= bpp ? line[x - bpp] : 0, b = prev[x], c = x >= bpp ? prev[x - bpp] : 0;
      const pa = Math.abs(b - c), pb = Math.abs(a - c), pc = Math.abs(a + b - 2 * c);
      line[x] = (line[x] + [0, a, b, (a + b) >> 1, pa <= pb && pa <= pc ? a : pb <= pc ? b : c][f]) & 255;
    }
    for (let x = 0; x < w; x++) for (let k = 0; k < 4; k++) out[(y * w + x) * 4 + k] = k < bpp ? line[x * bpp + k] : 255;
    prev = line;
  }
  return { w, h, px: out };
}

// ---- minimal PNG writer (RGBA) ----
const crcTable = Array.from({ length: 256 }, (_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
const crc = (b) => { let c = 0xffffffff; for (const x of b) c = crcTable[(c ^ x) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
function chunk(kind, data) { const len = Buffer.alloc(4); len.writeUInt32BE(data.length); const body = Buffer.concat([Buffer.from(kind, "ascii"), data]); const c = Buffer.alloc(4); c.writeUInt32BE(crc(body)); return Buffer.concat([len, body, c]); }
function writePng({ w, h, px }) {
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(h, 4); ihdr[8] = 8; ihdr[9] = 6;
  const raw = Buffer.alloc((w * 4 + 1) * h);
  for (let y = 0; y < h; y++) px.copy(raw, y * (w * 4 + 1) + 1, y * w * 4, (y + 1) * w * 4);
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk("IHDR", ihdr), chunk("IDAT", deflateSync(raw, { level: 9 })), chunk("IEND", Buffer.alloc(0))]);
}

// ---- black -> transparent, keeping soft edges ----
// The background is pure black; the darkest artwork (espresso) is far brighter, so brightness gives the alpha.
// Edge pixels are artwork blended with black, so dividing by alpha restores their true colour.
// An edge pixel is (letter colour) x alpha. The letter colour is taken from the brightest pixel nearby
// (the solid inside of the same stroke), and alpha = brightness / that colour's brightness.
const BG = 9, R = 4;
const img = readPng(readFileSync(src));
const { w: W, h: H } = img, srcPx = Buffer.from(img.px);
const bright = (i) => Math.max(srcPx[i], srcPx[i + 1], srcPx[i + 2]);
for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
  const i = (y * W + x) * 4, m = bright(i);
  if (m <= BG) { img.px.fill(0, i, i + 4); continue; }
  // only pixels that touch the background are edges; stray specks (few lit neighbours) are dropped
  let bgNear = false, lit = 0;
  for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) {
    const yy = y + dy, xx = x + dx;
    if (yy < 0 || yy >= H || xx < 0 || xx >= W) { bgNear = true; continue; }
    const mj = bright((yy * W + xx) * 4);
    if (mj <= BG) bgNear = true; else if (Math.abs(dx) <= 1 && Math.abs(dy) <= 1) lit++;
  }
  if (lit < 4) { img.px.fill(0, i, i + 4); continue; }
  if (!bgNear) continue; // solid inside: keep as is, fully opaque
  let best = i, bm = m;
  for (let dy = -R; dy <= R; dy++) for (let dx = -R; dx <= R; dx++) {
    const yy = y + dy, xx = x + dx;
    if (yy < 0 || yy >= H || xx < 0 || xx >= W) continue;
    const j = (yy * W + xx) * 4, mj = bright(j);
    if (mj > bm) { bm = mj; best = j; }
  }
  const a = Math.min(1, (1.08 * (m - BG)) / Math.max(1, bm - BG));
  if (a < 0.98) for (let k = 0; k < 3; k++) img.px[i + k] = srcPx[best + k];
  img.px[i + 3] = Math.round(a * 255);
}

// ---- crop to the artwork, with a small margin ----
let x0 = img.w, y0 = img.h, x1 = 0, y1 = 0;
for (let y = 0; y < img.h; y++) for (let x = 0; x < img.w; x++) if (img.px[(y * img.w + x) * 4 + 3] > 8) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
const pad = 6; x0 = Math.max(0, x0 - pad); y0 = Math.max(0, y0 - pad); x1 = Math.min(img.w - 1, x1 + pad); y1 = Math.min(img.h - 1, y1 + pad);
const cw = x1 - x0 + 1, ch = y1 - y0 + 1, crop = Buffer.alloc(cw * ch * 4);
for (let y = 0; y < ch; y++) img.px.copy(crop, y * cw * 4, ((y + y0) * img.w + x0) * 4, ((y + y0) * img.w + x1 + 1) * 4);
const full = { w: cw, h: ch, px: crop };

// ---- smaller copies (area average, premultiplied so edges stay clean) ----
function resize(im, nw) {
  const nh = Math.round((im.h * nw) / im.w), out = Buffer.alloc(nw * nh * 4), sx = im.w / nw, sy = im.h / nh;
  for (let y = 0; y < nh; y++) for (let x = 0; x < nw; x++) {
    let r = 0, g = 0, b = 0, a = 0, n = 0;
    for (let yy = Math.floor(y * sy); yy < Math.min(im.h, Math.ceil((y + 1) * sy)); yy++)
      for (let xx = Math.floor(x * sx); xx < Math.min(im.w, Math.ceil((x + 1) * sx)); xx++) {
        const i = (yy * im.w + xx) * 4, al = im.px[i + 3] / 255;
        r += im.px[i] * al; g += im.px[i + 1] * al; b += im.px[i + 2] * al; a += al; n++;
      }
    const o = (y * nw + x) * 4;
    if (a > 0) { out[o] = Math.round(r / a); out[o + 1] = Math.round(g / a); out[o + 2] = Math.round(b / a); }
    out[o + 3] = Math.round((a / n) * 255);
  }
  return { w: nw, h: nh, px: out };
}

// ---- variants: dark backgrounds (espresso -> ivory) and one-colour ----
function recolor(im, fn) {
  const px = Buffer.from(im.px);
  for (let i = 0; i < px.length; i += 4) if (px[i + 3]) { const c = fn(px[i], px[i + 1], px[i + 2]); px[i] = c[0]; px[i + 1] = c[1]; px[i + 2] = c[2]; }
  return { w: im.w, h: im.h, px };
}
const IVORY = [251, 247, 242], ESPRESSO = [59, 42, 31];
const isEspresso = (r, g, b) => Math.max(r, g, b) < 95; // the dark letters; caramel and cream are much lighter
const variants = {
  "meowork-logo": full,
  "meowork-logo-dark": recolor(full, (r, g, b) => (isEspresso(r, g, b) ? IVORY : [r, g, b])),
  "meowork-logo-mono": recolor(full, () => ESPRESSO),
  "meowork-logo-mono-light": recolor(full, () => IVORY),
};
mkdirSync("public/brand", { recursive: true });
for (const [name, im] of Object.entries(variants)) {
  writeFileSync(`public/brand/${name}.png`, writePng(im));
  for (const nw of [600, 300]) writeFileSync(`public/brand/${name}@${nw}.png`, writePng(resize(im, nw)));
}
console.log(`logo ${cw}x${ch} (from ${img.w}x${img.h}) -> public/brand/: ${Object.keys(variants).join(", ")} (full, @600, @300)`);
