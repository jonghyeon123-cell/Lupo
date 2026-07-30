import type { Problem } from "@/app/lib/insforge/types";
import { languageLabel } from "@/app/lib/languages";

// 문제 지문. 분할 레이아웃에서 왼쪽 칸을 채운다. 서버에서 그려 클라이언트
// 레이아웃 컴포넌트에 넘긴다.
export function ProblemView({
  problem,
  conceptNames,
}: {
  problem: Problem;
  conceptNames: string[];
}) {
  return (
    <article>
      <h1 className="text-2xl font-semibold leading-tight tracking-tight text-text-brand md:text-3xl">
        {problem.title}
      </h1>

      {/* 문제에 붙은 꼬리표다. 아래 개념 칩과 같은 모양을 쓰고 글자색만 진하게
          둬서, 모양을 하나 더 만들지 않고도 언어와 개념이 구분된다. */}
      <p className="mt-4 inline-flex rounded-full border border-line-strong px-3.5 py-1.5 text-sm text-text-brand">
        <span className="sr-only">언어: </span>
        {languageLabel(problem.language_code)}
      </p>

      <p className="mt-5 whitespace-pre-wrap leading-relaxed text-text-strong">
        {problem.statement}
      </p>

      {problem.input_spec || problem.output_spec ? (
        <dl className="mt-8 grid gap-6 sm:grid-cols-2">
          {problem.input_spec ? (
            <div>
              <dt className="text-sm font-semibold text-text-brand">입력</dt>
              <dd className="mt-2 whitespace-pre-wrap text-sm leading-relaxed text-text-muted">
                {problem.input_spec}
              </dd>
            </div>
          ) : null}
          {problem.output_spec ? (
            <div>
              <dt className="text-sm font-semibold text-text-brand">출력</dt>
              <dd className="mt-2 whitespace-pre-wrap text-sm leading-relaxed text-text-muted">
                {problem.output_spec}
              </dd>
            </div>
          ) : null}
        </dl>
      ) : null}

      {conceptNames.length ? (
        <div className="mt-8">
          <h2 className="text-sm font-semibold text-text-brand">사용 개념</h2>
          <p className="mt-2 text-sm leading-relaxed text-text-muted">
            이 문제는 아래 개념만으로 풀 수 있습니다.
          </p>
          {/* 고르는 칸이 아니라 알려주는 칸이다. generate 의 체크 칩과 같은
              모양을 쓰되 배경을 채우지 않아 누를 수 없음을 드러낸다. */}
          <ul className="mt-3 flex flex-wrap gap-2">
            {conceptNames.map((name) => (
              <li
                key={name}
                className="rounded-full border border-line-strong px-3.5 py-1.5 text-sm text-text-muted"
              >
                {name}
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </article>
  );
}
