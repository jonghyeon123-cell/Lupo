import { cookies } from "next/headers";
import { createServerClient } from "@insforge/sdk/ssr";

// 서버 컴포넌트 / 라우트 핸들러 / 서버 액션에서 사용하는 InsForge 클라이언트.
export async function createInsforgeServerClient() {
  return createServerClient({
    cookies: await cookies(),
  });
}

// 현재 로그인한 사용자. 비로그인 상태면 null.
export async function getCurrentUser() {
  const insforge = await createInsforgeServerClient();
  const { data, error } = await insforge.auth.getCurrentUser();

  if (error) return null;
  return data?.user ?? null;
}
