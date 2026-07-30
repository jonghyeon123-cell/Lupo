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

// Piston 은 CORS 헤더를 주지 않아 브라우저에서 localhost:2000 을 직접 fetch 하면
// 막힌다. next.config.ts 의 rewrite 로 같은 출처를 거친다.
const RUNTIMES_URL = "/piston/runtimes";
// WebSocket 은 CORS 대상이 아니라 바로 붙는다.
const WS_URL = "ws://localhost:2000/api/v2/connect";

// Piston 의 런타임 이름은 Lupo 의 언어 코드와 다르다.
//   verilog -> iverilog (컴파일은 iverilog, 실행은 vvp. Piston 이 알아서 한다)
//   c       -> gcc 런타임이 language "c" 로 노출한다
const pistonLanguage: Record<LanguageCode, string> = {
  python: "python",
  c: "c",
  verilog: "iverilog",
};

// 에러 메시지에 이 이름이 그대로 찍히므로 언어별로 맞춰 준다.
// gcc/iverilog 패키지는 넘긴 이름 뒤에 확장자를 덧붙여 컴파일한다. "main.c" 로
// 보내면 main.c.c 가 되어 "main.c.c:5:5: error" 처럼 나오므로 확장자를 뗀다.
// python 은 파일을 그대로 실행해 이름을 손대지 않으니 확장자를 붙여 둔다.
const fileName: Record<LanguageCode, string> = {
  python: "main.py",
  c: "main",
  verilog: "main",
};

type Runtime = { language: string; version: string; aliases?: string[] };

// 버전은 설치된 패키지에 따라 달라지므로 하드코딩하지 않고 조회해 쓴다.
// 컨테이너를 다시 띄워도 버전은 그대로라 한 번 읽으면 그대로 재사용한다.
let cachedVersions: Map<string, string> | null = null;

async function loadVersions(): Promise<Map<string, string>> {
  if (cachedVersions) return cachedVersions;

  let runtimes: Runtime[];
  try {
    const response = await fetch(RUNTIMES_URL, { cache: "no-store" });
    if (!response.ok) throw new Error(String(response.status));
    runtimes = await response.json();
  } catch {
    throw new Error(
      "실행 서버에 연결하지 못했습니다. npm run piston 으로 띄워 주세요.",
    );
  }

  const versions = new Map<string, string>();
  for (const runtime of runtimes) {
    // 별칭도 같이 담는다. verilog 로 찾아도 iverilog 가 잡히게.
    for (const key of [runtime.language, ...(runtime.aliases ?? [])])
      if (!versions.has(key)) versions.set(key, runtime.version);
  }

  // 컨테이너만 뜨고 런타임 설치가 아직 안 된 상태를 캐시에 굳히면 안 된다.
  if (versions.size > 0) cachedVersions = versions;

  return versions;
}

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
        files: [{ name: fileName[input.languageCode], content: input.code }],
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
