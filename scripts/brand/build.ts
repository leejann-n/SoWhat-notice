// 브랜드 이미지 만들기: public/brand/sowhat-cover.png(1600×1000)·sowhat-icon.png(1024×1024) → OG·파비콘·PWA 아이콘. 실행: npm run brand
// 작은 크기에서 쭉이가 뭉개지지 않게, 그림이 차지한 영역(바탕과 다른 픽셀)을 찾아 여백을 줄여 정사각형으로 다시 자른다.
import { readFileSync, statSync, writeFileSync } from "node:fs";
import path from "node:path";
import sharp from "sharp";

const DIR = path.resolve(import.meta.dirname, "../../public/brand");
const APP = path.resolve(import.meta.dirname, "../../app");
const COVER = path.join(DIR, "sowhat-cover.png");
const ICON = path.join(DIR, "sowhat-icon.png");
const BG = { r: 0xf6, g: 0xf6, b: 0xf1 };
const png = { compressionLevel: 9, adaptiveFiltering: true, palette: false } as const; // 팔레트 PNG는 ico·일부 브라우저에서 문제라 끈다

/** 바탕과 다른 픽셀이 있는 가장 작은 사각형 */
async function artBox(file: string, tolerance = 6) {
  const { data, info } = await sharp(file).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  let x0 = info.width, y0 = info.height, x1 = 0, y1 = 0;
  for (let y = 0; y < info.height; y++) {
    for (let x = 0; x < info.width; x++) {
      const i = (y * info.width + x) * 3;
      if (Math.abs(data[i] - BG.r) + Math.abs(data[i + 1] - BG.g) + Math.abs(data[i + 2] - BG.b) > tolerance) {
        x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y);
      }
    }
  }
  return { x0, y0, x1, y1, w: x1 - x0 + 1, h: y1 - y0 + 1, size: info.width };
}

/** 그림을 가운데 두고, 긴 변에 pad 비율만큼 여백을 더한 정사각형으로 잘라 size로 줄인다 */
async function squareIcon(pad: number, size: number, tolerance?: number) {
  const box = await artBox(ICON, tolerance);
  const side = Math.min(box.size, Math.round(Math.max(box.w, box.h) * (1 + pad * 2)));
  const cx = box.x0 + box.w / 2, cy = box.y0 + box.h / 2;
  const left = Math.max(0, Math.min(box.size - side, Math.round(cx - side / 2)));
  const top = Math.max(0, Math.min(box.size - side, Math.round(cy - side / 2)));
  return sharp(ICON).extract({ left, top, width: side, height: side }).resize(size, size, { kernel: "lanczos3" }).ensureAlpha().png(png).toBuffer();
}

/** PNG 두 장을 담은 favicon.ico (32·16) */
function ico(images: { size: number; data: Buffer }[]) {
  const head = Buffer.alloc(6);
  head.writeUInt16LE(1, 2);
  head.writeUInt16LE(images.length, 4);
  let offset = 6 + 16 * images.length;
  const dir = images.map(({ size, data }) => {
    const entry = Buffer.alloc(16);
    entry[0] = size; entry[1] = size;
    entry.writeUInt16LE(1, 4); entry.writeUInt16LE(32, 6);
    entry.writeUInt32LE(data.length, 8); entry.writeUInt32LE(offset, 12);
    offset += data.length;
    return entry;
  });
  return Buffer.concat([head, ...dir, ...images.map((i) => i.data)]);
}

async function optimizeOriginal(file: string) {
  const before = statSync(file).size;
  const out = await sharp(readFileSync(file)).png(png).toBuffer();
  if (out.length < before * 0.9) writeFileSync(file, out); // 10% 이상 줄 때만 바꾼다(그림은 그대로, 무손실)
  console.log(`${path.basename(file)} ${(before / 1024).toFixed(0)}KB → ${(statSync(file).size / 1024).toFixed(0)}KB`);
}

async function main() {
  // OG: 1600×1000에서 글·카드가 모두 들어가는 가운데 1600×840 구간을 1200×630으로
  await sharp(COVER).extract({ left: 0, top: 80, width: 1600, height: 840 }).resize(1200, 630, { kernel: "lanczos3" }).png(png).toFile(path.join(DIR, "og.png"));

  const f32 = await squareIcon(0.05, 32, 120), f16 = await squareIcon(0.02, 16, 120); // 작은 파비콘은 옅은 번짐(꼬리)을 빼고 몸통만 크게
  writeFileSync(path.join(DIR, "favicon-32.png"), f32);
  writeFileSync(path.join(DIR, "favicon-16.png"), f16);
  writeFileSync(path.join(APP, "favicon.ico"), ico([{ size: 32, data: f32 }, { size: 16, data: f16 }]));
  writeFileSync(path.join(DIR, "apple-touch-icon.png"), await squareIcon(0.16, 180));
  writeFileSync(path.join(DIR, "icon-192.png"), await squareIcon(0.16, 192));
  writeFileSync(path.join(DIR, "icon-512.png"), await squareIcon(0.16, 512));

  await optimizeOriginal(COVER);
  await optimizeOriginal(ICON);
  for (const name of ["og.png", "favicon-32.png", "favicon-16.png", "apple-touch-icon.png", "icon-192.png", "icon-512.png"]) {
    console.log(`${name} ${(statSync(path.join(DIR, name)).size / 1024).toFixed(1)}KB`);
  }
}

main().catch((e) => { console.error(e); process.exitCode = 1; });
