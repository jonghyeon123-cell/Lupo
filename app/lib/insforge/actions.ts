"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { createAuthActions } from "@insforge/sdk/ssr";

import { APP_URL, OAUTH_CALLBACK_PATH, OAUTH_VERIFIER_COOKIE } from "./config";

// 세션 쿠키를 쓰거나 지우는 인증 동작은 반드시 서버에서 실행한다.
// (insforge_refresh_token 은 httpOnly 로 서버가 소유한다.)
async function authActions() {
  return createAuthActions({ cookies: await cookies() });
}

// 백엔드가 이메일 인증을 요구하도록 설정되어 있으므로(verifyEmailMethod: code),
// requireEmailVerification 이 true 면 6자리 코드 입력 단계로 이어져야 한다.
export async function signUp(email: string, password: string, name?: string) {
  const auth = await authActions();
  const { data, error } = await auth.signUp({ email, password, name });

  return {
    user: data?.user ?? null,
    requireEmailVerification: data?.requireEmailVerification ?? false,
    error,
  };
}

export async function signIn(email: string, password: string) {
  const auth = await authActions();
  const { data, error } = await auth.signInWithPassword({ email, password });

  return { user: data?.user ?? null, error };
}

export async function signOut() {
  const auth = await authActions();
  const { error } = await auth.signOut();

  return { error };
}

// form action 으로 바로 쓰기 위한 래퍼. 로그아웃 후 홈으로 보낸다.
export async function signOutAction() {
  const auth = await authActions();
  const { error } = await auth.signOut();

  if (error) console.error("로그아웃 실패", error);
  redirect("/");
}

// Google 로그인 시작.
// SSR 이므로 브라우저 자동 교환 대신 skipBrowserRedirect 로 URL 과 code verifier 를
// 직접 받고, verifier 는 httpOnly 쿠키에 담아 콜백 라우트에서 교환한다.
export async function signInWithGoogle() {
  const cookieStore = await cookies();
  const auth = createAuthActions({ cookies: cookieStore });

  const { data, error } = await auth.signInWithOAuth("google", {
    redirectTo: new URL(OAUTH_CALLBACK_PATH, APP_URL).toString(),
    // 계정이 여러 개일 때 마지막 계정으로 조용히 로그인되지 않도록 선택 화면을 띄운다.
    additionalParams: { prompt: "select_account" },
    skipBrowserRedirect: true,
  });

  if (error || !data?.url || !data.codeVerifier) {
    console.error("Google OAuth 시작 실패", error);
    redirect("/login?error=oauth_init_failed");
  }

  cookieStore.set(OAUTH_VERIFIER_COOKIE, data.codeVerifier, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: 600,
  });

  redirect(data.url);
}
