// ORCUS Station — 资源生成脚本（可复现）
// 运行: node tools/generate.mjs  （在项目根目录下）
import { deflateSync } from "node:zlib";
import { writeFile, mkdir } from "node:fs/promises";
import path from "node:path";
import { pathToFileURL } from "node:url";

/* ============ PNG 编码器（纯手写） ============ */
const CRC_TABLE = (() => {
  const t = new Int32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
    t[n] = c;
  }
  return t;
})();

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function chunk(type, data) {
  const out = Buffer.alloc(12 + data.length);
  out.writeUInt32BE(data.length, 0);
  out.write(type, 4, "ascii");
  data.copy(out, 8);
  out.writeUInt32BE(crc32(out.subarray(4, 8 + data.length)), 8 + data.length);
  return out;
}

function encodePNG(width, height, rgb) {
  const sig = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 2; // color type: RGB
  const stride = width * 3;
  const raw = Buffer.alloc((stride + 1) * height);
  for (let y = 0; y < height; y++) {
    raw[y * (stride + 1)] = 0; // filter: None
    rgb.copy(raw, y * (stride + 1) + 1, y * stride, (y + 1) * stride);
  }
  return Buffer.concat([
    sig,
    chunk("IHDR", ihdr),
    chunk("IDAT", deflateSync(raw, { level: 9 })),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}

/* ============ 确定性伪随机（保证生成可复现） ============ */
function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/* ============ 画布基元 ============ */
const clamp = (v) => (v < 0 ? 0 : v > 255 ? 255 : Math.round(v));

function canvas(w, h) {
  return { w, h, data: Buffer.alloc(w * h * 3) };
}
function set(c, x, y, r, g, b) {
  x = Math.round(x);
  y = Math.round(y);
  if (x < 0 || y < 0 || x >= c.w || y >= c.h) return;
  const i = (y * c.w + x) * 3;
  c.data[i] = clamp(r);
  c.data[i + 1] = clamp(g);
  c.data[i + 2] = clamp(b);
}
function blend(c, x, y, r, g, b, a) {
  x = Math.round(x);
  y = Math.round(y);
  if (x < 0 || y < 0 || x >= c.w || y >= c.h || a <= 0) return;
  const i = (y * c.w + x) * 3;
  c.data[i] = clamp(c.data[i] * (1 - a) + r * a);
  c.data[i + 1] = clamp(c.data[i + 1] * (1 - a) + g * a);
  c.data[i + 2] = clamp(c.data[i + 2] * (1 - a) + b * a);
}
function vGrad(c, y0, y1, c0, c1) {
  for (let y = y0; y <= y1; y++) {
    const t = y1 === y0 ? 0 : (y - y0) / (y1 - y0);
    const r = clamp(c0[0] + (c1[0] - c0[0]) * t);
    const g = clamp(c0[1] + (c1[1] - c0[1]) * t);
    const b = clamp(c0[2] + (c1[2] - c0[2]) * t);
    for (let x = 0; x < c.w; x++) set(c, x, y, r, g, b);
  }
}
function rect(c, x0, y0, x1, y1, col, alpha = 1) {
  const xa = Math.max(0, Math.floor(x0));
  const xb = Math.min(c.w - 1, Math.floor(x1));
  const ya = Math.max(0, Math.floor(y0));
  const yb = Math.min(c.h - 1, Math.floor(y1));
  for (let y = ya; y <= yb; y++) {
    for (let x = xa; x <= xb; x++) {
      if (alpha >= 1) set(c, x, y, col[0], col[1], col[2]);
      else blend(c, x, y, col[0], col[1], col[2], alpha);
    }
  }
}
function line(c, x0, y0, x1, y1, col, w = 1, alpha = 1) {
  const steps = Math.max(1, Math.ceil(Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0))));
  for (let s = 0; s <= steps; s++) {
    const t = s / steps;
    const x = Math.round(x0 + (x1 - x0) * t);
    const y = Math.round(y0 + (y1 - y0) * t);
    for (let i = 0; i < w; i++) {
      for (let j = 0; j < w; j++) {
        if (alpha >= 1) set(c, x + i, y + j, col[0], col[1], col[2]);
        else blend(c, x + i, y + j, col[0], col[1], col[2], alpha);
      }
    }
  }
}
function circle(c, cx, cy, rad, col, falloff = 1, maxAlpha = 1) {
  const xa = Math.max(0, Math.floor(cx - rad));
  const xb = Math.min(c.w - 1, Math.ceil(cx + rad));
  const ya = Math.max(0, Math.floor(cy - rad));
  const yb = Math.min(c.h - 1, Math.ceil(cy + rad));
  for (let y = ya; y <= yb; y++) {
    for (let x = xa; x <= xb; x++) {
      const d = Math.hypot(x - cx, y - cy);
      if (d <= rad) {
        const a = (falloff === 1 ? 1 : Math.max(0, 1 - d / rad) ** falloff) * maxAlpha;
        blend(c, x, y, col[0], col[1], col[2], a);
      }
    }
  }
}
function ring(c, cx, cy, rad, thickness, col, alpha = 0.4) {
  const xa = Math.max(0, Math.floor(cx - rad - thickness));
  const xb = Math.min(c.w - 1, Math.ceil(cx + rad + thickness));
  const ya = Math.max(0, Math.floor(cy - rad - thickness));
  const yb = Math.min(c.h - 1, Math.ceil(cy + rad + thickness));
  for (let y = ya; y <= yb; y++) {
    for (let x = xa; x <= xb; x++) {
      const d = Math.abs(Math.hypot(x - cx, y - cy) - rad);
      if (d <= thickness) {
        const a = (1 - d / thickness) * alpha;
        blend(c, x, y, col[0], col[1], col[2], a);
      }
    }
  }
}
function noise(c, amt, rng) {
  for (let i = 0; i < c.data.length; i += 3) {
    const n = (rng() * 2 - 1) * amt;
    c.data[i] = clamp(c.data[i] + n);
    c.data[i + 1] = clamp(c.data[i + 1] + n);
    c.data[i + 2] = clamp(c.data[i + 2] + n);
  }
}
function vignette(c, strength = 0.45) {
  const cx = c.w / 2, cy = c.h / 2;
  const maxD = Math.hypot(cx, cy);
  for (let y = 0; y < c.h; y++) {
    for (let x = 0; x < c.w; x++) {
      const d = Math.hypot(x - cx, y - cy) / maxD;
      const f = 1 - Math.max(0, d - 0.48) * strength;
      const i = (y * c.w + x) * 3;
      c.data[i] = clamp(c.data[i] * f);
      c.data[i + 1] = clamp(c.data[i + 1] * f);
      c.data[i + 2] = clamp(c.data[i + 2] * f);
    }
  }
}
function scanlines(c) {
  for (let y = 0; y < c.h; y += 3) {
    for (let x = 0; x < c.w; x++) {
      const i = (y * c.w + x) * 3;
      c.data[i] = clamp(c.data[i] * 0.85);
      c.data[i + 1] = clamp(c.data[i + 1] * 0.85);
      c.data[i + 2] = clamp(c.data[i + 2] * 0.85);
    }
  }
}

/* ============ 5x7 点阵字体 ============ */
const FONT = {
  "A": ["01110","10001","10001","11111","10001","10001","10001"],
  "B": ["11110","10001","10001","11110","10001","10001","11110"],
  "C": ["01110","10001","10000","10000","10000","10001","01110"],
  "D": ["11110","10001","10001","10001","10001","10001","11110"],
  "E": ["11111","10000","10000","11110","10000","10000","11111"],
  "F": ["11111","10000","10000","11110","10000","10000","10000"],
  "G": ["01110","10001","10000","10111","10001","10001","01111"],
  "H": ["10001","10001","10001","11111","10001","10001","10001"],
  "I": ["01110","00100","00100","00100","00100","00100","01110"],
  "J": ["00111","00010","00010","00010","00010","10010","01100"],
  "K": ["10001","10010","10100","11000","10100","10010","10001"],
  "L": ["10000","10000","10000","10000","10000","10000","11111"],
  "M": ["10001","11011","10101","10101","10001","10001","10001"],
  "N": ["10001","11001","10101","10011","10001","10001","10001"],
  "O": ["01110","10001","10001","10001","10001","10001","01110"],
  "P": ["11110","10001","10001","11110","10000","10000","10000"],
  "Q": ["01110","10001","10001","10001","10101","10010","01101"],
  "R": ["11110","10001","10001","11110","10100","10010","10001"],
  "S": ["01111","10000","10000","01110","00001","00001","11110"],
  "T": ["11111","00100","00100","00100","00100","00100","00100"],
  "U": ["10001","10001","10001","10001","10001","10001","01110"],
  "V": ["10001","10001","10001","10001","10001","01010","00100"],
  "W": ["10001","10001","10001","10101","10101","10101","01010"],
  "X": ["10001","10001","01010","00100","01010","10001","10001"],
  "Y": ["10001","10001","01010","00100","00100","00100","00100"],
  "Z": ["11111","00001","00010","00100","01000","10000","11111"],
  "0": ["01110","10001","10011","10101","11001","10001","01110"],
  "1": ["00100","01100","00100","00100","00100","00100","01110"],
  "2": ["01110","10001","00001","00010","00100","01000","11111"],
  "3": ["11111","00010","00100","00010","00001","10001","01110"],
  "4": ["00010","00110","01010","10010","11111","00010","00010"],
  "5": ["11111","10000","11110","00001","00001","10001","01110"],
  "6": ["00110","01000","10000","11110","10001","10001","01110"],
  "7": ["11111","00001","00010","00100","01000","01000","01000"],
  "8": ["01110","10001","10001","01110","10001","10001","01110"],
  "9": ["01110","10001","10001","01111","00001","00010","01100"],
  ":": ["00000","00100","00100","00000","00100","00100","00000"],
  "-": ["00000","00000","00000","01110","00000","00000","00000"],
  ".": ["00000","00000","00000","00000","00000","01100","01100"],
  "/": ["00001","00010","00100","01000","10000","00000","00000"],
  " ": ["00000","00000","00000","00000","00000","00000","00000"],
  "?": ["01110","10001","00001","00010","00100","00000","00100"],
  "#": ["01010","11111","01010","01010","11111","01010","00000"],
};

function drawText(c, text, x0, y0, scale, col) {
  let ci = 0;
  for (const ch of text.toUpperCase()) {
    const g = FONT[ch] || FONT["?"];
    for (let row = 0; row < 7; row++) {
      for (let cx = 0; cx < 5; cx++) {
        if (g[row][cx] === "1") {
          const px = x0 + (ci * 6 + cx) * scale;
          const py = y0 + row * scale;
          for (let sy = 0; sy < scale; sy++)
            for (let sx = 0; sx < scale; sx++)
              set(c, px + sx, py + sy, col[0], col[1], col[2]);
        }
      }
    }
    ci++;
  }
}

/* ============ OSD（监控叠加层） ============ */
function osd(c, camId, clock, extra, isAlert = false) {
  const GREEN = [79, 214, 122];
  const RED = [224, 82, 74];
  const CYAN = [70, 208, 224];
  // 角标框线
  const corner = isAlert ? RED : [45, 75, 92];
  line(c, 8, 8, 28, 8, corner, 1); line(c, 8, 8, 8, 28, corner, 1);
  line(c, c.w - 28, 8, c.w - 8, 8, corner, 1); line(c, c.w - 8, 8, c.w - 8, 28, corner, 1);
  line(c, 8, c.h - 8, 28, c.h - 8, corner, 1); line(c, 8, c.h - 28, 8, c.h - 8, corner, 1);
  line(c, c.w - 28, c.h - 8, c.w - 8, c.h - 8, corner, 1); line(c, c.w - 8, c.h - 28, c.w - 8, c.h - 8, corner, 1);

  circle(c, 22, 20, 4, RED, 1);
  drawText(c, "REC", 32, 13, 2, RED);
  drawText(c, camId, 82, 13, 2, isAlert ? RED : GREEN);
  const clkX = c.w - 18 - clock.length * 12;
  drawText(c, clock, clkX, 13, 2, isAlert ? RED : CYAN);
  drawText(c, extra, 18, c.h - 20, 1, isAlert ? RED : GREEN);
  drawText(c, "ORCUS-CCTV-07", c.w - 18 - 13 * 6, c.h - 20, 1, [85, 115, 130]);
}

/* ============ 场景渲染 ============ */
function renderCam1() {
  const rng = mulberry32(101);
  const c = canvas(800, 450);
  vGrad(c, 0, 275, [4, 7, 16], [14, 24, 42]);
  // 微弱极光带
  for (let x = 0; x < 800; x++) {
    const wave = Math.sin(x * 0.008) * 28 + Math.cos(x * 0.017) * 14;
    const cy = 115 + wave;
    for (let dy = -42; dy <= 42; dy++) {
      const a = Math.max(0, 1 - Math.abs(dy) / 42) * 0.14;
      blend(c, x, cy + dy, 65, 200, 155, a);
    }
  }
  // 星点
  for (let i = 0; i < 160; i++) {
    const b = 150 + Math.floor(rng() * 105);
    set(c, (rng() * 800) | 0, (rng() * 210) | 0, b, b + 10, 255);
  }
  circle(c, 685, 72, 28, [200, 220, 250], 2.2, 0.75);
  circle(c, 685, 72, 10, [235, 244, 255], 1.2, 0.9);
  // 远山剪影
  for (let x = 0; x < 800; x++) {
    const ridge = Math.round(
      270 - Math.sin(x * 0.006) * 26 - Math.sin(x * 0.019 + 1.2) * 14 - Math.cos(x * 0.043) * 5
    );
    for (let y = ridge; y < 305; y++) set(c, x, y, 16, 22, 36);
  }
  // 雪原
  vGrad(c, 300, 449, [138, 150, 168], [94, 106, 126]);
  // 雪脊纹理与风雪条纹
  for (let i = 0; i < 60; i++) {
    const y = 305 + rng() * 140;
    const x = rng() * 760;
    line(c, x, y, x + 35 + rng() * 65, y - 3, [175, 190, 210], 1, 0.25);
  }
  // 远处科考站穹顶轮廓
  circle(c, 195, 304, 38, [34, 42, 54], 1, 1);
  rect(c, 150, 298, 240, 314, [26, 33, 44]);
  rect(c, 182, 286, 208, 294, [224, 164, 74], 0.8); // 微弱暖黄窗光
  // 天线塔
  rect(c, 548, 86, 553, 308, [28, 34, 46]);
  line(c, 534, 126, 567, 126, [28, 34, 46], 2);
  line(c, 526, 182, 575, 182, [28, 34, 46], 2);
  line(c, 548, 126, 515, 308, [24, 30, 40], 1);
  line(c, 553, 126, 586, 308, [24, 30, 40], 1);
  circle(c, 550, 82, 16, [255, 65, 50], 2.4, 0.7);
  circle(c, 550, 82, 4, [255, 140, 120], 1, 1);
  // 画面右侧边缘拉长的诡异影子（呼应监控值守记录）
  for (let y = 315; y < 445; y++) {
    const t = (y - 315) / 130;
    const xCenter = 740 - t * 95;
    const halfW = 6 + t * 22;
    rect(c, xCenter - halfW, y, xCenter + halfW, y, [18, 22, 32], 0.55);
  }
  // 飘雪
  for (let i = 0; i < 180; i++) {
    const sx = rng() * 800, sy = rng() * 450;
    line(c, sx, sy, sx + 5, sy + 2, [215, 230, 245], 1, 0.35);
  }
  noise(c, 12, rng);
  vignette(c, 0.45);
  scanlines(c);
  osd(c, "CAM-01", "23:59:58", "EXT-SNOWFIELD // -41.7C");
  return c;
}

function renderCam2() {
  const rng = mulberry32(202);
  const c = canvas(800, 450);
  vGrad(c, 0, 449, [9, 12, 18], [5, 7, 11]);
  // 走廊透视框架
  const vx = 400, vy = 215;
  for (let i = 0; i < 10; i++) {
    const s = 0.22 + (i / 9) * 0.78;
    const x0 = Math.round(vx - 380 * s);
    const x1 = Math.round(vx + 380 * s);
    const y0 = Math.round(vy - 200 * s);
    const y1 = Math.round(vy + 220 * s);
    const col = [22 + i * 2, 28 + i * 2, 38 + i * 2];
    line(c, x0, y0, x1, y0, col, 1);
    line(c, x0, y1, x1, y1, col, 1);
    line(c, x0, y0, x0, y1, col, 1);
    line(c, x1, y0, x1, y1, col, 1);
  }
  // 透视射线
  line(c, 0, 0, 316, 171, [34, 42, 54], 1);
  line(c, 800, 0, 484, 171, [34, 42, 54], 1);
  line(c, 0, 450, 316, 263, [26, 34, 44], 1);
  line(c, 800, 450, 484, 263, [26, 34, 44], 1);
  // 冰霜爬满地面边缘
  for (let i = 0; i < 90; i++) {
    const fx = 280 + rng() * 240;
    const fy = 265 + rng() * 180;
    circle(c, fx, fy, 4 + rng() * 14, [130, 175, 200], 2, 0.14);
  }
  // 顶灯（微微闪烁的冷光）
  circle(c, 400, 96, 85, [150, 200, 215], 2.5, 0.35);
  rect(c, 368, 86, 432, 95, [225, 245, 250]);
  circle(c, 400, 155, 36, [120, 180, 195], 2.5, 0.25);
  // 尽头冷库气密门 COLD-07
  rect(c, 355, 180, 445, 295, [20, 25, 34]);
  rect(c, 363, 188, 437, 295, [26, 33, 44]);
  line(c, 363, 188, 437, 188, [60, 80, 96], 1);
  rect(c, 380, 204, 420, 224, [12, 22, 30]); // 门上小窗
  circle(c, 426, 246, 5, [160, 170, 175], 1); // 把手
  // 门下透出的冷青色微光
  rect(c, 358, 294, 442, 299, [70, 208, 224], 0.45);
  drawText(c, "COLD-07", 378, 194, 1, [160, 190, 200]);

  noise(c, 14, rng);
  vignette(c, 0.52);
  scanlines(c);
  osd(c, "CAM-02", "23:59:59", "CORRIDOR-B // COLD-ROOM ACCESS");
  return c;
}

function renderCam3() {
  const rng = mulberry32(303);
  const c = canvas(800, 450);
  vGrad(c, 0, 185, [2, 3, 7], [5, 8, 15]);
  // 深黑冰面
  vGrad(c, 185, 449, [6, 10, 16], [3, 5, 9]);
  // 冰下隐约的声波同心环
  ring(c, 450, 310, 48, 3, [46, 115, 145], 0.28);
  ring(c, 450, 310, 92, 3, [38, 95, 125], 0.22);
  ring(c, 450, 310, 142, 4, [30, 75, 105], 0.16);
  // 冰下模糊贴着冰面向上看的“空洞轮廓”
  circle(c, 450, 306, 24, [18, 42, 58], 1.6, 0.65);
  circle(c, 441, 300, 3, [120, 220, 240], 1.4, 0.55);
  circle(c, 459, 300, 3, [120, 220, 240], 1.4, 0.55);
  // 冰裂纹（冷蓝反光）
  line(c, 50, 435, 760, 195, [95, 155, 185], 2, 0.85);
  line(c, 140, 420, 710, 210, [58, 98, 125], 1, 0.7);
  line(c, 310, 250, 580, 430, [48, 86, 112], 1, 0.7);
  line(c, 450, 310, 420, 195, [70, 130, 160], 1, 0.6);
  // 远端地平线冷光
  circle(c, 645, 160, 72, [34, 68, 118], 3.5, 0.55);
  // 视觉隐写：暗处隐藏文字 RADIO + 147.350（调色阶或提亮可见）
  drawText(c, "RADIO", 30, 370, 4, [42, 52, 66]);
  drawText(c, "147.350 MHZ", 30, 408, 2, [34, 44, 58]);

  noise(c, 3, rng);
  vignette(c, 0.35);
  scanlines(c);
  osd(c, "CAM-03", "03:33:33", "ICE-SURFACE // ANOMALY DETECTED", true);
  return c;
}

function renderCam4() {
  const rng = mulberry32(404);
  const c = canvas(800, 450);
  vGrad(c, 0, 449, [12, 17, 26], [6, 9, 15]);
  // 实验台
  rect(c, 60, 275, 740, 445, [22, 28, 38]);
  rect(c, 60, 275, 740, 283, [38, 46, 60]);
  // 摊开的笔记本与打印频谱纸
  rect(c, 480, 305, 670, 400, [135, 148, 158], 0.85);
  for (let l = 0; l < 7; l++) {
    line(c, 495, 322 + l * 10, 650, 322 + l * 10, [45, 60, 72], 1, 0.7);
  }
  // 示波器机身
  rect(c, 130, 108, 445, 274, [24, 32, 44]);
  rect(c, 145, 122, 430, 258, [10, 26, 34]);
  // 示波器网格
  for (let gx = 145; gx <= 430; gx += 28) line(c, gx, 122, gx, 258, [20, 52, 64], 1);
  for (let gy = 122; gy <= 258; gy += 22) line(c, 145, gy, 430, gy, [20, 52, 64], 1);
  // 168Hz 异常脉冲波形
  let prevX = 148, prevY = 190;
  for (let x = 148; x <= 426; x += 2) {
    const t = (x - 148) / 278;
    const burst = (t > 0.15 && t < 0.35) || (t > 0.45 && t < 0.72) || (t > 0.8 && t < 0.9);
    const amp = burst ? 44 * Math.sin((x - 148) * 0.42) : 4 * Math.sin(x * 0.2);
    const y = 190 + amp;
    line(c, prevX, prevY, x, y, [79, 214, 122], 2);
    prevX = x; prevY = y;
  }
  circle(c, 288, 190, 140, [46, 170, 185], 3, 0.16);
  drawText(c, "168 HZ LOCK", 155, 130, 1, [70, 208, 224]);
  // 红灯告警
  circle(c, 585, 188, 24, [224, 70, 60], 2.5, 0.5);
  circle(c, 585, 188, 6, [255, 110, 95], 1, 1);

  noise(c, 11, rng);
  vignette(c, 0.48);
  scanlines(c);
  osd(c, "CAM-04", "23:59:57", "LAB-2 // ACOUSTIC DESK");
  return c;
}

function renderCam5() {
  const rng = mulberry32(505);
  const c = canvas(800, 450);
  vGrad(c, 0, 449, [7, 10, 16], [4, 6, 10]);
  // 极夜霜窗
  rect(c, 310, 58, 520, 205, [28, 38, 52]);
  vGrad(c, 66, 197, [75, 110, 148], [125, 160, 195]);
  // 限制在窗户内的填充重绘（覆盖窗框外）
  rect(c, 0, 58, 310, 210, [7, 10, 16]);
  rect(c, 520, 58, 800, 210, [7, 10, 16]);
  rect(c, 310, 58, 520, 66, [24, 32, 44]);
  rect(c, 310, 197, 520, 205, [24, 32, 44]);
  line(c, 415, 58, 415, 205, [18, 24, 34], 4);
  line(c, 310, 131, 520, 131, [18, 24, 34], 4);
  // 窗光洒到地面
  circle(c, 415, 290, 150, [95, 135, 175], 2.6, 0.14);
  // 宿舍空床与掀开的被子
  rect(c, 85, 290, 685, 325, [34, 40, 52]);
  rect(c, 95, 320, 675, 435, [22, 26, 36]);
  rect(c, 105, 268, 225, 305, [48, 54, 68]); // 枕头
  // 床头柜上的日志本
  rect(c, 695, 295, 765, 435, [26, 30, 40]);
  rect(c, 708, 282, 750, 295, [145, 125, 95]);
  // 停在 03:33 的挂钟
  circle(c, 135, 110, 28, [38, 46, 58], 1);
  circle(c, 135, 110, 24, [16, 20, 28], 1);
  line(c, 135, 110, 152, 114, [210, 215, 225], 2); // 时针 ~3
  line(c, 135, 110, 128, 129, [224, 82, 74], 2);   // 分针 ~33

  noise(c, 12, rng);
  vignette(c, 0.5);
  scanlines(c);
  osd(c, "CAM-05", "23:59:59", "QUARTERS // BUNK-02 EMPTY");
  return c;
}

function renderCam6() {
  const rng = mulberry32(606);
  const c = canvas(800, 450);
  vGrad(c, 0, 449, [9, 11, 16], [4, 5, 9]);
  // 主柴油发电机组
  rect(c, 95, 210, 450, 430, [26, 30, 38]);
  rect(c, 125, 155, 285, 210, [34, 38, 48]);
  // 散热格栅
  for (let gy = 235; gy < 400; gy += 14) {
    line(c, 120, gy, 420, gy, [14, 17, 22], 4);
  }
  // 配电柜与 6 路断路器指示灯
  rect(c, 485, 118, 725, 365, [22, 26, 35]);
  rect(c, 498, 132, 712, 350, [14, 18, 25]);
  const cols = [
    [79, 214, 122],
    [79, 214, 122],
    [79, 214, 122],
    [224, 82, 74], // 第4路离线告警
    [224, 164, 74],
    [79, 214, 122],
  ];
  for (let b = 0; b < 6; b++) {
    const bx = 518 + b * 31;
    rect(c, bx, 185, bx + 20, 260, [28, 34, 44]);
    circle(c, bx + 10, 165, 10, cols[b], 2.2, 0.65);
    circle(c, bx + 10, 165, 3, cols[b], 1, 1);
  }
  drawText(c, "BREAKER-A", 522, 140, 1, [120, 150, 165]);
  // 通往地板井盖的粗电缆
  line(c, 450, 280, 560, 420, [52, 58, 70], 5);
  line(c, 450, 305, 535, 430, [44, 50, 62], 4);
  // 红色主告警灯
  circle(c, 210, 145, 26, [224, 50, 40], 2.5, 0.65);
  circle(c, 210, 145, 6, [255, 120, 105], 1, 1);

  noise(c, 13, rng);
  vignette(c, 0.5);
  scanlines(c);
  osd(c, "CAM-06", "23:59:56", "GENERATOR // AUX-LOAD 4.2KW");
  return c;
}

/* ============ LSB 隐写 ============ */
function lsbHide(c, message, channel = 0) {
  const payload = Buffer.concat([
    Buffer.from("STEGO1", "ascii"),
    Buffer.from([message.length]),
    Buffer.from(message, "ascii"),
  ]);
  const bits = [];
  for (const b of payload) for (let k = 7; k >= 0; k--) bits.push((b >> k) & 1);
  const y = c.h - 2; // 隐写在倒数第二行，指定通道最低位
  let bi = 0;
  for (let x = 0; x < c.w && bi < bits.length; x++) {
    const i = (y * c.w + x) * 3 + channel;
    c.data[i] = (c.data[i] & 0xfe) | bits[bi++];
  }
  if (bi < bits.length) throw new Error("message too long for LSB row");
}

/* ============ WAV 摩尔斯音频 ============ */
const MORSE = {
  "A": ".-","B": "-...","C": "-.-.","D": "-..","E": ".","F": "..-.","G": "--.",
  "H": "....","I": "..","J": ".---","K": "-.-","L": ".-..","M": "--","N": "-.",
  "O": "---","P": ".--.","Q": "--.-","R": ".-.","S": "...","T": "-","U": "..-",
  "V": "...-","W": ".--","X": "-..-","Y": "-.--","Z": "--..",
  "0": "-----","1": ".----","2": "..---","3": "...--","4": "....-","5": ".....",
  "6": "-....","7": "--...","8": "---..","9": "----.",
};

function knock(duration, sampleRate, rng) {
  const n = Math.floor(duration * sampleRate);
  const out = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    const t = i / sampleRate;
    const env = Math.exp(-t * 9.5);
    const s = Math.sin(2 * Math.PI * 168 * t) + 0.3 * (rng() * 2 - 1);
    out[i] = s * env * 0.78;
  }
  return out;
}
function silence(duration, sampleRate) {
  return new Float64Array(Math.floor(duration * sampleRate));
}
function morseSamples(text, sampleRate) {
  const rng = mulberry32(113);
  const chunks = [];
  const words = text.toUpperCase().split(" ");
  for (let wi = 0; wi < words.length; wi++) {
    for (let ci = 0; ci < words[wi].length; ci++) {
      const code = MORSE[words[wi][ci]];
      if (!code) continue;
      for (let si = 0; si < code.length; si++) {
        chunks.push(knock(code[si] === "-" ? 0.24 : 0.08, sampleRate, rng));
        if (si < code.length - 1) chunks.push(silence(0.08, sampleRate));
      }
      if (ci < words[wi].length - 1) chunks.push(silence(0.26, sampleRate));
    }
    if (wi < words.length - 1) chunks.push(silence(0.5, sampleRate));
  }
  const total = chunks.reduce((s, a) => s + a.length, 0);
  const out = new Float64Array(total);
  let o = 0;
  for (const a of chunks) { out.set(a, o); o += a.length; }
  return out;
}
function encodeWav(samples, sampleRate) {
  const n = samples.length;
  const dataSize = n * 2;
  const buf = Buffer.alloc(44 + dataSize);
  buf.write("RIFF", 0);
  buf.writeUInt32LE(36 + dataSize, 4);
  buf.write("WAVE", 8);
  buf.write("fmt ", 12);
  buf.writeUInt32LE(16, 16);
  buf.writeUInt16LE(1, 20);
  buf.writeUInt16LE(1, 22);
  buf.writeUInt32LE(sampleRate, 24);
  buf.writeUInt32LE(sampleRate * 2, 28);
  buf.writeUInt16LE(2, 32);
  buf.writeUInt16LE(16, 34);
  buf.write("data", 36);
  buf.writeUInt32LE(dataSize, 40);
  for (let i = 0; i < n; i++) {
    const v = Math.max(-1, Math.min(1, samples[i]));
    buf.writeInt16LE(Math.round(v * 32767), 44 + i * 2);
  }
  return buf;
}

/* ============ 主流程 ============ */
export async function generateAll(rootDir) {
  await mkdir(path.join(rootDir, "assets/img"), { recursive: true });
  await mkdir(path.join(rootDir, "assets/audio"), { recursive: true });

  const cams = [
    { fn: renderCam1, stego: ["SURVEY:ORC-SRV-014 // /survey.html", 1] },
    { fn: renderCam2, stego: ["COLD-07 HATCH // /borehole.html", 2] },
    { fn: renderCam3, stego: ["SHARD#1: O // RADIO 147.350 -> /radio.html", 0] },
    { fn: renderCam4, stego: ["168HZ ECG ANOMALY -> /medical.html", 0] },
    { fn: renderCam5, stego: ["BUNK-02 NOTEBOOK -> /kovach.html", 1] },
    { fn: renderCam6, stego: ["SUB-FLOOR DRAW 4.2KW -> /borehole.html", 0] },
  ];
  const files = [];
  for (let i = 0; i < cams.length; i++) {
    const c = cams[i].fn();
    if (cams[i].stego) lsbHide(c, cams[i].stego[0], cams[i].stego[1]);
    const png = encodePNG(c.w, c.h, c.data);
    const name = `cam${i + 1}.png`;
    await writeFile(path.join(rootDir, "assets/img", name), png);
    files.push(name + " (" + png.length + " bytes)");
  }

  const sr = 44100;
  const wav = encodeWav(morseSamples("CAM 3", sr), sr);
  await writeFile(path.join(rootDir, "assets/audio/signal.wav"), wav);
  files.push("signal.wav (" + wav.length + " bytes, " + ((wav.length - 44) / 2 / sr).toFixed(2) + "s)");

  return files;
}

const isMain = process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href;
if (isMain) {
  const root = process.cwd();
  const out = await generateAll(root);
  console.log("generated:", out.join(", "));
}
