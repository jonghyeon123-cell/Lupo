"use client";

import {
  useEffect,
  useMemo,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from "react";
import { useRouter } from "next/navigation";
import Image from "next/image";
import Link from "next/link";
import {
  ArrowRight,
  Mountains,
  Sparkle,
  WarningCircle,
} from "@phosphor-icons/react/dist/ssr";

import { LanguageSelect } from "@/app/components/language-select";
import type { Concept, LanguageCode } from "@/app/lib/insforge/types";
import { HARD_MIN_CONCEPTS, isLanguageCode } from "@/app/lib/languages";
import { generateProblem } from "./actions";

// 고른 개념과 언어를 브라우저에 남긴다.
//
// user_concepts 에 쓰지 않는 이유가 중요하다. 체크 해제는 행을 지워야 하는데,
// 그 행이 learned 면 /learning 의 잠금과 진행률이 같이 되돌아간다. 문제 만들
// 개념 하나 뺐다고 학습 진도가 깎이면 안 된다. 학습 기록은 /learning 이 쓰고
// /record 가 보여주는 그대로 두고, 여기서 고른 것만 따로 기억한다.
//
// 기기 사이에는 따라다니지 않는다. 다음 문제를 만들려고 적어 둔 메모지에
// 가까워 그 정도면 된다. 동기화가 필요해지면 이 두 줄을 서버 저장으로 바꾸고
// 아래 화면 코드는 그대로 둔다.
const CONCEPTS_KEY = "lupo-generate-concepts";
const LANGUAGE_KEY = "lupo-generate-language";

// 서버 렌더에는 저장소가 없고, 시크릿 모드에서는 접근 자체가 예외를 던진다.
// 저장이 막혀도 화면은 평소대로 돌아가야 하므로 실패를 전부 삼킨다.
function read(key: string) {
  if (typeof window === "undefined") return null;
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

function write(key: string, value: string) {
  try {
    window.localStorage.setItem(key, value);
  } catch {
    // 저장 실패는 무시한다. 이번 화면에서는 그대로 동작한다.
  }
}

// 저장값은 우리가 쓸 때만 바뀌므로 구독할 것이 없다. useSyncExternalStore 를
// 쓰는 건 알림을 받으려는 게 아니라 서버와 브라우저의 값이 다르다는 걸 React 에
// 제대로 알리기 위해서다. 서버 스냅숏이 null 이라 첫 렌더는 씨앗으로 그려지고,
// 수화가 끝난 뒤 저장값으로 한 번 바뀐다. 효과 안에서 setState 하는 것과 결과는
// 같지만 렌더가 겹치지 않는다.
function subscribe() {
  return () => {};
}

function serverSnapshot() {
  return null;
}

export function GenerateForm({
  concepts,
  checkedIds,
  recent,
}: {
  concepts: Concept[];
  // 학습 기록에서 온 개념. learning(문제를 만들어 본 것) 과 learned(학습을 끝낸
  // 것) 를 함께 받는다. 이름이 learnedIds 가 아닌 이유가 그것이다.
  //
  // 두 가지로 쓴다. 저장된 선택이 없는 첫 방문의 씨앗이고, "학습한 개념 더하기"
  // 단추가 켤 대상이다. 한 번 저장이 생긴 뒤로는 화면을 덮어쓰지 않는다.
  checkedIds: string[];
  // 최근에 만든 문제 목록. 서버에서 그린 것을 그대로 꽂는다.
  recent: ReactNode;
}) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  // 만드는 중이면 어느 갈래인지, 아니면 null. boolean 두 개로 나누면 둘 다 참인
  // 상태가 생겨서 화면에서 막아야 할 자리가 늘어난다.
  const [pending, setPending] = useState<"normal" | "hard" | null>(null);
  const [elapsed, setElapsed] = useState(0);

  const storedConcepts = useSyncExternalStore(
    subscribe,
    () => read(CONCEPTS_KEY),
    serverSnapshot,
  );
  const storedLanguage = useSyncExternalStore(
    subscribe,
    () => read(LANGUAGE_KEY),
    serverSnapshot,
  );

  // 이번 화면에서 직접 고른 값. 아직 아무것도 안 골랐으면 저장값을, 저장값도
  // 없으면 학습 기록 씨앗을 쓴다. 상태를 저장값과 따로 두는 이유는 고르자마자
  // 화면이 반응해야 하기 때문이다 — 저장소를 다시 읽어 오길 기다리지 않는다.
  const [pickedConcepts, setPickedConcepts] = useState<Set<string> | null>(null);
  const [pickedLanguage, setPickedLanguage] = useState<LanguageCode | null>(null);

  const checked = useMemo(() => {
    if (pickedConcepts) return pickedConcepts;
    // 저장한 적이 없는 것과 빈 배열을 저장한 것은 다르다. 전부 지운 사람에게
    // 학습 기록을 다시 채워 주지 않는다.
    if (storedConcepts === null) return new Set(checkedIds);

    try {
      const ids: unknown = JSON.parse(storedConcepts);
      if (Array.isArray(ids))
        return new Set(ids.filter((id): id is string => typeof id === "string"));
    } catch {
      // 저장값이 깨졌으면 씨앗으로 되돌아간다.
    }

    return new Set(checkedIds);
  }, [pickedConcepts, storedConcepts, checkedIds]);

  const language =
    pickedLanguage ??
    (isLanguageCode(storedLanguage ?? undefined)
      ? (storedLanguage as LanguageCode)
      : "python");

  // 진행률 대신 경과 시간을 센다. 모델이 진행 상황을 알려주지 않으므로 어떤
  // 퍼센트를 그려도 지어낸 숫자다. 예전에는 120ms 마다 1% 씩 올려 10.8초면
  // 90% 에 닿았는데, 실제로는 60~190초가 걸려 화면의 대부분이 거짓이었다.
  // 걸리는 시간이 세 배 넘게 출렁여서 속도를 맞춰 봐야 절반은 틀린다.
  useEffect(() => {
    if (!pending) return;

    const timer = setInterval(() => setElapsed((seconds) => seconds + 1), 1000);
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

  // 저장값이 진실이 된 뒤로는 /learning 에서 새로 배운 개념이 저절로 체크되지
  // 않는다. 그 간극을 아래 단추가 메운다. 지금 언어의 것만 센다 — 안 보이는
  // 개념이 조용히 켜지면 눌러도 아무 일도 안 일어난 것처럼 보인다.
  const fromRecord = useMemo(() => {
    const ids = new Set(checkedIds);
    return groups.flatMap(([, items]) => items).filter((c) => ids.has(c.id));
  }, [groups, checkedIds]);

  const recordAllChecked = fromRecord.every((c) => checked.has(c.id));

  // 저장은 사용자가 실제로 누른 자리에서만 한다. checked 를 지켜보는 효과로
  // 저장하면 아무것도 안 눌렀는데 그 시점의 학습 기록이 선택으로 굳는다.
  function save(next: Set<string>) {
    setPickedConcepts(next);
    write(CONCEPTS_KEY, JSON.stringify([...next]));
  }

  function toggle(id: string) {
    const next = new Set(checked);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    save(next);
  }

  function changeLanguage(next: LanguageCode) {
    setPickedLanguage(next);
    write(LANGUAGE_KEY, next);
  }

  async function handleGenerate(hard: boolean) {
    // 무엇을 만드는 중인지 기억한다. 기다리는 화면의 안내와 예상 시간이 갈린다.
    setPending(hard ? "hard" : "normal");
    setElapsed(0);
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
        hard,
      });
    } catch {
      setError(
        "문제 생성 요청이 서버에 닿지 못했습니다. 연결을 확인하고 다시 시도해 주세요.",
      );
      setPending(null);
      return;
    }

    if (!result.id) {
      setError(result.error ?? "문제를 만들지 못했습니다.");
      setPending(null);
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
          <LanguageSelect value={language} onChange={changeLanguage} />
        </div>

        {/* "학습한 개념" 이라고 하면 /record 의 학습 기록과 같은 것으로 읽힌다.
            여기는 이번 문제에 쓸 것을 고르는 자리다. */}
        <h2 className="mt-9 text-sm font-semibold text-text-brand">
          사용할 개념
        </h2>
        <p className="mt-2 text-sm leading-relaxed text-text-muted">
          체크한 개념만 사용해 문제를 만듭니다. 선택 {selected.length}개.
        </p>

        <button
          type="button"
          onClick={() => save(new Set([...checked, ...fromRecord.map((c) => c.id)]))}
          disabled={fromRecord.length === 0 || recordAllChecked}
          className="mt-3 rounded-full border border-line-strong px-3.5 py-1.5 text-xs text-text-muted transition-colors duration-200 hover:border-accent hover:text-text-brand disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:border-line-strong disabled:hover:text-text-muted"
        >
          학습한 개념 더하기
        </button>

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
          onClick={() => handleGenerate(false)}
          disabled={pending !== null || selected.length === 0}
          className="mt-9 inline-flex w-full items-center justify-center gap-2 whitespace-nowrap rounded-full bg-cta px-6 py-3.5 text-[0.95rem] font-medium text-cta-fg transition-[filter,transform] duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] hover:brightness-110 active:translate-y-px disabled:cursor-not-allowed disabled:opacity-50"
        >
          <Sparkle size={18} weight="regular" />
          {pending === "normal" ? "만드는 중" : "문제 만들기"}
        </button>

        {/* 채운 단추를 두 개 두면 어느 쪽이 기본인지 흐려진다. 도전 문제는
            테두리만 있는 모양으로 두어 위가 먼저 읽히게 한다. 이 모양은 위
            "학습한 개념 더하기" 와 개념 칩이 이미 쓰고 있다. */}
        <button
          type="button"
          onClick={() => handleGenerate(true)}
          disabled={pending !== null || selected.length < HARD_MIN_CONCEPTS}
          aria-describedby="hard-note"
          className="mt-3 inline-flex w-full items-center justify-center gap-2 whitespace-nowrap rounded-full border border-line-strong px-6 py-3.5 text-[0.95rem] font-medium text-text-brand transition-colors duration-200 hover:border-accent hover:bg-surface-tint disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:border-line-strong disabled:hover:bg-transparent"
        >
          <Mountains size={18} weight="regular" />
          {pending === "hard" ? "만드는 중" : "도전 문제"}
        </button>

        {/* 잠긴 이유와 걸리는 시간을 늘 띄워 둔다. 비활성 단추는 탭으로 닿지
            않아서, 잠겼을 때만 설명을 내면 키보드로 오는 사람은 왜 못 누르는지
            영영 모른다. */}
        <p id="hard-note" className="mt-2 text-xs leading-relaxed text-text-muted">
          도전 문제는 개념 {HARD_MIN_CONCEPTS}개 이상을 엮어 여러 단계로 만듭니다.
          2~3분 걸립니다.
        </p>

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
            <p className="mt-8 text-text-brand">
              {pending === "hard" ? "도전 문제를" : "문제를"} 만들고 있습니다.
            </p>
            <p className="mt-2 max-w-[36ch] text-sm leading-relaxed text-text-muted">
              {pending === "hard"
                ? `선택한 개념 ${selected.length}개를 엮어 여러 단계로 푸는 문제를 만드는 중입니다. 보통 2~3분 걸립니다.`
                : `선택한 개념 ${selected.length}개로 풀 수 있는 문제를 고르는 중입니다. 보통 1~2분 걸립니다.`}
            </p>

            {/* 초를 세는 숫자는 읽어 주지 않게 둔다. 이 구역이 aria-live 라
                살려 두면 일 초마다 한 번씩 읽어 다른 안내를 덮는다. 기다리는
                사람에게 필요한 정보(얼마나 걸리는지)는 위 문장에 있다. */}
            <p
              aria-hidden="true"
              className="mt-6 font-mono text-sm text-text-muted"
            >
              {elapsed < 60
                ? `${elapsed}초`
                : `${Math.floor(elapsed / 60)}분 ${elapsed % 60}초`}{" "}
              지남
            </p>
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
