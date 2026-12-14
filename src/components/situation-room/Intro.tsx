export default function Intro({ onClose }: { onClose: () => void }) {
  return (
    <section className="intro" aria-label="How it works">
      <div className="intro-head">
        <h2>How it works</h2>
        <button className="ghost dark" onClick={onClose}>
          Got it
        </button>
      </div>
      <ol>
        <li>
          <strong>Send the order.</strong> Press the big red button. The Oval Office drafts a wake-up order.
        </li>
        <li>
          <strong>Decide as the First Lady.</strong> Sign it or Veto it. Then the alarm sleeps, and you can Snooze or call a Snow Day.
        </li>
        <li>
          <strong>Wake the cabinet.</strong> Everyone is woken one at a time, Dad last. Press Dad got up to finish.
        </li>
      </ol>
      <p className="muted small">Each move lights up one of the twelve Inngest primitives below, with a note on what it did.</p>
    </section>
  );
}
