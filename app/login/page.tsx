"use client";

import { useActionState } from "react";
import { signIn } from "../actions";
import { useText } from "../lang";

export default function Login() {
  const { t } = useText();
  const [state, action, pending] = useActionState(signIn, { email: "" });
  return (
    <main className="login">
      <h1>{t("ফসল ক্ষতি সহায়ক", "Crop Loss Assistant")}</h1>
      <p>{t("ব্লক কৃষি আধিকারিকের জন্য ফসল বিমার দাবি যাচাই", "Crop insurance claims for the block agriculture officer")}</p>
      <form action={action}>
        <div className="field">
          <label htmlFor="email">{t("ইমেল", "Email")}</label>
          <input id="email" name="email" type="email" autoComplete="username" defaultValue={state.email} spellCheck={false} enterKeyHint="next" required />
        </div>
        <div className="field">
          <label htmlFor="password">{t("পাসওয়ার্ড", "Password")}</label>
          <input id="password" name="password" type="password" autoComplete="current-password" enterKeyHint="done" required />
        </div>
        <p role="alert" className="error">{state.error}</p>
        <button className="primary" disabled={pending}>{pending ? t("লগ ইন হচ্ছে…", "Logging in…") : t("লগ ইন করুন", "Log in")}</button>
      </form>
    </main>
  );
}
