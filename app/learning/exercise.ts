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

export type Grade = {
  passed: boolean;
  output: string;
  feedback: string;
};

export type LearningPayload = {
  problem?: Exercise;
  code?: string;
  grade?: Grade;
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
