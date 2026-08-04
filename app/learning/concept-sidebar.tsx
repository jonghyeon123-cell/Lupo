import Link from "next/link";
import { CheckCircle, Circle, Lock } from "@phosphor-icons/react/dist/ssr";

import type { LanguageCode } from "@/app/lib/insforge/types";
import type { SidebarItem } from "./curriculum";

// 상태를 색으로만 알리면 색을 구분하지 못하는 사람에게는 아무 정보가 없다.
// 아이콘과 보조기기용 글을 함께 둔다.
const marker: Record<SidebarItem["state"], { label: string; icon: React.ReactNode }> = {
  done: {
    label: "완료",
    icon: <CheckCircle size={16} weight="fill" aria-hidden />,
  },
  current: {
    label: "지금 배울 차례",
    icon: <Circle size={16} weight="regular" aria-hidden />,
  },
  locked: {
    label: "잠김",
    icon: <Lock size={16} weight="regular" aria-hidden />,
  },
};

// 개념 목록 + 진행률. 상태를 들고 있지 않아 서버 컴포넌트로 둔다.
// 개념을 고르는 건 주소를 바꾸는 일이므로 버튼이 아니라 링크다.
export function ConceptSidebar({
  items,
  done,
  total,
  language,
  selectedId,
  name,
  scroll = false,
}: {
  items: SidebarItem[];
  done: number;
  total: number;
  language: LanguageCode;
  selectedId: string | null;
  // 한 화면에 목록이 여럿일 때(학습 기록의 언어별 체크리스트) 앞에 붙일 이름.
  // 이름이 같은 진행률·목록이 셋이면 보조기기의 표지 목록에서 구분이 안 된다.
  // 목록이 하나뿐인 학습 화면은 넘기지 않고 예전 이름을 그대로 쓴다.
  name?: string;
  // 목록만 자기 안에서 스크롤한다. 학습 화면은 바깥 칸이 이미 스크롤하므로
  // 켜지 않는다 — 겹치면 스크롤 칸이 두 겹이 된다.
  scroll?: boolean;
}) {
  // 개념이 없으면 그릴 것이 없다. 빈 목록에 진행률을 붙이면 max 와 now 가 모두
  // 0 인 progressbar 가 되어, 보조기기가 백분율을 계산할 수 없다. 안내 문구는
  // 부르는 쪽이 띄운다 — 무엇으로 걸렀는지 아는 쪽이 거기다.
  if (items.length === 0) return null;

  return (
    <div>
      {/* 진행률. 막대는 장식이고 숫자가 본문이라, 읽는 값은 aria 로 준다. */}
      <div
        role="progressbar"
        aria-label={name ? `${name} 학습 진행률` : "학습 진행률"}
        aria-valuemin={0}
        aria-valuemax={total}
        aria-valuenow={done}
        aria-valuetext={`${total}개 중 ${done}개 완료`}
        className="h-1.5 w-full overflow-hidden rounded-full bg-surface-tint"
      >
        <div
          className="h-full rounded-full bg-surface-invert transition-[width] duration-300 ease-[cubic-bezier(0.16,1,0.3,1)]"
          style={{ width: `${total === 0 ? 0 : (done / total) * 100}%` }}
        />
      </div>
      <p className="mt-2 font-mono text-xs text-text-muted">
        {done} / {total}
      </p>

      {/* 커리큘럼은 순서가 뜻을 가진다. ul 이 아니라 ol 이다.
          스크롤 칸일 때 tabIndex 를 주는 이유: 잠긴 개념은 링크가 아니라 탭으로
          닿지 않는다. 아래쪽이 전부 잠겨 있으면 키보드만 쓰는 사람은 내릴
          방법이 없어진다. 칸 자체에 포커스가 가면 화살표로 내릴 수 있다.
          이름은 aria-label 이 이미 대고 있어 따로 붙이지 않는다.
          높이는 rem 이라 글자를 키우면 같이 늘어난다. 일곱 줄 다음 여덟 번째가
          반쯤 걸치는 높이다 — 잘린 줄이 보이는 게 더 있다는 가장 확실한
          신호다. 막대는 겹칠 때만 나오고 그마저 없는 환경이 있다. */}
      <nav
        aria-label={name ? `${name} 개념 목록` : "개념 목록"}
        tabIndex={scroll ? 0 : undefined}
        className={`mt-6 ${
          scroll
            ? "max-h-[18.5rem] overflow-y-auto pr-1 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
            : ""
        }`}
      >
        <ol className="flex flex-col gap-1">
          {items.map(({ concept, state }) => {
            const { label, icon } = marker[state];
            const selected = concept.id === selectedId;

            // 잠긴 개념은 누를 수 없다. disabled 버튼으로 두면 포커스만 먹고
            // 아무 일도 안 하니, 아예 상호작용 요소로 만들지 않는다.
            if (state === "locked")
              return (
                // 흐리게 만들지 않는다. text-muted 에 opacity-55 를 더하면 배경과
                // 섞여 라이트 테마에서 2.54:1 이 되어 4.5:1 기준에 한참 못 미쳤다.
                // 지금은 7.18:1(라이트) / 9.00:1(다크) 이다. 잠긴 것은 자물쇠
                // 아이콘과 보조기기용 "(잠김)" 이 알리고, 누를 수 있는 개념은
                // text-brand 로 더 진하니 위계도 그대로 남는다.
                <li
                  key={concept.id}
                  className="flex items-center gap-2.5 rounded-full px-3.5 py-2 text-sm text-text-muted"
                >
                  {icon}
                  <span className="truncate">{concept.name_ko}</span>
                  <span className="sr-only">({label})</span>
                </li>
              );

            return (
              <li key={concept.id}>
                <Link
                  href={`/learning?lang=${language}&concept=${concept.id}`}
                  // 지금 보고 있는 대화가 어느 것인지 보조기기에도 알린다.
                  aria-current={selected ? "page" : undefined}
                  scroll={false}
                  className={`flex items-center gap-2.5 rounded-full px-3.5 py-2 text-sm transition-colors duration-200 ${
                    state === "done"
                      ? // 완료 표시는 브랜드 네이비로 채운다. 두 테마에서 같은 색이고
                        // 그 위 글자는 #fefafa 라 대비가 넉넉하다.
                        "bg-surface-invert text-text-on-invert hover:brightness-125"
                      : "text-text-brand hover:bg-surface-tint"
                  } ${selected ? "ring-2 ring-accent" : ""}`}
                >
                  {icon}
                  <span className="truncate">{concept.name_ko}</span>
                  <span className="sr-only">({label})</span>
                </Link>
              </li>
            );
          })}
        </ol>
      </nav>
    </div>
  );
}
