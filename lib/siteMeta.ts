// 모든 페이지의 기본 메타데이터(제목·설명·OG·트위터·아이콘). 페이지가 따로 정하면 그 값이 우선한다.
import type { Metadata } from "next";

export const SITE_URL = "https://sowhat-notice.vercel.app";
export const SITE_TITLE = "SoWhat? 그래서 뭐 해?";
export const SITE_DESCRIPTION = "긴 공지를 붙여 넣으면 쭉이가 마감·할 일·놓치면·금지만 원문 근거와 함께 뽑아 주는 웹 서비스 「SoWhat? 그래서 뭐 해?」";
const OG_IMAGE = "/brand/og.png";

export function siteMetadata(): Metadata {
  return {
    metadataBase: new URL(SITE_URL),
    title: SITE_TITLE,
    description: SITE_DESCRIPTION,
    openGraph: {
      type: "website",
      locale: "ko_KR",
      siteName: SITE_TITLE,
      url: SITE_URL,
      title: SITE_TITLE,
      description: SITE_DESCRIPTION,
      images: [{ url: OG_IMAGE, width: 1200, height: 630, alt: "SoWhat? 그래서 뭐 해? — 긴 공지, 쭉이가 해야 할 것만 뽑아 줘요" }],
    },
    twitter: { card: "summary_large_image", title: SITE_TITLE, description: SITE_DESCRIPTION, images: [OG_IMAGE] },
    // favicon.ico는 app/favicon.ico를 Next가 자동으로 넣는다(여기에 또 적으면 링크가 두 번 나온다)
    icons: {
      icon: [
        { url: "/brand/favicon-32.png", sizes: "32x32", type: "image/png" },
        { url: "/brand/favicon-16.png", sizes: "16x16", type: "image/png" },
      ],
      apple: [{ url: "/brand/apple-touch-icon.png", sizes: "180x180", type: "image/png" }],
    },
  };
}
