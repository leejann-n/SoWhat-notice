// PRD 11장 데이터 모델

export type ItemType = "deadline" | "todo" | "risk" | "dont";

export type ReviewReason =
  | "low_confidence"
  | "evidence_not_found"
  | "date_invalid"
  | "date_ambiguous"
  | "truncated"
  | "type_corrected";

export interface Due {
  date: string; // 'YYYY-MM-DD'
  time?: string; // 'HH:mm'
  raw: string; // 원문 표현
}

export interface Evidence {
  quote: string;
  start: number; // rawText 안 위치
  end: number;
}

export interface Memo {
  links: { url: string; label: string }[]; // 최대 3개, 원문에 있는 주소만
  facts: { label: string; value: string }[]; // 최대 6개. 이름은 D2 참고
  note?: string; // 내 메모 0~500자
}

export interface Item {
  id: string;
  type: ItemType;
  text: string; // 한 줄 행동 문장. 1~60자
  detail?: string; // 보충 정보. 0~100자
  due?: Due;
  evidence: Evidence | null;
  needsReview: boolean; // true면 '확인 필요' 배지
  reviewReasons: ReviewReason[]; // 확인이 필요한 이유 (D11)
  origin: "ai" | "user";
  done: boolean;
  calendarEventId?: string; // 구글 캘린더에 등록된 일정 ID (마감만)
  memo: Memo;
}

export interface Notice {
  id: string; // nanoid 10자
  title: string; // AI 제안, 사용자 수정 가능. 1~40자
  rawText: string; // 분석에 쓴 원문. 근거 위치의 기준
  noticeDate: string; // 'YYYY-MM-DD'. 상대 날짜 계산 기준
  items: Item[];
  createdAt: string; // ISO 8601
  updatedAt: string;
  source: "text" | "image" | "pdf" | "docx";
  shareId?: string; // 공유 링크 생성 시
  shareExpiresAt?: string; // 공유 링크 만료 시각(ISO). 발급 후 30일
}
