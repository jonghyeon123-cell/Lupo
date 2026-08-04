// 모의 테스트용 코드 실행 클라이언트. Piston 의 인터랙티브 WebSocket API 를 쓴다.
//
// 채점(GRADING_API_KEY)은 모델이 코드를 읽고 결과를 추론하는 방식이라 실제
// 런타임 에러를 잡지 못한다. 여기서는 코드를 진짜 실행하고, input() 을 만난
// 그 자리에서 타이핑해 넣는다.
//
// ponytail: 브라우저에서 Piston(localhost:2000)으로 바로 붙는다. 로컬 개발
// 전용이다. 배포하려면 Next.js 서버를 거치는 WebSocket 프록시로 바꿔야 한다
// (Piston 을 외부에 노출하면 누구나 임의 코드를 실행할 수 있다). 지금은 범위 밖.

import type { LanguageCode } from "@/app/lib/insforge/types";
import {
  pistonFileName,
  pistonLanguage,
  versionLoader,
  type Runtime,
} from "@/app/lib/piston-runtime";

// Piston 은 CORS 헤더를 주지 않아 브라우저에서 localhost:2000 을 직접 fetch 하면
// 막힌다. next.config.ts 의 rewrite 로 같은 출처를 거친다.
const RUNTIMES_URL = "/piston/runtimes";
// WebSocket 은 CORS 대상이 아니라 바로 붙는다.
const WS_URL = "ws://localhost:2000/api/v2/connect";

// 조회 주소와 실패 문구만 이쪽 사정이다. 별칭 병합과 캐시 규칙은 서버 쪽과
// 같아야 하므로 piston-runtime.ts 가 갖는다.
const loadVersions = versionLoader(async () => {
  try {
    const response = await fetch(RUNTIMES_URL, { cache: "no-store" });
    if (!response.ok) throw new Error(String(response.status));
    return (await response.json()) as Runtime[];
  } catch {
    throw new Error(
      "실행 서버에 연결하지 못했습니다. npm run piston 으로 띄워 주세요.",
    );
  }
});

export type RunHandle = {
  sendStdin: (line: string) => void;
  close: () => void;
};

export async function runInteractive(
  input: { languageCode: LanguageCode; code: string },
  on: {
    // stage 는 "compile" | "run". 컴파일이 깨지면 run 은 아예 오지 않는다.
    stage: (stage: string) => void;
    data: (stream: string, text: string) => void;
    exit: (stage: string, code: number | null, signal: string | null) => void;
    error: (message: string) => void;
  },
): Promise<RunHandle> {
  const language = pistonLanguage[input.languageCode];
  if (!language) throw new Error(`지원하지 않는 언어입니다: ${input.languageCode}`);

  const version = (await loadVersions()).get(language);
  if (!version)
    throw new Error(
      `실행 서버에 ${language} 런타임이 없습니다. npm run piston:setup 을 실행해 주세요.`,
    );

  const socket = new WebSocket(WS_URL);
  // exit 을 받고 우리가 닫는 게 정상 흐름이다. 그 전에 끊기면 사고다.
  let finished = false;

  socket.addEventListener("open", () => {
    socket.send(
      JSON.stringify({
        type: "init",
        language,
        version,
        files: [{ name: pistonFileName[input.languageCode], content: input.code }],
      }),
    );
  });

  socket.addEventListener("message", (event) => {
    const message = JSON.parse(event.data as string) as {
      type: string;
      stage?: string;
      stream?: string;
      data?: string;
      code?: number | null;
      signal?: string | null;
      message?: string;
    };

    switch (message.type) {
      // runtime 은 어떤 런타임이 잡혔는지 알려주는 참고용이라 흘려보낸다.
      case "runtime":
        break;
      case "stage":
        on.stage(message.stage ?? "");
        break;
      case "data":
        on.data(message.stream ?? "stdout", message.data ?? "");
        break;
      case "exit":
        // 컴파일 실패면 여기서 끝난다. 성공이면 run 단계 exit 이 한 번 더 온다.
        if (message.stage === "run" || message.code !== 0) finished = true;
        on.exit(message.stage ?? "", message.code ?? null, message.signal ?? null);
        break;
      case "error":
        finished = true;
        on.error(message.message ?? "실행 서버가 에러를 반환했습니다.");
        break;
    }
  });

  socket.addEventListener("error", () => {
    if (!finished) on.error("실행 서버와의 연결이 끊어졌습니다.");
  });

  socket.addEventListener("close", () => {
    if (!finished) {
      finished = true;
      on.error("실행 서버가 연결을 닫았습니다.");
    }
  });

  return {
    sendStdin: (line) => {
      if (socket.readyState === WebSocket.OPEN)
        socket.send(JSON.stringify({ type: "data", stream: "stdin", data: line }));
    },
    close: () => {
      finished = true;
      socket.close();
    },
  };
}
