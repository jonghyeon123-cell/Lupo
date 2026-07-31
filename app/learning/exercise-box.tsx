"use client";

import { useCallback, useRef, useState } from "react";
import {
  CaretDown,
  CaretRight,
  CheckCircle,
  Play,
  XCircle,
} from "@phosphor-icons/react/dist/ssr";

import Link from "next/link";

import { CodeEditor } from "@/app/solve/code-editor";
import { MockTest, type MockTestHandle } from "@/app/solve/mock-test";
import type { LanguageCode } from "@/app/lib/insforge/types";
import { gradeExercise, saveProblem } from "./actions";
import type { Exercise, Grade } from "./exercise";

// 대화 속 연습 문제 한 개. /solve 의 코드창과 터미널을 그대로 재사용한다.
export function ExerciseBox({
  problem,
  language,
  // 이 문제가 담긴 learning_messages 줄의 id. 채점이 이 id 로 문제를 다시 읽고,
  // 결과도 이 id 에 묶어 저장한다.
  messageId,
  // 지난번에 채점한 코드와 결과. 새로고침해도 쓴 코드와 피드백이 남는다.
  savedCode,
  savedGrade,
  // 이미 학습 기록에 저장했으면 그 problems.id. 저장 버튼 대신 링크를 띄운다.
  savedProblemId,
  // 기본은 접힌 상태다. 상자 하나가 화면 한 폭을 거의 다 먹어서, 펴 둔 채로
  // 쌓이면 대화를 위로 올려 읽을 수가 없다.
  // 방금 만든 문제만 예외로 펴서 준다 — 눌러서 받았는데 감춰져 있으면 이상하다.
  //
  // ponytail: 접었다 편 상태를 새로고침 뒤까지 기억하지는 않는다. 기억하려면
  // 화면 상태를 어딘가에 저장해야 하는데(표는 append-only 라 UPDATE 가 없다),
  // 페이지를 다시 열면 전부 접혀 있는 것이 오히려 예측하기 쉽다.
  defaultOpen = false,
}: {
  problem: Exercise;
  language: LanguageCode;
  messageId: string;
  savedCode?: string;
  savedGrade?: Grade;
  savedProblemId?: string;
  defaultOpen?: boolean;
}) {
  const [open, setOpen] = useState(defaultOpen);
  // 저장된 코드가 있으면 그것부터 편다. 없으면 뼈대로 시작한다.
  const [code, setCode] = useState(savedCode ?? problem.starter_code);
  const [grade, setGrade] = useState<Grade | null>(savedGrade ?? null);
  const [grading, setGrading] = useState(false);
  const [saved, setSaved] = useState(savedProblemId ?? null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const mockRef = useRef<MockTestHandle>(null);
  // 코드창이 이 함수를 키맵에 붙잡아 둔다. 렌더마다 새로 만들면 키맵이 매번
  // 다시 붙으므로 고정한다.
  const runMock = useCallback(() => mockRef.current?.run(), []);

  async function submit() {
    setGrading(true);
    setError(null);
    try {
      const result = await gradeExercise({ messageId, code });
      if (result.error) setError(result.error);
      else setGrade(result.grade);
    } catch {
      setError("채점하지 못했습니다. 다시 시도해 주세요.");
    } finally {
      setGrading(false);
    }
  }

  async function save() {
    setSaving(true);
    setError(null);
    try {
      const result = await saveProblem(messageId);
      if (result.error) setError(result.error);
      else setSaved(result.problemId);
    } catch {
      setError("저장하지 못했습니다. 다시 시도해 주세요.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="rounded-2xl border border-line-strong">
      {/* 제목 줄이 접기 버튼이다. 상자 하나가 화면 한 폭을 거의 다 먹어서
          여러 개 쌓이면 대화를 읽기 어려워진다. */}
      <button
        type="button"
        onClick={() => setOpen((was) => !was)}
        aria-expanded={open}
        className="flex w-full items-center gap-2 px-4 py-3 text-left text-sm font-semibold text-text-brand transition-colors duration-200 hover:bg-surface-tint"
      >
        {open ? (
          <CaretDown size={14} weight="bold" aria-hidden />
        ) : (
          <CaretRight size={14} weight="bold" aria-hidden />
        )}
        <span className="truncate">연습: {problem.title}</span>

        {/* 상자가 기본으로 접혀 있으니, 열지 않고도 채점 결과를 알 수 있게 한다.
            색이 아니라 글로 구분한다 — 색만으로는 전달되지 않는 사람이 있다. */}
        {grade ? (
          <span className="ml-auto flex shrink-0 items-center gap-1 text-xs font-medium text-text-muted">
            {grade.passed ? (
              <CheckCircle size={14} weight="fill" aria-hidden />
            ) : (
              <XCircle size={14} weight="fill" aria-hidden />
            )}
            {grade.passed ? "정답" : "아직 아님"}
          </span>
        ) : null}
      </button>

      {open ? (
        <div className="border-t border-line px-4 py-4">
          <p className="whitespace-pre-wrap break-words text-sm leading-relaxed text-text-strong">
            {problem.statement}
          </p>

          {problem.input_spec || problem.output_spec ? (
            <dl className="mt-4 flex flex-col gap-3 text-sm">
              {problem.input_spec ? (
                <div>
                  <dt className="font-medium text-text-brand">입력</dt>
                  <dd className="mt-1 whitespace-pre-wrap break-words leading-relaxed text-text-muted">
                    {problem.input_spec}
                  </dd>
                </div>
              ) : null}
              {problem.output_spec ? (
                <div>
                  <dt className="font-medium text-text-brand">출력</dt>
                  <dd className="mt-1 whitespace-pre-wrap break-words leading-relaxed text-text-muted">
                    {problem.output_spec}
                  </dd>
                </div>
              ) : null}
            </dl>
          ) : null}

          {/* 코드창 높이를 여기서 정한다. CodeEditor 는 높이를 부모에 맡긴다. */}
          <div className="mt-4 h-[18rem]">
            <CodeEditor
              value={code}
              onChange={setCode}
              language={language}
              onRun={runMock}
            />
          </div>

          {/* MockTest 는 넓은 화면에서 lg:h-full 로 부모 높이를 채운다.
              높이가 auto 인 부모에 넣으면 안쪽 터미널이 0 으로 찌그러지므로
              고정 높이를 준다. */}
          <div className="mt-4 h-[26rem]">
            <MockTest ref={mockRef} language={language} code={code} />
          </div>

          {/* 실행은 터미널이 하고, 채점은 AI 가 코드를 읽고 판단한다. 둘을
              나란히 두는 것은 /solve 와 같다. */}
          <div className="mt-4 flex items-center gap-3">
            <button
              type="button"
              onClick={submit}
              disabled={grading || !code.trim()}
              className="inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-full bg-cta px-5 py-2.5 text-sm font-medium text-cta-fg transition-[filter,transform] duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] hover:brightness-110 active:translate-y-px disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:brightness-100"
            >
              <Play size={15} weight="fill" aria-hidden />
              {grading ? "채점 중" : "채점"}
            </button>

            {/* 저장은 사용자가 고른다. 대화하다 만든 문제가 전부 기록에 쌓이면
                기록이 쓰레기통이 된다. 저장한 뒤에는 /solve 로 가는 길만 남긴다 —
                같은 문제를 두 번 저장할 이유가 없다. */}
            {saved ? (
              <Link
                href={`/solve/${saved}`}
                className="text-sm text-text-muted underline decoration-line-strong underline-offset-4 transition-colors duration-200 hover:text-text-brand"
              >
                학습 기록에 저장했습니다 · 다시 풀기
              </Link>
            ) : (
              <button
                type="button"
                onClick={save}
                disabled={saving}
                className="text-sm text-text-muted underline decoration-line-strong underline-offset-4 transition-colors duration-200 hover:text-text-brand disabled:cursor-not-allowed disabled:opacity-50"
              >
                {saving ? "저장 중" : "학습 기록에 저장"}
              </button>
            )}
          </div>

          {error ? (
            <p role="alert" className="mt-3 text-sm text-text-strong">
              {error}
            </p>
          ) : null}

          {/* 채점이 끝나면 결과가 여기 붙는다. 보조기기가 읽도록 aria-live 를
              둔다 — 버튼을 누른 자리에서 화면이 바뀌는 것은 눈으로만 보인다.
              empty:hidden 을 두지 않는다. display:none 은 접근성 트리에서 아예
              빠지므로, 내용이 생기는 순간 live 영역이 새로 나타난 것이 되어 읽지
              않는 보조기기가 있다. 비어 있어도 눈에 보이는 것이 없으니 그냥 둔다. */}
          <div aria-live="polite">
            {grade ? (
              <div className="mt-4 rounded-2xl border border-line px-4 py-3.5">
                <p className="flex items-center gap-2 text-sm font-semibold text-text-brand">
                  {grade.passed ? (
                    <CheckCircle size={18} weight="fill" aria-hidden />
                  ) : (
                    <XCircle size={18} weight="fill" aria-hidden />
                  )}
                  {grade.passed ? "정답입니다." : "아직 정답이 아닙니다."}
                </p>

                {grade.output ? (
                  <>
                    <h4 className="mt-4 text-sm font-semibold text-text-brand">
                      예상 실행 결과
                    </h4>
                    {/* pre 는 기본이 줄을 접지 않아 긴 줄이 가로로 뻗는데, 그
                        스크롤은 pre 가 포커스를 못 받아 키보드로는 못 움직인다.
                        /solve 에서와 같은 이유로 접는다. */}
                    <pre className="mt-2 whitespace-pre-wrap break-words rounded-xl bg-surface-tint p-3 font-mono text-sm leading-relaxed text-text-strong">
                      {grade.output}
                    </pre>
                  </>
                ) : null}

                {grade.feedback ? (
                  <>
                    <h4 className="mt-4 text-sm font-semibold text-text-brand">
                      피드백
                    </h4>
                    <p className="mt-2 whitespace-pre-wrap leading-relaxed text-sm text-text-muted">
                      {grade.feedback}
                    </p>
                  </>
                ) : null}
              </div>
            ) : null}
          </div>
        </div>
      ) : null}
    </div>
  );
}
