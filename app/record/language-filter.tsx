"use client";

import { useRouter } from "next/navigation";

import { LanguageSelect } from "@/app/components/language-select";
import type { LanguageFilter as LanguageFilterValue } from "@/app/lib/languages";

// 고른 언어를 주소에 담는다. 목록은 서버가 읽으므로 상태를 들고 있지 않고
// 주소만 바꾼다. 새로 고쳐도, 뒤로 가도, 링크를 넘겨도 같은 화면이 나온다.
export function LanguageFilter({ value }: { value: LanguageFilterValue }) {
  const router = useRouter();

  return (
    <LanguageSelect
      allowAll
      value={value}
      onChange={(code) =>
        // 필터를 바꿀 때 화면이 위로 튀지 않게 스크롤은 그대로 둔다.
        router.push(code === "all" ? "/record" : `/record?lang=${code}`, {
          scroll: false,
        })
      }
    />
  );
}
