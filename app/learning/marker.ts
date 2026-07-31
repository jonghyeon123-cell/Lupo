// 튜터가 흐름을 알리려고 내보내는 표식. 사용자가 대화에 쓸 일이 없는 모양으로
// 잡았다. 화면에는 절대 보이면 안 된다.
//
// 설명을 마치고 연습으로 넘어갈 때. 화면이 이걸 보면 연습 문제를 만들어 온다.
export const EXERCISE = "[[EXERCISE]]";
// 개념을 끝맺을 때. 화면이 이걸 보면 "다음으로 넘어갈까요?" 버튼을 띄운다.
export const LESSON_END = "[[LESSON_END]]";

const ALL = [EXERCISE, LESSON_END];

// 흘러오는 글에서 표식을 걷어낸다.
//
// 조각 경계 문제: 표식은 두 조각에 걸쳐 올 수 있다.
//   조각 1: "...해보세요. [[EXER"
//   조각 2: "CISE]]"
// 조각마다 검사하면 못 잡고 화면에 "[[EXER" 이 그대로 보인다.
//
// 그래서 조각이 아니라 "지금까지 모인 글 전체" 를 넘겨 받는다. 그러면 표식이
// 쪼개져 오는 일 자체가 사라진다. 다만 아직 뒷부분이 안 온 순간에는 앞부분이
// 꼬리에 걸려 있으므로, 꼬리가 어떤 표식의 앞부분이면 그것도 잘라 낸다.
export function stripMarkers(text: string): {
  body: string;
  exercise: boolean;
  complete: boolean;
} {
  let body = text;

  // 온전히 도착한 표식을 먼저 뺀다. 표식은 한 번만 나오는 것이 규칙이지만
  // 모델이 두 번 적어도 화면에 새지 않게 전부 지운다.
  const found = new Set<string>();
  for (const marker of ALL) {
    if (body.includes(marker)) {
      found.add(marker);
      body = body.split(marker).join("");
    }
  }

  // 꼬리에 걸린 미완성 표식. 긴 것부터 봐야 한다 — 짧은 것부터 보면 "[" 하나에
  // 먼저 걸려 더 긴 일치를 놓친다.
  outer: for (const marker of ALL) {
    for (let n = marker.length - 1; n > 0; n--) {
      if (body.endsWith(marker.slice(0, n))) {
        body = body.slice(0, body.length - n);
        break outer;
      }
    }
  }

  return {
    body,
    exercise: found.has(EXERCISE),
    complete: found.has(LESSON_END),
  };
}
