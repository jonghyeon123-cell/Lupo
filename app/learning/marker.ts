// 튜터가 설명을 끝맺을 때 내보내는 표식. 사용자가 대화에 쓸 일이 없는 모양으로
// 잡았다. 화면에는 절대 보이면 안 되고, 이 표식이 오면 "다음 개념으로
// 넘어갈까요?" 버튼이 뜬다.
export const LESSON_END = "[[LESSON_END]]";

// 흘러오는 글에서 표식을 걷어낸다.
//
// 조각 경계 문제: 표식은 두 조각에 걸쳐 올 수 있다.
//   조각 1: "...해보세요. [[LESSON"
//   조각 2: "_END]]"
// 조각마다 검사하면 못 잡고 화면에 "[[LESSON" 이 그대로 보인다.
//
// 그래서 조각이 아니라 "지금까지 모인 글 전체" 를 넘겨 받는다. 그러면 표식이
// 쪼개져 오는 일 자체가 사라진다. 다만 아직 뒷부분이 안 온 순간에는 앞부분이
// 꼬리에 걸려 있으므로, 꼬리가 표식의 앞부분이면 그것도 잘라 낸다.
export function stripLessonEnd(text: string): {
  body: string;
  complete: boolean;
} {
  const at = text.indexOf(LESSON_END);
  if (at >= 0) return { body: text.slice(0, at), complete: true };

  // 표식이 다 오지 않았다. 꼬리가 표식의 앞부분인지 긴 것부터 본다.
  // 짧은 것부터 보면 "[" 하나에 먼저 걸려 더 긴 일치를 놓친다.
  for (let n = LESSON_END.length - 1; n > 0; n--) {
    if (text.endsWith(LESSON_END.slice(0, n)))
      return { body: text.slice(0, text.length - n), complete: false };
  }

  return { body: text, complete: false };
}
