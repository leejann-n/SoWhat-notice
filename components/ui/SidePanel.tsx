import { Overlay, type OverlayProps } from "./Overlay";

/** 데스크톱 메모 패널(오른쪽 380px) */
export function SidePanel(props: OverlayProps) {
  return <Overlay {...props} variant="side" />;
}
