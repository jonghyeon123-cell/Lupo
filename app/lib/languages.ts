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

// 표준 입출력으로 도는 언어인지. 입출력 예제가 성립하는 조건이고, 문제를 만들
// 때 정답 코드를 실제로 실행해 예제를 확인할 수 있는지도 이 값이 정한다.
// 베릴로그는 테스트벤치로 도는 언어라 stdin/stdout 예제가 성립하지 않는다.
//
// !== "verilog" 라고 그 자리에서 비교하지 않고 Record 로 두는 이유: 언어가
// 늘면 여기서 컴파일이 깨져 빠뜨릴 수 없다. 인라인 비교였다면 새 언어가 조용히
// "된다" 쪽으로 떨어져, 되지도 않을 예제를 매번 만들려 들었을 것이다.
export const runsOnStdio: Record<LanguageCode, boolean> = {
  python: true,
  c: true,
  verilog: false,
};

// 도전 문제가 요구하는 최소 개념 수. 프롬프트가 "고른 개념 중 최소 이만큼을 한
// 문제에 엮어라" 라고 시키므로 이보다 적으면 지킬 수 없는 요구가 된다.
//
// 서버 액션(app/generate/actions.ts)이 거절하고 화면(generate-form.tsx)이 단추를
// 잠그는데, 둘이 같은 숫자를 봐야 한다. 각자 들고 있으면 단추는 열리는데 서버가
// 거절하는 상태가 생긴다 — 몇 분을 기다린 뒤에 알게 된다. actions.ts 는
// "use server" 라 상수를 내보낼 수 없어(내보내면 전부 엔드포인트가 된다) 양쪽이
// 함께 들여오는 이 파일에 둔다.
export const HARD_MIN_CONCEPTS = 3;

// DB 에서 온 language_code 는 string 이다. 아는 코드면 표시 이름으로, 모르면
// 코드를 그대로 보여준다. 언어가 늘어날 때 화면이 비어 보이지 않게 한다.
export function languageLabel(code: string): string {
  return languageNames[code as LanguageCode] ?? code;
}

// 목록을 언어로 거를 때 쓰는 값. "고르지 않음"이 필요해서 언어 코드보다 넓다.
export type LanguageFilter = LanguageCode | "all";

// 주소창의 ?lang= 값은 사용자가 아무렇게나 넣을 수 있다. 아는 코드만 통과시키고
// 나머지는 전부 "전체"로 떨어뜨린다.
export function isLanguageCode(
  value: string | null | undefined,
): value is LanguageCode {
  return value != null && value in languageNames;
}
