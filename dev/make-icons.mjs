// 확장 프로그램 아이콘을 그린다: 노란 둥근 사각형 위에 검은 별.
// 외부 도구 없이 Node만으로 PNG를 만든다. 실행: node dev/make-icons.mjs
import { writeFileSync, mkdirSync } from "node:fs";
import { deflateSync, crc32 } from "node:zlib";
import { fileURLToPath } from "node:url";

const OUT = fileURLToPath(new URL("../icons/", import.meta.url));
const SIZES = [16, 32, 48, 128];
const YELLOW = [0xf9, 0xe5, 0x4e];
const INK = [0x19, 0x19, 0x19];
const SAMPLES = 4; // 픽셀당 4×4 표본으로 가장자리를 부드럽게 한다.

// 0~1 좌표계의 도형
const RADIUS = 0.22; // 모서리 둥글기
const STAR = (() => {
  const points = [];
  for (let i = 0; i < 10; i++) {
    const r = i % 2 === 0 ? 0.33 : 0.145;
    const a = -Math.PI / 2 + (i * Math.PI) / 5;
    points.push([0.5 + r * Math.cos(a), 0.53 + r * Math.sin(a)]);
  }
  return points;
})();

function inRoundedSquare(x, y) {
  const cx = Math.min(Math.max(x, RADIUS), 1 - RADIUS);
  const cy = Math.min(Math.max(y, RADIUS), 1 - RADIUS);
  return (x - cx) ** 2 + (y - cy) ** 2 <= RADIUS ** 2;
}

function inPolygon(x, y, poly) {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i];
    const [xj, yj] = poly[j];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

// 스토어 권장: 128px 아이콘은 사방 16px을 비우고 가운데 96px에 그린다. 작은 크기는 꽉 채운다.
const PADDING = { 128: 16 };

function render(size) {
  const rgba = Buffer.alloc(size * size * 4);
  const pad = (PADDING[size] ?? 0) / size;
  const scale = 1 - 2 * pad;
  for (let py = 0; py < size; py++) {
    for (let px = 0; px < size; px++) {
      let bg = 0;
      let ink = 0;
      for (let sy = 0; sy < SAMPLES; sy++) {
        for (let sx = 0; sx < SAMPLES; sx++) {
          const x = ((px + (sx + 0.5) / SAMPLES) / size - pad) / scale;
          const y = ((py + (sy + 0.5) / SAMPLES) / size - pad) / scale;
          if (x < 0 || x > 1 || y < 0 || y > 1) continue;
          if (!inRoundedSquare(x, y)) continue;
          if (inPolygon(x, y, STAR)) ink++;
          else bg++;
        }
      }
      const total = SAMPLES * SAMPLES;
      const alpha = (bg + ink) / total;
      const i = (py * size + px) * 4;
      if (alpha === 0) continue;
      for (let c = 0; c < 3; c++)
        rgba[i + c] = Math.round((YELLOW[c] * bg + INK[c] * ink) / (bg + ink));
      rgba[i + 3] = Math.round(alpha * 255);
    }
  }
  return rgba;
}

function chunk(type, data) {
  const head = Buffer.alloc(4);
  head.writeUInt32BE(data.length);
  const body = Buffer.concat([Buffer.from(type, "ascii"), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body));
  return Buffer.concat([head, body, crc]);
}

function png(size, rgba) {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8; // 비트 깊이
  ihdr[9] = 6; // RGBA
  const rows = [];
  for (let y = 0; y < size; y++) {
    rows.push(Buffer.from([0]), rgba.subarray(y * size * 4, (y + 1) * size * 4));
  }
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk("IHDR", ihdr),
    chunk("IDAT", deflateSync(Buffer.concat(rows))),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}

mkdirSync(OUT, { recursive: true });
for (const size of SIZES) {
  writeFileSync(`${OUT}icon-${size}.png`, png(size, render(size)));
  console.log(`icons/icon-${size}.png`);
}
