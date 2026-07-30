import {
  ArrowCounterClockwise,
  CheckCircle,
  Path,
} from "@phosphor-icons/react/dist/ssr";
import { Plate } from "./ui";

const records = [
  {
    icon: CheckCircle,
    title: "개념별 이해도",
    body: "확실히 익힌 개념과 아직 흔들리는 개념을 나눠서 봅니다.",
  },
  {
    icon: ArrowCounterClockwise,
    title: "다시 볼 문제",
    body: "틀린 문제는 부족한 개념이 채워진 뒤 다시 나타납니다.",
  },
  {
    icon: Path,
    title: "학습 흐름",
    body: "어떤 순서로 무엇을 풀어왔는지 기록에 그대로 남습니다.",
  },
];

export function RecordSplit() {
  return (
    <section id="record" className="border-t border-line bg-surface">
      <div className="mx-auto grid max-w-[1400px] items-center gap-12 px-5 py-20 md:py-28 lg:grid-cols-12 lg:gap-8 lg:px-10">
        <div className="lupo-reveal lg:col-span-5">
          <Plate
            src="/learning.png"
            alt="책을 펼쳐 보고 있는 Lupo 마스코트"
            width={1024}
            height={1536}
            sizes="(min-width: 1024px) 34vw, min(20rem, 80vw)"
            className="mx-auto max-w-[20rem] lg:max-w-none"
          />
        </div>

        <div className="lupo-reveal lg:col-span-6 lg:col-start-7">
          <h2 className="text-3xl font-semibold leading-tight tracking-tight text-text-brand md:text-[2.75rem]">
            무엇을 익혔는지 눈으로 확인합니다.
          </h2>
          <p className="mt-4 max-w-[48ch] leading-relaxed text-text-muted">
            개념별 학습 상태와 다시 볼 문제가 기록으로 남습니다. 어디서부터 다시
            시작할지 고민할 필요가 없습니다.
          </p>

          <dl className="mt-10 grid gap-7 sm:grid-cols-2 lg:grid-cols-1 lg:gap-6">
            {records.map((record) => (
              <div key={record.title} className="flex gap-4">
                <record.icon
                  size={22}
                  weight="regular"
                  className="mt-0.5 shrink-0 text-text-brand"
                />
                <div>
                  <dt className="font-semibold text-text-brand">
                    {record.title}
                  </dt>
                  <dd className="mt-1 max-w-[42ch] leading-relaxed text-text-muted">
                    {record.body}
                  </dd>
                </div>
              </div>
            ))}
          </dl>
        </div>
      </div>
    </section>
  );
}
