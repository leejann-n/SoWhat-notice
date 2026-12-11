import type { Metadata } from "next";
import type { ReactNode } from "react";
import { AuthProvider } from "@/components/auth/AuthProvider";
import { FlashToast } from "@/components/FlashToast";
import { SkipLink } from "@/components/SkipLink";
import { siteMetadata } from "@/lib/siteMeta";
import { pretendard, pretendardRest } from "./fonts/pretendard.generated";
import "./globals.css";

export const metadata: Metadata = siteMetadata();

export default function RootLayout({ children }: Readonly<{ children: ReactNode }>) {
  return (
    <html lang="ko" className={`${pretendard.variable} ${pretendardRest.variable}`}>
      <body className="min-h-screen antialiased">
        <SkipLink />
        <AuthProvider>{children}</AuthProvider>
        <FlashToast />
      </body>
    </html>
  );
}
