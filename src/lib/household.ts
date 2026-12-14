import { randomBytes } from "node:crypto";
import { cookies } from "next/headers";

const COOKIE = "aotu_household";
const VALID = /^hh-[a-f0-9]{32}$/;

export async function household(fresh = false) {
  const jar = await cookies();
  const current = jar.get(COOKIE)?.value;
  if (!fresh && current && VALID.test(current)) return current;
  const id = `hh-${randomBytes(16).toString("hex")}`;
  jar.set(COOKIE, id, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: 60 * 60 * 24 * 365,
  });
  return id;
}
