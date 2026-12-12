export const PRIMITIVES = [
  { n: 1, name: "Durable steps", explain: "Each stage is its own step. If one breaks, only that step retries." },
  { n: 2, name: "Fail fast", explain: "A veto throws NonRetriableError and stops for good. A 429 throws RetryAfterError and waits as asked." },
  { n: 3, name: "Invoke", explain: "The speechwriter and the speaker are separate functions, called and awaited like a phone call." },
  { n: 4, name: "Wait for event", explain: "The order pauses until the First Lady signs or vetoes. Silence counts as a veto." },
  { n: 5, name: "Sleep and cancel", explain: "The signed order sleeps until 6:30 a.m. A Snow Day cancels it." },
  { n: 6, name: "Concurrency keys", explain: "Each household gets its own Secret Service lane: one bedroom alarm at a time, and no household waits on another." },
  { n: 7, name: "Throttling", explain: "The Speaker Gateway allows 4 calls per 10 seconds, so we never ask for a fifth." },
  { n: 8, name: "Debounce", explain: "Mash Snooze. Taps within 3 quiet seconds count as one snooze." },
  { n: 9, name: "Fan-out", explain: "One alarm becomes one wake-up event per cabinet member." },
  { n: 10, name: "Priority", explain: "Kids are woken first, then the dog, Grandma and Mom. Dad goes dead last." },
  { n: 11, name: "Batching", explain: "Wake-ups and snoozes go to the press pool, published in batches with one database write each." },
  { n: 12, name: "Agent evals", explain: "Gentle Morning Show vs. Drill Sergeant: which one gets Dad out of bed? Scores live in Inngest Cloud." },
];
