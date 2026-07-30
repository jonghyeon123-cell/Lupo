import {
  ArrowsClockwise,
  ListChecks,
  MagnifyingGlass,
  NotePencil,
} from "@phosphor-icons/react/dist/ssr";

const stages = [
  {
    icon: MagnifyingGlass,
    title: "문제를 분석합니다",
    body: "문제와 풀이를 읽고 어떤 개념이 필요한지 뽑아냅니다.",
  },
  {
    icon: ListChecks,
    title: "개념을 정리합니다",
    body: "익힌 개념과 아직 익히지 않은 개념을 구분해 기록합니다.",
  },
  {
    icon: NotePencil,
    title: "새 문제를 냅니다",
    body: "익힌 개념만으로 풀 수 있는 문제를 다시 만들어 줍니다.",
  },
];

export function ConceptFlow() {
  return (
    <section id="how" className="border-t border-line bg-surface">
      <div className="mx-auto max-w-[1400px] px-5 py-20 md:py-28 lg:px-10">
        <div className="lupo-reveal max-w-[42ch]">
          <ArrowsClockwise
            size={28}
            weight="regular"
            className="text-text-brand"
          />
          <h2 className="mt-5 text-3xl font-semibold leading-tight tracking-tight text-text-brand md:text-[2.75rem]">
            푼 문제가 다음 문제를 만듭니다.
          </h2>
          <p className="mt-4 leading-relaxed text-text-muted">
            분석과 출제가 하나로 이어져 있어, 학습 범위가 한 단계씩 넓어집니다.
          </p>
        </div>

        {/* Flow, not cards: one continuous hairline runs across all three stages.
            Columns are unequal so the row does not read as three identical tiles. */}
        <ol className="mt-14 grid grid-cols-1 gap-y-10 md:grid-cols-[1.05fr_1fr_1.15fr] md:gap-y-0">
          {stages.map((stage) => (
            <li
              key={stage.title}
              className="lupo-reveal border-t border-line-strong pt-7 md:pr-10"
            >
              <stage.icon
                size={22}
                weight="regular"
                className="text-text-brand"
              />
              <h3 className="mt-4 text-lg font-semibold text-text-brand">
                {stage.title}
              </h3>
              <p className="mt-2 max-w-[34ch] leading-relaxed text-text-muted">
                {stage.body}
              </p>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}
