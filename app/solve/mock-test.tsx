"use client";

import {
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
  type Ref,
} from "react";
import { Terminal as TerminalIcon } from "@phosphor-icons/react/dist/ssr";
import type { FitAddon } from "@xterm/addon-fit";
import type { Terminal } from "@xterm/xterm";
import "@xterm/xterm/css/xterm.css";

import type { LanguageCode } from "@/app/lib/insforge/types";
import { runInteractive, type RunHandle } from "@/app/lib/piston";

// 채점 버튼은 브랜드 네이비다. 모의 테스트는 채점이 아니라는 걸 색으로 먼저
// 알리려고 다른 색(바이올렛)을 쓰고, 채우지 않고 테두리만 둔다.
const VIOLET = "#7572e1";

// 코드창의 Ctrl+Enter 가 실행을 부를 수 있게 밖으로 내주는 손잡이.
export type MockTestHandle = { run: () => void };

export function MockTest({
  language,
  code,
  onRun,
  ref,
}: {
  language: LanguageCode;
  code: string;
  // 접혀 있는 도구 칸을 펴 달라고 부르는 쪽에 알린다. 실행해 놓고 터미널이
  // 안 보이면 아무 일도 안 일어난 것처럼 보인다.
  onRun?: () => void;
  ref?: Ref<MockTestHandle>;
}) {
  const mountRef = useRef<HTMLDivElement>(null);
  const termRef = useRef<Terminal | null>(null);
  const fitRef = useRef<FitAddon | null>(null);
  const runRef = useRef<RunHandle | null>(null);
  // 엔터를 누른 시점에 한 줄로 보낸다. 그때까지 타이핑은 여기 모인다.
  const lineRef = useRef("");
  // 붙는 중에 또 들어온 실행 요청을 버리는 표시. 키를 눌러 두면 키 반복이
  // 그대로 실행 반복이 되어 소켓만 열고 닫는 일이 되풀이된다.
  const startingRef = useRef(false);
  const [running, setRunning] = useState(false);

  // 언마운트되면 붙어 있는 실행을 끊는다. 안 끊으면 컨테이너에 남는다.
  useEffect(() => {
    return () => {
      runRef.current?.close();
      termRef.current?.dispose();
    };
  }, []);

  // 터미널은 자기 칸이 몇 줄 몇 칸인지 미리 재두고 글자를 그린다. 칸 크기가
  // 바뀌면 다시 재야 한다. 예전에는 window 의 resize 만 들었는데 그러면
  //   (1) 창 크기는 그대로인 채 칸만 바뀌는 경우를 놓치고,
  //   (2) 리스너를 실행 단위로 붙였다 떼서, 실행이 끝난 뒤 창 크기를 바꾸면
  //       화면에 남아 있는 터미널이 예전 칸 수로 계속 그려졌다.
  // 감시 대상을 칸으로, 수명을 컴포넌트로 바꿔 둘 다 없앤다.
  useEffect(() => {
    const mount = mountRef.current;
    if (!mount) return;

    let timer: ReturnType<typeof setTimeout> | undefined;

    const observer = new ResizeObserver(([entry]) => {
      // 접힌 탭처럼 칸이 0 인 상태에서 fit() 을 부르면 0 열로 계산해 터미널이
      // 망가진다.
      const { width, height } = entry.contentRect;
      if (width === 0 || height === 0) return;

      // 드래그하는 동안 매 프레임 들어온다. 손을 멈춘 뒤 한 번만 반영한다.
      clearTimeout(timer);
      timer = setTimeout(() => fitRef.current?.fit(), 100);
    });

    observer.observe(mount);

    return () => {
      clearTimeout(timer);
      observer.disconnect();
    };
  }, []);

  // 버튼과 단축키가 같이 쓰는 문. 못 누르는 조건을 disabled 에만 두면 키가
  // 그 잠금을 그냥 지나가므로 여기에 함께 둔다.
  // ponytail: 소켓이 붙는 동안만 막는다. 붙은 뒤에도 키를 계속 누르고 있으면
  // 다시 실행이 나간다 — 마우스로 연타하는 것과 같은 수준이다. 실제로 문제가
  // 되면 마지막 실행 시각을 재서 간격을 두면 된다.
  async function handleRun() {
    if (!code.trim() || startingRef.current) return;

    startingRef.current = true;
    try {
      await startRun();
    } finally {
      startingRef.current = false;
    }
  }

  // 코드창에서 Ctrl+Enter 로도 들어온다. deps 를 주지 않아 렌더마다 다시 붙는데,
  // 그래야 지금 코드를 담은 최신 handleRun 이 걸린다.
  useImperativeHandle(ref, () => ({ run: handleRun }));

  async function startRun() {
    // 터미널이 보이는 상태가 되어야 xterm 이 칸 크기를 제대로 잰다.
    onRun?.();

    if (!mountRef.current) return;

    setRunning(true);
    lineRef.current = "";

    // xterm 은 DOM 을 직접 만지므로 서버에서 불러오면 안 된다. 실행할 때
    // 처음 필요해지니 그 시점에 동적으로 들여온다.
    const [{ Terminal }, { FitAddon }] = await Promise.all([
      import("@xterm/xterm"),
      import("@xterm/addon-fit"),
    ]);

    // 이전 실행이 남아 있으면 정리하고 새로 만든다. 없앨 터미널을 감시자가
    // 먼저 놓게 해야, 사라진 터미널에 fit() 을 부르지 않는다.
    fitRef.current = null;
    runRef.current?.close();
    termRef.current?.dispose();

    const term = new Terminal({
      convertEol: true,
      cursorBlink: true,
      fontSize: 13,
      fontFamily: "var(--font-plex-mono), ui-monospace, monospace",
      theme: { background: "#202020", foreground: "#fefafa", cursor: VIOLET },
    });
    const fit = new FitAddon();
    term.loadAddon(fit);
    term.open(mountRef.current);
    fit.fit();
    termRef.current = term;
    fitRef.current = fit;

    function stop() {
      runRef.current?.close();
      runRef.current = null;
      setRunning(false);
    }

    let handle: RunHandle;
    try {
      handle = await runInteractive(
        { languageCode: language, code },
        {
          stage: (stage) => {
            if (stage === "compile") term.writeln("\x1b[90m컴파일 중\x1b[0m");
          },
          data: (_stream, text) => term.write(text),
          exit: (stage, exitCode, signal) => {
            // 컴파일이 깨지면 run 단계가 없다. 그때만 컴파일 실패를 알린다.
            if (stage === "compile" && exitCode !== 0) {
              term.writeln(`\x1b[90m컴파일 실패 · 종료 코드 ${exitCode}\x1b[0m`);
              stop();
              return;
            }
            if (stage !== "run") return;

            term.writeln(
              signal
                ? `\x1b[90m종료 코드: ${exitCode ?? "-"} (시그널 ${signal})\x1b[0m`
                : `\x1b[90m종료 코드: ${exitCode}\x1b[0m`,
            );
            if (signal === "SIGKILL")
              term.writeln(
                "\x1b[90mCPU 시간 10초를 넘겨 중단됐습니다. 무한 루프가 아닌지 확인해 보세요.\x1b[0m",
              );
            stop();
          },
          error: (message) => {
            term.writeln(`\x1b[90m${message}\x1b[0m`);
            stop();
          },
        },
      );
    } catch (error) {
      term.writeln(
        `\x1b[90m${error instanceof Error ? error.message : "실행에 실패했습니다."}\x1b[0m`,
      );
      setRunning(false);
      return;
    }

    runRef.current = handle;

    // Piston 은 입력을 되돌려 보내지 않으므로 로컬 에코를 직접 그린다.
    term.onData((chunk) => {
      if (!runRef.current) return;

      for (const char of chunk) {
        if (char === "\r") {
          term.write("\r\n");
          runRef.current.sendStdin(lineRef.current + "\n");
          lineRef.current = "";
        } else if (char === "\x7f") {
          // 백스페이스. 지울 게 있을 때만 커서를 되돌린다.
          if (lineRef.current) {
            lineRef.current = lineRef.current.slice(0, -1);
            term.write("\b \b");
          }
        } else if (char >= " ") {
          lineRef.current += char;
          term.write(char);
        }
      }
    });

    term.focus();
  }

  return (
    // 제목과 테두리는 탭이 대신한다. 여기는 패널 내용만 담는다.
    // 넓은 화면에서는 설명과 버튼이 제 높이를 갖고 터미널이 남는 높이를
    // 전부 먹는다. 좁은 화면에서는 lg: 규칙이 꺼져 예전처럼 쌓인다.
    <div className="lg:flex lg:h-full lg:min-h-0 lg:flex-col">
      {/* 높이가 제한된 칸에 들어가므로 한 문장으로 줄였다. 터미널 아래에 있던
          엔터 안내도 여기 합쳤다. */}
      <p className="shrink-0 max-w-[64ch] text-sm leading-relaxed text-text-muted">
        채점이 아닙니다. 실제로 실행되며, 입력이 필요한 자리에서 터미널에
        타이핑하고 엔터를 누르면 한 줄씩 전달됩니다.
      </p>

      {/* 채점은 네이비, 모의 테스트는 바이올렛. 두 동작이 다른 일이라는 걸
          색으로 먼저 알린다. 채우지 않고 테두리만 둬 채점보다 가볍게 둔다. */}
      <button
        type="button"
        onClick={handleRun}
        disabled={!code.trim()}
        // 아무도 모르는 단축키는 없는 것과 같다. 화면에 안내 줄을 따로 두는
        // 대신 버튼 자신이 알린다. 맥에서는 Cmd+Enter 도 같이 먹는다.
        title={`${running ? "다시 실행" : "실행"} (Ctrl+Enter)`}
        aria-keyshortcuts="Control+Enter"
        style={{ borderColor: VIOLET, color: VIOLET }}
        className="mt-4 inline-flex shrink-0 items-center justify-center gap-2 self-start whitespace-nowrap rounded-full border bg-transparent px-6 py-2.5 text-sm font-medium transition-colors duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] hover:bg-[#7572e1]/10 active:translate-y-px disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:bg-transparent"
      >
        <TerminalIcon size={17} weight="regular" />
        {running ? "다시 실행" : "실행"}
      </button>

      {/* 터미널은 실행 전에는 자리만 잡아 둔다. xterm 이 이 안에 그린다.
          넓은 화면에서는 남는 높이를 전부 먹고, 좁은 화면에서는 고정 16rem 이다
          (17.5rem 에서 p-3 두 겹을 뺀 값). 어느 쪽이든 높이는 이 상자가 정하고
          안쪽은 그걸 채운다. */}
      <div className="mt-4 h-[17.5rem] overflow-hidden rounded-2xl bg-[#202020] p-3 lg:h-auto lg:min-h-0 lg:flex-1">
        <div ref={mountRef} className="h-full" />
      </div>
    </div>
  );
}
