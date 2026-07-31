// learning_messages.payload 에 담기는 것들. 표는 append-only 라 같은 줄을
// 고치지 않고 새 줄로 쌓는다(2단계 결정). 그래서 한 연습 문제는 세 줄이 된다.
//   tutor  payload.problem  연습 문제
//   user   payload.code     학습자가 낸 코드
//   tutor  payload.grade    채점 결과
//
// 칸 모양을 problems 표에 맞춰 둔다. 그래야 "학습 기록에 저장" 이 옮겨 담는
// 일이 되고, 저장한 문제를 /solve/[id] 에서 그대로 다시 풀 수 있다.
export type Exercise = {
  title: string;
  statement: string;
  input_spec: string | null;
  output_spec: string | null;
  starter_code: string;
};

// 채점 결과 모양은 /solve 와 같다. 같은 함수가 만들기 때문이다.
export type { Grade } from "@/app/lib/grade";
import type { Grade } from "@/app/lib/grade";

export type LearningPayload = {
  problem?: Exercise;
  code?: string;
  grade?: Grade;
  // code / grade 줄이 어느 문제 줄에 속하는지. 표가 append-only 라 문제 줄을
  // 고칠 수 없어서, 뒤에 쌓이는 줄이 자기가 붙을 자리를 들고 있어야 한다.
  // 이 값이 있는 줄은 말풍선으로 그리지 않고 그 문제 상자 안으로 들어간다.
  problemMessageId?: string;
  // 개념을 끝맺었다는 표시. 새로고침해도 완료 버튼이 다시 뜨는 근거다.
  complete?: boolean;
  // 저장한 뒤의 problems.id. 있으면 /solve/[id] 로 가는 링크를 띄우고
  // 저장 버튼을 감춘다.
  savedProblemId?: string;
};

// payload 는 DB 에서 unknown 으로 온다. 한 곳에서만 좁혀 쓴다.
export function readPayload(value: unknown): LearningPayload {
  return (value ?? {}) as LearningPayload;
}

// 문제 줄에 딸린 줄들(낸 코드, 채점 결과, 저장한 문제 id)을 문제 줄 id 로 묶는다.
// 표가 append-only 라 같은 문제를 여러 번 채점하면 줄이 계속 쌓이는데, 화면에는
// 마지막 것만 보여야 한다. 시각순으로 들어온 목록을 앞에서부터 덮어쓰므로
// 마지막 코드와 마지막 결과가 남는다.
export type ProblemExtras = {
  code?: string;
  grade?: Grade;
  savedProblemId?: string;
};

export function groupByProblem(
  messages: { id: string; payload: unknown }[],
): Map<string, ProblemExtras> {
  const grouped = new Map<string, ProblemExtras>();

  for (const message of messages) {
    const payload = readPayload(message.payload);
    if (!payload.problemMessageId) continue;

    const slot = grouped.get(payload.problemMessageId) ?? {};
    // 빈 문자열도 낸 코드다. undefined 만 걸러낸다.
    if (payload.code !== undefined) slot.code = payload.code;
    if (payload.grade) slot.grade = payload.grade;
    if (payload.savedProblemId) slot.savedProblemId = payload.savedProblemId;
    grouped.set(payload.problemMessageId, slot);
  }

  return grouped;
}
