"use client";

import { useEffect, useRef, useState } from "react";
import { CaretDown, Stack } from "@phosphor-icons/react/dist/ssr";
import { SiC, SiPython } from "@icons-pack/react-simple-icons";

import type { LanguageCode } from "@/app/lib/insforge/types";
import type { LanguageFilter } from "@/app/lib/languages";

// public.languages 의 code 와 같은 값을 쓴다.
// Verilog 는 아이콘 라이브러리에 없어서 public/verilog.svg 를 직접 쓴다.
const languages: {
  code: LanguageFilter;
  label: string;
  icon: React.ReactNode;
}[] = [
  // 아이콘은 장식이다. simple-icons 는 svg 안에 <title> 을 넣기 때문에
  // aria-hidden 을 주지 않으면 보조기기가 이름을 두 번 읽는다.
  {
    code: "python",
    label: "Python",
    icon: <SiPython size={17} color="#3776AB" aria-hidden />,
  },
  {
    code: "c",
    label: "C",
    icon: <SiC size={17} color="#A8B9CC" aria-hidden />,
  },
  {
    code: "verilog",
    label: "Verilog",
    icon: (
      // SVG 라 next/image 최적화 대상이 아니다.
      // eslint-disable-next-line @next/next/no-img-element
      <img src="/verilog.svg" alt="" width={17} height={17} aria-hidden />
    ),
  },
];

// 목록을 거를 때만 쓰는 항목. 언어를 고르는 자리에는 나오지 않는다.
const allOption = {
  code: "all" as const,
  label: "전체",
  icon: <Stack size={17} weight="regular" className="text-text-muted" />,
};

// "언어 고르기"와 "언어로 거르기"는 다룰 수 있는 값이 다르다. allowAll 을 켠
// 쪽만 "전체"를 받도록 타입을 갈라 둔다.
type Props =
  | {
      allowAll: true;
      value?: LanguageFilter;
      onChange?: (code: LanguageFilter) => void;
      defaultValue?: LanguageFilter;
    }
  | {
      allowAll?: false;
      value?: LanguageCode;
      onChange?: (code: LanguageCode) => void;
      defaultValue?: LanguageCode;
    };

// value/onChange 를 주면 제어 컴포넌트, 안 주면 자기 상태로 동작한다.
export function LanguageSelect({
  value: controlledValue,
  onChange,
  defaultValue = "python",
  allowAll = false,
}: Props) {
  const [innerValue, setInnerValue] = useState<LanguageFilter>(defaultValue);
  const value = controlledValue ?? innerValue;
  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(0);

  const options = allowAll ? [allOption, ...languages] : languages;
  const purpose = allowAll ? "언어 필터" : "학습 언어";

  const rootRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const optionRefs = useRef<(HTMLLIElement | null)[]>([]);

  const selected = options.find((item) => item.code === value) ?? options[0];

  // 바깥을 누르면 닫는다.
  useEffect(() => {
    if (!open) return;

    function handlePointerDown(event: PointerEvent) {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false);
    }

    document.addEventListener("pointerdown", handlePointerDown);
    return () => document.removeEventListener("pointerdown", handlePointerDown);
  }, [open]);

  // 열릴 때 현재 선택 항목으로 포커스를 옮긴다.
  useEffect(() => {
    if (open) optionRefs.current[activeIndex]?.focus();
  }, [open, activeIndex]);

  function openList() {
    setActiveIndex(options.findIndex((item) => item.code === value));
    setOpen(true);
  }

  function close({ focusButton = true } = {}) {
    setOpen(false);
    if (focusButton) buttonRef.current?.focus();
  }

  function choose(code: LanguageFilter) {
    setInnerValue(code);
    // allowAll 이 꺼져 있으면 목록에 "전체"가 없어 code 는 언어 코드뿐이다.
    // 두 갈래 타입을 여기 한 곳에서만 합친다.
    (onChange as ((code: LanguageFilter) => void) | undefined)?.(code);
    close();
  }

  function handleListKeyDown(event: React.KeyboardEvent) {
    if (event.key === "Escape") {
      event.preventDefault();
      close();
      return;
    }

    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      const step = event.key === "ArrowDown" ? 1 : -1;
      setActiveIndex((index) => (index + step + options.length) % options.length);
      return;
    }

    if (event.key === "Home" || event.key === "End") {
      event.preventDefault();
      setActiveIndex(event.key === "Home" ? 0 : options.length - 1);
    }
  }

  return (
    // w-fit 이 없으면 이 div 가 부모 폭 전체로 늘어나고, 목록의 right-0 이
    // 버튼이 아니라 부모 오른쪽 끝에 붙는다. 위치 기준을 버튼 크기로 맞춘다.
    <div ref={rootRef} className="relative w-fit">
      <button
        ref={buttonRef}
        type="button"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={`${purpose}: ${selected.label}`}
        onClick={() => (open ? close({ focusButton: false }) : openList())}
        onKeyDown={(event) => {
          if (event.key === "ArrowDown" && !open) {
            event.preventDefault();
            openList();
          }
        }}
        className="flex items-center gap-2 whitespace-nowrap rounded-full border border-line-strong px-4 py-2 text-sm text-text-brand transition-colors duration-200 hover:border-accent hover:bg-surface-tint"
      >
        {selected.icon}
        {selected.label}
        <CaretDown
          size={14}
          weight="bold"
          className={`text-text-muted transition-transform duration-200 ${open ? "rotate-180" : ""}`}
        />
      </button>

      {open ? (
        <ul
          role="listbox"
          aria-label={`${purpose} 선택`}
          onKeyDown={handleListKeyDown}
          className="absolute right-0 z-50 mt-2 w-[11rem] overflow-hidden rounded-2xl border border-line bg-surface py-1 shadow-lg shadow-[rgb(34_47_76/0.08)]"
        >
          {options.map((item, index) => (
            <li
              key={item.code}
              ref={(node) => {
                optionRefs.current[index] = node;
              }}
              role="option"
              aria-selected={item.code === value}
              aria-label={item.label}
              tabIndex={-1}
              onClick={() => choose(item.code)}
              onKeyDown={(event) => {
                if (event.key === "Enter" || event.key === " ") {
                  event.preventDefault();
                  choose(item.code);
                }
              }}
              className={`flex cursor-pointer items-center gap-2 px-4 py-2.5 text-sm outline-none transition-colors duration-150 hover:bg-surface-tint focus:bg-surface-tint ${
                item.code === value ? "text-text-brand" : "text-text-muted"
              }`}
            >
              {item.icon}
              {item.label}
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}
