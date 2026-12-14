import type { Metadata } from "next";
import { cookies } from "next/headers";
import { SESSION_COOKIE, adminEnabled, validSession } from "@/lib/admin";
import Board from "@/components/dashboard/Board";
import SignIn from "@/components/dashboard/SignIn";
import "./dashboard.css";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Dashboard · The Alarm of the Union", robots: { index: false, follow: false } };

export default async function Dashboard() {
  if (!adminEnabled()) {
    return (
      <main className="dash narrow">
        <div className="signin">
          <h1>Dashboard</h1>
          <p>The dashboard is off. Add an ADMIN_PASSWORD of at least 12 characters in the Vercel project settings, then redeploy.</p>
          <a href="/" className="back">
            Back to the alarm
          </a>
        </div>
      </main>
    );
  }

  if (!validSession((await cookies()).get(SESSION_COOKIE)?.value)) {
    return (
      <main className="dash narrow">
        <SignIn />
      </main>
    );
  }

  return <Board timeZone={process.env.DASHBOARD_TIME_ZONE || "Asia/Jakarta"} botOff={process.env.BOTID === "off"} />;
}
