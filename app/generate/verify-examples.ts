// 모델이 만든 정답 코드와 예제를 실행으로 확인한다.
//
// actions.ts 가 아니라 여기 있는 이유: 저 파일은 "use server" 라서 무엇을
// 내보내든 클라이언트가 부를 수 있는 엔드포인트가 된다. 임의의 코드와 입력을
// 받아 실행하는 함수를 그렇게 열어 둘 수는 없다. 여기 두면 서버 안에서만
// 불리고, 따로 확인해 보기도 쉽다.

import type { LanguageCode, ProblemExample } from "@/app/lib/insforge/types";
import { runOnce } from "@/app/lib/piston-server";

// 예제는 두 세트만 쓴다. 모델이 더 보내오면 앞에서 자른다 — 예제 하나가
// 실행 한 번이고, 그게 그대로 생성 시간이다.
export const MAX_EXAMPLES = 2;

// 줄 끝 공백과 마지막 개행은 사람이 보기에 같은 출력이다. 모델이 마지막 개행
// 하나를 빠뜨렸다고 멀쩡한 예제를 버리지는 않는다.
function normalize(text: string) {
  return text.replace(/\r\n/g, "\n").trimEnd();
}

// 정답 코드를 예제 입력으로 실제로 돌려 보고, 모델이 적어 낸 예상 출력과 맞는지
// 본다. 맞으면 실행 결과 쪽을 예제 출력으로 삼는다. 학습자에게 보이는 값은
// 모델의 짐작이 아니라 실행된 값이어야 한다.
//
// 하나라도 어긋나면 통째로 버린다(null). 어긋났다는 건 정답 코드와 모델의 이해
// 둘 중 하나가 틀렸다는 뜻이고, 어느 쪽이든 나머지 예제도 믿을 근거가 없다.
//
// 실행 서버가 꺼져 있어도 여기서 null 이 나올 뿐, 부르는 쪽의 문제 생성은
// 그대로 이어진다.
export async function verifyExamples(
  languageCode: LanguageCode,
  solutionCode: string | null,
  raw: unknown,
): Promise<ProblemExample[] | null> {
  if (!solutionCode || !Array.isArray(raw)) return null;

  // 모양은 askModel 의 shape 검사가 이미 봤다. 여기서 다시 훑지 않는다.
  const asked = raw.slice(0, MAX_EXAMPLES) as {
    input: string;
    expected_output: string;
    explanation: string | null;
  }[];

  // 예제마다 한 번씩 돌린다. 차례로 기다릴 이유가 없어 같이 보낸다.
  const runs = await Promise.all(
    asked.map((item) =>
      runOnce({ languageCode, code: solutionCode, stdin: item.input }),
    ),
  );

  const examples: ProblemExample[] = [];

  for (const [index, result] of runs.entries()) {
    if (!result.ok) {
      console.error(`[verifyExamples] 예제 ${index} 실행 실패: ${result.reason}`);
      return null;
    }

    const actual = normalize(result.stdout);
    const expected = normalize(asked[index].expected_output);

    if (actual !== expected) {
      // 어느 쪽이 어떻게 다른지 남긴다. 이게 없으면 예제가 사라진 문제를
      // 나중에 들여다봐도 정답 코드가 틀린 건지 모델이 잘못 적은 건지 모른다.
      console.error(
        `[verifyExamples] 예제 ${index} 출력 불일치. 실행: ${JSON.stringify(actual.slice(0, 100))} / 모델: ${JSON.stringify(expected.slice(0, 100))}`,
      );
      return null;
    }

    examples.push({
      input: asked[index].input,
      output: actual,
      explanation: asked[index].explanation ?? null,
    });
  }

  return examples;
}
