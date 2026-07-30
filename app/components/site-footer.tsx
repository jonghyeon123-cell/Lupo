import Image from "next/image";
import Link from "next/link";

const groups = [
  {
    title: "서비스",
    links: [
      { href: "#features", label: "기능" },
      { href: "#how", label: "학습 방식" },
      { href: "#record", label: "학습 기록" },
    ],
  },
  {
    title: "리소스",
    links: [
      { href: "/docs", label: "사용 가이드" },
      { href: "/changelog", label: "업데이트 소식" },
      { href: "/support", label: "문의하기" },
    ],
  },
  {
    title: "정책",
    links: [
      { href: "/terms", label: "이용약관" },
      { href: "/privacy", label: "개인정보처리방침" },
    ],
  },
];

export function SiteFooter() {
  return (
    <footer className="mt-auto border-t border-line bg-surface">
      <div className="mx-auto grid max-w-[1400px] gap-12 px-5 py-16 lg:grid-cols-12 lg:px-10">
        <div className="lg:col-span-4">
          <div className="flex items-center gap-2.5">
            {/* next/image so the 1024px source is downscaled instead of shipped whole. */}
            <Image
              src="/favicon.svg"
              alt=""
              width={56}
              height={56}
              sizes="56px"
              className="h-14 w-14"
            />
            <span className="text-base font-semibold tracking-tight text-text-brand">
              Lupo
            </span>
          </div>
          <p className="mt-4 max-w-[36ch] text-sm leading-relaxed text-text-muted">
            학습한 개념을 기반으로 문제를 생성하고, 코드 분석 및 학습 기록까지
            제공하는 AI 코딩 학습 플랫폼입니다.
          </p>
        </div>

        <div className="grid gap-10 sm:grid-cols-3 lg:col-span-7 lg:col-start-6">
          {groups.map((group) => (
            <div key={group.title}>
              <h3 className="text-sm font-semibold text-text-brand">
                {group.title}
              </h3>
              <ul className="mt-4 space-y-3">
                {group.links.map((link) => (
                  <li key={link.href}>
                    <Link
                      href={link.href}
                      className="text-sm text-text-muted transition-colors duration-200 hover:text-text-brand"
                    >
                      {link.label}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </div>

      <div className="border-t border-line">
        <p className="mx-auto max-w-[1400px] px-5 py-6 text-sm text-text-muted lg:px-10">
          © 2026 Lupo
        </p>
      </div>
    </footer>
  );
}
