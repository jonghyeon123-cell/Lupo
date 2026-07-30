import { createBrowserClient } from "@insforge/sdk/ssr";

// 클라이언트 컴포넌트 전용 InsForge 클라이언트.
// insforge_access_token 쿠키를 읽고, 만료 시 /api/auth/refresh 로 갱신한다.
// 로그인/로그아웃 등 인증 변경은 서버(app/lib/insforge/actions.ts)에서 처리한다.
export const insforge = createBrowserClient();
