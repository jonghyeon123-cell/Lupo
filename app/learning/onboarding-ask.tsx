import { ArrowRight } from "@phosphor-icons/react/dist/ssr";

import type { Concept, LanguageCode } from "@/app/lib/insforge/types";
import { languageLabel } from "@/app/lib/languages";
import { completeOnboarding } from "./actions";

// 언어마다 학습을 처음 시작할 때 한 번 묻는다. 고른 개념은 가르치지 않고
// 건너뛴다. 상태를 들고 있지 않아 서버 컴포넌트다 — 체크박스와 form 만으로
// 되는 일에 클라이언트 코드를 붙일 이유가 없다.
export function OnboardingAsk({
  language,
  concepts,
}: {
  language: LanguageCode;
  concepts: Concept[];
}) {
  const byCategory = new Map<string, Concept[]>();
  for (const concept of concepts) {
    const key = concept.category ?? "기타";
    byCategory.set(key, [...(byCategory.get(key) ?? []), concept]);
  }

  return (
    <form action={completeOnboarding} className="max-w-[48rem]">
      <input type="hidden" name="lang" value={language} />

      <h2 className="text-lg font-semibold text-text-brand">
        {languageLabel(language)} 에서 이미 아는 개념이 있나요?
      </h2>
      <p className="mt-3 max-w-[52ch] leading-relaxed text-text-muted">
        고른 개념은 설명을 건너뜁니다. 나중에 다시 보고 싶으면 목록에서 눌러
        복습할 수 있습니다. 처음이라면 아무것도 고르지 말고 바로 시작하세요.
      </p>
      <p className="mt-2 text-sm text-text-muted">
        이 질문은 {languageLabel(language)} 에 대해 한 번만 나옵니다.
      </p>

      <div className="mt-8 flex flex-col gap-7">
        {[...byCategory.entries()].map(([category, items]) => (
          <fieldset key={category}>
            <legend className="text-xs font-medium text-text-muted">
              {category}
            </legend>

            <div className="mt-3 flex flex-wrap gap-2">
              {items.map((concept) => (
                // 칩 모양이지만 안은 진짜 체크박스다. sr-only 로 감춰도
                // 키보드 포커스와 스페이스 토글은 그대로 살아 있다.
                <label
                  key={concept.id}
                  className="cursor-pointer rounded-full border border-line-strong px-3.5 py-1.5 text-sm text-text-muted transition-colors duration-200 hover:border-accent hover:text-text-brand has-checked:border-transparent has-checked:bg-cta has-checked:text-cta-fg has-focus-visible:ring-2 has-focus-visible:ring-accent"
                >
                  <input
                    type="checkbox"
                    name="concept"
                    value={concept.id}
                    className="sr-only"
                  />
                  {concept.name_ko}
                </label>
              ))}
            </div>
          </fieldset>
        ))}
      </div>

      <button
        type="submit"
        className="mt-9 inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-full bg-cta px-6 py-3.5 text-[0.95rem] font-medium text-cta-fg transition-[filter,transform] duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] hover:brightness-110 active:translate-y-px"
      >
        학습 시작
        <ArrowRight size={17} weight="regular" />
      </button>
    </form>
  );
}
