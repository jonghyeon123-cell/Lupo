import {
  ChartLineUp,
  Sparkle,
  TreeStructure,
} from "@phosphor-icons/react/dist/ssr";
import { Eyebrow, Plate } from "./ui";

export function FeatureBento() {
  return (
    <section id="features" className="border-t border-line bg-surface">
      <div className="mx-auto max-w-[1400px] px-5 py-20 md:py-28 lg:px-10">
        <div className="lupo-reveal max-w-[70ch]">
          <Eyebrow>핵심 기능</Eyebrow>
          <h2 className="mt-3 text-3xl font-semibold leading-tight tracking-tight text-text-brand md:text-[2.75rem]">
            문제 생성, 분석, 기록을 한곳에서.
          </h2>
        </div>

        {/* 3 items -> exactly 3 cells. One surface everywhere, so rhythm comes
            from cell size and the single inverted cell, not from tinted fills. */}
        <div className="mt-12 grid grid-cols-1 gap-4 md:grid-cols-3 md:grid-rows-2">
          <article className="lupo-reveal flex flex-col justify-between gap-8 rounded-2xl border border-line bg-surface p-7 md:col-span-2 md:row-span-2 md:p-9">
            <div>
              <Sparkle size={26} weight="regular" className="text-text-brand" />
              <h3 className="mt-5 text-xl font-semibold text-text-brand md:text-2xl">
                내 수준에 맞춰 생성되는 문제
              </h3>
              <p className="mt-3 max-w-[46ch] leading-relaxed text-text-muted">
                이미 학습한 개념만 사용해 문제를 만듭니다. 아직 배우지 않은
                문법 때문에 막히는 일이 없습니다.
              </p>
            </div>

            <Plate
              src="/analyzing.png"
              alt="노트북 앞에서 문제를 생성하는 Lupo 마스코트"
              width={1024}
              height={1024}
              sizes="(min-width: 768px) 24rem, min(22rem, 85vw)"
              className="w-full max-w-[22rem] self-end md:max-w-[24rem]"
            />
          </article>

          <article className="lupo-reveal rounded-2xl border border-line bg-surface p-7">
            <TreeStructure
              size={26}
              weight="regular"
              className="text-text-brand"
            />
            <h3 className="mt-5 text-xl font-semibold text-text-brand">
              풀이에 필요한 개념 추출
            </h3>
            <p className="mt-3 leading-relaxed text-text-muted">
              문제를 분석해 어떤 개념이 필요한지 먼저 알려줍니다.
            </p>
          </article>

          <article className="lupo-reveal rounded-2xl bg-surface-invert p-7">
            <ChartLineUp size={26} weight="regular" className="text-accent" />
            <h3 className="mt-5 text-xl font-semibold text-text-on-invert">
              쌓이는 학습 기록
            </h3>
            <p className="mt-3 leading-relaxed text-text-on-invert-muted">
              어떤 개념을 익혔고 무엇이 남았는지 한눈에 확인합니다.
            </p>
          </article>
        </div>
      </div>
    </section>
  );
}
