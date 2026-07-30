import { createServerClient } from "@insforge/sdk/ssr";

import { createInsforgeServerClient } from "./server";
import type { AppUser } from "./types";

// auth.users 는 InsForge 가 소유한 빌트인 테이블이라 트리거를 걸지 않는다.
// 대신 로그인 직후 콜백에서 이 함수를 호출해 public.users 행을 맞춘다.
// RLS 가 본인 행만 허용하므로 방금 발급된 access token 으로 호출해야 한다.
export async function syncUserProfile(
  accessToken: string,
  user: {
    id: string;
    email: string;
    profile?: { name?: string; avatar_url?: string } | null;
  },
) {
  const insforge = createServerClient({ accessToken });
  const table = insforge.database.from("users");

  const { data: existing, error: selectError } = await table
    .select("id")
    .eq("id", user.id)
    .maybeSingle();

  if (selectError) return selectError;

  const signedInAt = new Date().toISOString();

  // 이미 있는 사용자면 이름과 아바타는 건드리지 않는다.
  // 앱에서 수정한 프로필이 로그인할 때마다 구글 값으로 되돌아가지 않도록 한다.
  if (existing) {
    const { error } = await table
      .update({ email: user.email, last_signed_in_at: signedInAt })
      .eq("id", user.id);

    return error;
  }

  const { error } = await table.insert([
    {
      id: user.id,
      email: user.email,
      name: user.profile?.name ?? null,
      avatar_url: user.profile?.avatar_url ?? null,
      last_signed_in_at: signedInAt,
    },
  ]);

  return error;
}

// 현재 로그인한 사용자의 앱 프로필. 비로그인이거나 행이 없으면 null.
export async function getCurrentAppUser(): Promise<AppUser | null> {
  const insforge = await createInsforgeServerClient();
  const { data, error } = await insforge.database
    .from("users")
    .select("*")
    .maybeSingle();

  if (error) return null;
  return (data as AppUser | null) ?? null;
}
