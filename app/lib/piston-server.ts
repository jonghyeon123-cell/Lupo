// 서버에서 코드를 한 번 실행하고 결과만 받아 오는 모듈.
//
// 쓰는 곳은 문제 생성이다. 모델이 만든 정답 코드를 예제 입력으로 실제로 돌려
// 보고, 모델이 적어 낸 예상 출력과 맞는지 확인한다. 모델이 지어낸 출력을 그대로
// 예제라고 내보내지 않기 위해서다.
//
// 모의 테스트(app/lib/piston.ts)와 갈라지는 이유:
//   - 저기는 브라우저가 WebSocket 으로 붙어 사용자가 입력을 타이핑한다.
//   - 여기는 서버가 stdin 을 통째로 넘기고 결과만 받으므로 REST 한 번이면 된다.
// 이름 규칙만 piston-runtime.ts 에서 함께 쓴다.
//
// 서버 액션에서만 들여온다.
//
// 보안: 이 모듈을 라우트 핸들러로 열어 클라이언트가 준 코드를 그대로 실행하면
// 안 된다. 그 순간 누구나 우리 서버를 통해 임의 코드를 돌릴 수 있는 통로가
// 열린다. 실행할 코드는 우리가 부른 모델이 만든 것이어야 한다.

import type { LanguageCode } from "@/app/lib/insforge/types";
import {
  pistonFileName,
  pistonLanguage,
  versionLoader,
  type Runtime,
} from "@/app/lib/piston-runtime";

// 서버끼리의 통신이라 CORS 도 rewrite 도 필요 없다. 주소는 배포처마다 다르므로
// 환경변수로 받는다. 로컬 기본값은 docker-compose.yml 이 띄우는 컨테이너다.
//
// 보안: 이 값은 운영자만 정한다. 요청에서 받은 값을 여기 넣으면 우리 서버가
// 아무 주소나 대신 찔러 주는 도구가 된다(SSRF).
const PISTON_URL = process.env.PISTON_URL ?? "http://localhost:2000";

// 실행 한도. 모의 테스트는 사용자가 타이핑하는 시간까지 벽시계에 쌓이므로
// docker-compose 에서 5분으로 잡아 뒀지만, 여기서는 기다릴 사람이 없다.
// 요청마다 한도를 실어 보내 그 기본값을 덮어쓴다. 이 값이 없으면 모델이 만든
// 무한 루프 하나에 문제 생성이 5분을 매달린다.
const RUN_TIMEOUT = 5000;
const RUN_CPU_TIME = 5000;
const COMPILE_TIMEOUT = 10000;

// Piston 이 아예 답을 안 줄 때를 대비한 바깥 울타리. 위 한도의 합보다 넉넉히
// 둔다 — 컴파일과 실행 사이에 큐에서 기다리는 시간이 있다.
const FETCH_TIMEOUT = 25000;

// 이보다 긴 출력은 예제로 쓸 수 없다고 본다. 잘라서 저장하면 "검증된 정답"
// 이라는 이름으로 반쪽짜리 출력이 남는다. 그럴 바에는 예제를 버린다.
const OUTPUT_LIMIT = 4000;

// 서버 로그에 남길 길이. 컴파일 에러는 수십 줄이 나오기도 한다.
const REASON_LIMIT = 500;

// 성공은 stdout 하나면 충분하다. 실패는 이유가 여럿이지만 부르는 쪽의 처리는
// 하나다 — 예제와 정답을 버리고 문제만 저장한다. 그래서 갈래를 늘리지 않고
// 사람이 읽을 이유 한 줄로 모은다. 이 문장은 서버 로그용이고 화면에 그대로
// 내보내지 않는다(내부 사정이 사용자에게 갈 이유가 없다).
export type RunResult =
  | { ok: true; stdout: string }
  | { ok: false; reason: string };

type ExecuteStage = {
  stdout?: string;
  stderr?: string;
  code?: number | null;
  signal?: string | null;
};

type ExecuteResponse = {
  compile?: ExecuteStage;
  run?: ExecuteStage;
};

// 주소와 타임아웃만 이쪽 사정이다. 별칭 병합과 캐시 규칙은 브라우저 쪽과
// 같아야 하므로 piston-runtime.ts 가 갖는다.
const loadVersions = versionLoader(async () => {
  const response = await fetch(`${PISTON_URL}/api/v2/runtimes`, {
    cache: "no-store",
    signal: AbortSignal.timeout(FETCH_TIMEOUT),
  });
  if (!response.ok) throw new Error(`runtimes ${response.status}`);

  return (await response.json()) as Runtime[];
});

function short(text: string) {
  return text.trim().slice(0, REASON_LIMIT);
}

// Node 의 fetch 는 붙지 못하면 "fetch failed" 한 마디만 남기고 진짜 이유
// (ECONNREFUSED, ENOTFOUND, 타임아웃)를 cause 에 숨긴다. 그 한 마디만 로그에
// 남으면 주소가 틀린 건지 서버가 죽은 건지 구분할 수 없다.
function describe(error: unknown) {
  if (!(error instanceof Error)) return "알 수 없음";
  const cause = error.cause;
  return cause instanceof Error ? `${error.message} (${cause.message})` : error.message;
}

// 코드를 한 번 실행한다. 던지지 않는다 — 실행 서버가 꺼져 있어도 문제 생성은
// 계속돼야 하므로, 부르는 쪽이 try 로 감싸는 것을 잊어도 무너지지 않게 한다.
//
// stdin 은 넘긴 그대로 전달된다. 마지막 줄에 개행이 필요하면 부르는 쪽이 붙인다
// (scanf 나 input() 은 개행을 만나야 한 줄을 읽어 간다).
export async function runOnce(input: {
  languageCode: LanguageCode;
  code: string;
  stdin: string;
}): Promise<RunResult> {
  const language = pistonLanguage[input.languageCode];
  if (!language)
    return { ok: false, reason: `지원하지 않는 언어: ${input.languageCode}` };

  let version: string | undefined;
  try {
    version = (await loadVersions()).get(language);
  } catch (error) {
    // 실행 서버가 꺼져 있거나 아직 안 떴다. 배포 환경에서 Piston 을 붙이지
    // 않았다면 늘 여기로 온다. 그래도 문제 생성 자체는 굴러가야 한다.
    return { ok: false, reason: `실행 서버에 연결하지 못함: ${describe(error)}` };
  }

  if (!version) return { ok: false, reason: `런타임 없음: ${language}` };

  let response: Response;
  try {
    response = await fetch(`${PISTON_URL}/api/v2/execute`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      signal: AbortSignal.timeout(FETCH_TIMEOUT),
      body: JSON.stringify({
        language,
        version,
        files: [
          { name: pistonFileName[input.languageCode], content: input.code },
        ],
        stdin: input.stdin,
        run_timeout: RUN_TIMEOUT,
        run_cpu_time: RUN_CPU_TIME,
        compile_timeout: COMPILE_TIMEOUT,
      }),
    });
  } catch (error) {
    return { ok: false, reason: `실행 요청 실패: ${describe(error)}` };
  }

  if (!response.ok)
    return { ok: false, reason: `실행 서버 응답 ${response.status}` };

  let result: ExecuteResponse;
  try {
    result = (await response.json()) as ExecuteResponse;
  } catch {
    return { ok: false, reason: "실행 서버 응답을 읽지 못함" };
  }

  // 컴파일을 먼저 본다. C 가 컴파일에 실패하면 Piston 은 compile 의 내용을
  // run 에도 그대로 복사해 준다. run 만 보면 "출력이 비었고 종료 코드가 1" 로만
  // 보여서, 로그를 봐도 왜 실패했는지 알 수 없다.
  const compile = result.compile;
  if (compile && compile.code !== 0)
    return {
      ok: false,
      reason: `컴파일 실패: ${short(compile.stderr ?? compile.stdout ?? "")}`,
    };

  const run = result.run;
  if (!run) return { ok: false, reason: "실행 결과가 없음" };

  // 시그널로 죽은 경우. 무한 루프는 CPU 시간 한도에 걸려 SIGKILL 로 온다.
  if (run.signal)
    return { ok: false, reason: `시그널로 종료: ${run.signal}` };

  if (run.code !== 0)
    return {
      ok: false,
      reason: `종료 코드 ${run.code}: ${short(run.stderr ?? "")}`,
    };

  const stdout = run.stdout ?? "";
  if (stdout.length > OUTPUT_LIMIT)
    return { ok: false, reason: `출력이 너무 김: ${stdout.length}자` };

  return { ok: true, stdout };
}
