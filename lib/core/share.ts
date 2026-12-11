// 다른 앱의 [공유]로 /new?text=&title=&url= 에 들어온 내용을 해석한다 (D57). 순수 함수만 둔다.
// 링크는 열어서 읽지 않는다: 글이 없으면 안내만 한다.

export type ShareResult =
  | { kind: "none" } // 공유로 온 게 아니다
  | { kind: "text"; text: string } // 입력칸에 채울 글
  | { kind: "linkOnly" }; // 링크뿐이라 읽을 글이 없다

export const SHARE_KEYS = ["text", "title", "url"] as const;

export const LINK_ONLY_MESSAGE = "링크만 받았어요. 공지를 캡처해서 [+ 새 공지]에 올리거나 내용을 붙여 넣어 주세요";

const isOnlyLinks = (text: string) => text.split(/\s+/).every((word) => /^https?:\/\/\S+$/i.test(word));

/** 글 길이는 자르지 않는다. 5,000자 규칙은 입력칸이 그대로 적용한다 */
export function parseShare(search: string): ShareResult {
  const params = new URLSearchParams(search);
  const text = (params.get("text") ?? "").trim();
  const title = (params.get("title") ?? "").trim();
  const url = (params.get("url") ?? "").trim();

  if (!text && !title && !url) return { kind: "none" };
  if (!text && title && !url) return { kind: "text", text: title }; // 제목만 온 경우
  if (!text || isOnlyLinks(text)) return { kind: "linkOnly" };

  const lines = [
    title && !text.includes(title) ? title : "",
    text,
    url && !text.includes(url) ? url : "",
  ].filter(Boolean);
  return { kind: "text", text: lines.join("\n") };
}

/** 주소창에 공유 내용이 남지 않게, text·title·url만 지운 쿼리 문자열("?a=b" 또는 "") */
export function stripShareParams(search: string): string {
  const params = new URLSearchParams(search);
  for (const key of SHARE_KEYS) params.delete(key);
  const rest = params.toString();
  return rest ? `?${rest}` : "";
}
