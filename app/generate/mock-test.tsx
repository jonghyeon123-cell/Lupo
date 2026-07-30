"use client";

import { useEffect, useRef, useState } from "react";
import { Terminal as TerminalIcon, TestTube } from "@phosphor-icons/react/dist/ssr";
import type { Terminal } from "@xterm/xterm";
import "@xterm/xterm/css/xterm.css";

import type { LanguageCode } from "@/app/lib/insforge/types";
import { runInteractive, type RunHandle } from "@/app/lib/piston";

// 채점 버튼은 브랜드 네이비다. 모의 테스트는 채점이 아니라는 걸 색으로 먼저
// 알리려고 다른 색(바이올렛)을 쓰고, 채우지 않고 테두리만 둔다.
const VIOLET = "#7572e1";

export function MockTest({
  language,
  code,
}: {
  language: LanguageCode;
  code: string;
}) {
  const mountRef = useRef<HTMLDivElement>(null);
  const termRef = useRef<Terminal | null>(null);
  const runRef = useRef<RunHandle | null>(null);
  // 엔터를 누른 시점에 한 줄로 보낸다. 그때까지 타이핑은 여기 모인다.
  const lineRef = useRef("");
  const [running, setRunning] = useState(false);

  // 언마운트되면 붙어 있는 실행을 끊는다. 안 끊으면 컨테이너에 남는다.
  useEffect(() => {
    return () => {
      runRef.current?.close();
      termRef.current?.dispose();
    };
  }, []);

  async function handleRun() {
    if (!mountRef.current) return;

    setRunning(true);
    lineRef.current = "";

    // xterm 은 DOM 을 직접 만지므로 서버에서 불러오면 안 된다. 실행할 때
    // 처음 필요해지니 그 시점에 동적으로 들여온다.
    const [{ Terminal }, { FitAddon }] = await Promise.all([
      import("@xterm/xterm"),
      import("@xterm/addon-fit"),
    ]);

    // 이전 실행이 남아 있으면 정리하고 새로 만든다.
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

    // 창 크기가 바뀌면 열 수를 다시 맞춘다.
    const onResize = () => fit.fit();
    window.addEventListener("resize", onResize);

    function stop() {
      window.removeEventListener("resize", onResize);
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
      window.removeEventListener("resize", onResize);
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
    // 채점 결과는 실선 카드다. 여기는 점선으로 둘러 임시 확인용임을 드러낸다.
    <section
      className="mt-8 rounded-2xl border border-dashed p-6"
      style={{ borderColor: VIOLET }}
    >
      <h3 className="flex items-center gap-2 font-semibold text-text-brand">
        <TestTube size={19} weight="regular" style={{ color: VIOLET }} />
        모의 테스트
      </h3>
      <p className="mt-2 max-w-[52ch] text-sm leading-relaxed text-text-muted">
        채점이 아니라 제출 전 미리 확인용입니다. 코드를 실제로 실행하고, 입력을
        받는 지점에서 터미널에 직접 타이핑하면 됩니다. 정답 여부는 판단하지
        않습니다.
      </p>

      <button
        type="button"
        onClick={handleRun}
        disabled={!code.trim()}
        style={{ borderColor: VIOLET, color: VIOLET }}
        className="mt-5 inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-full border bg-transparent px-6 py-3 text-[0.95rem] font-medium transition-colors duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] hover:bg-[#7572e1]/10 active:translate-y-px disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:bg-transparent"
      >
        <TerminalIcon size={17} weight="regular" />
        {running ? "다시 실행" : "실행"}
      </button>

      {/* 터미널은 실행 전에는 자리만 잡아 둔다. xterm 이 이 안에 그린다. */}
      <div className="mt-5 overflow-hidden rounded-2xl bg-[#202020] p-3">
        <div ref={mountRef} className="h-64" />
      </div>
      <p className="mt-2 text-xs leading-relaxed text-text-muted">
        입력은 엔터를 누를 때 한 줄씩 전달됩니다.
      </p>
    </section>
  );
}
