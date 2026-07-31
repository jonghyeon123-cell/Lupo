import { PaperPlaneRight } from "@phosphor-icons/react/dist/ssr";

import type { Concept, LearningMessage } from "@/app/lib/insforge/types";

// 개념 하나의 대화. 3단계에서는 저장된 것을 그리기만 한다. 흘려보내기와
// 입력 전송은 4단계에서 붙는다.
export function ChatView({
  concept,
  messages,
}: {
  concept: Concept;
  messages: LearningMessage[];
}) {
  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="shrink-0 border-b border-line pb-4">
        <h2 className="font-semibold text-text-brand">{concept.name_ko}</h2>
        <p className="mt-1 text-sm text-text-muted">
          {concept.category ?? "기타"} · 난이도 {concept.difficulty}
        </p>
      </div>

      {/* 대화만 스크롤한다. 페이지는 움직이지 않는다. */}
      <div className="min-h-0 flex-1 overflow-y-auto py-6">
        {messages.length === 0 ? (
          <p className="text-sm leading-relaxed text-text-muted">
            아직 대화가 없습니다.
          </p>
        ) : (
          <ol className="flex flex-col gap-5">
            {messages.map((message) => (
              <li
                key={message.id}
                className={
                  message.role === "user" ? "flex justify-end" : "flex justify-start"
                }
              >
                <div
                  className={`max-w-[44rem] whitespace-pre-wrap break-words rounded-2xl px-4 py-3 text-sm leading-relaxed ${
                    message.role === "user"
                      ? "bg-surface-invert text-text-on-invert"
                      : "border border-line text-text-strong"
                  }`}
                >
                  {/* 말한 사람을 색과 위치로만 알리면 보조기기에는 정보가 없다. */}
                  <span className="sr-only">
                    {message.role === "user" ? "나: " : "튜터: "}
                  </span>
                  {message.content}
                </div>
              </li>
            ))}
          </ol>
        )}
      </div>

      {/* 아직 보내지 않는다. 자리를 미리 잡아 두면 4단계에서 배선만 하면 된다. */}
      <div className="flex shrink-0 items-end gap-2 border-t border-line pt-4">
        <label htmlFor="learning-input" className="sr-only">
          튜터에게 보낼 말
        </label>
        <textarea
          id="learning-input"
          rows={2}
          disabled
          placeholder="준비 중입니다."
          className="min-h-0 flex-1 resize-none rounded-2xl border border-line-strong bg-surface px-4 py-3 text-sm leading-relaxed text-text-strong placeholder:text-text-muted disabled:cursor-not-allowed disabled:opacity-60"
        />
        <button
          type="button"
          disabled
          aria-label="보내기"
          className="inline-flex shrink-0 items-center justify-center rounded-full bg-cta p-3 text-cta-fg disabled:cursor-not-allowed disabled:opacity-50"
        >
          <PaperPlaneRight size={17} weight="regular" aria-hidden />
        </button>
      </div>
    </div>
  );
}
