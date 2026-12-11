// 홈 첫 화면 뼈대 힌트 (D58). 규칙은 lib/core/homeHint.ts의 resolveHomeHint와 같다.
import type { HomeHint } from "@/lib/core/homeHint";

export const HOME_HINT_KEY = "sowhat:home";

/**
 * <head>에 그대로 넣는 인라인 스크립트. 서버 HTML이 그려지기 전에 <html data-home>을 정한다.
 * 저장소를 못 읽으면(비공개 모드 등) 아무것도 쓰지 않고, CSS 기본값(빈 상태 뼈대)이 쓰인다.
 */
export const HOME_HINT_SCRIPT = `(function(){try{var h=localStorage.getItem("${HOME_HINT_KEY}"),n=[];try{n=JSON.parse(localStorage.getItem("sowhat:v1:notices")||"[]")}catch(e){}document.documentElement.setAttribute("data-home",Array.isArray(n)&&n.length>0||h==="data"?"data":"empty")}catch(e){}})();`;

/** 홈을 불러온 뒤 다음 방문의 뼈대를 고르도록 남긴다 */
export function rememberHomeHint(empty: boolean): void {
  const hint: HomeHint = empty ? "empty" : "data";
  try {
    localStorage.setItem(HOME_HINT_KEY, hint);
  } catch {
    // 못 남겨도 다음 방문이 기본 뼈대로 열릴 뿐이다
  }
}
