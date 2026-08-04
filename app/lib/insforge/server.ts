import { cache } from "react";
import { cookies } from "next/headers";
import { createServerClient } from "@insforge/sdk/ssr";

// 서버 컴포넌트 / 라우트 핸들러 / 서버 액션에서 사용하는 InsForge 클라이언트.
export async function createInsforgeServerClient() {
  return createServerClient({
    cookies: await cookies(),
  });
}

// 현재 로그인한 사용자. 비로그인 상태면 null.
//
// cache 로 감싼 이유: 이 함수는 실제로 인증 서버에 HTTP 를 한 번 친다. 한 화면이
// 여러 번 부른다 — /record 는 페이지, 문제 목록, 개념 체크리스트가 각자 부르므로
// 세 번이다. React 의 cache 는 요청 하나 안에서만 기억하므로 사용자가 섞이지
// 않고, 왕복만 하나로 줄어든다.
export const getCurrentUser = cache(async () => {
  const insforge = await createInsforgeServerClient();
  const { data, error } = await insforge.auth.getCurrentUser();

  if (error) return null;
  return data?.user ?? null;
});
