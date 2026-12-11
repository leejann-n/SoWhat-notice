// 처음 온 사람용 소개 화면 (D52). 서버에서 그려 h1이 HTML에 바로 들어간다: 이 화면은 자바스크립트를 기다리지 않는다.
// 홈(`/`)은 sw_seen·로그인 쿠키가 모두 없을 때만 여기로 보낸다(next.config.ts).
import type { Metadata } from "next";
import { Marker, Mascot } from "@/components/ui";
import { WelcomeActions } from "@/components/welcome/WelcomeActions";
import { WelcomeDemo } from "@/components/welcome/WelcomeDemo";
import { WelcomeGate } from "@/components/welcome/WelcomeGate";
import { WelcomeLogin } from "@/components/welcome/WelcomeLogin";

export const metadata: Metadata = { alternates: { canonical: "/" } }; // 제목·설명은 루트 레이아웃 것을 그대로 쓴다

export default function WelcomePage() {
  return (
    <main id="main-content" className="mx-auto flex min-h-screen w-full max-w-[640px] flex-col items-center justify-center gap-5 px-4 py-8 text-center sm:px-6">
      {/* 서비스 이름: 홈 헤더와 같은 워드마크. 제목이 아니라서 h1은 한 줄 소개 하나뿐이다 */}
      <p className="text-[20px] font-extrabold tracking-tight">
        그래서 <Marker animate={false}>뭐 해?</Marker>
      </p>
      <Mascot size={96} title="쭉이" />
      <h1 className="text-[28px] leading-tight font-extrabold break-keep sm:text-[32px]">긴 공지, 쭉이가 해야 할 것만 뽑아 줘요</h1>
      <WelcomeDemo />
      <WelcomeActions />
      <WelcomeLogin />
      <WelcomeGate />
    </main>
  );
}
