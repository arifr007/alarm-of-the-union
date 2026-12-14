export const APPROVAL_TIMEOUT = process.env.APPROVAL_TIMEOUT || "2m";

export const REACTION_TIMEOUT = process.env.REACTION_TIMEOUT || "2m";

export const ALARM_DELAY_SECONDS = process.env.ALARM_DELAY_SECONDS || "30";

export const ALARM_TIME_ZONE = process.env.ALARM_TIME_ZONE || "America/New_York";

export function alarmTime(signedAt: Date): string {
  if (ALARM_DELAY_SECONDS !== "real") {
    const seconds = Number(ALARM_DELAY_SECONDS) || 30;
    return new Date(signedAt.getTime() + seconds * 1000).toISOString();
  }
  return tomorrowAt630(signedAt, ALARM_TIME_ZONE).toISOString();
}

function tomorrowAt630(now: Date, timeZone: string): Date {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(now);
  const get = (type: string) => Number(parts.find((p) => p.type === type)?.value);
  const asIfUtc = Date.UTC(get("year"), get("month") - 1, get("day"), get("hour"), get("minute"));
  const offsetMinutes = Math.round((asIfUtc - now.getTime()) / 60000);
  const target = Date.UTC(get("year"), get("month") - 1, get("day") + 1, 6, 30);
  return new Date(target - offsetMinutes * 60000);
}
