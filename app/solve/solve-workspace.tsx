"use client";

import {
  useCallback,
  useRef,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from "react";
import Link from "next/link";
import {
  ArrowLeft,
  CaretDown,
  CaretLeft,
  CaretRight,
  CaretUp,
  CheckCircle,
  Play,
  Sparkle,
  WarningCircle,
  XCircle,
} from "@phosphor-icons/react/dist/ssr";
import {
  Group,
  Panel,
  Separator,
  useDefaultLayout,
  usePanelRef,
  type LayoutStorage,
} from "react-resizable-panels";

import type { LanguageCode } from "@/app/lib/insforge/types";
import { CodeEditor } from "./code-editor";
import { MockTest, type MockTestHandle } from "./mock-test";
import { gradeSolution, revealSolution, type GradeResult } from "./actions";

// 브랜드 네이비. 채점 버튼은 테마와 무관하게 이 색으로 고정한다.
const NAVY = "#222F4C";

// 모의 테스트로 돌려 보고 그다음 채점을 받는다. 차례로 쓰는 두 기능이라
// 화면을 갈라 나눠 갖지 않고 같은 자리를 번갈아 쓴다.
const tabs = [
  { id: "mock", label: "모의 테스트" },
  { id: "grade", label: "채점 결과" },
] as const;

type TabId = (typeof tabs)[number]["id"];

// Tailwind 의 lg 와 같은 값. 이 아래에서는 좌우로 나눠 쓸 폭이 없다.
const WIDE_QUERY = "(min-width: 1024px)";

// 접었을 때 남길 크기. 문제 칸은 아이콘 한 줄이 들어갈 폭만, 도구 칸은 탭 줄이
// 잘리지 않을 높이만 남긴다. 0 으로 접으면 홈으로 가는 길과 다시 펼 단추까지
// 같이 사라진다.
const PROBLEM_COLLAPSED = 56;
const TOOLS_COLLAPSED = 72;

function subscribeToWidth(onChange: () => void) {
  const query = window.matchMedia(WIDE_QUERY);
  query.addEventListener("change", onChange);
  return () => query.removeEventListener("change", onChange);
}

// 분할과 세로 스택은 DOM 구조 자체가 다르다. 라이브러리가 그룹의 display,
// flex-direction, overflow 를 잠가 둬서 CSS 만으로는 눕힐 수 없다.
function useIsWide() {
  return useSyncExternalStore(
    subscribeToWidth,
    () => window.matchMedia(WIDE_QUERY).matches,
    // 서버는 화면 폭을 모른다. 코드를 쓰는 화면이라 넓은 쪽을 기본으로 둔다.
    () => true,
  );
}

// 보이는 건 1px 헤어라인이고, 잡히는 범위는 그룹의 resizeTargetMinimumSize 가
// 넓혀 준다. 얇게 두면서도 집기 쉽다. 포커스 표시는 색만으로 두지 않고
// 외곽선을 함께 그려 1px 선에서도 눈에 띄게 한다.
const separatorClass =
  "shrink-0 bg-line transition-colors duration-200 hover:bg-accent focus-visible:bg-accent focus-visible:outline-2 focus-visible:outline-accent";

// 1px 선을 집기 편하게 넓히는 범위. 손가락은 더 넓게 잡는다. 이 값이 양쪽
// 패널의 안쪽 여백보다 크면 내용 위를 덮으므로 여백을 그보다 넉넉히 둔다.
const resizeTarget = { fine: 24, coarse: 36 };

// 채점 실패와 정답 불러오기 실패가 같은 모양을 쓴다. 색으로만 알리지 않고
// 아이콘과 role="alert" 을 함께 둔다.
function ErrorNote({
  children,
  className = "",
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <p
      role="alert"
      className={`flex items-start gap-2.5 rounded-2xl border border-line-strong px-4 py-3.5 text-sm leading-relaxed text-text-strong ${className}`}
    >
      <WarningCircle
        size={18}
        weight="regular"
        className="mt-0.5 shrink-0 text-text-brand"
      />
      {children}
    </p>
  );
}

// 접기 단추. 아이콘만 있으니 이름을 따로 달아 준다. 24px 이상으로 집힌다.
const toggleClass =
  "inline-flex shrink-0 items-center justify-center rounded-full p-1.5 text-text-muted transition-colors duration-200 hover:bg-surface-tint hover:text-text-brand";

// 라이브러리의 기본 저장소는 localStorage 를 그대로 참조해서 서버 렌더링에서
// 터진다. 창이 있을 때만 손을 대는 껍데기를 대신 넘긴다. 시크릿 모드처럼
// 저장이 막힌 환경에서도 예외가 페이지를 깨지 않게 삼킨다. 비율을 못 기억할
// 뿐 화면은 정상이다.
const layoutStorage: LayoutStorage = {
  getItem: (key) => {
    if (typeof window === "undefined") return null;
    try {
      return window.localStorage.getItem(key);
    } catch {
      return null;
    }
  },
  setItem: (key, value) => {
    if (typeof window === "undefined") return;
    try {
      window.localStorage.setItem(key, value);
    } catch {
      // 저장 실패는 무시한다.
    }
  },
};

export function SolveWorkspace({
  problem,
  problemId,
  language,
  starterCode,
  hasSolution,
  solved,
}: {
  // 서버에서 그린 문제 지문. 클라이언트 컴포넌트는 서버 컴포넌트를 직접
  // 들여올 수 없어 자리만 받는다.
  problem: ReactNode;
  problemId: string;
  language: LanguageCode;
  starterCode: string;
  // 이 문제에 예시 정답이 저장돼 있는지. 코드 자체는 받지 않는다.
  hasSolution: boolean;
  // 지난 번에 이미 맞힌 문제인지 (서버가 submissions 를 보고 알려준다).
  solved: boolean;
}) {
  const [answer, setAnswer] = useState(starterCode);
  const [error, setError] = useState<string | null>(null);
  const [grading, setGrading] = useState(false);
  const [grade, setGrade] = useState<GradeResult | null>(null);
  const [tab, setTab] = useState<TabId>("mock");

  // 정답 코드는 눌렀을 때 서버에서 받아 온다. 한 번 받으면 들고 있다가 접었다
  // 펴는 것만 한다.
  const [solution, setSolution] = useState<string | null>(null);
  const [solutionOpen, setSolutionOpen] = useState(false);
  const [revealing, setRevealing] = useState(false);
  const [revealError, setRevealError] = useState<string | null>(null);

  // 상태로 따로 두지 않고 그릴 때 계산한다. 지난 번에 맞혔거나, 방금 통과했거나.
  // 화면의 잠금은 안내일 뿐이고 실제 확인은 revealSolution 이 서버에서 한다.
  const unlocked = solved || grade?.passed === true;

  // 접힘 여부는 단추 방향과 네비게이션 모양을 함께 결정한다. 드래그로 접어도
  // 어긋나지 않게 패널이 알려주는 크기로 맞춘다.
  const [problemCollapsed, setProblemCollapsed] = useState(false);
  const [toolsCollapsed, setToolsCollapsed] = useState(false);

  const problemRef = usePanelRef();
  const toolsRef = usePanelRef();

  // 코드창의 Ctrl+Enter 가 실행 버튼과 같은 함수를 부르게 잇는다.
  const mockRef = useRef<MockTestHandle>(null);

  // 화살표키로 탭을 옮길 때 포커스도 따라가야 한다.
  const tabRefs = useRef<Record<TabId, HTMLButtonElement | null>>({
    mock: null,
    grade: null,
  });

  const wide = useIsWide();

  // 그룹마다 비율을 따로 기억한다. 드래그로 직접 바꾼 것만 저장해, 창 크기
  // 변화 때문에 다시 계산된 값이 사용자가 맞춰 둔 비율을 덮어쓰지 않게 한다.
  const columns = useDefaultLayout({
    id: "lupo-solve-columns",
    onlySaveAfterUserInteractions: true,
    storage: layoutStorage,
  });
  const rows = useDefaultLayout({
    id: "lupo-solve-rows",
    onlySaveAfterUserInteractions: true,
    storage: layoutStorage,
  });

  async function handleGrade() {
    setGrading(true);
    setError(null);
    setGrade(null);
    // 결과가 나올 자리를 먼저 보여준다. 접혀 있으면 펴 준다. 결과를 받자고
    // 누른 것이니 접힌 채로 두면 아무 일도 안 일어난 것처럼 보인다.
    setTab("grade");
    toolsRef.current?.expand();

    // 서버 액션은 통신 자체가 끊기면 값을 돌려주지 않고 던진다(오프라인, 배포
    // 중에 들어간 요청). finally 가 없으면 버튼이 "채점 중" 에 갇혀 새로고침해야
    // 풀린다. 던져진 내용은 배포 환경에서 가려지므로 보여주지 않고 우리 문구를
    // 쓴다. 여기서 잡지 않으면 결과도 오류도 없는 상태라 "아직 채점하지
    // 않았습니다" 가 떠서 누른 적이 없는 것처럼 보인다.
    try {
      const result = await gradeSolution({ problemId, code: answer });

      if (result.error) setError(result.error);
      else setGrade(result.result);
    } catch {
      setError(
        "채점 요청이 서버에 닿지 못했습니다. 연결을 확인하고 다시 시도해 주세요.",
      );
    } finally {
      setGrading(false);
    }
  }

  async function handleReveal() {
    // 이미 받아 뒀으면 접었다 펴기만 한다. 다시 부를 이유가 없다.
    if (solution) {
      setSolutionOpen((open) => !open);
      return;
    }

    setRevealing(true);
    setRevealError(null);

    try {
      const result = await revealSolution(problemId);

      if (result.error) setRevealError(result.error);
      else {
        setSolution(result.code);
        setSolutionOpen(true);
      }
    } catch {
      // 채점과 같은 사정이다. 통신이 끊기면 서버 액션은 값을 주지 않고 던진다.
      setRevealError("정답 코드를 불러오지 못했습니다. 다시 시도해 주세요.");
    } finally {
      setRevealing(false);
    }
  }

  function selectTab(next: TabId) {
    setTab(next);
    // 탭을 고른 건 그 내용을 보려는 뜻이다.
    toolsRef.current?.expand();
    tabRefs.current[next]?.focus();
  }

  function handleTabKeyDown(event: React.KeyboardEvent) {
    const index = tabs.findIndex((item) => item.id === tab);

    if (event.key === "ArrowRight" || event.key === "ArrowLeft") {
      event.preventDefault();
      const step = event.key === "ArrowRight" ? 1 : -1;
      selectTab(tabs[(index + step + tabs.length) % tabs.length].id);
      return;
    }

    if (event.key === "Home" || event.key === "End") {
      event.preventDefault();
      selectTab(event.key === "Home" ? tabs[0].id : tabs[tabs.length - 1].id);
    }
  }

  function toggleProblem() {
    const panel = problemRef.current;
    if (!panel) return;
    if (panel.isCollapsed()) panel.expand();
    else panel.collapse();
  }

  function toggleTools() {
    const panel = toolsRef.current;
    if (!panel) return;
    if (panel.isCollapsed()) panel.expand();
    else panel.collapse();
  }

  // 접히면 아이콘만 남는다. 이름은 보조기기와 툴팁으로 남겨 둔다.
  const compact = wide && problemCollapsed;

  const navRow = (
    <div
      className={`flex shrink-0 gap-2 ${
        compact ? "flex-col items-center" : "flex-wrap items-center"
      }`}
    >
      <Link
        href="/dashboard"
        title="홈으로"
        className="inline-flex shrink-0 items-center gap-2 rounded-full px-2 py-1.5 text-sm text-text-muted transition-colors duration-200 hover:text-text-brand"
      >
        <ArrowLeft size={16} weight="regular" />
        {compact ? <span className="sr-only">홈으로</span> : "홈으로"}
      </Link>

      <Link
        href="/generate"
        title="문제 만들기"
        className="inline-flex shrink-0 items-center gap-2 whitespace-nowrap rounded-full border border-line-strong px-3.5 py-1.5 text-sm text-text-brand transition-colors duration-200 hover:border-accent hover:bg-surface-tint"
      >
        <Sparkle size={16} weight="regular" />
        {compact ? <span className="sr-only">문제 만들기</span> : "문제 만들기"}
      </Link>

      {/* 좁은 화면에는 접을 칸이 없으니 단추도 없다. */}
      {wide ? (
        <button
          type="button"
          onClick={toggleProblem}
          aria-expanded={!problemCollapsed}
          aria-label={problemCollapsed ? "문제 칸 펼치기" : "문제 칸 접기"}
          title={problemCollapsed ? "문제 칸 펼치기" : "문제 칸 접기"}
          className={`${toggleClass} ${compact ? "" : "ml-auto"}`}
        >
          {problemCollapsed ? (
            <CaretRight size={16} weight="bold" />
          ) : (
            <CaretLeft size={16} weight="bold" />
          )}
        </button>
      ) : null}
    </div>
  );

  // 코드창이 이 함수를 키맵에 붙잡아 둔다. 렌더마다 새로 만들면 키맵이 매번
  // 다시 붙으므로 고정한다. 상자를 거쳐 부르니 고정해도 최신 실행이 불린다.
  const runMock = useCallback(() => mockRef.current?.run(), []);

  const editorPane = (
    <CodeEditor
      value={answer}
      onChange={setAnswer}
      language={language}
      onRun={runMock}
    />
  );

  // 넓은 화면에서는 남는 높이를 채우는 세로 칸이 되고, 좁은 화면에서는 lg:
  // 규칙이 모두 꺼져 평범하게 위에서 아래로 쌓인다.
  const toolsPane = (
    <div className="lg:flex lg:h-full lg:min-h-0 lg:flex-col">
      {/* 왼쪽은 무엇을 볼지(탭), 오른쪽은 무엇을 할지(채점과 접기). 채점은 어느
          탭에 있어도 눌러야 하므로 탭 목록 밖에 둔다. 이 줄은 도구 칸을 접어도
          남아 있어서, 다시 펼 단추가 사라지지 않는다. */}
      <div className="flex shrink-0 items-end justify-between gap-4 border-b border-line">
        <div
          role="tablist"
          aria-label="풀이 도구"
          onKeyDown={handleTabKeyDown}
          className="flex gap-1"
        >
          {tabs.map((item) => {
            const on = item.id === tab;
            return (
              <button
                key={item.id}
                ref={(node) => {
                  tabRefs.current[item.id] = node;
                }}
                type="button"
                role="tab"
                id={`solve-tab-${item.id}`}
                aria-selected={on}
                aria-controls={`solve-panel-${item.id}`}
                // 선택된 탭만 탭키 순서에 남긴다. 탭 사이 이동은 화살표키다.
                tabIndex={on ? 0 : -1}
                onClick={() => selectTab(item.id)}
                // 선택 여부를 색만으로 알리지 않는다. 밑줄과 굵기가 함께 바뀐다.
                className={`-mb-px border-b-2 px-3 py-2.5 text-sm transition-colors duration-200 ${
                  on
                    ? "border-text-brand font-semibold text-text-brand"
                    : "border-transparent text-text-muted hover:text-text-brand"
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </div>

        <div className="mb-2 flex shrink-0 items-center gap-2">
          <button
            type="button"
            onClick={handleGrade}
            disabled={grading || !answer.trim()}
            style={{ backgroundColor: NAVY }}
            className="inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-full px-5 py-2.5 text-sm font-medium text-[#fefafa] transition-[filter,transform] duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] hover:brightness-125 active:translate-y-px disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:brightness-100"
          >
            <Play size={15} weight="fill" />
            {grading ? "채점 중" : "채점"}
          </button>

          {wide ? (
            <button
              type="button"
              onClick={toggleTools}
              aria-expanded={!toolsCollapsed}
              aria-label={toolsCollapsed ? "도구 칸 펼치기" : "도구 칸 접기"}
              title={toolsCollapsed ? "도구 칸 펼치기" : "도구 칸 접기"}
              className={toggleClass}
            >
              {toolsCollapsed ? (
                <CaretUp size={16} weight="bold" />
              ) : (
                <CaretDown size={16} weight="bold" />
              )}
            </button>
          ) : null}
        </div>
      </div>

      {/* 탭을 옮겨도 감추기만 한다. 들어내면 실행 중인 터미널이 사라지고 붙어
          있는 실행도 끊긴다. 감춰지면 칸 크기가 0 이 되는데, 그 상태에서
          fit() 을 건너뛰는 처리는 mock-test.tsx 의 감시자에 들어 있다. */}
      <div
        id="solve-panel-mock"
        role="tabpanel"
        aria-labelledby="solve-tab-mock"
        hidden={tab !== "mock"}
        className="pt-6 lg:min-h-0 lg:flex-1"
      >
        {/* 단축키로 실행하면 채점 결과 탭을 보고 있었을 수도 있다. 그때는 이
            칸이 감춰져 있어 터미널이 자기 크기를 0 으로 잰다. 그래서 펴는 것과
            함께 탭도 모의 테스트로 돌려놓는다. 여기서 포커스는 옮기지 않는다 —
            실행이 끝나면 터미널이 직접 포커스를 가져간다. */}
        <MockTest
          ref={mockRef}
          language={language}
          code={answer}
          onRun={() => {
            setTab("mock");
            toolsRef.current?.expand();
          }}
        />
      </div>

      {/* 글만 있는 패널이라 키보드로 읽으러 들어올 수 있게 포커스를 받는다.
          피드백이 길면 이 칸 안에서만 스크롤된다. */}
      <div
        id="solve-panel-grade"
        role="tabpanel"
        aria-labelledby="solve-tab-grade"
        hidden={tab !== "grade"}
        tabIndex={0}
        aria-live="polite"
        className="pt-6 lg:min-h-0 lg:flex-1 lg:overflow-y-auto"
      >
        {grading ? (
          <p className="text-sm text-text-muted">채점하고 있습니다.</p>
        ) : error ? (
          <ErrorNote>{error}</ErrorNote>
        ) : grade ? (
          <>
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
                {/* pre 는 기본이 줄을 접지 않아 긴 줄이 가로로 뻗는다. 그
                    스크롤은 pre 가 포커스를 못 받아 키보드로는 움직일 수 없다.
                    지금 모델은 여기에 실제 출력 대신 설명 문장을 넣는 일이 많아
                    지킬 열 정렬도 없으므로 접는 쪽을 택했다. 줄바꿈은 그대로
                    살리고, 공백 없는 긴 덩어리만 break-words 가 끊는다.
                    세로 스크롤은 이 탭 칸이 이미 갖고 있어 따로 두지 않는다 —
                    스크롤 상자 안에 또 상자를 만들면 휠이 어디서 걸릴지
                    예측할 수 없다. */}
                <pre className="mt-2 whitespace-pre-wrap break-words rounded-2xl bg-surface-tint p-4 font-mono text-sm leading-relaxed text-text-strong">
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
          </>
        ) : (
          <p className="max-w-[64ch] text-sm leading-relaxed text-text-muted">
            아직 채점하지 않았습니다. 채점은 코드를 실행하지 않고 AI 가 읽고
            판단합니다.
          </p>
        )}

        {/* 예시 정답. 채점 결과와 따로 놀지 않게 같은 칸 아래에 붙이되,
            채점을 했는지와 무관하게 자리를 지킨다 — 어제 맞혀 둔 문제를 오늘
            열면 채점 결과는 비어 있어도 정답은 볼 수 있어야 한다.
            정답이 저장되지 않은 문제(확인 실패, 베릴로그, 예전 문제)는 이 칸이
            통째로 없다. */}
        {hasSolution ? (
          <div className="mt-6 border-t border-line pt-6">
            {!unlocked ? (
              <p className="max-w-[64ch] text-sm leading-relaxed text-text-muted">
                예시 정답 코드는 문제를 맞힌 뒤에 볼 수 있습니다. 먼저 직접 풀어
                보세요.
              </p>
            ) : (
              <>
                {/* 이 줄이 없으면 "아직 채점하지 않았습니다" 바로 아래에 정답을
                    볼 수 있는 단추가 붙어 앞뒤가 안 맞아 보인다. 이번에 채점을
                    안 했을 뿐 예전에 맞혀서 열린 것이라고 알려 준다. */}
                {solved && !grade ? (
                  <p className="mb-3 max-w-[64ch] text-sm leading-relaxed text-text-muted">
                    이전에 맞힌 문제입니다.
                  </p>
                ) : null}

                {/* 채점(네이비 채움)과 모의 테스트(바이올렛 테두리) 다음에 오는
                    세 번째 단추다. 색을 하나 더 들이지 않고 테두리만 둬서 앞의
                    둘보다 가볍게 둔다. */}
                <button
                  type="button"
                  onClick={handleReveal}
                  disabled={revealing}
                  aria-expanded={solutionOpen}
                  aria-controls="solve-solution"
                  className="inline-flex items-center gap-2 rounded-full border border-line-strong px-5 py-2.5 text-sm font-medium text-text-brand transition-colors duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] hover:border-accent hover:bg-surface-tint active:translate-y-px disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:bg-transparent"
                >
                  {solutionOpen ? (
                    <CaretUp size={15} weight="bold" />
                  ) : (
                    <CaretDown size={15} weight="bold" />
                  )}
                  {revealing
                    ? "불러오는 중"
                    : solutionOpen
                      ? "예시 정답 코드 접기"
                      : "예시 정답 코드 보기"}
                </button>

                {revealError ? (
                  <ErrorNote className="mt-3">{revealError}</ErrorNote>
                ) : null}

                <div id="solve-solution" hidden={!solutionOpen}>
                  <p className="mt-4 max-w-[64ch] text-sm leading-relaxed text-text-muted">
                    정답은 하나가 아닙니다. 배운 개념만으로 쓴 한 가지 예시이니,
                    맞고 틀림이 아니라 내 코드와 견주는 용도로 읽어 주세요.
                  </p>
                  <pre className="mt-2 whitespace-pre-wrap break-words rounded-2xl bg-surface-tint p-4 font-mono text-sm leading-relaxed text-text-strong">
                    {solution}
                  </pre>
                </div>
              </>
            )}
          </div>
        ) : null}
      </div>
    </div>
  );

  if (wide)
    return (
      // 화면 높이를 전부 차지한다. min-h-0 이 없으면 flex 자식이 내용보다
      // 작아지지 않아 페이지가 삐져나간다.
      <div className="min-h-0 flex-1">
        <Group
          orientation="horizontal"
          id="lupo-solve-columns"
          defaultLayout={columns.defaultLayout}
          onLayoutChanged={columns.onLayoutChanged}
          resizeTargetMinimumSize={resizeTarget}
          className="h-full"
        >
          {/* 지문이 길면 페이지가 아니라 이 칸이 스크롤된다. 한글 본문이
              읽히는 하한이 있어 280px 아래로는 줄지 않고, 그보다 좁게 끌면
              아이콘만 남는 띠로 접힌다. */}
          <Panel
            id="problem"
            panelRef={problemRef}
            defaultSize="35"
            minSize={280}
            collapsible
            collapsedSize={PROBLEM_COLLAPSED}
            onResize={(size) =>
              setProblemCollapsed(size.inPixels <= PROBLEM_COLLAPSED + 1)
            }
            className="flex h-full flex-col pr-8"
          >
            {navRow}
            <div className="mt-6 min-h-0 flex-1 overflow-y-auto">{problem}</div>
          </Panel>

          <Separator className={`w-px ${separatorClass}`} />

          <Panel
            id="workspace"
            defaultSize="65"
            minSize={360}
            className="h-full pl-8"
          >
            <Group
              orientation="vertical"
              id="lupo-solve-rows"
              defaultLayout={rows.defaultLayout}
              onLayoutChanged={rows.onLayoutChanged}
              resizeTargetMinimumSize={resizeTarget}
              className="h-full"
            >
              <Panel
                id="editor"
                defaultSize="70"
                minSize={120}
                className="h-full pb-4"
              >
                {editorPane}
              </Panel>

              <Separator className={`h-px ${separatorClass}`} />

              {/* 코드를 쓰는 동안에는 아래 칸이 필요 없다. 접으면 탭 줄만 남고
                  높이는 에디터가 가져간다. 실행이나 채점을 누르면 다시 펴진다. */}
              <Panel
                id="tools"
                panelRef={toolsRef}
                defaultSize="30"
                minSize={180}
                collapsible
                collapsedSize={TOOLS_COLLAPSED}
                onResize={(size) =>
                  setToolsCollapsed(size.inPixels <= TOOLS_COLLAPSED + 1)
                }
                className="h-full pt-4"
              >
                {toolsPane}
              </Panel>
            </Group>
          </Panel>
        </Group>
      </div>
    );

  // 좁은 화면. 나눌 폭이 없어 위에서 아래로 눕히고 페이지가 스크롤된다.
  // 구분선도, 접기도 없다. 손가락으로 1px 을 끄는 건 의미가 없다.
  return (
    <div>
      {navRow}

      <div className="mt-8">{problem}</div>

      <p className="mt-10 text-sm font-semibold text-text-brand">풀이</p>
      <div className="mt-3 h-96">{editorPane}</div>

      <div className="mt-8">{toolsPane}</div>
    </div>
  );
}
