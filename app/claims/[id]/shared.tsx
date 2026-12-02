"use client";

import { useState, useSyncExternalStore, useTransition,type FormEvent, type ReactNode } from "react";
import { act } from "@/app/actions";
import { useText } from "@/app/lang";
import type { Claim } from "@/lib/rules";

export type Props = { claim: Claim; formUrl: string | null; photoUrls: string[] };
export type Value<F extends (...args: never[]) => Promise<unknown>> = Extract<Awaited<ReturnType<F>>, { ok: true }> extends { value: infer V } ? V : never;

export const today = () => new Date(Date.now() + 5.5 * 3600e3).toISOString().slice(0, 10);

/** Submits without resetting the form, so nothing typed is lost when saving fails. */
export function useAct(claim: Claim, after?: () => void) {
  const { ERROR } = useText();
  const [pending, start] = useTransition();
  const [error, setError] = useState("");
  const submit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const button = (e.nativeEvent as SubmitEvent).submitter as HTMLButtonElement | null;
    if (button?.name) f.set(button.name, button.value);
    start(async () => {
      try {
        const r = await act(claim.id, claim.version, f);
        setError(r.error ?? "");
        if (!r.error) after?.();
      } catch {
        setError(ERROR.offline);
      }
    });
  };
  // Before hydration a submit would be a plain GET that puts the officer's notes in the URL.
  const hydrated = useSyncExternalStore(() => () => {}, () => true, () => false);
  return { pending: pending || !hydrated, error, submit };
}

export function useAi<T>() {
  const { ERROR } = useText();
  const [pending, start] = useTransition();
  const [value, setValue] = useState<T>();
  const [error, setError] = useState("");
  const run = (task: () => Promise<{ ok: true; value: T } | { ok: false; error: string }>, then?: (v: T) => void) =>
    start(async () => {
      try {
        const r = await task();
        if (r.ok) {
          setError("");
          setValue(r.value);
          then?.(r.value);
        } else setError(r.error);
      } catch {
        setError(ERROR.offline);
      }
    });
  return { pending, value, error, run, clear: () => setValue(undefined) };
}

export function AiBox({ title, button, ai, onClick, children }: { title: string; button: string; ai: { pending: boolean; error: string }; onClick: () => void; children?: ReactNode }) {
  const { t } = useText();
  return (
    <section className="ai-box">
      <h3>{title}</h3>
      <button type="button" onClick={onClick} disabled={ai.pending}>{ai.pending ? t("AI কাজ করছে…", "AI is working…") : button}</button>
      <div role="status">{ai.error ? <p className="error">{ai.error}</p> : children}</div>
    </section>
  );
}

export function List({ items }: { items: string[] }) {
  return <ul>{items.map((item) => <li key={item}>{item}</li>)}</ul>;
}
