import type { Metadata } from "next";
import Link from "next/link";
import type { ReactNode } from "react";
import { Marker } from "@/components/ui";
import { focusRing } from "@/components/ui/styles";

export const metadata: Metadata = {
  title: "개인정보처리방침 · 그래서 뭐 해?",
  description: "그래서 뭐 해?가 어떤 정보를 어떻게 쓰고 보관하는지 알려 드려요.",
};

const CONTACT_EMAIL = "jeaeun02@gmail.com";
const EFFECTIVE_DATE = "2026년 12월 10일";

function Section({ id, title, children }: { id: string; title: string; children: ReactNode }) {
  return (
    <section aria-labelledby={id} className="rounded-[10px] border border-line bg-surface p-5">
      <h2 id={id} className="text-[18px] font-bold">
        {title}
      </h2>
      <div className="mt-3 space-y-2 text-[15px] leading-relaxed text-ink-2">{children}</div>
    </section>
  );
}

const List = ({ children }: { children: ReactNode }) => (
  <ul className="list-disc space-y-1.5 pl-5 marker:text-muted">{children}</ul>
);

/** 개인정보처리방침. 로그인·자바스크립트 없이 읽을 수 있는 정적 페이지다 */
export default function PrivacyPage() {
  return (
    <>
      <header className="border-b border-line bg-surface">
        <div className="mx-auto flex h-14 w-full max-w-[720px] items-center px-4">
          <Link
            href="/"
            aria-label="그래서 뭐 해? 홈"
            className={`rounded-sm text-[20px] font-extrabold tracking-tight ${focusRing}`}
          >
            그래서 <Marker animate={false}>뭐 해?</Marker>
          </Link>
        </div>
      </header>

      <main id="main-content" className="mx-auto w-full max-w-[720px] space-y-4 px-4 py-8 pb-16">
        <h1 className="text-[24px] leading-snug font-extrabold">
          <Marker>개인정보처리방침</Marker>
        </h1>
        <p className="text-[15px] break-keep text-ink-2">
          「그래서 뭐 해?」는 공지에서 마감과 할 일을 찾아 정리해 주는 웹 서비스예요. 어떤 정보를 어떻게 쓰는지 짧게
          알려 드려요. 시행일은 {EFFECTIVE_DATE}이에요.
        </p>

        <Section id="collect" title="1. 수집하는 정보">
          <p className="font-semibold text-ink">로그인할 때</p>
          <List>
            <li>구글 계정의 이메일 주소와 이름</li>
            <li>이메일로 로그인하면 입력한 이메일 주소</li>
          </List>
          <p>로그인할 때는 구글 캘린더 같은 다른 권한을 요청하지 않아요.</p>
          <p className="pt-2 font-semibold text-ink">로그인한 뒤 저장하는 정보</p>
          <List>
            <li>추가한 공지의 텍스트(원문)</li>
            <li>쭉이가 찾은 할 일, 마감, 메모와 완료 표시</li>
          </List>
          <p className="pt-2 font-semibold text-ink">구글 캘린더 연결을 선택하면</p>
          <List>
            <li>
              설정에서 [구글 캘린더 연결]을 눌렀을 때만 권한을 요청해요. 이 앱이 만든 전용 캘린더 &lsquo;그래서 뭐
              해?&rsquo;에만 접근하는 권한이라, 다른 캘린더의 일정은 볼 수 없어요.
            </li>
            <li>연결을 유지하려고 구글이 준 갱신 토큰을 암호화해서 저장해요.</li>
            <li>마감 일정의 제목, 시각, 같은 공지의 체크리스트와 앱 링크를 전용 캘린더로 보내요.</li>
          </List>
          <p className="pt-2 font-semibold text-ink">구독 링크를 만들면</p>
          <List>
            <li>추측할 수 없는 구독 주소를 저장해요. 이 주소를 아는 사람은 내 마감 일정을 볼 수 있어요. 설정에서 언제든 다시 만들 수 있어요.</li>
          </List>
          <p className="pt-2 font-semibold text-ink">공유 링크를 만들면</p>
          <List>
            <li>링크를 가진 누구나 그 공지의 원문과 정리한 카드를 볼 수 있어요. 내 메모와 완료 표시는 보이지 않아요.</li>
            <li>링크는 만든 지 30일 뒤에 사라지고, 결과 화면의 [공유]에서 [공유 중지]를 누르면 바로 닫혀요.</li>
          </List>
        </Section>

        <Section id="purpose" title="2. 이용 목적">
          <List>
            <li>로그인한 사람이 누구인지 확인해요.</li>
            <li>정리한 공지와 할 일을 보관하고, 휴대폰과 PC에서 같은 목록을 보여 줘요.</li>
            <li>공지를 분석하고 질문에 답해요.</li>
            <li>연결한 경우에만 마감을 내 구글 캘린더에 넣고 바뀌면 같이 고쳐요.</li>
          </List>
          <p>이 정보를 광고에 쓰거나 다른 곳에 팔지 않아요.</p>
        </Section>

        <Section id="ai" title="3. AI 분석을 위한 전송">
          <p>
            공지를 분석할 때 입력한 글이 AI 분석을 위해 <strong className="text-ink">Anthropic API</strong>로 전송돼요.
            이미지를 추가하면 그 이미지가, 스캔한 PDF는 쪽을 그린 이미지가 함께 전송돼요. 「쭉이에게 묻기」에 질문하면
            질문과 관련된 공지 내용도 전송돼요.
          </p>
          <List>
            <li>원본 이미지와 파일은 저장하지 않아요. PDF·Word는 브라우저에서 글자로 읽어서 글만 보내요.</li>
            <li>서버 기록에는 공지 내용을 남기지 않아요. 글자 수와 처리 시간 같은 정보만 남겨요.</li>
          </List>
          <p className="pt-2 font-semibold text-ink">서비스를 운영하려고 맡기는 곳</p>
          <List>
            <li>Anthropic: AI 분석</li>
            <li>Supabase: 로그인과 저장</li>
            <li>Vercel: 서비스 운영</li>
            <li>구글: 구글 로그인, 연결한 경우 구글 캘린더</li>
          </List>
        </Section>

        <Section id="keep" title="4. 보관 기간과 삭제">
          <List>
            <li>로그인한 정보는 탈퇴할 때까지 보관해요.</li>
            <li>탈퇴하면 계정과 저장한 공지·할 일을 바로 삭제해요. 설정에서 [회원 탈퇴]를 누르면 돼요.</li>
            <li>구글 캘린더 연결을 해제하면 저장한 토큰을 지우고 구글 쪽 권한도 철회해요. 전용 캘린더와 일정을 함께 지울지는 해제할 때 고를 수 있어요. 탈퇴하면 전용 캘린더도 함께 지워요.</li>
            <li>공지 하나만 지우고 싶으면 내 공지 목록에서 삭제할 수 있어요.</li>
          </List>
        </Section>

        <Section id="guest" title="5. 로그인하지 않고 쓸 때">
          <p>
            로그인하지 않으면 공지와 할 일은 이 브라우저에만 저장돼요. 우리 서버에 저장하지 않아요. 다만 분석할 때는 위의
            3번처럼 AI로 전송돼요.
          </p>
          <p>홈 맨 아래의 [모든 데이터 지우기]로 언제든 지울 수 있어요.</p>
        </Section>

        <Section id="contact" title="6. 문의">
          <p>
            궁금한 점이나 삭제 요청은 <a className={`font-semibold text-ink underline ${focusRing}`} href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a>
            로 보내 주세요.
          </p>
          <p>방침이 바뀌면 이 페이지에 알려요.</p>
        </Section>

        <p className="pt-2 text-center text-[14px]">
          <Link href="/" className={`rounded-sm text-ink-2 underline underline-offset-2 hover:text-ink ${focusRing}`}>
            홈으로 돌아가기
          </Link>
        </p>
      </main>
    </>
  );
}
