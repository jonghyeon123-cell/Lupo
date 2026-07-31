"use client";

import { useCallback, useRef, useState } from "react";
import { CaretDown, CaretRight } from "@phosphor-icons/react/dist/ssr";

import { CodeEditor } from "@/app/solve/code-editor";
import { MockTest, type MockTestHandle } from "@/app/solve/mock-test";
import type { LanguageCode } from "@/app/lib/insforge/types";
import type { Exercise } from "./exercise";

// 대화 속 연습 문제 한 개. /solve 의 코드창과 터미널을 그대로 재사용한다.
export function ExerciseBox({
  problem,
  language,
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
  defaultOpen?: boolean;
}) {
  const [open, setOpen] = useState(defaultOpen);
  const [code, setCode] = useState(problem.starter_code);

  const mockRef = useRef<MockTestHandle>(null);
  // 코드창이 이 함수를 키맵에 붙잡아 둔다. 렌더마다 새로 만들면 키맵이 매번
  // 다시 붙으므로 고정한다.
  const runMock = useCallback(() => mockRef.current?.run(), []);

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
        </div>
      ) : null}
    </div>
  );
}
