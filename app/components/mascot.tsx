import { Eyebrow, Plate } from "./ui";

export function Mascot() {
  return (
    <section className="border-t border-line bg-surface">
      {/* Centered on purpose: this is the brand moment, the message is the layout. */}
      <div className="mx-auto max-w-[1400px] px-5 py-20 text-center md:py-28 lg:px-10">
        <div className="lupo-reveal mx-auto max-w-[40ch]">
          <h2 className="mt-3 text-3xl font-semibold leading-tight tracking-tight text-text-brand md:text-[2.75rem]">
            Lupo는 끝까지 같이 올라갑니다.
          </h2>
          <p className="mt-5 leading-relaxed text-text-muted">
            Lupo는 학습자의 성장을 함께하는 AI 코딩 파트너입니다. 앞서 끌고
            가지 않고, 지금 서 있는 자리에서 다음 한 걸음을 제안합니다.
          </p>
        </div>

        <Plate
          src="/Landing.png"
          alt="바위 위에 올라 먼 곳을 바라보는 Lupo 마스코트"
          width={1024}
          height={1536}
          sizes="(min-width: 768px) 26rem, min(22rem, 85vw)"
          className="lupo-reveal mx-auto mt-14 max-w-[22rem] md:max-w-[26rem]"
        />
      </div>
    </section>
  );
}
