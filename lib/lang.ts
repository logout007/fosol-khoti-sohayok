import "server-only";
import { cookies } from "next/headers";
import { TEXT } from "./text";

/** Wording for the current request. Bengali unless the officer chose English. */
export async function getText() {
  return TEXT[(await cookies()).get("lang")?.value === "en" ? "en" : "bn"];
}
