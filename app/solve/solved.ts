// "이 사람이 이 문제를 맞힌 적 있는가".
//
// 예시 정답의 잠금을 여는 조건이고, 두 곳이 같은 답을 봐야 한다.
//   - /solve/[id] 의 페이지: 단추를 그릴지 말지
//   - revealSolution: 코드를 실제로 내줄지 말지
// 화면과 서버가 각자 확인하는 건 맞다 — 나눠야 하는 건 책임이지 판단 기준이
// 아니다. 두 곳에 같은 질의를 적어 두면 통과 상태를 하나 더 늘리는 날 한쪽만
// 고쳐져서, 화면은 열어 주는데 서버가 거절하는 어긋남이 난다.
//
// actions.ts 가 아니라 여기 있는 이유는 그 파일이 "use server" 라 무엇을
// 내보내든 클라이언트가 부를 수 있는 엔드포인트가 되기 때문이다.

import type { createInsforgeServerClient } from "@/app/lib/insforge/server";

// 클라이언트는 부르는 쪽이 넘긴다. 두 호출부 모두 이미 하나를 들고 있어서,
// 여기서 또 만들면 요청마다 쿠키를 다시 읽고 클라이언트를 하나 더 세운다.
type Insforge = Awaited<ReturnType<typeof createInsforgeServerClient>>;

export async function hasSolved(
  insforge: Insforge,
  problemId: string,
  userId: string,
) {
  const { data } = await insforge.database
    .from("submissions")
    .select("id")
    .eq("problem_id", problemId)
    .eq("user_id", userId)
    .eq("status", "solved")
    .limit(1);

  return ((data ?? []) as unknown[]).length > 0;
}
