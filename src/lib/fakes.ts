const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

export async function checkCalendar() {
  await pause(400);
  return { schoolDay: true, note: "No assemblies, no dentist. Tomorrow is a regular school day." };
}

export async function checkWeather({ chaos, attempt }: { chaos: boolean; attempt: number }) {
  await pause(500);
  if (chaos && attempt === 0) {
    throw new Error("Weather service is fogged in (503). Try again.");
  }
  return { forecast: "Clear skies, 34°F. Excellent pancake weather." };
}

export type MessageVariant = "gentle-morning-show" | "drill-sergeant";

export async function writeWakeMessage(variant: MessageVariant) {
  await pause(700);
  const text =
    variant === "gentle-morning-show"
      ? "Good morning, cabinet! The sun is up, the pancakes are warm, and today is full of possibility."
      : "ATTENTION, CABINET! FEET ON THE FLOOR! BEDS MADE IN NINETY SECONDS! THAT IS AN EXECUTIVE ORDER!";
  return { variant, text };
}

export async function callSpeakerGateway({
  room,
  chaos,
  attempt,
}: {
  room: string;
  chaos: boolean;
  attempt: number;
}) {
  await pause(600);
  if (chaos && attempt === 0) {
    return { status: 429 as const, retryAfterSeconds: 3 };
  }
  return { status: 200 as const, rang: room };
}

export async function knockOnDoor() {
  await pause(400);
}
