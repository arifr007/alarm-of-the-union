export default function Meter({ share, label, urgent, good }: { share: number; label: string; urgent?: boolean; good?: boolean }) {
  return (
    <div className="sub">
      <div className={`meter${urgent ? " urgent" : ""}${good ? " good" : ""}`}>
        <span style={{ width: `${Math.max(0, Math.min(1, share)) * 100}%` }} />
      </div>
      <span>{label}</span>
    </div>
  );
}
