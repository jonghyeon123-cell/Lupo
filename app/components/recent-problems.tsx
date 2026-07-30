import Link from "next/link";
import { ArrowRight } from "@phosphor-icons/react/dist/ssr";

import {
  createInsforgeServerClient,
  getCurrentUser,
} from "@/app/lib/insforge/server";
import type { LanguageCode } from "@/app/lib/insforge/types";
import { languageLabel } from "@/app/lib/languages";

// 만든 문제 목록. limit 을 주면 그만큼, 안 주면 전부 보여준다.
// 문제 생성 화면에서는 limit={5}, 학습 기록에서는 전부 + 언어 필터로 쓴다.
// ponytail: 지금은 스스로 읽고 스스로 그린다. 학습 기록에 검색이 붙어
// 클라이언트에서 목록을 다뤄야 할 때, 읽는 쪽과 그리는 쪽을 그때 나눈다.
export async function RecentProblems({
  limit,
  languageCode,
  emptyMessage = "아직 만든 문제가 없습니다.",
}: {
  limit?: number;
  // 주면 그 언어만 읽는다. 거르지 않을 때는 넘기지 않는다.
  languageCode?: LanguageCode;
  // 걸러서 0 개일 때 "만든 문제가 없다"고 하면 거짓말이 된다. 부르는 쪽이
  // 무엇으로 걸렀는지 알고 있으니 문구도 부르는 쪽이 정한다.
  emptyMessage?: string;
}) {
  const user = await getCurrentUser();
  if (!user) return null;

  const insforge = await createInsforgeServerClient();

  // idx_problems_user_id 가 (user_id, created_at DESC) 라 이 조회와 정렬에
  // 그대로 맞는다. language_code 는 그 위에서 걸러진다. 문제가 수천 개로
  // 늘어 느려지면 (user_id, language_code, created_at DESC) 를 추가한다.
  let listQuery = insforge.database
    .from("problems")
    .select("id, title, language_code")
    .eq("user_id", user.id);

  if (languageCode) listQuery = listQuery.eq("language_code", languageCode);

  const ordered = listQuery.order("created_at", { ascending: false });
  const { data: problemRows } = await (limit ? ordered.limit(limit) : ordered);

  const problems = (problemRows ?? []) as {
    id: string;
    title: string;
    language_code: string;
  }[];

  if (problems.length === 0)
    return (
      <p className="text-sm leading-relaxed text-text-muted">{emptyMessage}</p>
    );

  // 문제마다 개념을 따로 읽으면 문제 수만큼 왕복한다(N+1). 한 번에 모아 읽고
  // 짝은 아래에서 맞춘다. 문제가 몇 개든 왕복은 세 번이다.
  // problem_concepts 의 PK 가 (problem_id, concept_id) 라 problem_id 조회에
  // 인덱스가 그대로 쓰인다.
  const { data: linkRows } = await insforge.database
    .from("problem_concepts")
    .select("problem_id, concept_id")
    .in(
      "problem_id",
      problems.map((problem) => problem.id),
    );

  const links = (linkRows ?? []) as {
    problem_id: string;
    concept_id: string;
  }[];

  const { data: conceptRows } = links.length
    ? await insforge.database
        .from("concepts")
        .select("id, name_ko")
        .in("id", [...new Set(links.map((link) => link.concept_id))])
        .order("sort_order")
    : { data: [] };

  const concepts = (conceptRows ?? []) as { id: string; name_ko: string }[];

  const conceptIdsByProblem = new Map<string, Set<string>>();
  for (const link of links) {
    const set = conceptIdsByProblem.get(link.problem_id) ?? new Set<string>();
    set.add(link.concept_id);
    conceptIdsByProblem.set(link.problem_id, set);
  }

  // 개념 순서는 sort_order 로 고정한다. 짝을 맞춘 순서를 그대로 쓰면 같은
  // 문제인데도 새로 고칠 때마다 칩 순서가 달라져 고장처럼 보인다.
  const conceptNames = (problemId: string) => {
    const ids = conceptIdsByProblem.get(problemId);
    if (!ids) return [];
    return concepts.filter((c) => ids.has(c.id)).map((c) => c.name_ko);
  };

  return (
    <ul className="flex flex-col gap-3">
      {problems.map((problem) => (
        <li key={problem.id}>
          <Link
            href={`/solve/${problem.id}`}
            className="group block rounded-2xl border border-line p-5 transition-colors duration-300 hover:border-accent"
          >
            <div className="flex items-start justify-between gap-4">
              <h3 className="font-semibold leading-snug text-text-brand">
                {problem.title}
              </h3>
              <ArrowRight
                size={16}
                weight="bold"
                className="mt-1 shrink-0 text-text-muted transition-transform duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] group-hover:translate-x-1"
              />
            </div>

            {/* 언어는 글자색을 진하게, 개념은 흐리게. 풀이 화면과 같은 규칙이다. */}
            <div className="mt-3 flex flex-wrap gap-2">
              <span className="rounded-full border border-line-strong px-3 py-1 text-xs text-text-brand">
                <span className="sr-only">언어: </span>
                {languageLabel(problem.language_code)}
              </span>
              {conceptNames(problem.id).map((name) => (
                <span
                  key={name}
                  className="rounded-full border border-line-strong px-3 py-1 text-xs text-text-muted"
                >
                  {name}
                </span>
              ))}
            </div>
          </Link>
        </li>
      ))}
    </ul>
  );
}
