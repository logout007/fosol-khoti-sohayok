"use client";

import { createContext, useContext, type ReactNode } from "react";
import { TEXT, type Lang } from "@/lib/text";
import { setLang } from "./actions";

const LangContext = createContext<Lang>("bn");
export const useText = () => TEXT[useContext(LangContext)];

export function LangProvider({ lang, children }: { lang: Lang; children: ReactNode }) {
  return <LangContext value={lang}>{children}</LangContext>;
}

export function LangSwitch() {
  const { lang } = useText();
  return (
    <form action={setLang} className="lang" aria-label="ভাষা / Language">
      <button name="lang" value="bn" lang="bn" aria-pressed={lang === "bn"}>বাংলা</button>
      <button name="lang" value="en" lang="en" aria-pressed={lang === "en"}>English</button>
    </form>
  );
}
