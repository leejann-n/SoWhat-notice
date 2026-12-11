import type { Metadata } from "next";
import type { ReactNode } from "react";
import { AuthProvider } from "@/components/auth/AuthProvider";
import { FlashToast } from "@/components/FlashToast";
import { SkipLink } from "@/components/SkipLink";
import { HOME_HINT_SCRIPT } from "@/lib/client/homeHint";
import { siteMetadata } from "@/lib/siteMeta";
import { pretendard, pretendardRest } from "./fonts/pretendard.generated";
import "./globals.css";

export const metadata: Metadata = siteMetadata();

export default function RootLayout({ children }: Readonly<{ children: ReactNode }>) {
  return (
    <html lang="ko" className={`${pretendard.variable} ${pretendardRest.variable}`} suppressHydrationWarning>
      <head>
        {/* 홈 첫 화면 뼈대 고르기 (D58): 번들을 기다리지 않고 <html data-home>을 정한다 */}
        <script dangerouslySetInnerHTML={{ __html: HOME_HINT_SCRIPT }} />
      </head>
      <body className="min-h-screen antialiased">
        <SkipLink />
        <AuthProvider>{children}</AuthProvider>
        <FlashToast />
      </body>
    </html>
  );
}
