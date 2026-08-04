import Link from "next/link";
import { ArrowRight, Mountains } from "@phosphor-icons/react/dist/ssr";

import {
  createInsforgeServerClient,
  getCurrentUser,
} from "@/app/lib/insforge/server";
import type { LanguageCode } from "@/app/lib/insforge/types";
import { languageLabel } from "@/app/lib/languages";

// 만든 문제 목록. limit 을 주면 그만큼, 안 주면 전부 보여준다.
// 문제 생성 화면에서는 limit={5}, 학습 기록에서는 limit={5} + 전체 보기로 쓴다.
// ponytail: 지금은 스스로 읽고 스스로 그린다. 학습 기록에 검색이 붙어
// 클라이언트에서 목록을 다뤄야 할 때, 읽는 쪽과 그리는 쪽을 그때 나눈다.
export async function RecentProblems({
  limit,
  languageCode,
  emptyMessage = "아직 만든 문제가 없습니다.",
  moreHref,
}: {
  limit?: number;
  // 주면 그 언어만 읽는다. 거르지 않을 때는 넘기지 않는다.
  languageCode?: LanguageCode;
  // 걸러서 0 개일 때 "만든 문제가 없다"고 하면 거짓말이 된다. 부르는 쪽이
  // 무엇으로 걸렀는지 알고 있으니 문구도 부르는 쪽이 정한다.
  emptyMessage?: string;
  // 주면 limit 에 잘린 문제가 실제로 있을 때만 이 주소로 넘어가는 링크를
  // 붙인다. 5개뿐인데 "전체 보기"가 있으면 눌러도 같은 목록이 나온다.
  moreHref?: string;
}) {
  const user = await getCurrentUser();
  if (!user) return null;

  const insforge = await createInsforgeServerClient();

  // idx_problems_user_id 가 (user_id, created_at DESC) 라 이 조회와 정렬에
  // 그대로 맞는다. language_code 는 그 위에서 걸러진다. 문제가 수천 개로
  // 늘어 느려지면 (user_id, language_code, created_at DESC) 를 추가한다.
  let listQuery = insforge.database
    .from("problems")
    // hard 는 도전 문제 경로로 만든 것만 참이다. difficulty 를 쓰지 않는 이유는
    // 그 칸이 1~5 척도이고 /learning 의 "문제 하나 더" 가 개념 난이도를 거기
    // 넣기 때문이다 — 그러면 학습 화면에서 저장한 문제까지 도전으로 보인다.
    .select("id, title, language_code, hard")
    .eq("user_id", user.id);

  if (languageCode) listQuery = listQuery.eq("language_code", languageCode);

  // 한 줄 더 읽는다. 그 줄이 돌아오면 잘린 게 있다는 뜻이라 링크를 붙일지
  // 여기서 알 수 있다. 따로 세면 왕복이 한 번 더 늘고, 세는 사이에 문제가
  // 생기면 개수와 목록이 어긋난다.
  const ordered = listQuery.order("created_at", { ascending: false });
  const { data: problemRows } = await (limit ? ordered.limit(limit + 1) : ordered);

  const fetched = (problemRows ?? []) as {
    id: string;
    title: string;
    language_code: string;
    hard: boolean;
  }[];

  const problems = limit ? fetched.slice(0, limit) : fetched;
  const cut = fetched.length > problems.length;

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
    <>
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
                {/* 도전 문제 표시. 테두리만 있는 칩이 열 개 넘게 늘어선 줄에서
                    같은 모양으로 하나 더 두면 묻힌다. 여기만 배경을 채운다.
                    surface-tint 를 쓰지 않는 건 그 색이 어두운 테마에서 #222f4c
                    이고 카드 바탕 #202020 과 1.24:1 이라 배지가 사라지기
                    때문이다. cta 는 테마마다 채움을 뒤집도록 만들어 둔 토큰이라
                    두 쪽에서 모두 뜬다(밝은 쪽 12.9:1, 어두운 쪽 6.3:1).
                    색만으로 알리지 않으려고 글자와 아이콘을 함께 둔다. */}
                {problem.hard ? (
                  <span className="inline-flex items-center gap-1 rounded-full bg-cta px-3 py-1 text-xs font-medium text-cta-fg">
                    <Mountains size={13} weight="regular" aria-hidden="true" />
                    <span className="sr-only">난이도: </span>
                    도전
                  </span>
                ) : null}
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

      {/* 링크 이름만 따로 읽어도 무엇의 전체인지 알아야 한다. "전체 보기" 하나만
          두면 보조기기의 링크 목록에서 무엇을 여는 링크인지 알 수 없다.
          글자 링크라 세로로 좁다. py 로 24px 를 넘긴다. */}
      {moreHref && cut ? (
        <Link
          href={moreHref}
          className="mt-4 inline-flex items-center gap-2 py-1 text-sm text-text-muted transition-colors duration-200 hover:text-text-brand"
        >
          저장한 문제 전체 보기
          <ArrowRight size={16} weight="regular" />
        </Link>
      ) : null}
    </>
  );
}
