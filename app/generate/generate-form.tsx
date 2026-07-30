"use client";

import { useEffect, useMemo, useState } from "react";
import Image from "next/image";
import {
  CheckCircle,
  Play,
  Sparkle,
  WarningCircle,
  XCircle,
} from "@phosphor-icons/react/dist/ssr";

import { LanguageSelect } from "@/app/components/language-select";
import type { Concept, LanguageCode } from "@/app/lib/insforge/types";
import { CodeEditor } from "./code-editor";
import { MockTest } from "./mock-test";
import {
  generateProblem,
  gradeSolution,
  type GeneratedProblem,
  type GradeResult,
} from "./actions";

// 브랜드 네이비. 진행 막대와 실행 버튼은 테마와 무관하게 이 색으로 고정한다.
const NAVY = "#222F4C";

export function GenerateForm({
  concepts,
  learnedIds,
}: {
  concepts: Concept[];
  learnedIds: string[];
}) {
  const [language, setLanguage] = useState<LanguageCode>("python");
  const [checked, setChecked] = useState<Set<string>>(new Set(learnedIds));
  const [problem, setProblem] = useState<GeneratedProblem | null>(null);
  const [answer, setAnswer] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [progress, setProgress] = useState(0);
  const [grading, setGrading] = useState(false);
  const [grade, setGrade] = useState<GradeResult | null>(null);

  // ponytail: 모델이 진행률을 주지 않아 시간 기반 추정이다. 90% 에서 멈춰 기다리고
  // 응답이 오면 100% 로 채운다. 실제 진행률이 필요하면 스트리밍으로 바꿔야 한다.
  useEffect(() => {
    if (!pending) return;

    const timer = setInterval(() => {
      setProgress((current) => (current >= 90 ? current : current + 1));
    }, 120);

    return () => clearInterval(timer);
  }, [pending]);

  // 개념은 언어별로 다르다. 언어를 바꾸면 보이는 목록도 바뀐다.
  const groups = useMemo(() => {
    const forLanguage = concepts.filter((c) => c.language_code === language);
    const byCategory = new Map<string, Concept[]>();
    for (const concept of forLanguage) {
      const key = concept.category ?? "기타";
      byCategory.set(key, [...(byCategory.get(key) ?? []), concept]);
    }
    return [...byCategory.entries()];
  }, [concepts, language]);

  const selected = useMemo(
    () => groups.flatMap(([, items]) => items).filter((c) => checked.has(c.id)),
    [groups, checked],
  );

  function toggle(id: string) {
    setChecked((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  async function handleGenerate() {
    setPending(true);
    setProgress(1);
    setError(null);
    setGrade(null);

    const result = await generateProblem({
      languageCode: language,
      conceptIds: selected.map((c) => c.id),
    });

    if (result.error) {
      setError(result.error);
    } else if (result.problem) {
      setProblem(result.problem);
      setAnswer(result.problem.starter_code);
    }

    setProgress(100);
    setPending(false);
  }

  async function handleRun() {
    if (!problem) return;

    setGrading(true);
    setError(null);
    setGrade(null);

    const result = await gradeSolution({
      problemId: problem.id,
      languageCode: language,
      title: problem.title,
      statement: problem.statement,
      code: answer,
    });

    if (result.error) setError(result.error);
    else setGrade(result.result);

    setGrading(false);
  }

  return (
    <div className="grid gap-10 lg:grid-cols-[22rem_1fr] lg:gap-12">
      {/* 왼쪽: 설정. 모바일에서는 위로 올라온다. */}
      <section className="lg:sticky lg:top-8 lg:self-start">
        <h2 className="text-sm font-semibold text-text-brand">언어</h2>
        <div className="mt-3">
          <LanguageSelect value={language} onChange={setLanguage} />
        </div>

        <h2 className="mt-9 text-sm font-semibold text-text-brand">
          학습한 개념
        </h2>
        <p className="mt-2 text-sm leading-relaxed text-text-muted">
          체크한 개념만 사용해 문제를 만듭니다. 선택 {selected.length}개.
        </p>

        {/* 카테고리로 묶어 한 덩어리씩 끊는다. 줄마다 구분선을 긋지 않는다. */}
        <div className="mt-6 flex flex-col gap-7">
          {groups.map(([category, items]) => (
            <fieldset key={category}>
              <legend className="text-xs font-medium text-text-muted">
                {category}
              </legend>

              <div className="mt-3 flex flex-wrap gap-2">
                {items.map((concept) => {
                  const on = checked.has(concept.id);
                  return (
                    <label
                      key={concept.id}
                      className={`cursor-pointer rounded-full border px-3.5 py-1.5 text-sm transition-colors duration-200 ${
                        on
                          ? "border-transparent bg-cta text-cta-fg"
                          : "border-line-strong text-text-muted hover:border-accent hover:text-text-brand"
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={on}
                        onChange={() => toggle(concept.id)}
                        className="sr-only"
                      />
                      {concept.name_ko}
                    </label>
                  );
                })}
              </div>
            </fieldset>
          ))}
        </div>

        <button
          type="button"
          onClick={handleGenerate}
          disabled={pending || selected.length === 0}
          className="mt-9 inline-flex w-full items-center justify-center gap-2 whitespace-nowrap rounded-full bg-cta px-6 py-3.5 text-[0.95rem] font-medium text-cta-fg transition-[filter,transform] duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] hover:brightness-110 active:translate-y-px disabled:cursor-not-allowed disabled:opacity-50"
        >
          <Sparkle size={18} weight="regular" />
          {pending ? "만드는 중" : "문제 만들기"}
        </button>

        {error ? (
          <p
            role="alert"
            className="mt-4 flex items-start gap-2.5 rounded-2xl border border-line-strong px-4 py-3.5 text-sm leading-relaxed text-text-strong"
          >
            <WarningCircle
              size={18}
              weight="regular"
              className="mt-0.5 shrink-0 text-text-brand"
            />
            {error}
          </p>
        ) : null}
      </section>

      {/* 오른쪽: 결과와 풀이 공간. 세 가지 상태를 모두 그린다. */}
      <section aria-live="polite">
        {pending ? (
          <div className="flex flex-col items-center py-16 text-center">
            <Image
              src="/analyzing.png"
              alt=""
              width={1024}
              height={1024}
              sizes="14rem"
              className="lupo-pulse w-full max-w-[14rem]"
            />
            <p className="mt-8 text-text-brand">문제를 만들고 있습니다.</p>
            <p className="mt-2 text-sm text-text-muted">
              선택한 개념 {selected.length}개로 풀 수 있는 문제를 고르는 중입니다.
            </p>

            {/* 트랙은 두 테마에서 모두 밝게 둔다. 네이비 채움이 항상 읽혀야 한다. */}
            <div className="mt-8 w-full max-w-[22rem]">
              <div
                role="progressbar"
                aria-label="문제 생성 진행률"
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={progress}
                className="h-2 w-full overflow-hidden rounded-full bg-[#e4e4f3]"
              >
                <div
                  className="h-full rounded-full transition-[width] duration-200 ease-linear"
                  style={{ width: `${progress}%`, backgroundColor: NAVY }}
                />
              </div>
              <p className="mt-2 text-right font-mono text-xs text-text-muted">
                {progress}%
              </p>
            </div>
          </div>
        ) : problem ? (
          <article>
            <h2 className="text-2xl font-semibold leading-tight tracking-tight text-text-brand md:text-3xl">
              {problem.title}
            </h2>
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

            <p className="mt-10 text-sm font-semibold text-text-brand">풀이</p>
            <CodeEditor value={answer} onChange={setAnswer} language={language} />

            {/* 먼저 실제로 돌려 보고, 그다음 채점을 받는 순서로 놓는다. */}
            <MockTest language={language} code={answer} />

            <button
              type="button"
              onClick={handleRun}
              disabled={grading || !answer.trim()}
              style={{ backgroundColor: NAVY }}
              className="mt-8 inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-full px-6 py-3 text-[0.95rem] font-medium text-[#fefafa] transition-[filter,transform] duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] hover:brightness-125 active:translate-y-px disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:brightness-100"
            >
              <Play size={17} weight="fill" />
              {grading ? "채점 중" : "채점"}
            </button>
            <p className="mt-2 text-xs leading-relaxed text-text-muted">
              채점은 코드를 실행하지 않고 AI 가 읽고 판단합니다.
            </p>

            {grade ? (
              <div className="mt-8 rounded-2xl border border-line-strong p-6">
                <p className="flex items-center gap-2 font-semibold text-text-brand">
                  {grade.passed ? (
                    <CheckCircle size={20} weight="fill" className="text-text-brand" />
                  ) : (
                    <XCircle size={20} weight="fill" className="text-text-brand" />
                  )}
                  {grade.passed ? "정답입니다." : "아직 정답이 아닙니다."}
                </p>

                {grade.output ? (
                  <>
                    <h3 className="mt-6 text-sm font-semibold text-text-brand">
                      예상 실행 결과
                    </h3>
                    <pre className="mt-2 overflow-x-auto rounded-2xl bg-surface-tint p-4 font-mono text-sm leading-relaxed text-text-strong">
                      {grade.output}
                    </pre>
                  </>
                ) : null}

                {grade.feedback ? (
                  <>
                    <h3 className="mt-6 text-sm font-semibold text-text-brand">
                      피드백
                    </h3>
                    <p className="mt-2 whitespace-pre-wrap leading-relaxed text-text-muted">
                      {grade.feedback}
                    </p>
                  </>
                ) : null}
              </div>
            ) : null}
          </article>
        ) : (
          <div className="rounded-2xl border border-line p-8">
            <h2 className="text-lg font-semibold text-text-brand">
              아직 만든 문제가 없습니다.
            </h2>
            <p className="mt-3 max-w-[48ch] leading-relaxed text-text-muted">
              왼쪽에서 언어를 고르고 익힌 개념을 체크한 뒤 문제 만들기를 누르세요.
              체크하지 않은 개념은 문제에 나오지 않습니다.
            </p>
          </div>
        )}
      </section>
    </div>
  );
}
