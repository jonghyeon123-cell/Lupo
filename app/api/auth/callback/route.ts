import { cookies } from "next/headers";
import { NextResponse, type NextRequest } from "next/server";
import { createAuthActions, getAccessTokenCookieName } from "@insforge/sdk/ssr";

import {
  OAUTH_VERIFIER_COOKIE,
  POST_SIGN_IN_PATH,
} from "@/app/lib/insforge/config";
import { syncUserProfile } from "@/app/lib/insforge/users";

// Google 로그인 콜백. 백엔드가 ?insforge_code=... 를 붙여 여기로 돌려보낸다.
// 코드 교환은 서버에서만 한다. refresh token 이 httpOnly 쿠키로 남아야 하기 때문이다.
export async function GET(request: NextRequest) {
  const code = request.nextUrl.searchParams.get("insforge_code");
  const oauthError = request.nextUrl.searchParams.get("error");

  if (oauthError || !code) {
    if (oauthError) console.warn("OAuth 콜백 실패", oauthError);
    return NextResponse.redirect(new URL("/login?error=oauth_failed", request.url));
  }

  const cookieStore = await cookies();
  const codeVerifier = cookieStore.get(OAUTH_VERIFIER_COOKIE)?.value;

  if (!codeVerifier) {
    return NextResponse.redirect(
      new URL("/login?error=missing_verifier", request.url),
    );
  }

  const response = NextResponse.redirect(new URL(POST_SIGN_IN_PATH, request.url));
  const auth = createAuthActions({
    requestCookies: request.cookies,
    responseCookies: response.cookies,
  });

  const { data, error } = await auth.exchangeOAuthCode(code, codeVerifier);

  if (error || !data?.user) {
    console.error("OAuth 코드 교환 실패", error);
    return NextResponse.redirect(
      new URL("/login?error=exchange_failed", request.url),
    );
  }

  response.cookies.delete(OAUTH_VERIFIER_COOKIE);

  // 방금 발급된 access token 은 아직 요청 쿠키에 없으므로 응답 쿠키에서 읽는다.
  const accessToken = response.cookies.get(getAccessTokenCookieName())?.value;

  if (accessToken) {
    const syncError = await syncUserProfile(accessToken, data.user);
    // 프로필 동기화가 실패해도 로그인 자체는 성공 처리한다.
    if (syncError) console.error("public.users 동기화 실패", syncError);
  }

  return response;
}
