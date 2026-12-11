// subset.py가 만든 app/fonts/*.ttf를 woff2로 압축하고 지운다 (npm run fonts의 두 번째 단계)
import { readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import path from "node:path";
import wawoff2 from "wawoff2";

const DIR = path.resolve(import.meta.dirname, "../../app/fonts");

for (const name of ["PretendardCore", "PretendardRest"]) {
  const ttf = path.join(DIR, `${name}.ttf`);
  const out = path.join(DIR, `${name}.woff2`);
  writeFileSync(out, await wawoff2.compress(readFileSync(ttf)));
  rmSync(ttf);
  console.log(`${name}.woff2 ${(statSync(out).size / 1024).toFixed(0)}KB`);
}
