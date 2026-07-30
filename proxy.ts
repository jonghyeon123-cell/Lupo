import { NextResponse, type NextRequest } from "next/server";
import { updateSession, type CookieStore } from "@insforge/sdk/ssr/middleware";

// 서버 컴포넌트가 렌더링되기 전에 InsForge 세션 쿠키를 갱신한다.
export async function proxy(request: NextRequest) {
  const response = NextResponse.next({ request });

  await updateSession({
    // Next 의 RequestCookies.set 은 옵션 인자를 받지 않아 SDK 의 CookieStore 와
    // 타입만 어긋난다. 요청 쿠키에는 옵션이 의미가 없어 런타임 동작은 동일하다.
    requestCookies: request.cookies as unknown as CookieStore,
    responseCookies: response.cookies,
  });

  return response;
}

export const config = {
  matcher: [
    // 정적 파일과 이미지 최적화 요청은 제외
    "/((?!_next/static|_next/image|favicon.ico|.*\\.(?:png|jpg|jpeg|gif|svg|webp|ico)$).*)",
  ],
};
