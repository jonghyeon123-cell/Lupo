import { Cta, Plate } from "./ui";

export function Hero() {
  return (
    <section className="relative overflow-hidden">
      {/* Single soft periwinkle wash. Decorative only, never behind body text. */}
      <div
        aria-hidden
        className="pointer-events-none absolute -right-[15%] -top-[30%] hidden h-[70rem] w-[70rem] rounded-full opacity-[0.16] blur-3xl lg:block"
        style={{
          background:
            "radial-gradient(circle, var(--accent) 0%, transparent 62%)",
        }}
      />

      <div className="mx-auto grid max-w-[1400px] items-center gap-12 px-5 pt-16 pb-20 md:pb-28 lg:grid-cols-12 lg:gap-8 lg:px-10 lg:pt-24">
        <div className="lg:col-span-6">
          <h1
            className="lupo-enter text-balance text-[2.6rem] font-semibold leading-[1.1] tracking-tight text-text-brand md:text-6xl lg:text-[4.25rem]"
            style={{ "--enter-index": 0 } as React.CSSProperties}
          >
            AI가 만드는
            <br />내 수준의 코딩 문제.
          </h1>

          <p
            className="lupo-enter mt-6 max-w-[46ch] text-lg leading-relaxed text-text-muted"
            style={{ "--enter-index": 1 } as React.CSSProperties}
          >
            학습한 개념만으로 풀 수 있는 새 문제를 단계적으로 제공합니다. 문제
            생성부터 분석, 기록까지 Lupo가 함께 합니다.
          </p>

          <div
            className="lupo-enter mt-9 flex flex-wrap items-center gap-3"
            style={{ "--enter-index": 2 } as React.CSSProperties}
          >
            <Cta href="/signup">무료로 시작하기</Cta>
            <Cta href="#how" tone="outline">
              학습 방식 보기
            </Cta>
          </div>
        </div>

        <div
          className="lupo-enter lg:col-span-5 lg:col-start-8"
          style={{ "--enter-index": 1 } as React.CSSProperties}
        >
          <Plate
            src="/front.png"
            alt="정면을 바라보고 앉아 있는 Lupo 마스코트"
            width={1024}
            height={1024}
            sizes="(min-width: 1024px) 40vw, (min-width: 640px) 26rem, 90vw"
            priority
            className="mx-auto max-w-[26rem] lg:max-w-none"
          />
        </div>
      </div>
    </section>
  );
}
