import type { LanguageCode } from "@/app/lib/insforge/types";

// 화면과 프롬프트에 쓰는 언어 표시 이름. public.languages 의 code 와 짝이 맞는다.
// 고유명사라 한국어/영어 버전이 같은 값을 쓴다.
// 같은 목록이 app/components/language-select.tsx (아이콘 포함) 와
// app/learning/language-picker.tsx 에도 있다. 그 둘은 아이콘까지 들고 있어
// 이번에는 손대지 않았다.
export const languageNames: Record<LanguageCode, string> = {
  python: "Python",
  c: "C",
  verilog: "Verilog",
};

// DB 에서 온 language_code 는 string 이다. 아는 코드면 표시 이름으로, 모르면
// 코드를 그대로 보여준다. 언어가 늘어날 때 화면이 비어 보이지 않게 한다.
export function languageLabel(code: string): string {
  return languageNames[code as LanguageCode] ?? code;
}

// 목록을 언어로 거를 때 쓰는 값. "고르지 않음"이 필요해서 언어 코드보다 넓다.
export type LanguageFilter = LanguageCode | "all";

// 주소창의 ?lang= 값은 사용자가 아무렇게나 넣을 수 있다. 아는 코드만 통과시키고
// 나머지는 전부 "전체"로 떨어뜨린다.
export function isLanguageCode(value: string | undefined): value is LanguageCode {
  return value !== undefined && value in languageNames;
}
