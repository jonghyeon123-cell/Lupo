// Piston 에 코드를 넘길 때 필요한 이름 규칙. 브라우저(piston.ts)와 서버
// (piston-server.ts)가 같은 규칙을 써야 해서 여기 한 곳에 둔다. 양쪽에 복사해
// 두면 한쪽만 고쳐져서, 같은 코드가 화면에서는 돌고 검증에서는 깨진다.
//
// 실행 방식 자체는 공유하지 않는다. 브라우저는 WebSocket 으로 붙어 입력을
// 주고받아야 하고, 서버는 결과만 받으면 되므로 REST 한 번이면 끝난다.

import type { LanguageCode } from "@/app/lib/insforge/types";

// Piston 의 런타임 이름은 Lupo 의 언어 코드와 다르다.
//   verilog -> iverilog (컴파일은 iverilog, 실행은 vvp. Piston 이 알아서 한다)
//   c       -> gcc 런타임이 language "c" 로 노출한다
export const pistonLanguage: Record<LanguageCode, string> = {
  python: "python",
  c: "c",
  verilog: "iverilog",
};

// 에러 메시지에 이 이름이 그대로 찍히므로 언어별로 맞춰 준다.
// gcc/iverilog 패키지는 넘긴 이름 뒤에 확장자를 덧붙여 컴파일한다. "main.c" 로
// 보내면 main.c.c 가 되어 "main.c.c:5:5: error" 처럼 나오므로 확장자를 뗀다.
// python 은 파일을 그대로 실행해 이름을 손대지 않으니 확장자를 붙여 둔다.
export const pistonFileName: Record<LanguageCode, string> = {
  python: "main.py",
  c: "main",
  verilog: "main",
};

export type Runtime = { language: string; version: string; aliases?: string[] };

// 설치된 패키지에 따라 버전이 달라지므로 하드코딩하지 않고 조회해 쓴다.
// 무엇을 어떻게 조회할지만 부르는 쪽마다 다르다 — 브라우저는 CORS 때문에
// rewrite 를 거쳐야 하고, 서버는 주소로 바로 간다. 그 한 조각만 받고 나머지
// (별칭 병합, 캐시 규칙)는 여기서 한 번만 정한다.
export function versionLoader(fetchRuntimes: () => Promise<Runtime[]>) {
  // 값이 아니라 진행 중인 약속을 들고 있는다. 예제 두 개를 동시에 실행하면 두
  // 갈래가 같이 이 함수를 부르는데, 값만 캐시하면 둘 다 아직 빈 캐시를 보고
  // 같은 조회를 두 번 내보낸다.
  let pending: Promise<Map<string, string>> | null = null;

  return function loadVersions(): Promise<Map<string, string>> {
    if (pending) return pending;

    pending = fetchRuntimes()
      .then((runtimes) => {
        const versions = new Map<string, string>();
        for (const runtime of runtimes) {
          // 별칭도 같이 담는다. verilog 로 찾아도 iverilog 가 잡히게.
          for (const key of [runtime.language, ...(runtime.aliases ?? [])])
            if (!versions.has(key)) versions.set(key, runtime.version);
        }

        // 컨테이너만 뜨고 런타임 설치가 아직 안 된 상태를 굳히면 안 된다.
        // 굳히면 npm run piston:setup 을 끝내도 다시 띄우기 전까지 계속 없다고 한다.
        if (versions.size === 0) pending = null;

        return versions;
      })
      .catch((error: unknown) => {
        // 실패한 약속을 남겨 두면 실행 서버가 살아난 뒤에도 계속 그 실패를 준다.
        pending = null;
        throw error;
      });

    return pending;
  };
}
