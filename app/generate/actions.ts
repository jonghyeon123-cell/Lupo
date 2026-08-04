"use server";

import { createInsforgeServerClient } from "@/app/lib/insforge/server";
import type { LanguageCode } from "@/app/lib/insforge/types";
import {
  HARD_MIN_CONCEPTS,
  languageNames,
  runsOnStdio,
} from "@/app/lib/languages";
import {
  GENERATING,
  GENERATING_HARD,
  ModelError,
  askModel,
  type FieldType,
} from "@/app/lib/model";
import { MAX_EXAMPLES, verifyExamples } from "./verify-examples";

// 도전 문제 표시는 difficulty 가 아니라 problems.hard 에 적는다. difficulty 는
// 1~5 척도이고 /learning 의 "문제 하나 더" 가 개념 난이도를 거기 넣는다
// (app/learning/actions.ts). 척도에 얹으면 그 문제까지 도전으로 보인다.

// 학습자가 코드를 써 넣을 빈 자리의 크기. 이만큼 비면 마지막 변수 선언과
// return 0; 의 줄 번호가 5 만큼 벌어진다.
const BLANK_LINES = 4;

// 모델이 남긴 빈 자리를 위 크기로 맞춘다. 프롬프트로 "빈 줄 네 개" 라고 일러도
// 다섯 개가 오고 세 개가 온다 — 줄을 세는 일은 모델에게 맡기지 않는다.
//
// 빈 줄이 두 줄 이상 이어지는 곳만 채울 자리로 본다. #include 와 main 사이처럼
// 한 줄 띄운 자리는 그냥 문단 나누기라 건드리지 않는다.
function spaceOut(code: string) {
  return code.replace(
    /\r?\n(?:[ \t]*\r?\n){2,}/g,
    "\n".repeat(BLANK_LINES + 1),
  );
}

// 만든 문제는 /solve/[id] 에서 푼다. 그래서 화면에 넘기는 건 id 하나면 된다.
export async function generateProblem(input: {
  languageCode: LanguageCode;
  conceptIds: string[];
  // 도전 문제로 만들지. 공급자와 프롬프트가 갈린다.
  hard: boolean;
}): Promise<{ id: string | null; error: string | null }> {
  const provider = input.hard ? GENERATING_HARD : GENERATING;

  if (!provider.apiKey)
    return {
      id: null,
      error: `${input.hard ? "GENERATING_HARD_API_KEY" : "GENERATING_API_KEY"} 가 설정되지 않았습니다.`,
    };
  if (input.conceptIds.length === 0)
    return { id: null, error: "개념을 하나 이상 선택해 주세요." };
  // 도전 문제 프롬프트는 개념 세 개를 한 문제에 엮으라고 시킨다. 두 개만 고른
  // 채로 부르면 모델이 지킬 수 없는 요구를 받고, 그러면 목록 밖 문법을 끌어오거나
  // 그냥 보통 문제를 낸다. 2~3분 기다린 뒤에 알게 되느니 여기서 막는다.
  if (input.hard && input.conceptIds.length < HARD_MIN_CONCEPTS)
    return {
      id: null,
      error: `도전 문제는 개념을 ${HARD_MIN_CONCEPTS}개 이상 선택해 주세요.`,
    };

  const insforge = await createInsforgeServerClient();

  // 모델을 부르기 전에 확인한다. 로그인이 끊겼으면 저장할 곳이 없어 헛돈다.
  const { data: userData } = await insforge.auth.getCurrentUser();
  const userId = userData?.user?.id;
  if (!userId) return { id: null, error: "로그인이 필요합니다." };

  // 개념 이름은 클라이언트 입력을 믿지 않고 DB 에서 다시 읽는다.
  //
  // 고른 것만 읽지 않고 그 언어 전체를 읽는다. 도전 문제 프롬프트에 "안 고른
  // 개념" 을 이름으로 나열해 금지해야 하기 때문이다. 몇 개만 골라 막으면 모델이
  // 남은 구멍으로 빠져나간다(1단계에서 while·정렬·예외를 막았더니 튜플로 갔다).
  // 여집합이면 구멍이 없다. 한 언어에 스무 개 남짓이라 한 번에 읽어도 된다.
  const { data: allConcepts, error: conceptError } = await insforge.database
    .from("concepts")
    .select("id, name_ko, name_en")
    .eq("language_code", input.languageCode);

  if (conceptError) return { id: null, error: "개념을 불러오지 못했습니다." };

  type ConceptRow = { id: string; name_ko: string; name_en: string };
  const rows = (allConcepts ?? []) as ConceptRow[];
  // 없는 id 나 다른 언어의 id 를 보내도 여기서 걸러진다. 언어는 위 쿼리가 이미
  // 좁혀 뒀다.
  const picked = new Set(input.conceptIds);

  const names = rows
    .filter((c) => picked.has(c.id))
    .map((c) => `${c.name_ko} (${c.name_en})`);
  if (names.length === 0)
    return { id: null, error: "선택한 개념을 찾지 못했습니다." };

  const banned = rows.filter((c) => !picked.has(c.id)).map((c) => c.name_ko);

  // 손댄 개념을 기록으로 남긴다. 실패해도 문제 생성은 계속한다.
  // learned 가 아니라 learning 인 이유: 문제를 만든 것만으로 배웠다고 볼 수 없다.
  // 풀지도 않았으니까. learned 로 올리는 건 /learning 의 개념 학습만 한다.
  // 이 값은 /learning 사이드바의 잠금과 진행률에 영향을 주지 않는다.
  await insforge.database.from("user_concepts").upsert(
    input.conceptIds.map((conceptId) => ({
      user_id: userId,
      concept_id: conceptId,
      status: "learning",
    })),
    // ignoreDuplicates 가 핵심이다. 이게 없으면 이미 learned 인 개념을 체크해
    // 문제를 만들 때 learning 으로 덮어써서 사이드바 색이 풀리고 진행률이
    // 떨어진다. 상태는 위로만 올라간다. 이미 줄이 있으면 손대지 않는다.
    { onConflict: "user_id,concept_id", ignoreDuplicates: true },
  );

  const language = languageNames[input.languageCode];

  // 표준 입출력으로 돌지 않는 언어는 예제도 실행 확인도 성립하지 않는다.
  // 확인 못 한 정답을 "정답" 이라고 보여줄 수는 없으니 아예 요청하지 않는다.
  // 베릴로그 문제는 예전 모습 그대로다.
  const verifiable = runsOnStdio[input.languageCode];

  const prompt = [
    `${language} 연습 문제 하나를 만들어라.`,
    `아래 개념만 사용해서 풀 수 있어야 한다: ${names.join(", ")}.`,
    "목록에 없는 문법, 표준 라이브러리, 자료구조는 문제에도 정답에도 등장하면 안 된다.",
    "설명은 한국어로 쓰고, 코드와 식별자는 영문으로 쓴다.",
    // 여기를 두 번 고쳤다. 처음엔 "채울 자리를 비워 두라" 고만 했더니 `area = `
    // 같은 반쪽 문장을 남겨 학습자가 아무것도 안 쓴 채 실행하면 문법 오류부터
    // 봤다. 그래서 "TODO 주석으로 무엇을 할지 적어라" 로 바꿨더니 이번에는
    // 주석 안에 `// TODO: if (weight > 5) { rawTotal = rawTotal * 0.9f; }` 처럼
    // 정답을 통째로 적었다. 힌트가 아니라 답이라 연습이 되지 않는다.
    //
    // 그래서 지금은 "채울 자리를 알려주지 말라" 로 간다. 뼈대와 변수 선언까지만
    // 두면 손대지 않아도 컴파일은 되고, 무엇을 해야 하는지는 지문에 이미 있다.
    "starter_code 는 프로그램이 돌아가는 데 필요한 최소한의 뼈대와 변수 선언까지만 담는다. C 라면 #include 와 int main() { return 0; } 과 변수 선언까지다.",
    "입력을 읽는 줄, 계산하는 줄, 출력하는 줄은 하나도 쓰지 마라. 그런 줄을 주석으로 적어 두는 것도 안 된다. 무엇을 해야 하는지 알려주는 안내 주석도 달지 마라.",
    "학습자가 스스로 떠올려야 할 것을 대신 떠올려 주면 연습이 되지 않는다. 무엇을 만들어야 하는지는 statement 에 이미 적혀 있다.",
    // 빈 줄로 자리를 잡아 준다. 안내를 다 걷어내고 나니 뼈대가 붙어 버려서
    // 어디에 쓰라는 건지 안 보인다. 주석으로 알려주면 다시 힌트가 되므로
    // 아무 말도 하지 않는 빈 자리로 둔다.
    `학습자가 코드를 써 넣을 자리에는 빈 줄 ${BLANK_LINES}개를 남긴다. C 라면 마지막 변수 선언과 return 0; 사이가 그 자리다.`,
    "starter_code 는 손대지 않은 상태로도 문법 오류 없이 실행돼야 한다.",
    // 파일에서 읽는 문제를 내면 예제 검증이 반드시 실패한다. 검증은 정답 코드에
    // 표준 입력만 넣고 돌리므로 파일이 없어 "Error" 가 찍히고, 모델이 적어 낸
    // 출력과 어긋나 예제와 정답이 통째로 버려진다. 3분을 쓰고 빈손이 된다.
    //
    // Piston 에 데이터 파일을 같이 올리는 길도 재 봤는데 파이썬은 되지만 C 는
    // 막힌다 — C 패키지가 넘긴 파일을 전부 .c 로 바꿔 컴파일해서 data.txt 가
    // data.txt.c 가 된다. 언어 하나만 되는 반쪽 지원이라 그 길은 접었다.
    "입력은 표준 입력으로만 받는다. 파일을 열어 읽거나 쓰는 문제는 내지 마라.",
    verifiable
      ? [
          "solution_code 는 그 문제의 정답이다. starter_code 로 시작해 빠진 부분을 채운 완성된 프로그램이고, 뼈대와 변수 이름은 그대로 둔다.",
          "solution_code 는 위 개념만 써서 가장 단순하게 쓰고, 하는 일이 바뀌는 자리마다 한국어 주석을 단다. 학습자가 자기 코드와 나란히 놓고 읽을 글이다.",
          // "경계에 가까운" 만으로는 모델이 둘 다 정상 입력으로 만든다. 그러면
          // 지문이 말하는 예외 갈래를 아무도 실행해 보지 않은 채 저장된다.
          // 실제로 지문은 "Invalid input" 을 내라는데 정답 코드는 "Invalid
          // customer type" 을 내는 문제가 그렇게 통과했다. 규칙이 많은 도전
          // 문제일수록 어긋날 자리가 많다.
          //
          // 예외 갈래를 예제로 강제하면 verifyExamples 가 그 갈래를 실제로
          // 실행한다. 모델이 지문대로 expected_output 을 적고 코드가 다르게
          // 찍으면 거기서 어긋남이 드러나 예제가 통째로 걸러진다.
          `examples 에는 입출력 예시를 정확히 ${MAX_EXAMPLES}개 담는다. 하나는 전형적인 경우로, 하나는 지문이 따로 정한 예외나 경계 입력으로 만든다.`,
          "지문에 잘못된 입력이나 특별한 경우의 출력을 정해 뒀다면, 두 번째 예제는 반드시 그 경우여야 한다. 정상 입력 두 개를 담지 마라.",
          "examples[].input 은 프로그램에 그대로 넣을 표준 입력이다. 줄바꿈은 마지막 줄에도 붙인다. 입력이 없는 문제라면 빈 문자열로 둔다.",
          "examples[].expected_output 은 solution_code 에 그 입력을 넣고 실행했을 때 나오는 표준 출력 그대로다. 설명 문장을 섞지 마라.",
          "examples[].explanation 은 왜 그 출력이 나오는지 한 문장으로 쓴다.",
          "JSON 으로만 답하라. 키는 title, statement, input_spec, output_spec, starter_code, solution_code, examples.",
        ].join("\n")
      : "JSON 으로만 답하라. 키는 title, statement, input_spec, output_spec, starter_code.",
    "입출력이 없는 문제라면 input_spec 과 output_spec 은 null 로 둔다.",

    // 아래 두 덩어리는 도전 문제에만 붙는다. 보통 문제 프롬프트는 실험에서
    // 목록 밖으로 새지 않았다 — 새는 건 어렵게 만들라는 압력이 걸릴 때다.
    // 필요 없는 곳에 붙이면 프롬프트만 길어지고 생성도 느려진다.

    // 안 고른 개념을 이름으로 나열해 막는다. 전부 고른 사람에게는 나열할 게
    // 없으니 이 덩어리도 없다.
    ...(input.hard && banned.length
      ? [
          `학습자가 아직 배우지 않은 개념은 다음과 같다: ${banned.join(", ")}.`,
          "이 개념에 해당하는 문법과 내장 함수는 문제에도 정답에도 한 번도 쓰지 마라. 이것이 필요한 문제라면 그 문제를 버리고 다른 문제를 내라.",
        ]
      : []),

    ...(input.hard
      ? [
          "",
          "이 문제는 도전 문제다. 아래를 모두 만족해야 한다.",
          `고른 개념 중 최소 ${HARD_MIN_CONCEPTS}개를 한 문제 안에서 엮는다. 개념 하나만 알면 풀리는 문제는 내지 마라.`,
          "답에 이르는 데 여러 단계가 필요하게 한다. 입력을 한 번 훑어 바로 답이 나오는 문제는 내지 마라.",
          "곧바로 떠오르는 방법으로는 놓치는 경우가 하나 있어야 한다. 그 경우를 지문에 숨기지 말고 입력 조건으로 분명히 적는다.",
          "solution_code 가 주석을 빼고 열 줄 안에 끝나면 너무 쉬운 것이다. 그런 문제는 버리고 다시 만들어라.",
          "어렵게 만드는 방법은 배우지 않은 개념을 끌어오는 게 아니라 아는 개념을 깊이 쓰는 것이다.",
          "정답 코드를 다 쓴 뒤 한 줄씩 훑으며 배우지 않은 개념이 섞였는지 확인하라. 하나라도 있으면 그 문제를 버리고 처음부터 다시 만들어라.",
        ]
      : []),
  ].join("\n");

  const shape: Record<string, FieldType> = {
    title: "string",
    statement: "string",
    input_spec: "string | null",
    output_spec: "string | null",
    starter_code: "string",
  };

  if (verifiable) {
    shape.solution_code = "string";
    shape.examples = {
      array: {
        // 입력이 없는 문제도 있어 빈 문자열을 허용한다. "string" 으로 두면
        // 멀쩡한 응답을 형식 오류로 걷어차고 재시도까지 태운다.
        input: "string?",
        // 출력도 같다. 아무것도 출력하지 않는 것이 정답인 경계가 있다 —
        // "목록이 비면 아무것도 출력하지 않는다" 같은 문제다. 예제 하나를
        // 예외 갈래로 만들라고 시킨 뒤로 이 경우가 자주 온다. 걷어차면 3분짜리
        // 생성이 재시도로 6분이 되고, 그 사이 토큰과 시간 한도가 다 위태로워진다.
        expected_output: "string?",
        explanation: "string | null",
      },
    };
  }

  let parsed: Record<string, unknown>;
  try {
    parsed = await askModel(provider, {
      system:
        "너는 코딩 학습 문제 출제자다. 학습자가 배운 개념만 써서 풀 수 있는 문제를 낸다. JSON 으로만 답한다.",
      prompt,
      shape,
    });
  } catch (error) {
    if (error instanceof ModelError) return { id: null, error: error.message };
    throw error;
  }

  const text = (key: string) =>
    typeof parsed[key] === "string" && parsed[key] ? (parsed[key] as string) : null;

  // 실행으로 확인한 예제만 남는다. 확인하지 못하면 예제도 정답도 없이 문제만
  // 저장한다 — 여기서 막으면 실행 서버가 잠깐 죽었을 때 문제 만들기 자체가
  // 멈춘다.
  const examples = verifiable
    ? await verifyExamples(
        input.languageCode,
        text("solution_code"),
        parsed.examples,
      )
    : null;

  const { data: saved, error: saveError } = await insforge.database
    .from("problems")
    .insert([
      {
        user_id: userId,
        language_code: input.languageCode,
        source: "generated",
        llm_model: provider.model,
        hard: input.hard,
        title: text("title") ?? `${language} 연습 문제`,
        statement: text("statement") ?? "",
        input_spec: text("input_spec"),
        output_spec: text("output_spec"),
        starter_code: spaceOut(text("starter_code") ?? ""),
        // 확인된 예제가 있을 때만 정답도 함께 남긴다. 6단계에서 "정답 보기" 로
        // 내보일 글이라, 확인 못 한 코드를 정답이라는 이름으로 두면 안 된다.
        solution_code: examples ? text("solution_code") : null,
        examples,
      },
    ])
    .select("id")
    .single();

  // 풀이 화면은 저장된 id 로 여니 저장 실패는 곧 생성 실패다.
  const problemId = (saved as { id: string } | null)?.id ?? null;
  if (!problemId) {
    // 이유는 로그에만 남긴다. 여기까지 오는 데 도전 문제는 몇 분이 걸리는데,
    // 사유를 버리면 무엇 때문에 그 시간을 날렸는지 알 길이 없다. 사용자에게는
    // DB 사정을 그대로 보여주지 않는다.
    console.error("[generateProblem] 저장 실패:", saveError);
    return { id: null, error: "문제를 저장하지 못했습니다. 다시 시도해 주세요." };
  }

  await insforge.database.from("problem_concepts").insert(
    input.conceptIds.map((conceptId) => ({
      problem_id: problemId,
      concept_id: conceptId,
      user_id: userId,
    })),
  );

  return { id: problemId, error: null };
}
