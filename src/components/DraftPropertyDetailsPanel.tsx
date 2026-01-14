// src/components/DraftPropertyDetailsPanel.tsx
import React from "react";

export type DraftProperty = {
  source: "vicplan" | "unknown";
  address?: string;
  spi?: string; // e.g. 1\TP579566
  lga?: string;
  planningScheme?: string;
  zones?: Array<{ code?: string; name?: string; schedule?: string | number | null }>;
  overlays?: Array<{ code?: string; name?: string; schedule?: string | number | null }>;
  evidence?: {
    filename?: string;
    key?: string;
    meta_key?: string;
    category?: string;
    confidence?: string;
  };
};

type Props = {
  draft: DraftProperty;
  onCreateJob: () => void;
  creating?: boolean;
  error?: string | null;
};

const chipStyle = (bg: string, fg: string): React.CSSProperties => ({
  display: "inline-block",
  padding: "4px 10px",
  borderRadius: 999,
  background: bg,
  color: fg,
  fontSize: 12,
  fontWeight: 700,
  border: "1px solid rgba(0,0,0,0.08)",
});

const row = (label: string, value?: React.ReactNode) =>
  value ? (
    <div style={{ marginBottom: 6 }}>
      <strong>{label}:</strong> {value}
    </div>
  ) : null;

export default function DraftPropertyDetailsPanel({
  draft,
  onCreateJob,
  creating = false,
  error = null,
}: Props) {
  const hasZones = Array.isArray(draft.zones) && draft.zones.length > 0;
  const hasOverlays = Array.isArray(draft.overlays) && draft.overlays.length > 0;

  return (
    <div
      style={{
        marginTop: 16,
        padding: 16,
        borderRadius: 12,
        border: "1px solid #d6e4ff",
        background: "#f7faff",
      }}
    >
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          gap: 12,
          flexWrap: "wrap",
          marginBottom: 14,
        }}
      >
        <div>
          <h3 style={{ margin: "0 0 6px 0" }}>Draft property details</h3>
          <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
            <span style={chipStyle("#e8f5e9", "#1b5e20")}>🔒 From VicPlan PDF</span>
            {draft.evidence?.filename && (
              <span style={{ fontSize: 12, color: "#2e7d32" }}>
                Evidence: <strong>{draft.evidence.filename}</strong>
              </span>
            )}
          </div>
        </div>

        <div style={{ display: "flex", alignItems: "center" }}>
          <button
            type="button"
            onClick={onCreateJob}
            disabled={creating}
            style={{
              padding: "10px 14px",
              borderRadius: 10,
              border: "1px solid #2b6cb0",
              background: creating ? "#e6f0ff" : "#1a4d8f",
              color: creating ? "#1a4d8f" : "#ffffff",
              fontWeight: 700,
              fontSize: 14,
              cursor: creating ? "not-allowed" : "pointer",
              transition: "all 0.2s",
            }}
          >
            {creating ? "Creating job…" : "Create job from this property"}
          </button>
        </div>
      </div>

      <div style={{ lineHeight: 1.55, marginBottom: 16 }}>
        {row("Address", draft.address)}
        {row("SPI", draft.spi)}
        {row("Council (LGA)", draft.lga)}
        {row("Planning scheme", draft.planningScheme)}
      </div>

      <div>
        <h4 style={{ margin: "10px 0 6px" }}>Zones</h4>
        {hasZones ? (
          <ul style={{ margin: "6px 0", paddingLeft: 20 }}>
            {draft.zones!.map((z, i) => (
              <li key={i} style={{ marginBottom: 4 }}>
                <code>{z.code}</code>
                {z.name && ` — ${z.name}`}
                {z.schedule && <span style={{ marginLeft: 6 }}>(Schedule {z.schedule})</span>}
              </li>
            ))}
          </ul>
        ) : (
          <div style={{ color: "#666" }}>— No zones found</div>
        )}

        <h4 style={{ margin: "20px 0 6px" }}>Overlays</h4>
        {hasOverlays ? (
          <ul style={{ margin: "6px 0", paddingLeft: 20 }}>
            {draft.overlays!.map((o, i) => (
              <li key={i} style={{ marginBottom: 4 }}>
                <code>{o.code}</code>
                {o.name && ` — ${o.name}`}
                {o.schedule && <span style={{ marginLeft: 6 }}>(Schedule {o.schedule})</span>}
              </li>
            ))}
          </ul>
        ) : (
          <div style={{ color: "#666" }}>— No overlays found</div>
        )}
      </div>

      {error && (
        <div
          style={{
            marginTop: 16,
            padding: "12px 14px",
            borderRadius: 10,
            border: "1px solid #f5c2c7",
            background: "#f8d7da",
            color: "#842029",
            whiteSpace: "pre-wrap",
            fontSize: 13,
          }}
        >
          {error}
        </div>
      )}
    </div>
  );
}