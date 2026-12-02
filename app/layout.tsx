import type { Metadata } from "next";
import { Hind_Siliguri, Tiro_Bangla } from "next/font/google";
import { getText } from "@/lib/lang";
import { LangProvider, LangSwitch } from "./lang";
import "./globals.css";

const body = Hind_Siliguri({ subsets: ["bengali", "latin"], weight: ["400", "600"], variable: "--body" });
const heading = Tiro_Bangla({ subsets: ["bengali", "latin"], weight: "400", variable: "--heading" });

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getText();
  return {
    title: t("ফসল ক্ষতি সহায়ক", "Crop Loss Assistant"),
    description: t("ব্লক কৃষি আধিকারিকের জন্য ফসল বিমার দাবি যাচাই", "Crop insurance claims for the block agriculture officer"),
  };
}

export default async function RootLayout({ children }: LayoutProps<"/">) {
  const { lang } = await getText();
  return (
    <html lang={lang === "bn" ? "bn-IN" : "en-IN"} className={`${body.variable} ${heading.variable}`}>
      <body>
        <LangProvider lang={lang}>
          <div className="bar"><LangSwitch /></div>
          {children}
        </LangProvider>
      </body>
    </html>
  );
}
