"use client";

import { useActionState } from "react";
import { signIn } from "@/app/dashboard/actions";

export default function SignIn() {
  const [error, action, pending] = useActionState(signIn, "");
  return (
    <form action={action} className="signin">
      <h1>Dashboard</h1>
      <p className="muted">Sign in to see usage, runs, services and errors.</p>
      <label htmlFor="password">Password</label>
      <input id="password" name="password" type="password" autoComplete="current-password" required autoFocus />
      {error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}
      <button type="submit" className="primary" disabled={pending}>
        {pending ? "Signing in…" : "Sign in"}
      </button>
      <a href="/" className="back">
        Back to the alarm
      </a>
    </form>
  );
}
