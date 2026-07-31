"use client";

import { useRouter } from "next/navigation";

import { LanguageSelect } from "@/app/components/language-select";
import type { LanguageCode } from "@/app/lib/insforge/types";

// 고른 언어를 주소에 담는다. 개념 목록과 대화는 서버가 읽으므로 상태를 들고
// 있지 않고 주소만 바꾼다. record/language-filter.tsx 와 같은 방식이다.
// concept 은 일부러 떼고 넘긴다 — 다른 언어의 개념 id 를 들고 가면 맞지 않는다.
export function LanguagePicker({ value }: { value: LanguageCode }) {
  const router = useRouter();

  return (
    <LanguageSelect
      value={value}
      onChange={(code) =>
        router.push(`/learning?lang=${code}`, { scroll: false })
      }
    />
  );
}
