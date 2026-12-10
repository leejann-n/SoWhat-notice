"use client";

// 게스트가 처음 저장했을 때만 한 번 보이는 안내 (D44). 닫으면 다시 뜨지 않는다.
import { X } from "lucide-react";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui";
import { focusRing } from "@/components/ui/styles";
import { dismissSaveHint, shouldShowSaveHint } from "@/lib/client/saveHint";
import { isSupabaseConfigured } from "@/lib/supabase/client";
import { useAuth } from "./AuthProvider";

export function SaveHint() {
  const { user, openLogin } = useAuth();
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    if (user) {
      dismissSaveHint(); // 이미 로그인했다면 안내할 필요가 없다
      return;
    }
    if (isSupabaseConfigured() && shouldShowSaveHint()) queueMicrotask(() => setVisible(true));
  }, [user]);

  if (!visible) return null;
  const close = () => {
    dismissSaveHint();
    setVisible(false);
  };

  return (
    <aside aria-label="로그인 안내" className="mb-4 flex items-center gap-3 rounded-xl border border-line bg-lime-s px-4 py-3">
      <p className="flex-1 text-[14px] font-semibold">로그인하면 어디서든 이어 볼 수 있어요</p>
      <Button
        size="sm"
        onClick={() => {
          close();
          openLogin();
        }}
      >
        로그인
      </Button>
      <button
        type="button"
        aria-label="안내 닫기"
        onClick={close}
        className={`grid size-8 place-items-center rounded-full hover:bg-surface ${focusRing}`}
      >
        <X aria-hidden="true" className="size-4" />
      </button>
    </aside>
  );
}
