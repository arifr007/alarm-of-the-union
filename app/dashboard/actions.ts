"use server";

import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import {
  SESSION_COOKIE,
  SESSION_SECONDS,
  clearFailures,
  locked,
  newSession,
  noteFailure,
  passwordMatches,
} from "../../lib/admin";

async function clientIp() {
  const h = await headers();
  return (h.get("x-forwarded-for") ?? "").split(",")[0].trim() || "unknown";
}

export async function signIn(_: string, form: FormData) {
  const ip = await clientIp();
  if (await locked(ip)) return "Too many tries. Wait 15 minutes and try again.";
  if (!passwordMatches(String(form.get("password") ?? ""))) {
    await noteFailure(ip);
    await new Promise((r) => setTimeout(r, 600));
    return "That password didn't match.";
  }
  await clearFailures(ip);
  (await cookies()).set(SESSION_COOKIE, newSession(), {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "strict",
    path: "/dashboard",
    maxAge: SESSION_SECONDS,
  });
  redirect("/dashboard");
}

export async function signOut() {
  (await cookies()).delete({ name: SESSION_COOKIE, path: "/dashboard" });
  redirect("/dashboard");
}
