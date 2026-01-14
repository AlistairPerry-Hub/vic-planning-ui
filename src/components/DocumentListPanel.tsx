import { useEffect, useRef } from "react";

type AuthorityEvent = {
  event: string;
  by?: string;
  reason?: string;
  note?: string;
  at?: string;
};

type ParsedSignals = {
  spi?: { value?: string; confidence?: number | string };
  address?: { value?: string; confidence?: number | string };
};

export type DocumentMeta = {
  meta_key: string;
  filename?: string;
  category?: string;
  meta?: {
    category?: string;
    confidence?: string; // "high" | "low" | "pending"
    authoritative_scope?: string;
    authority_history?: AuthorityEvent[];
    signals?: ParsedSignals;

    // optional extras
    lga?: string;
    planning_scheme?: string;
    zones?: any[];
    overlays?: any[];
  };
};

type Props = {
  documents: DocumentMeta[];
  loading?: boolean;
  activeContextId?: string;
  onRefreshMeta?: (metaKey: string) => void;
  onApprovePromotion?: (searchId: string) => void;
  onVicPlanReady?: (doc: DocumentMeta) => void; // kept in type but no longer used
};

/* ============================ Authority Logic ============================ */

function isAuthoritativeVicplan(doc: DocumentMeta) {
  const cat = doc?.meta?.category ?? doc?.category;
  const confidence = doc?.meta?.confidence;

  return cat === "vicplan" && confidence === "high";
}

/* ============================ Component ============================ */

export default function DocumentListPanel({
  documents,
  loading,
  activeContextId,
  onRefreshMeta,
  onApprovePromotion,
  // onVicPlanReady,    ← we can even remove it from destructuring if you prefer
}: Props) {
  if (!documents || documents.length === 0) return null;

  return (
    <div style={{ marginTop: 20 }}>
      <h3 style={{ marginBottom: 10 }}>
        Documents <span style={{ fontSize: 12 }}>(draft context)</span>
      </h3>

      {documents.map((doc) => {
        const cat = doc?.meta?.category ?? doc?.category ?? "document";
        const isAuth = isAuthoritativeVicplan(doc);

        const spi = doc?.meta?.signals?.spi?.value;
        const address = doc?.meta?.signals?.address?.value;

        return (
          <div
            key={doc.meta_key}
            style={{
              border: "1px solid #ddd",
              borderRadius: 10,
              padding: 12,
              marginBottom: 10,
              background: isAuth ? "#f7faff" : "#fff",
            }}
          >
            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                gap: 12,
              }}
            >
              <div>
                <strong>{cat}</strong>
                {doc.filename && (
                  <div
                    style={{
                      fontSize: 12,
                      color: "#666",
                      marginTop: 4,
                    }}
                  >
                    {doc.filename}
                  </div>
                )}
              </div>

              {isAuth ? (
                <span
                  style={{
                    background: "#1e7f3c",
                    color: "#fff",
                    padding: "2px 10px",
                    borderRadius: 999,
                    fontSize: 12,
                    fontWeight: 700,
                    height: 22,
                    alignSelf: "center",
                  }}
                >
                  🔒 Authoritative
                </span>
              ) : (
                <span
                  style={{
                    background: "#e0a800",
                    color: "#222",
                    padding: "2px 10px",
                    borderRadius: 999,
                    fontSize: 12,
                    fontWeight: 700,
                    height: 22,
                    alignSelf: "center",
                  }}
                >
                  🔶 Indicative
                </span>
              )}
            </div>

            {(spi || address) && (
              <div style={{ marginTop: 10, fontSize: 13 }}>
                {spi && (
                  <div>
                    <strong>SPI:</strong> {spi}
                  </div>
                )}
                {address && (
                  <div>
                    <strong>Address:</strong> {address}
                  </div>
                )}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}