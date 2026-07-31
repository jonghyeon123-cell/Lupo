// 이 줄이 이 파일의 안전장치다. 클라이언트 컴포넌트 쪽에서 들여오면 빌드가
// 깨진다. Next 가 제공하는 표시라 따로 설치할 패키지가 없다.
import "server-only";

import { createAdminClient } from "@insforge/sdk";

// 프로젝트 관리자 키로 붙는 클라이언트. 이 키는 RLS 를 통째로 통과한다.
// (0단계에서 로그인 없이 남의 problems 행을 읽어 확인했다.)
//
// 쓰는 곳은 딱 하나다: concepts.description_ko 에 개념 첫 설명을 채우는 것.
// concepts 는 카탈로그라 사용자 권한으로는 못 쓴다 —
//   REVOKE INSERT, UPDATE, DELETE ON public.concepts FROM anon, authenticated
// 편하다고 다른 조회/쓰기에 이걸 쓰면 RLS 가 있어도 의미가 없어진다.
// 사용자 데이터는 반드시 createInsforgeServerClient() 로 다룬다.
export function createInsforgeAdminClient() {
  const apiKey = process.env.INSFORGE_API_KEY;
  const baseUrl = process.env.NEXT_PUBLIC_INSFORGE_URL;

  // 키가 없으면 null 을 준다. 첫 설명 캐시는 없어도 기능이 돌아가야 한다 —
  // 캐시에 못 쓰면 매번 새로 만들 뿐이고, 그것 때문에 대화가 막히면 안 된다.
  if (!apiKey || !baseUrl) return null;

  return createAdminClient({ baseUrl, apiKey });
}
