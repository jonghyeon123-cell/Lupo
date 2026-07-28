import { ArrowRight } from "@phosphor-icons/react/dist/ssr";
import { Cta } from "./ui";

export function ClosingCta() {
  return (
    <section className="bg-surface-tint">
      <div className="mx-auto flex max-w-[1400px] flex-col items-start gap-8 px-5 py-20 md:py-24 lg:flex-row lg:items-center lg:justify-between lg:px-10">
        <h2 className="max-w-[22ch] text-3xl font-semibold leading-tight tracking-tight text-text-brand md:text-[2.75rem]">
          오늘 풀 수 있는 문제부터 시작하세요.
        </h2>

        <Cta href="/signup" className="shrink-0 px-8 py-4 text-base">
          무료로 시작하기
          <ArrowRight size={18} weight="regular" />
        </Cta>
      </div>
    </section>
  );
}
