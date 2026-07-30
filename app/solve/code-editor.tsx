"use client";

import { useMemo } from "react";
import CodeMirror from "@uiw/react-codemirror";
import { EditorView, keymap } from "@codemirror/view";
import { defaultKeymap, indentWithTab } from "@codemirror/commands";
import { StreamLanguage, indentUnit } from "@codemirror/language";
import { python } from "@codemirror/lang-python";
import { cpp } from "@codemirror/lang-cpp";
import { verilog } from "@codemirror/legacy-modes/mode/verilog";

import type { LanguageCode } from "@/app/lib/insforge/types";

// Verilog 는 공식 lang 패키지가 없어 legacy 스트림 모드를 쓴다.
// 강조는 되지만 구문 트리가 없어 자동 들여쓰기는 언어 인지가 아닌 줄 유지 수준이다.
const languageExtension = {
  python: () => python(),
  c: () => cpp(),
  verilog: () => StreamLanguage.define(verilog),
};

// 기존 textarea 와 같은 테두리/라운드/폰트/패딩을 유지한다.
// 색은 하드코딩하지 않고 globals.css 토큰을 그대로 읽는다.
const theme = EditorView.theme({
  "&": {
    borderRadius: "1rem",
    border: "1px solid var(--line-strong)",
    backgroundColor: "var(--surface)",
    color: "var(--text-strong)",
    fontSize: "0.875rem",
  },
  "&.cm-focused": {
    borderColor: "var(--accent)",
    outline: "none",
  },
  ".cm-content": {
    padding: "1rem 0",
    fontFamily: "var(--font-plex-mono), ui-monospace, monospace",
    lineHeight: "1.625",
  },
  ".cm-gutters": {
    backgroundColor: "transparent",
    border: "none",
    color: "var(--text-muted)",
    paddingLeft: "0.75rem",
  },
  ".cm-activeLine, .cm-activeLineGutter": { backgroundColor: "transparent" },
  ".cm-scroller": { borderRadius: "1rem" },
});

export function CodeEditor({
  value,
  onChange,
  language,
}: {
  value: string;
  onChange: (value: string) => void;
  language: LanguageCode;
}) {
  const extensions = useMemo(
    () => [
      // CodeMirror 6 는 접근성 때문에 Tab 을 기본으로 들여쓰기에 쓰지 않는다.
      // 키보드 사용자가 에디터 밖으로 나갈 수단이 사라지기 때문이다.
      // 코드 입력창이라 들여쓰기를 택했고, 대신 탈출구를 직접 만든다.
      // Escape 로 포커스를 놓으면 그다음 Tab 은 평소대로 다음 요소로 넘어간다.
      // (commands 의 temporarilySetTabFocusMode 는 이 조합에서 동작하지 않아
      //  blur 로 처리했다. defaultKeymap 의 Escape=simplifySelection 보다 앞에 둔다.)
      keymap.of([
        {
          key: "Escape",
          run: (view) => {
            view.contentDOM.blur();
            return true;
          },
        },
        indentWithTab,
        ...defaultKeymap,
      ]),
      indentUnit.of("    "),
      languageExtension[language](),
      theme,
      EditorView.lineWrapping,
    ],
    [language],
  );

  return (
    <CodeMirror
      value={value}
      onChange={onChange}
      extensions={extensions}
      basicSetup={{
        lineNumbers: true,
        foldGutter: false,
        highlightActiveLine: false,
        highlightActiveLineGutter: false,
        autocompletion: false,
        // 위 keymap.of 로 직접 넣으므로 기본 키맵은 끈다. 켜 두면 Tab 바인딩이
        // 기본값에 밀려 다시 포커스 이동으로 돌아간다.
        defaultKeymap: false,
      }}
      minHeight="24rem"
      className="mt-3 overflow-hidden rounded-2xl"
    />
  );
}
