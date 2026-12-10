"use client";

import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { Toast } from "@/components/ui";
import { takeFlash } from "@/lib/client/flash";

/** 화면을 옮긴 뒤에도 남는 짧은 알림("저장했어요")을 보여 준다. 루트 레이아웃에 한 번 둔다 */
export function FlashToast() {
  const pathname = usePathname();
  const [message, setMessage] = useState<string | null>(null);

  useEffect(() => {
    // 화면을 옮길 때마다 저장소(sessionStorage)에서 한 번 읽는다
    const flash = takeFlash();
    if (flash) queueMicrotask(() => setMessage(flash));
  }, [pathname]);

  useEffect(() => {
    // 같은 화면에서 남긴 알림(로그인 취소 등)도 바로 보여 준다
    const show = () => {
      const flash = takeFlash();
      if (flash) setMessage(flash);
    };
    window.addEventListener("sowhat:flash", show);
    return () => window.removeEventListener("sowhat:flash", show);
  }, []);

  if (!message) return null;
  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-20 z-[60] sm:bottom-6 flex justify-center px-4">
      <div className="pointer-events-auto w-full max-w-[420px]">
        <Toast message={message} onClose={() => setMessage(null)} />
      </div>
    </div>
  );
}
