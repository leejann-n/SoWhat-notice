"use client";

// 로그인 상태를 앱 전체에 알리고, 로그인 여부에 따라 저장소를 바꾼다 (FR-25·26).
import type { User } from "@supabase/supabase-js";
import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { getBrowserClient, isSupabaseConfigured } from "@/lib/supabase/client";
import { setActiveUser } from "@/lib/store";

export interface AuthState {
  /** 로그인 중인 사용자. null이면 게스트 */
  user: User | null;
  signOut(): Promise<void>;
}

const AuthContext = createContext<AuthState>({ user: null, signOut: async () => {} });

export const useAuth = () => useContext(AuthContext);

export function AuthProvider({ children }: Readonly<{ children: ReactNode }>) {
  const configured = isSupabaseConfigured();
  const [user, setUser] = useState<User | null>(null);
  const [ready, setReady] = useState(!configured); // 키가 없으면 게스트 모드로 바로 시작

  useEffect(() => {
    if (!configured) return;
    const client = getBrowserClient();
    const apply = (next: User | null) => {
      setActiveUser(next?.id ?? null);
      setUser(next);
      setReady(true);
    };
    client.auth.getSession().then(({ data }) => apply(data.session?.user ?? null));
    const { data } = client.auth.onAuthStateChange((_event, session) => {
      // 콜백 안에서 다른 Supabase 호출을 기다리지 않는다. 상태만 바꾼다
      apply(session?.user ?? null);
    });
    return () => data.subscription.unsubscribe();
  }, [configured]);

  const value = useMemo<AuthState>(
    () => ({
      user,
      signOut: async () => {
        await getBrowserClient().auth.signOut(); // 끝나면 onAuthStateChange가 게스트로 되돌린다
      },
    }),
    [user],
  );

  // 저장소가 정해지기 전에 화면이 게스트 데이터를 먼저 그리지 않게 한다.
  // 로그인 상태가 바뀌면 화면을 새로 만들어 올바른 저장소에서 다시 불러온다.
  return (
    <AuthContext.Provider value={value}>
      {ready ? <div key={user?.id ?? "guest"} className="contents">{children}</div> : null}
    </AuthContext.Provider>
  );
}
