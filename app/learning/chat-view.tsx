"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowRight, PaperPlaneRight } from "@phosphor-icons/react/dist/ssr";

import type {
  Concept,
  LanguageCode,
  LearningMessage,
} from "@/app/lib/insforge/types";
import { completeConcept, createExercise } from "./actions";
import {
  groupByProblem,
  readPayload,
  type Exercise,
  type Grade,
} from "./exercise";
import { ExerciseBox } from "./exercise-box";
import { stripMarkers } from "./marker";

type Bubble = { id: string; role: "tutor" | "user"; content: string };

// 첫 설명을 이미 요청한 개념. 컴포넌트 밖에 두는 것이 핵심이다.
// useRef 로 두면 인스턴스마다 새로 만들어져서, 개발 모드의 마운트 → 언마운트 →
// 재마운트를 못 막는다. 실제로 그 때문에 첫 설명이 두 번 생성된 적이 있다
// (모델 두 번 호출 + 같은 설명 두 개 저장). 서버의 409 검사도 못 잡는다 —
// 첫 요청이 아직 스트리밍 중이면 두 번째 요청이 볼 때도 대화가 비어 있다.
//
// ponytail: 페이지를 새로 열면 비워지고, 탭 두 개로 같은 개념을 동시에 열면
// 여전히 두 번 나간다. 그때는 learning_messages 에 kind 칸을 만들고
// UNIQUE (user_id, concept_id) WHERE kind='opening' 을 걸어 DB 가 막게 한다.
const opened = new Set<string>();

// 개념 하나의 대화. 서버가 지난 대화를 넘겨주고, 새 글은 이 안에서 흘려 받는다.
export function ChatView({
  concept,
  messages,
  alreadyLearned,
}: {
  concept: Concept;
  messages: LearningMessage[];
  // 이미 끝낸 개념이면 끝맺기 버튼을 띄우지 않는다. 복습에는 매듭이 없다.
  alreadyLearned: boolean;
}) {
  const router = useRouter();
  const [draft, setDraft] = useState("");
  const [finishing, setFinishing] = useState(false);
  const [making, setMaking] = useState(false);
  // 이 화면에 머무는 동안 문제를 만든 적이 있는가. 새로고침하면 거짓으로
  // 돌아가므로, 그때는 모든 상자가 접힌 채로 시작한다.
  const [madeNow, setMadeNow] = useState(false);
  // 문제 만들기가 실패한 적이 있는가. 다시 시도할 버튼을 띄우는 근거다.
  const [makeFailed, setMakeFailed] = useState(false);
  // 보낸 뒤 새로 쌓이는 말풍선. 서버에서 온 messages 뒤에 붙는다.
  const [added, setAdded] = useState<Bubble[]>([]);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // 서버가 넘겨준 목록의 길이. 흘려 받기를 시작할 때 찍는다.
  const baseCount = useRef(messages.length);
  // 그 뒤로 목록이 늘었는가 = router.refresh() 가 방금 저장된 줄을 가져왔는가.
  // 가져왔으면 DB 쪽이 원본이므로 흘려 받은 말풍선은 그리지 않는다. 둘을 같이
  // 그리면 같은 답이 두 번 보인다.
  const covered = messages.length > baseCount.current;

  const scrollRef = useRef<HTMLDivElement>(null);
  // 보내는 중에 또 들어온 요청을 버린다. sending 은 다음 렌더까지 안 보인다.
  const busyRef = useRef(false);
  // 흘러온 글 전체. 표식 검사에 쓴다. 상태로 하면 스트림이 끝난 직후에 읽을 때
  // 마지막 조각이 아직 반영되지 않는다.
  const fullRef = useRef("");

  // 개념을 바꿀 때 이 안에 쌓아 둔 말풍선을 비우는 일은 여기서 하지 않는다.
  // 부르는 쪽이 key={concept.id} 를 주어 컴포넌트를 새로 만든다. 그게 React 가
  // 권하는 방식이고, 효과 안에서 setState 로 되돌리는 것보다 짧다.

  // 글이 늘어나면 아래로 따라간다. 흘러나오는 동안 계속 불린다.
  useEffect(() => {
    const box = scrollRef.current;
    if (box) box.scrollTop = box.scrollHeight;
  }, [added, messages]);

  // 대화가 비어 있으면 첫 설명을 자동으로 받아 온다. 사용자가 "설명해 주세요"
  // 를 타이핑해야 시작되는 건 튜터가 먼저 가르치는 순서와 어긋난다.
  //
  // 중복 방지는 위의 모듈 수준 opened 가 한다. deps 가 빈 배열인 건 마운트 때
  // 한 번만 보면 되기 때문이고, 개념이 바뀌면 부르는 쪽의 key={concept.id} 가
  // 이 컴포넌트를 새로 만들어 다시 마운트된다.
  useEffect(() => {
    if (messages.length > 0 || opened.has(concept.id)) return;
    opened.add(concept.id);
    void send();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function send(text?: string) {
    // text 를 주지 않으면 개념 첫 설명을 받는 호출이다. 그때는 보낼 사용자 글이
    // 없으므로 message 를 아예 넣지 않는다 — 서버가 그걸로 두 경우를 가른다.
    const opening = text === undefined;
    const mineText = opening ? "" : text.trim();

    if ((!opening && !mineText) || busyRef.current) return;

    busyRef.current = true;
    setSending(true);
    setError(null);
    if (!opening) setDraft("");

    // 내 말풍선을 먼저 띄운다. 서버 왕복을 기다리면 누른 것이 안 보인다.
    //
    // 지난 말풍선이 이미 서버 목록에 담겼으면(covered) 여기서 비운다. 그리지만
    // 않고 들고 있으면, 이번 답을 받는 동안 covered 가 거짓으로 돌아가면서
    // 지난 것이 되살아나 DB 쪽과 겹친다.
    baseCount.current = messages.length;

    const answerId = `tutor-${added.length}`;
    setAdded((prev) => [
      ...(covered ? [] : prev),
      ...(opening
        ? []
        : [{ id: `me-${added.length}`, role: "user" as const, content: mineText }]),
      { id: answerId, role: "tutor", content: "" },
    ]);

    try {
      const response = await fetch("/api/learning/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          conceptId: concept.id,
          ...(opening ? {} : { message: mineText }),
        }),
      });

      if (!response.ok || !response.body) {
        // 실패는 JSON 으로 온다. 스트림이 시작된 뒤의 실패는 글에 섞여 오므로
        // 여기 걸리지 않는다.
        const payload = await response.json().catch(() => null);
        throw new Error(
          (payload as { error?: string } | null)?.error ??
            "답을 받지 못했습니다.",
        );
      }

      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      fullRef.current = "";

      // 조각이 올 때마다 마지막 튜터 말풍선에 이어 붙인다.
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        const piece = decoder.decode(value, { stream: true });
        if (!piece) continue;
        // 표식 검사는 상태가 아니라 이 ref 로 한다. setAdded 는 다음 렌더까지
        // 반영되지 않아, 스트림이 끝난 직후에 상태를 읽으면 마지막 조각이 빠진다.
        fullRef.current += piece;
        setAdded((prev) =>
          prev.map((bubble) =>
            bubble.id === answerId
              ? { ...bubble, content: bubble.content + piece }
              : bubble,
          ),
        );
      }

      // 튜터가 연습으로 넘어가겠다고 했으면 문제를 만들어 온다. 표식이 온
      // 자리에서 바로 부르지 않고 스트림이 끝난 뒤에 부르는 이유는, 만들기가
      // 끝나면 목록을 다시 읽어야 하는데 그걸 스트리밍 중에 하면 흘러오던
      // 말풍선이 갈려 나가기 때문이다.
      const asked = stripMarkers(fullRef.current).exercise;

      // 저장은 서버가 스트림 끝에 한다. 새로고침해도 남게 하려면 서버가 넘겨준
      // 목록을 다시 읽어야 하므로 이 자리에서 갱신한다.
      if (asked) await makeExercise();
      router.refresh();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "보내지 못했습니다.");
      // 아무것도 못 받았을 때만 튜터 말풍선을 걷어낸다. 중간에 끊긴 경우에는
      // 흘러온 만큼을 남긴다 — 서버는 끊긴 자리까지 이미 저장했으므로, 화면에서만
      // 지우면 읽고 있던 글이 사라지고 새로고침할 때 되살아난다.
      // 내 말도 서버가 이미 저장했을 수 있어 남겨 둔다.
      setAdded((prev) =>
        prev.filter(
          (bubble) => bubble.id !== answerId || bubble.content.trim() !== "",
        ),
      );
      // 첫 설명이 실패했으면 기록을 지운다. 안 지우면 이 페이지에서는 다시
      // 시도할 방법이 없어 설명 없는 개념으로 남는다.
      if (opening) opened.delete(concept.id);
      // 서버가 남긴 부분 답을 가져온다. 겹침은 covered 가 막는다.
      router.refresh();
    } finally {
      busyRef.current = false;
      setSending(false);
    }
  }

  // 표식은 받을 때가 아니라 그릴 때 걷어낸다. 그래야 조각 경계에 걸쳐 와도
  // 새 나가지 않는다 — 늘 "지금까지 모인 글 전체" 를 보고 자르기 때문이다.
  const streamed = added.map((bubble) => {
    const { body, complete } = stripMarkers(bubble.content);
    return { ...bubble, content: body, complete, problem: undefined };
  });

  // 낸 코드, 채점 결과, 저장한 문제 id 는 말풍선이 아니라 그 문제 상자 안으로
  // 들어간다. 어느 문제에 속하는지는 payload.problemMessageId 가 알려준다.
  const attached = groupByProblem(messages);

  const bubbles: {
    id: string;
    role: "tutor" | "user";
    content: string;
    complete: boolean;
    problem?: Exercise;
    savedCode?: string;
    savedGrade?: Grade;
    savedProblemId?: string;
  }[] = [
    ...messages
      // 위에서 상자 안으로 접어 넣은 줄들은 말풍선으로 그리지 않는다.
      .filter((m) => !readPayload(m.payload).problemMessageId)
      .map((m) => {
        const payload = readPayload(m.payload);
        const mine = attached.get(m.id);
        return {
          id: m.id,
          role: m.role,
          content: m.content,
          // 저장된 메시지는 표식이 이미 걷힌 상태로 들어온다. 대신 payload 에
          // 남겨 둔 표시를 본다. 새로고침해도 버튼이 다시 뜨는 근거다.
          complete: payload.complete === true,
          problem: payload.problem,
          savedCode: mine?.code,
          savedGrade: mine?.grade,
          savedProblemId: mine?.savedProblemId,
        };
      }),
    // 서버 목록이 이미 담고 있으면 그리지 않는다. 위의 covered 설명 참고.
    ...(covered ? [] : streamed),
  ];

  // 끝맺기 버튼은 튜터가 매듭을 지었고, 아직 완료로 찍히지 않았고, 지금 글이
  // 흘러오는 중이 아닐 때만 뜬다.
  const canFinish =
    !alreadyLearned && !sending && bubbles.some((bubble) => bubble.complete);

  // 문제 만들기가 실패했으면 문제가 하나도 없어 버튼도 안 뜬다. 그러면 튜터에게
  // 다시 말을 걸어 표식을 받아내는 것 말고는 방법이 없다. 실패도 조건에 넣는다.
  const hasExercise = bubbles.some((bubble) => bubble.problem) || makeFailed;
  // 방금 만든 문제만 펴서 보여주려고 마지막 문제 상자를 표시해 둔다.
  // 페이지를 새로 열면 madeNow 가 거짓이라 전부 접힌 채로 시작한다.
  const lastProblemId = bubbles.filter((b) => b.problem).at(-1)?.id;

  // 연습 문제를 만들어 온다. 튜터가 표식을 보냈을 때, 또는 사용자가
  // "문제 하나 더" 를 눌렀을 때 불린다.
  async function makeExercise() {
    setMaking(true);
    try {
      const result = await createExercise(concept.id);
      if (result.error) {
        setError(result.error);
        setMakeFailed(true);
      } else {
        setMadeNow(true);
        setMakeFailed(false);
        router.refresh();
      }
    } catch {
      setError("문제를 만들지 못했습니다. 다시 시도해 주세요.");
      setMakeFailed(true);
    } finally {
      setMaking(false);
    }
  }

  async function finish() {
    setFinishing(true);
    try {
      await completeConcept(concept.id);
      // 서버 액션이 revalidatePath 를 부르지만, 사이드바 색과 진행률까지
      // 반영되려면 이 화면도 다시 읽어야 한다.
      router.refresh();
    } catch {
      setError("완료로 표시하지 못했습니다. 다시 시도해 주세요.");
    } finally {
      setFinishing(false);
    }
  }

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="shrink-0 border-b border-line pb-4">
        <h2 className="font-semibold text-text-brand">{concept.name_ko}</h2>
        <p className="mt-1 text-sm text-text-muted">
          {concept.category ?? "기타"} · 난이도 {concept.difficulty}
        </p>
      </div>

      {/* 대화만 스크롤한다. 페이지는 움직이지 않는다.
          여기에 aria-live 를 두지 않는다. 대화 전체를 live 영역으로 만들면
          (1) 글자가 늘어날 때마다 조각이 읽히고, (2) 상자를 펴는 것까지 읽히고,
          (3) 안쪽의 채점 결과와 오류가 live 영역 안의 live 영역이 되어 같은 말이
          두 번 읽힌다. 상태는 아래 sr-only 칸이 알리고, 본문은 사용자가 직접
          읽으러 온다.
          스크롤되는 글 칸이라 키보드로 들어올 수 있게 포커스를 받는다 — 안에
          누를 것이 없으면 스크롤할 방법이 없다. /solve 의 채점 결과 칸과 같다.
          이름이 없으면 정체 모를 정지점이 되므로 region 으로 이름을 준다. */}
      <div
        ref={scrollRef}
        role="region"
        aria-label="대화 내용"
        tabIndex={0}
        className="min-h-0 flex-1 overflow-y-auto py-6"
      >
        {bubbles.length === 0 ? (
          <p className="text-sm leading-relaxed text-text-muted">
            설명을 준비하고 있습니다.
          </p>
        ) : (
          <ol className="flex flex-col gap-5">
            {bubbles.map((bubble) =>
              // 연습 문제 줄은 말풍선이 아니라 상자로 그린다. 코드창과 터미널이
              // 들어가야 해서 말풍선 폭으로는 좁다.
              bubble.problem ? (
                <li key={bubble.id}>
                  <ExerciseBox
                    problem={bubble.problem}
                    language={concept.language_code as LanguageCode}
                    messageId={bubble.id}
                    savedCode={bubble.savedCode}
                    savedGrade={bubble.savedGrade}
                    savedProblemId={bubble.savedProblemId}
                    defaultOpen={madeNow && bubble.id === lastProblemId}
                  />
                </li>
              ) : (
                <li
                  key={bubble.id}
                  className={
                    bubble.role === "user"
                      ? "flex justify-end"
                      : "flex justify-start"
                  }
                >
                  <div
                    className={`max-w-[44rem] whitespace-pre-wrap break-words rounded-2xl px-4 py-3 text-sm leading-relaxed ${
                      bubble.role === "user"
                        ? "bg-surface-invert text-text-on-invert"
                        : "border border-line text-text-strong"
                    }`}
                  >
                    {/* 말한 사람을 색과 위치로만 알리면 보조기기에는 정보가 없다. */}
                    <span className="sr-only">
                      {bubble.role === "user" ? "나: " : "튜터: "}
                    </span>
                    {bubble.content ||
                      (bubble.role === "tutor" ? (
                        <span className="text-text-muted">
                          생각하고 있습니다.
                        </span>
                      ) : null)}
                  </div>
                </li>
              ),
            )}

            {making ? (
              <li className="text-sm text-text-muted">
                연습 문제를 만들고 있습니다.
              </li>
            ) : null}
          </ol>
        )}
      </div>

      {/* 무슨 일이 벌어지는지만 알린다. 처음 그려질 때의 내용은 읽히지 않고
          바뀔 때만 읽히므로, 보내기 전에는 아무 말도 하지 않는다. */}
      <p aria-live="polite" className="sr-only">
        {sending
          ? "답을 받고 있습니다."
          : making
            ? "연습 문제를 만들고 있습니다."
            : "받는 것이 끝났습니다. 대화 내용에서 읽을 수 있습니다."}
      </p>

      {error ? (
        <p role="alert" className="shrink-0 pb-3 text-sm text-text-strong">
          {error}
        </p>
      ) : null}

      {/* 문제를 더 받는 길. 개념당 기본 한 개이고, 더 풀고 싶으면 여기서 받는다.
          문제가 한 번이라도 나온 뒤에만 띄운다 — 설명도 안 들은 상태에서
          문제부터 받는 흐름은 만들지 않는다. */}
      {hasExercise && !sending && !making ? (
        <div className="shrink-0 pb-3">
          <button
            type="button"
            onClick={makeExercise}
            className="text-sm text-text-muted underline decoration-line-strong underline-offset-4 transition-colors duration-200 hover:text-text-brand"
          >
            {/* 만들기가 실패해 문제가 아직 없을 때는 "하나 더" 가 틀린 말이다. */}
            {bubbles.some((bubble) => bubble.problem)
              ? "문제 하나 더"
              : "연습 문제 만들기"}
          </button>
        </div>
      ) : null}

      {/* 끝맺기. 튜터가 매듭을 지으면 여기서 사용자가 직접 완료를 누른다 —
          설명이 끝났다고 저절로 넘어가지 않는다. */}
      {canFinish ? (
        <div className="shrink-0 pb-4">
          <p className="text-sm text-text-muted">
            이 개념을 끝내고 다음으로 넘어갈까요?
          </p>
          <button
            type="button"
            onClick={finish}
            disabled={finishing}
            className="mt-3 inline-flex items-center gap-2 whitespace-nowrap rounded-full bg-cta px-5 py-2.5 text-sm font-medium text-cta-fg transition-[filter,transform] duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] hover:brightness-110 active:translate-y-px disabled:cursor-not-allowed disabled:opacity-50"
          >
            {finishing ? "표시하는 중" : "예, 끝냈습니다"}
            <ArrowRight size={16} weight="regular" aria-hidden />
          </button>
        </div>
      ) : null}

      <div className="flex shrink-0 items-end gap-2 border-t border-line pt-4">
        <label htmlFor="learning-input" className="sr-only">
          튜터에게 보낼 말
        </label>
        <textarea
          id="learning-input"
          rows={2}
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
          onKeyDown={(event) => {
            // 엔터로 보내고 Shift+엔터로 줄을 바꾼다. 채팅창의 관례다.
            if (event.key === "Enter" && !event.shiftKey) {
              event.preventDefault();
              send(draft);
            }
          }}
          placeholder="설명해 주세요"
          className="min-h-0 flex-1 resize-none rounded-2xl border border-line-strong bg-surface px-4 py-3 text-sm leading-relaxed text-text-strong placeholder:text-text-muted focus:border-accent focus:outline-none"
        />
        <button
          type="button"
          onClick={() => send(draft)}
          disabled={sending || !draft.trim()}
          aria-label="보내기"
          title="보내기 (Enter)"
          className="inline-flex shrink-0 items-center justify-center rounded-full bg-cta p-3 text-cta-fg transition-[filter] duration-200 hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-50"
        >
          <PaperPlaneRight size={17} weight="regular" aria-hidden />
        </button>
      </div>
    </div>
  );
}
