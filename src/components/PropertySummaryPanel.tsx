// PropertySummaryPanel.tsx
type PlanningControl = {
  code?: string;
  name?: string;
  schedule?: string | number | null;
};

type VicPlanBlock = {
  confidence?: string;
  zones?: PlanningControl[];
  overlays?: PlanningControl[];
};

type Metadata = {
  address?: string;
  spi?: string;
  lga?: string;
  planning_scheme?: string;
  vicplan?: VicPlanBlock;
};

type Props = {
  metadata?: Metadata;
};

export default function PropertySummaryPanel({ metadata }: Props) {
  if (!metadata) return null;

  const {
    address,
    spi,
    lga,
    planning_scheme,
    vicplan,
  } = metadata;

  const authoritative = vicplan?.confidence === "high";
  const zones = vicplan?.zones || [];
  const overlays = vicplan?.overlays || [];

  if (!address && !spi) return null;

  return (
    <div style={{
      marginTop: 20,
      padding: 16,
      border: "1px solid #d6e4ff",
      borderRadius: 10,
      background: "#f7faff",
    }}>
      <h3 style={{ marginTop: 0 }}>Property details</h3>

      <div style={{ marginBottom: 12 }}>
        {authoritative ? (
          <span style={{
            background: "#1e7f3c",
            color: "#fff",
            padding: "4px 10px",
            borderRadius: 6,
            fontWeight: 600,
          }}>
            🔒 Authoritative — VicPlan Planning Property Report
          </span>
        ) : (
          <span style={{
            background: "#e0a800",
            color: "#222",
            padding: "4px 10px",
            borderRadius: 6,
            fontWeight: 600,
          }}>
            🔶 Indicative — GIS only
          </span>
        )}
      </div>

      <div style={{ lineHeight: 1.6 }}>
        {address && <div><strong>Address:</strong> {address}</div>}
        {spi && <div><strong>SPI:</strong> {spi}</div>}
        {lga && <div><strong>LGA:</strong> {lga}</div>}
        {planning_scheme && (
          <div><strong>Planning Scheme:</strong> {planning_scheme}</div>
        )}
      </div>

      <div style={{ marginTop: 20 }}>
        <h4>Zones</h4>
        {zones.length ? (
          <ul>
            {zones.map((z, i) => (
              <li key={i}>
                <code>{z.code}</code>
                {z.name ? ` — ${z.name}` : ""}
                {z.schedule ? ` (Schedule ${z.schedule})` : ""}
              </li>
            ))}
          </ul>
        ) : <div style={{ color: "#666" }}>—</div>}
      </div>

      <div style={{ marginTop: 16 }}>
        <h4>Overlays</h4>
        {overlays.length ? (
          <ul>
            {overlays.map((o, i) => (
              <li key={i}>
                <code>{o.code}</code>
                {o.name ? ` — ${o.name}` : ""}
                {o.schedule ? ` (Schedule ${o.schedule})` : ""}
              </li>
            ))}
          </ul>
        ) : <div style={{ color: "#666" }}>—</div>}
      </div>
    </div>
  );
}
