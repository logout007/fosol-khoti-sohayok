"use client";

import { useText } from "./lang";

export default function ErrorPage() {
  const { t } = useText();
  return (
    <main className="login">
      <h1>{t("পাতাটি খোলা যায়নি", "This page could not be opened")}</h1>
      <p>{t("সংযোগ দেখে আবার চেষ্টা করুন। আপনার জমা দেওয়া তথ্য নিরাপদ আছে।", "Check your connection and try again. What you submitted is safe.")}</p>
      <button type="button" className="primary" onClick={() => location.reload()}>{t("আবার খুলুন", "Reload")}</button>
    </main>
  );
}
