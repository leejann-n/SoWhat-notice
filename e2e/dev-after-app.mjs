// 개발 서버를 빌드한 앱이 뜬 뒤에 시작한다.
// `next build`가 .next를 비우는 동안 개발 서버가 같은 폴더를 쓰면 서로 망가뜨리기 때문이다 (D32).
import { spawn } from "node:child_process";
import { createRequire } from "node:module";

const [, , appUrl, devPort] = process.argv;
const deadline = Date.now() + 280_000;

while (Date.now() < deadline) {
  try {
    const response = await fetch(appUrl);
    if (response.ok) break;
  } catch {
    // 아직 안 떴다
  }
  await new Promise((resolve) => setTimeout(resolve, 1000));
}

const next = createRequire(import.meta.url).resolve("next/dist/bin/next");
const child = spawn(process.execPath, [next, "dev", "-p", devPort], { stdio: "inherit" });
for (const signal of ["SIGINT", "SIGTERM"]) process.on(signal, () => child.kill());
child.on("exit", (code) => process.exit(code ?? 0));
