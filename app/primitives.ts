export const PRIMITIVES = [
  { n: 1, name: "Durable steps", explain: "Each stage is its own step. If one breaks, only that step retries.", tryIt: "Turn on Chaos mode to see one step retry by itself." },
  { n: 2, name: "Fail fast", explain: "A veto throws NonRetriableError and stops for good. A 429 throws RetryAfterError and waits as asked.", tryIt: "Press Veto, or turn on Chaos mode to see the 429." },
  { n: 3, name: "Invoke", explain: "The speechwriter and the speaker are separate functions, called and awaited like a phone call.", tryIt: "Lights up while the order is being drafted." },
  { n: 4, name: "Wait for event", explain: "The order pauses until the First Lady signs or vetoes. Silence counts as a veto.", tryIt: "Sign or Veto in the First Lady panel." },
  { n: 5, name: "Sleep and cancel", explain: "The signed order sleeps until 6:30 a.m. A Snow Day cancels it.", tryIt: "Press Snow Day while the alarm is counting down." },
  { n: 6, name: "Concurrency keys", explain: "Each household gets its own Secret Service lane: one bedroom alarm at a time, and no household waits on another.", tryIt: "Lights up when the cabinet starts waking." },
  { n: 7, name: "Throttling", explain: "The Speaker Gateway allows 4 calls per 10 seconds, so we never ask for a fifth.", tryIt: "Lights up when the bedroom speakers ring." },
  { n: 8, name: "Debounce", explain: "Mash Snooze. Taps within 3 quiet seconds count as one snooze.", tryIt: "Mash Snooze a few times in a row." },
  { n: 9, name: "Fan-out", explain: "One alarm becomes one wake-up event per cabinet member.", tryIt: "Lights up when the alarm rings." },
  { n: 10, name: "Priority", explain: "Kids are woken first, then the dog, Grandma and Mom. Dad goes dead last.", tryIt: "Watch the numbers in the cabinet list." },
  { n: 11, name: "Batching", explain: "Wake-ups and snoozes go to the press pool, published in batches with one database write each.", tryIt: "Lights up when the press briefing publishes." },
  { n: 12, name: "Agent evals", explain: "Gentle Morning Show vs. Drill Sergeant: which one gets Dad out of bed? Scores live in Inngest Cloud.", tryIt: "Press Got up on Dad when he's awake." },
];
