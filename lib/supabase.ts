import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";

export async function db() {
  const store = await cookies();
  return createServerClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, {
    cookies: {
      getAll: () => store.getAll(),
      setAll: (list) => {
        try {
          list.forEach(({ name, value, options }) => store.set(name, value, options));
        } catch {
          // Server Components cannot set cookies; proxy.ts refreshes the session instead.
        }
      },
    },
  });
}

/** Every page and action calls this. The database checks the role again through RLS. */
export async function requireOfficer() {
  const sb = await db();
  const { data } = await sb.auth.getUser();
  if (data.user?.app_metadata.role !== "officer") redirect("/login");
  return { sb, name: String(data.user.user_metadata.name ?? data.user.email) };
}
