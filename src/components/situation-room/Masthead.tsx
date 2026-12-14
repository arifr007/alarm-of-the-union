type Props = {
  household?: string;
  isLive: boolean;
  ready: boolean;
  busy: string;
  soundOn: boolean;
  soundLive: boolean;
  confirmReset: boolean;
  setConfirmReset: (on: boolean) => void;
  resetHousehold: () => void;
  toggleSound: () => void;
};

export default function Masthead({ household, isLive, ready, busy, soundOn, soundLive, confirmReset, setConfirmReset, resetHousehold, toggleSound }: Props) {
  return (
    <header className="masthead">
      <div>
        <h1>The Alarm of the Union</h1>
        <p className="subtitle">One 6:30 a.m. wake-up alarm, run like a federal government through all twelve Inngest primitives.</p>
      </div>
      <div className="household" aria-live="polite">
        <span className="household-label">Your household</span>
        <strong className="household-id">{household ? `No. ${household}` : "Setting up…"}</strong>
        <span className="household-note">
          <span className={`live-dot${isLive ? " on" : ""}`} aria-hidden />
          {isLive ? "Live · private to this browser" : "Private to this browser"}
        </span>
        {confirmReset ? (
          <div className="household-actions">
            <button className="danger" onClick={resetHousehold} disabled={!!busy}>
              Yes, reset
            </button>
            <button className="ghost" onClick={() => setConfirmReset(false)}>
              Keep it
            </button>
          </div>
        ) : (
          <div className="household-actions">
            <button className="ghost" aria-pressed={soundOn} onClick={toggleSound}>
              {soundOn ? (soundLive ? "Sound on" : "Tap for sound") : "Sound off"}
            </button>
            <button className="ghost" onClick={() => setConfirmReset(true)} disabled={!ready || !!busy}>
              {busy === "new-household" ? "Resetting…" : "Reset"}
            </button>
          </div>
        )}
        {confirmReset && <span className="household-note">Clears your orders, cabinet and notes.</span>}
      </div>
    </header>
  );
}
