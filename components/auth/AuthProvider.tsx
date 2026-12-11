"use client";

// 로그인 상태를 앱 전체에 알리고, 로그인 여부에 따라 저장소를 바꾼다 (FR-25·26).
// 로그인 창도 여기서 한 번만 연다: 헤더의 [로그인], 캘린더 동기화·공유 버튼이 같은 창을 쓴다 (D44).
import type { User } from "@supabase/supabase-js";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { loginResultMessage } from "@/lib/auth/login";
import { markUserSignOut, recordAuthEvent, startAuthDiagnostics } from "@/lib/client/authDiag";
import { setFlash } from "@/lib/client/flash";
import { markAuthReady, setActiveUser } from "@/lib/store";
import { getBrowserClient, isSupabaseConfigured } from "@/lib/supabase/client";
import { LoginModal } from "./LoginModal";
import { MigratePrompt } from "./MigratePrompt";

export interface AuthState {
  /** 로그인 중인 사용자. null이면 게스트 */
  user: User | null;
  /** 로그인 창을 연다. reason은 "왜 로그인이 필요한지" 한 줄 */
  openLogin(reason?: string): void;
  /**
   * 로그인이 필요한 동작(캘린더 동기화·공유)을 누를 때 부른다.
   * 로그인 상태면 true, 아니면 로그인 창을 열고 false를 돌려준다.
   */
  requireLogin(reason?: string): boolean;
  signOut(): Promise<void>;
}

const AuthContext = createContext<AuthState>({
  user: null,
  openLogin: () => {},
  requireLogin: () => false,
  signOut: async () => {},
});

export const useAuth = () => useContext(AuthContext);

interface LoginRequest {
  reason?: string;
  notice?: string;
  startWithEmail?: boolean;
}

export function AuthProvider({ children }: Readonly<{ children: ReactNode }>) {
  const configured = isSupabaseConfigured();
  const [user, setUser] = useState<User | null>(null);
  const [login, setLogin] = useState<LoginRequest | null>(null);
  const [version, setVersion] = useState(0); // 옮기기가 끝나면 화면을 새로 불러온다

  useEffect(() => {
    if (!configured) {
      markAuthReady(); // 로그인 설정이 없으면 게스트 모드로 바로 시작
      return;
    }
    const stopDiagnostics = startAuthDiagnostics(); // 로그인 풀림 조사: 페이지를 열 때 쿠키가 사라졌는지 확인
    const client = getBrowserClient();
    const apply = (next: User | null) => {
      setActiveUser(next?.id ?? null); // 저장소를 먼저 바꾸고 나서
      markAuthReady(); // 기다리던 저장소 요청을 보낸다
      setUser(next);
      if (next) setLogin(null);
    };
    client.auth
      .getSession()
      .then(({ data }) => apply(data.session?.user ?? null))
      .catch(() => apply(null)); // 세션을 못 읽어도 게스트로 시작한다
    const { data } = client.auth.onAuthStateChange((event, session) => {
      // 콜백 안에서 다른 Supabase 호출을 기다리지 않는다. 상태만 바꾼다
      recordAuthEvent(event, Boolean(session)); // 세션 내용은 넘기지 않는다
      apply(session?.user ?? null);
    });
    return () => {
      data.subscription.unsubscribe();
      stopDiagnostics();
    };
  }, [configured]);

  // /auth/callback이 돌려보낸 결과(?login=expired|cancelled|failed)를 한 번 보여 주고 주소에서 지운다
  useEffect(() => {
    const url = new URL(window.location.href);
    const message = loginResultMessage(url.searchParams.get("login"));
    if (!message) return;
    const kind = url.searchParams.get("login");
    url.searchParams.delete("login");
    window.history.replaceState(null, "", url.pathname + url.search + url.hash);
    // 데이터는 그대로이므로 원래 화면에서 알리기만 한다. 만료는 바로 다시 보낼 수 있게 창을 연다
    if (kind === "expired") queueMicrotask(() => setLogin({ notice: message, startWithEmail: true }));
    else {
      setFlash(message);
      queueMicrotask(() => window.dispatchEvent(new Event("sowhat:flash")));
    }
  }, []);

  const openLogin = useCallback((reason?: string) => setLogin({ reason }), []);

  const value = useMemo<AuthState>(
    () => ({
      user,
      openLogin,
      requireLogin: (reason) => {
        if (user) return true;
        openLogin(reason);
        return false;
      },
      signOut: async () => {
        markUserSignOut("button"); // 진단 기록에서 사용자가 누른 로그아웃을 가려내려고
        await getBrowserClient().auth.signOut(); // 끝나면 onAuthStateChange가 게스트로 되돌린다
      },
    }),
    [user, openLogin],
  );

  // 화면은 바로 그린다(서버 렌더와 404 상태를 그대로 두려고). 저장소 요청은 로그인 확인 뒤에 나간다(lib/store).
  // 로그인 상태가 바뀌면 화면을 새로 만들어 올바른 저장소에서 다시 불러온다.
  return (
    <AuthContext.Provider value={value}>
      <div key={`${user?.id ?? "guest"}:${version}`} className="contents">{children}</div>
      {user && <MigratePrompt userId={user.id} onMigrated={() => setVersion((v) => v + 1)} />}
      {login && configured && <LoginModal {...login} onClose={() => setLogin(null)} />}
    </AuthContext.Provider>
  );
}
