// 홈의 첫 화면 뼈대를 고르는 힌트 (D58). 서버는 사용자 데이터를 모르므로, 브라우저가 HTML을 읽는 즉시
// (JS 번들을 기다리지 않고) <html data-home>에 "empty" | "data"를 써서 CSS가 알맞은 뼈대만 보이게 한다.
// lib/client/homeHint.ts의 인라인 스크립트가 같은 규칙을 쓴다(둘이 같은 결과를 내는지 테스트로 확인).

export type HomeHint = "empty" | "data";

/**
 * 이 브라우저(localStorage)에 저장된 공지가 있으면 data. 없으면 마지막으로 불러왔을 때의 힌트를 따른다
 * (회원은 공지가 클라우드에 있어 이 브라우저에는 없다). 아무 정보도 없으면 empty.
 */
export function resolveHomeHint(hint: string | null, noticesRaw: string | null): HomeHint {
  try {
    const notices: unknown = JSON.parse(noticesRaw ?? "[]");
    if (Array.isArray(notices) && notices.length > 0) return "data";
  } catch {
    // 읽을 수 없으면 힌트로 판단한다
  }
  return hint === "data" ? "data" : "empty";
}
