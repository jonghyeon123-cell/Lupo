"use client";

import { useEffect, useMemo, useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import Image from "next/image";
import Link from "next/link";
import { ArrowRight, Sparkle, WarningCircle } from "@phosphor-icons/react/dist/ssr";

import { LanguageSelect } from "@/app/components/language-select";
import type { Concept, LanguageCode } from "@/app/lib/insforge/types";
import { generateProblem } from "./actions";

// 브랜드 네이비. 진행 막대는 테마와 무관하게 이 색으로 고정한다.
const NAVY = "#222F4C";

export function GenerateForm({
  concepts,
  checkedIds,
  recent,
}: {
  concepts: Concept[];
  // 처음부터 체크해 둘 개념. learning(문제를 만들어 본 것) 과 learned(학습을
  // 끝낸 것) 를 함께 받는다. 이름이 learnedIds 가 아닌 이유가 그것이다.
  checkedIds: string[];
  // 최근에 만든 문제 목록. 서버에서 그린 것을 그대로 꽂는다.
  recent: ReactNode;
}) {
  const router = useRouter();
  const [language, setLanguage] = useState<LanguageCode>("python");
  const [checked, setChecked] = useState<Set<string>>(new Set(checkedIds));
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [progress, setProgress] = useState(0);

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

    // 서버 액션은 통신이 끊기면 값을 돌려주지 않고 던진다(오프라인, 배포 중에
    // 들어간 요청). 여기서 받지 않으면 버튼과 진행 막대가 "만드는 중" 에 갇혀
    // 새로고침해야 풀린다. 던져진 내용은 배포 환경에서 가려지므로 보여주지 않고
    // 우리 문구를 쓴다.
    // finally 로 한꺼번에 내리지 않는 이유: 성공 경로는 화면 이동이 끝날 때까지
    // pending 을 유지해야 한다(아래 주석 참고). 실패한 자리에서만 내린다.
    let result: Awaited<ReturnType<typeof generateProblem>>;
    try {
      result = await generateProblem({
        languageCode: language,
        conceptIds: selected.map((c) => c.id),
      });
    } catch {
      setError(
        "문제 생성 요청이 서버에 닿지 못했습니다. 연결을 확인하고 다시 시도해 주세요.",
      );
      setPending(false);
      return;
    }

    setProgress(100);

    if (!result.id) {
      setError(result.error ?? "문제를 만들지 못했습니다.");
      setPending(false);
      return;
    }

    // 만든 문제는 풀이 화면에서 푼다. 이동이 끝날 때까지 진행 화면을 유지해
    // 빈 화면이 잠깐 비치지 않게 pending 을 내리지 않는다.
    router.push(`/solve/${result.id}`);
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

      {/* 오른쪽: 만드는 중이면 진행 상황, 아니면 안내. */}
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
        ) : (
          <>
            <div className="rounded-2xl border border-line p-8">
              <h2 className="text-lg font-semibold text-text-brand">
                문제를 만들면 풀이 화면으로 넘어갑니다.
              </h2>
              <p className="mt-3 max-w-[48ch] leading-relaxed text-text-muted">
                왼쪽에서 언어를 고르고 익힌 개념을 체크한 뒤 문제 만들기를
                누르세요. 체크하지 않은 개념은 문제에 나오지 않습니다.
              </p>
            </div>

            {/* 개념을 조금씩 바꿔 다시 만들어 보는 동안, 앞서 만든 문제로
                돌아갈 길을 남겨 둔다. 여기는 다섯 개까지만 보여주므로 그보다
                예전 문제를 찾으려면 학습 기록으로 보낸다. */}
            <div className="mt-12 flex items-baseline justify-between gap-4">
              <h2 className="text-sm font-semibold text-text-brand">
                최근에 만든 문제
              </h2>
              <Link
                href="/record"
                className="group inline-flex shrink-0 items-center gap-1.5 text-sm text-text-muted transition-colors duration-200 hover:text-text-brand"
              >
                전체 보기
                <ArrowRight
                  size={14}
                  weight="bold"
                  className="transition-transform duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] group-hover:translate-x-1"
                />
              </Link>
            </div>
            <div className="mt-4">{recent}</div>
          </>
        )}
      </section>
    </div>
  );
}
