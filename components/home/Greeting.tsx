import { Mascot } from "@/components/ui";

/** 쭉이 + 인사 문구 (7.1-2). 문구는 lib/core/home의 greetingText가 만든다 */
export function Greeting({ text }: { text: string }) {
  return (
    <section aria-label="인사" className="flex items-center gap-3">
      <Mascot size={72} />
      <h1 className="text-[22px] leading-snug font-extrabold break-keep sm:text-[26px]">{text}</h1>
    </section>
  );
}
