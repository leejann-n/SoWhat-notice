// FR-02 이미지 입력 규칙. 화면 검증이며, 서버가 같은 규칙을 다시 검사한다(FR-05).
import { IMAGE_MAX_BYTES, IMAGE_MAX_COUNT, IMAGE_TYPES, type ImageType } from "@/lib/ai/protocol";

export const IMAGE_MESSAGES = {
  count: `최대 ${IMAGE_MAX_COUNT}장까지 올릴 수 있어요`,
  type: "PNG, JPG, WEBP 파일만 올릴 수 있어요",
  size: "이미지는 장당 10MB까지 올릴 수 있어요",
} as const;

/** 새로 올린 파일 중 받을 것과 거부 안내. 올린 순서를 지키고, 같은 안내는 한 번만 낸다 */
export function addImages(currentCount: number, files: File[]) {
  const accepted: File[] = [];
  const messages = new Set<string>();

  for (const file of files) {
    if (file.size === 0 || !IMAGE_TYPES.includes(file.type as ImageType)) {
      messages.add(IMAGE_MESSAGES.type);
    } else if (file.size > IMAGE_MAX_BYTES) {
      messages.add(IMAGE_MESSAGES.size);
    } else if (currentCount + accepted.length >= IMAGE_MAX_COUNT) {
      messages.add(IMAGE_MESSAGES.count);
    } else {
      accepted.push(file);
    }
  }
  return { accepted, messages: [...messages] };
}
