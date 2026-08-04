"use client";

import { useRouter } from "next/navigation";

import { LanguageSelect } from "@/app/components/language-select";
import type { LanguageFilter as LanguageFilterValue } from "@/app/lib/languages";

// 고른 언어를 주소에 담는다. 목록은 서버가 읽으므로 상태를 들고 있지 않고
// 주소만 바꾼다. 새로 고쳐도, 뒤로 가도, 링크를 넘겨도 같은 화면이 나온다.
export function LanguageFilter({
  value,
  // lang 을 뺀 나머지 주소값(각 구역의 펼침 상태). 같이 들고 가지 않으면 언어를
  // 바꾸는 순간 펼쳐 둔 목록이 저 혼자 도로 접혀 고장처럼 보인다.
  keep,
}: {
  value: LanguageFilterValue;
  keep?: string;
}) {
  const router = useRouter();

  return (
    <LanguageSelect
      allowAll
      value={value}
      onChange={(code) => {
        const params = new URLSearchParams(keep);
        if (code !== "all") params.set("lang", code);
        const query = params.toString();

        // 필터를 바꿀 때 화면이 위로 튀지 않게 스크롤은 그대로 둔다.
        router.push(query ? `/record?${query}` : "/record", { scroll: false });
      }}
    />
  );
}
