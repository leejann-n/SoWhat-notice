import { Overlay, type OverlayProps } from "./Overlay";

/** 모바일 메모 등. 아래에서 올라오며 아래로 쓸면 닫힌다 */
export function BottomSheet(props: OverlayProps) {
  return <Overlay {...props} variant="bottom" />;
}
