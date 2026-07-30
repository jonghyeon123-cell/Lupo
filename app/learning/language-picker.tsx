"use client";

import { useState } from "react";

import { LanguageSelect } from "@/app/components/language-select";
import type { LanguageCode } from "@/app/lib/insforge/types";

const labels: Record<LanguageCode, string> = {
  python: "Python",
  c: "C",
  verilog: "Verilog",
};

// 드롭다운은 public.languages 의 세 언어만 다룬다. 목록은 LanguageSelect 가 갖고 있다.
export function LanguagePicker() {
  const [language, setLanguage] = useState<LanguageCode>("python");

  return (
    <div>
      <LanguageSelect value={language} onChange={setLanguage} />

      <p className="mt-6 text-text-muted">
        선택한 언어: {labels[language]}
      </p>
      <p className="mt-2 text-text-muted">학습 내용은 준비 중입니다.</p>
    </div>
  );
}
