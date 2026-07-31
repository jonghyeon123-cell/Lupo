import { buildCurriculum } from "@/app/learning/curriculum";
import { stripLessonEnd } from "@/app/learning/marker";
import { OPENING_TURN, tutorSystemPrompt } from "@/app/learning/prompt";
import { createInsforgeAdminClient } from "@/app/lib/insforge/admin";
import {
  createInsforgeServerClient,
  getCurrentUser,
} from "@/app/lib/insforge/server";
import type { Concept, LearningMessage } from "@/app/lib/insforge/types";
import { languageLabel } from "@/app/lib/languages";
import { LEARNING, ModelError, streamModel, type ChatTurn } from "@/app/lib/model";

// 튜터 대화. 서버 액션이 아니라 라우트 핸들러인 이유는 글자를 흘려보내야 하기
// 때문이다. 서버 액션은 값을 한 번에 돌려주는 모양이다.
//
// 두 가지 일을 한다. message 가 있으면 대화, 없으면 개념 첫 설명(열기)이다.
// 한 라우트에 둔 이유: 관문(로그인, 개념 확인, 잠금, 횟수 제한)이 완전히 같다.
// 나누면 그 관문이 두 벌이 되고 한쪽만 고쳐질 수 있다.

// 한 번에 보낼 수 있는 글 길이. 모델 입력 비용이 글 길이에 비례하므로 상한을 둔다.
const MAX_MESSAGE = 2000;
// 모델에 다시 보낼 지난 대화 수. 대화가 길어질수록 매 요청의 입력이 불어나
// 비용이 제곱으로 늘어난다. 여기서 끊는다.
// ponytail: 오래된 것을 그냥 버린다. 요약해서 넣으면 앞 이야기를 더 기억하지만
// 요약을 만드는 호출이 또 필요하다. 대화가 이 한도에 닿는 일이 잦아지면 그때.
const MAX_HISTORY = 30;
// 1분에 보낼 수 있는 횟수. 로그인한 사용자가 이 엔드포인트를 반복 호출하면
// 그대로 요금이 나간다. 인증만으로는 그걸 막지 못한다.
const MAX_PER_MINUTE = 12;

function bad(message: string, status: number) {
  return Response.json({ error: message }, { status });
}

export async function POST(request: Request) {
  // 로그인 확인이 첫 관문이다. 이게 없으면 아무나 모델을 부를 수 있고 요금은
  // 우리가 낸다.
  const user = await getCurrentUser();
  if (!user) return bad("로그인이 필요합니다.", 401);

  if (!LEARNING.apiKey)
    return bad("LEARNING_API_KEY 가 설정되지 않았습니다.", 500);

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return bad("요청 형식이 잘못됐습니다.", 400);
  }

  const { conceptId, message } = (body ?? {}) as {
    conceptId?: unknown;
    message?: unknown;
  };

  if (typeof conceptId !== "string" || !conceptId)
    return bad("개념을 찾지 못했습니다.", 400);

  // message 없음 = 개념을 열며 첫 설명을 받는다.
  const opening = message === undefined || message === null;

  if (!opening) {
    if (typeof message !== "string" || !message.trim())
      return bad("보낼 내용이 비어 있습니다.", 400);
    if (message.length > MAX_MESSAGE)
      return bad(`한 번에 ${MAX_MESSAGE}자까지 보낼 수 있습니다.`, 400);
  }

  const insforge = await createInsforgeServerClient();

  // 개념이 정말 존재하는지, 그리고 어느 언어인지 DB 에서 읽는다. 클라이언트가
  // 보낸 값으로 프롬프트를 만들지 않는다.
  const { data: conceptRows } = await insforge.database
    .from("concepts")
    .select("*")
    .eq("id", conceptId)
    .limit(1);

  const concept = (conceptRows as Concept[] | null)?.[0];
  if (!concept) return bad("개념을 찾지 못했습니다.", 404);

  // 잠긴 개념으로는 대화할 수 없다. 잠금 규칙을 여기서 다시 쓰지 않고
  // 화면과 같은 함수를 쓴다 — 규칙이 두 곳에 갈라지면 한쪽만 고쳐진다.
  const [{ data: siblingRows }, { data: learnedRows }] = await Promise.all([
    insforge.database
      .from("concepts")
      .select("*")
      .eq("language_code", concept.language_code)
      .order("sort_order"),
    insforge.database
      .from("user_concepts")
      .select("concept_id")
      .eq("status", "learned"),
  ]);

  const siblings = (siblingRows ?? []) as Concept[];
  const learnedIds = new Set(
    ((learnedRows ?? []) as { concept_id: string }[]).map(
      (row) => row.concept_id,
    ),
  );

  const { openableIds } = buildCurriculum(siblings, learnedIds);

  if (!openableIds.has(concept.id))
    return bad("아직 열리지 않은 개념입니다.", 403);

  // 분당 횟수 제한. learning_messages 를 그대로 세므로 따로 저장할 곳이 없다.
  const since = new Date(Date.now() - 60_000).toISOString();
  const { data: recent } = await insforge.database
    .from("learning_messages")
    .select("id")
    .eq("role", "user")
    .gte("created_at", since);

  if ((recent ?? []).length >= MAX_PER_MINUTE)
    return bad("잠시 후 다시 시도해 주세요.", 429);

  // 이 개념의 지난 대화. RLS 가 본인 행만 돌려주므로 user_id 조건을 걸지 않는다.
  const { data: historyRows } = await insforge.database
    .from("learning_messages")
    .select("role, content")
    .eq("concept_id", concept.id)
    .order("created_at");

  const stored = ((historyRows ?? []) as Pick<
    LearningMessage,
    "role" | "content"
  >[]).filter((row) => row.content);

  // 첫 설명은 대화가 비어 있을 때만 보낸다. 이미 있는데 또 부르면 같은 설명이
  // 두 번 쌓인다. 화면은 비어 있을 때만 부르지만 여기서도 막는다.
  if (opening && stored.length > 0)
    return bad("이미 대화가 시작된 개념입니다.", 409);

  // 캐시된 첫 설명. 있으면 모델을 아예 부르지 않는다.
  // 사람마다 새로 만들면 같은 설명을 사용자 수만큼 만드는 셈이다.
  const cached = opening ? (concept.description_ko?.trim() ?? "") : "";

  const history = stored.slice(-MAX_HISTORY).map<ChatTurn>((row) => ({
    role: row.role === "tutor" ? "assistant" : "user",
    content: row.content,
  }));

  const turns: ChatTurn[] = [
    {
      role: "system",
      content: tutorSystemPrompt({
        concept,
        language: languageLabel(concept.language_code),
        // 이미 끝낸 개념이면 복습이다. 끝맺기 지시를 넣지 않아 표식이 오지
        // 않고, 따라서 버튼도 뜨지 않는다.
        review: learnedIds.has(concept.id),
        // 첫 설명은 모든 사용자가 같은 것을 본다(공용 캐시). 그래서 이 사람이
        // 무엇을 배웠는지가 아니라 커리큘럼 순서상 앞선 개념 전부를 넘긴다.
        // 순서를 강제하므로 여기 도달한 사람은 보통 앞을 다 배운 상태다.
        // 대화는 캐시하지 않으니 실제로 배운 것만 넘겨 정확하게 간다.
        priorNames: siblings
          .filter(
            (row) =>
              row.sort_order < concept.sort_order &&
              (opening || learnedIds.has(row.id)),
          )
          .map((row) => row.name_ko),
      }),
    },
    ...history,
    { role: "user", content: opening ? OPENING_TURN : (message as string) },
  ];

  // 사용자 글은 모델을 부르기 전에 저장한다. 스트림이 중간에 끊겨도 질문은
  // 남아야 한다. 저장이 실패하면 대화가 어긋나므로 여기서 멈춘다.
  // 첫 설명에는 사용자 글이 없으므로 건너뛴다.
  if (!opening) {
    const { error: saveError } = await insforge.database
      .from("learning_messages")
      .insert([
        {
          user_id: user.id,
          concept_id: concept.id,
          role: "user",
          content: message as string,
        },
      ]);

    if (saveError) return bad("대화를 저장하지 못했습니다.", 500);
  }

  const encoder = new TextEncoder();
  let answer = "";

  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      try {
        if (cached) {
          // 캐시가 있으면 모델을 부르지 않고 그대로 내보낸다. 한 번에 보내도
          // 받는 쪽 코드는 같다 — 조각이 하나뿐인 스트림이다.
          answer = cached;
          controller.enqueue(encoder.encode(cached));
        } else {
          for await (const piece of streamModel(LEARNING, turns)) {
            answer += piece;
            controller.enqueue(encoder.encode(piece));
          }
        }
      } catch (error) {
        // 첫 바이트가 이미 나갔으면 상태 코드를 바꿀 수 없다. 그래서 오류를
        // 글로 흘려보내 화면에 남긴다. 내부 사정은 감추고 우리 문구만 쓴다.
        const text =
          error instanceof ModelError
            ? `\n\n(${error.message})`
            : "\n\n(답을 받지 못했습니다. 다시 시도해 주세요.)";
        answer += text;
        controller.enqueue(encoder.encode(text));
        console.error("[learning/chat] 스트림 실패:", error);
      } finally {
        controller.close();

        // 끊긴 자리까지라도 저장한다. 잘린 설명이 아무것도 없는 것보다 낫고,
        // 다시 물어보면 이어갈 수 있다.
        //
        // 표식은 저장 전에 걷어낸다. 남겨 두면 다음 요청의 지난 대화에 섞여
        // 들어가 모델이 그걸 흉내내며 아무 때나 끝맺으려 한다.
        // 대신 payload 에 표시를 남겨, 새로고침해도 버튼이 다시 뜨게 한다.
        const { body, complete } = stripLessonEnd(answer);

        if (body.trim()) {
          await insforge.database.from("learning_messages").insert([
            {
              user_id: user.id,
              concept_id: concept.id,
              role: "tutor",
              content: body,
              payload: complete ? { complete: true } : null,
            },
          ]);

          // 새로 만든 첫 설명을 공용 칸에 남긴다. 다음 사용자는 모델을 안 부른다.
          // concepts 는 카탈로그라 사용자 권한으로는 못 써서 관리자 키로만 된다.
          // 실패해도 삼킨다 — 캐시를 못 채워도 대화는 이미 성공했다.
          if (opening && !cached) await cacheExplanation(concept.id, body);
        }
      }
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/plain; charset=utf-8",
      // 중간 캐시가 스트림을 모아 두면 흘려보내는 의미가 없다.
      "Cache-Control": "no-store, no-transform",
    },
  });
}

// 첫 설명을 concepts.description_ko 에 채운다.
// ponytail: 두 사람이 같은 개념을 동시에 처음 열면 둘 다 만들어 나중 것이
// 덮어쓴다. 개념 하나에 한 번 생길 수 있는 일이라 잠금을 걸지 않는다.
// 문제가 되면 WHERE description_ko IS NULL 을 붙여 먼저 쓴 쪽만 남기면 된다.
async function cacheExplanation(conceptId: string, text: string) {
  const admin = createInsforgeAdminClient();
  if (!admin) return;

  const { error } = await admin.database
    .from("concepts")
    .update({ description_ko: text })
    .eq("id", conceptId);

  if (error) console.error("[learning/chat] 첫 설명 캐시 실패:", error);
}
