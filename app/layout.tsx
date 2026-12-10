import type { Metadata } from "next";
import localFont from "next/font/local";
import type { ReactNode } from "react";
import { AuthProvider } from "@/components/auth/AuthProvider";
import { FlashToast } from "@/components/FlashToast";
import { SkipLink } from "@/components/SkipLink";
import "./globals.css";

// 가변 폰트 파일을 npm 패키지(pretendard)에서 가져와 자체 호스팅한다 (D31)
const pretendard = localFont({
  src: "../node_modules/pretendard/dist/web/variable/woff2/PretendardVariable.woff2",
  variable: "--font-pretendard",
  weight: "45 920",
  display: "swap",
});

export const metadata: Metadata = {
  title: "그래서 뭐 해?",
  description: "긴 공지에서 마감과 할 일을 원문 근거와 함께 정리해요.",
};

export default function RootLayout({ children }: Readonly<{ children: ReactNode }>) {
  return (
    <html lang="ko" className={pretendard.variable}>
      <body className="min-h-screen antialiased">
        <SkipLink />
        <AuthProvider>{children}</AuthProvider>
        <FlashToast />
      </body>
    </html>
  );
}
