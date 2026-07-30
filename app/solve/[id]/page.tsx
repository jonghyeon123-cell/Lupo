import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";

import {
  createInsforgeServerClient,
  getCurrentUser,
} from "@/app/lib/insforge/server";
import type { LanguageCode, Problem } from "@/app/lib/insforge/types";
import { ProblemView } from "../problem-view";
import { SolveWorkspace } from "../solve-workspace";

export const metadata: Metadata = {
  title: "문제 풀이 - Lupo",
};

export default async function SolvePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const user = await getCurrentUser();
  if (!user) redirect("/login");

  const { id } = await params;
  const insforge = await createInsforgeServerClient();

  // 주소에 id 가 드러나므로 남의 번호를 넣어 열 수 없어야 한다. RLS 정책이 이미
  // 같은 조건을 걸지만 정책 하나에만 의존하지 않는다. id 형식이 어긋나면 조회가
  // 실패하는데 그것도 없는 문제와 똑같이 취급한다.
  // single() 은 0 행에서 에러를 내므로 limit(1) 로 받아 직접 확인한다.
  const { data } = await insforge.database
    .from("problems")
    .select("*")
    .eq("id", id)
    .eq("user_id", user.id)
    .limit(1);

  const problem = (data as Problem[] | null)?.[0];
  if (!problem) notFound();

  // 이 문제에 쓰인 개념. 예전에는 개념 체크 칸이 같은 화면에 있어 굳이 보여줄
  // 필요가 없었지만, 페이지를 나눈 뒤로는 여기서 다시 알려줘야 한다.
  // ponytail: 두 번 왕복한다. select("concepts(name_ko)") 로 조인해도 되지만
  // 확인된 호출만 쓴다. 느려지면 그때 조인으로 바꾼다.
  const { data: linkRows } = await insforge.database
    .from("problem_concepts")
    .select("concept_id")
    .eq("problem_id", problem.id);

  const conceptIds = ((linkRows ?? []) as { concept_id: string }[]).map(
    (row) => row.concept_id,
  );

  const { data: conceptRows } = conceptIds.length
    ? await insforge.database
        .from("concepts")
        .select("name_ko")
        .in("id", conceptIds)
        .order("sort_order")
    : { data: [] };

  const conceptNames = ((conceptRows ?? []) as { name_ko: string }[]).map(
    (row) => row.name_ko,
  );

  return (
    /* 넓은 화면에서는 화면 높이에 딱 맞춰 고정한다. 스크롤은 각 칸 안에서만
       일어나고 페이지 자체는 움직이지 않는다. 100vh 가 아니라 100dvh 를 쓰는
       건 모바일 주소창이 접힐 때 vh 가 화면보다 커지기 때문이다.
       작업 화면이라 넓은 모니터에서는 폭 제한을 풀고 위아래 여백도 줄여 코드에
       줄 높이를 넘긴다. 홈으로 / 문제 만들기 는 왼쪽 칸 위로 들어가 있다. */
    <main className="mx-auto flex w-full max-w-[80rem] flex-col px-5 py-8 lg:h-[100dvh] lg:max-w-none lg:overflow-hidden lg:px-10 lg:py-4">
      {/* 지문은 서버에서 그려 넘긴다. 칸을 나누는 쪽은 드래그 상태를 갖는
          클라이언트 컴포넌트라 서버 컴포넌트를 직접 들여올 수 없다. */}
      <SolveWorkspace
        problem={<ProblemView problem={problem} conceptNames={conceptNames} />}
        problemId={problem.id}
        language={problem.language_code as LanguageCode}
        starterCode={problem.starter_code ?? ""}
      />
    </main>
  );
}
