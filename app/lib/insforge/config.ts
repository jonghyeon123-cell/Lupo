// OAuth 흐름에서 서버 액션과 콜백 라우트가 공유하는 상수.

// InsForge 대시보드의 allowed_redirect_urls 에 등록된 값과 반드시 일치해야 한다.
export const APP_URL =
  process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000";

export const OAUTH_CALLBACK_PATH = "/api/auth/callback";

// PKCE code verifier. 교환이 끝나면 콜백에서 즉시 삭제한다.
export const OAUTH_VERIFIER_COOKIE = "insforge_code_verifier";

// 로그인 후 돌아갈 기본 경로. 소개 페이지가 아니라 기능 허브로 보낸다.
export const POST_SIGN_IN_PATH = "/dashboard";
