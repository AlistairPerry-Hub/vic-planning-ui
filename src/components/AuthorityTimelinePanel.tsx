// AuthorityTimelinePanel.tsx

type AuthorityEvent = {
  event: string;
  confidence?: string;
  by?: string;
  reason?: string;
  note?: string;
  at?: string;
};

type Props = {
  history?: AuthorityEvent[];
};

function formatEventLabel(evt: AuthorityEvent) {
  switch (evt.event) {
    case "auto_promoted":
      return "Automatically promoted (VicPlan)";
    case "manual_downgrade":
      return "Manually downgraded";
    default:
      return evt.event;
  }
}

function formatTime(iso?: string) {
  if (!iso) return "";
  try {
    return new Date(iso).toLocaleString();
  } catch {
    return iso;
  }
}

export default function AuthorityTimelinePanel({ history }: Props) {
  if (!history || history.length === 0) return null;

  return (
    <div
      style={{
        marginTop: 16,
        padding: 12,
        border: "1px solid #ddd",
        borderRadius: 8,
        background: "#fafafa",
      }}
    >
      <h4 style={{ marginTop: 0, marginBottom: 10 }}>
        Authority history
      </h4>

      <ul style={{ paddingLeft: 18, margin: 0 }}>
        {history.map((evt, idx) => (
          <li key={idx} style={{ marginBottom: 8 }}>
            <div>
              <strong>{formatEventLabel(evt)}</strong>
              {evt.by && <span> — {evt.by}</span>}
            </div>

            {evt.at && (
              <div style={{ fontSize: 12, color: "#555" }}>
                {formatTime(evt.at)}
              </div>
            )}

            {evt.reason && (
              <div style={{ fontSize: 12 }}>
                <strong>Reason:</strong> {evt.reason}
              </div>
            )}

            {evt.note && (
              <div style={{ fontSize: 12, fontStyle: "italic" }}>
                “{evt.note}”
              </div>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}
