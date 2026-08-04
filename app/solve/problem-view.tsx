import type { Problem, ProblemExample } from "@/app/lib/insforge/types";
import { languageLabel } from "@/app/lib/languages";

// 예제 입력은 stdin 에 그대로 넣을 값이라 마지막 줄에도 개행이 붙어 있다.
// 그대로 split 하면 빈 줄이 하나 남아 화면에 없는 줄이 생긴다.
function inputLines(input: string) {
  const lines = input.replace(/\r\n/g, "\n").split("\n");
  if (lines.at(-1) === "") lines.pop();
  return lines;
}

// examples 는 JSONB 라 타입이 실제 값을 보장하지 못한다. 컬럼 제약이 배열까지는
// 막아 주지만 칸 안까지는 못 본다. 여기서 한 번 거르지 않으면 input 이 문자열이
// 아닌 줄 하나에 페이지 전체가 서버에서 터진다.
function usableExamples(examples: Problem["examples"]): ProblemExample[] {
  if (!Array.isArray(examples)) return [];
  return examples.filter(
    (item) =>
      typeof item?.input === "string" && typeof item?.output === "string",
  );
}

// 문제 지문. 분할 레이아웃에서 왼쪽 칸을 채운다. 서버에서 그려 클라이언트
// 레이아웃 컴포넌트에 넘긴다.
export function ProblemView({
  problem,
  conceptNames,
}: {
  problem: Problem;
  conceptNames: string[];
}) {
  const examples = usableExamples(problem.examples);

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

      {/* 예제는 문제를 만들 때 정답 코드를 실제로 돌려 얻은 값이다. 모델이
          적어 낸 짐작이 아니라 실행된 출력이라, 여기 적힌 대로 넣으면 그대로
          나온다. 확인하지 못한 문제는 examples 가 비어 있어 이 칸이 없다. */}
      {examples.length ? (
        <div className="mt-8">
          <h2 className="text-sm font-semibold text-text-brand">예제</h2>
          {/* 입력과 출력을 색으로만 가르면 색을 못 보는 사람에게는 한 덩어리다.
              꺾쇠 표시로 한 번, 이 문장으로 한 번 더 알린다. 표시를 문장 맨 앞에
              두면 읽어 주는 기기에서 "로 시작하는 줄이" 처럼 주어 없는 문장이
              되므로, 표시를 지워도 말이 되게 쓴다. */}
          <p className="mt-2 text-sm leading-relaxed text-text-muted">
            <span aria-hidden="true">› </span>표시가 붙은 줄이 입력이고 나머지가
            출력입니다. 모의 테스트에 그대로 넣어 볼 수 있습니다.
          </p>

          <ol className="mt-3 space-y-4">
            {examples.map((example, index) => {
              const lines = inputLines(example.input);

              return (
                <li key={index}>
                  <h3 className="text-sm font-medium text-text-muted">
                    예제 {index + 1}
                  </h3>

                  {/* 채점 결과의 실행 결과 칸과 같은 모양이다. 같은 성격의 글은
                      같은 상자에 담는다. 터미널처럼 검게 두지 않는 건 어두운
                      테마에서 배경과 같은 색이 되어 상자가 사라지기 때문이다. */}
                  <div className="mt-2 rounded-2xl bg-surface-tint p-4 font-mono text-sm leading-relaxed">
                    {lines.length ? (
                      <div className="text-text-muted">
                        <span className="sr-only">입력</span>
                        {lines.map((line, lineIndex) => (
                          <div key={lineIndex}>
                            {/* 골라지지 않게 둔다. 입력을 복사해 갈 때 이 표시가
                                같이 붙으면 그대로는 못 쓴다.
                                accent(#919fda)를 쓰지 않는 건 globals.css 가 적어
                                둔 대로 그 색이 밝은 바탕에서 2.5:1 밖에 안 나오기
                                때문이다. 입력과 출력을 가르는 표시라 장식이
                                아니고, 안 보이면 구분 자체가 사라진다. */}
                            <span aria-hidden="true" className="select-none pr-2">
                              ›
                            </span>
                            {line}
                          </div>
                        ))}
                      </div>
                    ) : null}

                    {/* 가로 스크롤 대신 접는다. pre 는 포커스를 못 받아
                        키보드로는 가로로 밀 수 없다. 채점 결과 칸과 같은
                        판단이다. */}
                    <div className="whitespace-pre-wrap break-words text-text-strong">
                      <span className="sr-only">출력</span>
                      {example.output}
                    </div>
                  </div>
                </li>
              );
            })}
          </ol>
        </div>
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
