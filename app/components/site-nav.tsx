import Link from "next/link";
import { Cta } from "./ui";

const links = [
  { href: "#features", label: "기능" },
  { href: "#how", label: "학습 방식" },
  { href: "#record", label: "학습 기록" },
];

export function SiteNav() {
  return (
    <header className="sticky top-0 z-40 border-b border-line bg-surface/85 backdrop-blur-md">
      <nav className="mx-auto flex h-[68px] max-w-[1400px] items-center gap-8 px-5 lg:px-10">
        <Link href="/" className="flex shrink-0 items-center gap-2.5">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/favicon.svg"
            alt=""
            width={32}
            height={32}
            fetchPriority="high"
            className="h-14 w-14"
          />
          <span className="text-lg font-semibold tracking-tight text-text-brand">
            Lupo
          </span>
        </Link>

        <ul className="ml-auto hidden items-center gap-7 md:flex">
          {links.map((link) => (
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

        <Cta href="/signup" className="ml-auto px-5 py-2.5 text-sm md:ml-0">
          무료로 시작하기
        </Cta>
      </nav>
    </header>
  );
}
