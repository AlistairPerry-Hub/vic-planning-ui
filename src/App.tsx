import { useEffect, useMemo, useRef, useState } from "react";
import { useLoadScript, type Libraries } from "@react-google-maps/api";
import MapSelector from "./components/MapSelector";
import DocumentUploadPanel from "./components/DocumentUploadPanel";
import DocumentListPanel from "./components/DocumentListPanel";
import PropertySummaryPanel from "./components/PropertySummaryPanel";
import AddressSearchInput from "./components/AddressSearchInput";
import DraftPropertyDetailsPanel, { type DraftProperty } from "./components/DraftPropertyDetailsPanel";

/* ============================ CONFIG — API URLs ============================ */
const API_BASE = "https://3b7jyal0gh.execute-api.ap-southeast-2.amazonaws.com/prod";
const SEARCH_API = `${API_BASE}/api/v1/search`;

const SEARCH_HISTORY_API = "";
const SEARCH_DOCUMENTS_API = "";
const META_READ_API =
  "https://24kjbxl5wcexbtppkzkm7kglli0zskdw.lambda-url.ap-southeast-2.on.aws/";
const UPLOAD_API =
  "https://o4q5entmsnt3jasouiipnmpcni0ctcui.lambda-url.ap-southeast-2.on.aws/";

/** IMPORTANT: keep libraries stable across renders */
const MAP_LIBRARIES: Libraries = ["places", "marker"];

/* ============================ Types ============================ */
type SearchHistoryItem = {
  context_id: string;
  type: "draft" | "search";
  spi?: string;
  address?: string;
};

type UploadDocMeta = {
  confidence?: "high" | "low";
  attached_search_id?: string;
  signals?: {
    spi?: { value?: string; confidence?: "high" | "low" };
    address?: { value?: string; confidence?: "high" | "low" };
  };
};

type UploadedDoc = {
  key: string;
  filename: string;
  category: string;
  status?: string;
  parsed?: boolean;
  signals?: any;
  meta?: any;
  meta_key?: string;
};

type PlanningZone = {
  code?: string;
  name?: string;
  role?: string;
  coverage?: string;
};

type PlanningOverlay = {
  code?: string;
  name?: string;
  role?: string;
  coverage?: string;
};

/* ============================ Helpers ============================ */
function safeJsonParse<T>(text: string, fallback: T): T {
  try {
    return JSON.parse(text) as T;
  } catch {
    return fallback;
  }
}

function isProbablyUrlSet(url: string) {
  return Boolean(url && url.startsWith("https://"));
}

function normalizeSpiInput(value: string) {
  return (value || "").trim().replaceAll("/", "\\");
}

function planningSourceLabel(indicative: boolean) {
  return indicative
    ? "Source: Vicmap GIS (indicative)"
    : "Source: VicPlan Planning Property Report (authoritative)";
}

function buildVicPlanPprUrl(spi?: string, address?: string) {
  const base =
    "https://www.planning.vic.gov.au/guides-and-resources/online-tools/planning-property-report";

  if (spi) {
    const normalized = spi.replaceAll("\\", "/");
    return `${base}?lotPlan=${encodeURIComponent(normalized)}`;
  }

  if (address) {
    return `${base}?address=${encodeURIComponent(address)}`;
  }

  return base;
}

async function postJsonWithProdFallback(url: string, payload: any) {
  const tryOnce = async (u: string) => {
    const res = await fetch(u, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    const text = await res.text();
    const data = safeJsonParse<any>(text, null);
    return { res, text, data, url: u };
  };

  const first = await tryOnce(url);
  if (first.res.ok) return first;

  const m = url.match(/^(https:\/\/[^/]+)(\/.*)$/);
  const withProd = m && !m[2].startsWith("/prod/") ? `${m[1]}/prod${m[2]}` : null;
  if (!withProd) return first;

  const second = await tryOnce(withProd);
  return second.res.ok ? second : first;
}

/* ============================ Planning Status Badge Component ============================ */
type PlanningStatusBadgeProps = { indicative: boolean };

function PlanningStatusBadge({ indicative }: PlanningStatusBadgeProps) {
  if (indicative) {
    return (
      <div
        style={{
          padding: "6px 10px",
          borderRadius: 8,
          background: "#fff4e5",
          border: "1px solid #ffcc80",
          color: "#7a4a00",
          fontSize: 13,
          display: "inline-block",
        }}
      >
        🔶 Indicative (GIS only)
      </div>
    );
  }

  return (
    <div
      style={{
        padding: "6px 10px",
        borderRadius: 8,
        background: "#e8f5e9",
        border: "1px solid #81c784",
        color: "#1b5e20",
        fontSize: 13,
        display: "inline-block",
      }}
    >
      🔒 Authoritative (VicPlan PDF)
    </div>
  );
}

/* ============================ Main App Component ============================ */
export default function App() {
  const { isLoaded, loadError } = useLoadScript({
    googleMapsApiKey: import.meta.env.VITE_GOOGLE_MAPS_API_KEY,
    libraries: MAP_LIBRARIES,
  });

  const draftIdRef = useRef(`DRAFT-${crypto.randomUUID()}`);

  const [activeContextId, setActiveContextId] = useState<string | null>(null);
  const effectiveContextId = activeContextId || draftIdRef.current;

  const [spi, setSpi] = useState<string | undefined>();
  const [address, setAddress] = useState<string | undefined>();
  const [latLng, setLatLng] = useState<{ lat: number; lon: number } | null>(null);

  const [inputMode, setInputMode] = useState<"spi" | "address" | "map">("spi");
  const [userQuestion, setUserQuestion] = useState("What is the zoning and are there overlays?");

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [zones, setZones] = useState<PlanningZone[]>([]);
  const [overlays, setOverlays] = useState<PlanningOverlay[]>([]);
  const [planningAddress, setPlanningAddress] = useState<string | null>(null);
  const [planningIndicative, setPlanningIndicative] = useState(true);
  const [authoritativeDoc, setAuthoritativeDoc] = useState<UploadedDoc | null>(null);

  const [planningLga, setPlanningLga] = useState<string | null>(null);
  const [planningScheme, setPlanningScheme] = useState<string | null>(null);

  const [documents, setDocuments] = useState<UploadedDoc[]>([]);
  const [documentsLoading, setDocumentsLoading] = useState(false);

  const [searchHistory, setSearchHistory] = useState<SearchHistoryItem[]>([]);
  const [hasSubmitted, setHasSubmitted] = useState(false);

  const [jobMessages, setJobMessages] = useState<any[]>([]);

  // ── Draft property states ─────────────────────────────────────────────────
  const [draftProperty, setDraftProperty] = useState<DraftProperty | null>(null);
  const [creatingJob, setCreatingJob] = useState(false);
  const [draftError, setDraftError] = useState<string | null>(null);

  const urls = useMemo(() => {
    return {
      SEARCH_API,
      SEARCH_HISTORY_API,
      SEARCH_DOCUMENTS_API,
      META_READ_API,
      UPLOAD_API,
    };
  }, []);

  async function loadHistory() {
    if (!isProbablyUrlSet(urls.SEARCH_HISTORY_API)) return;
    try {
      const res = await fetch(`${urls.SEARCH_HISTORY_API}?user_id=demo-user`);
      const text = await res.text();
      const data = safeJsonParse<any>(text, null);
      if (res.ok && data?.ok) {
        setSearchHistory(data.searches || []);
        if (!activeContextId && data.searches?.length) {
          setActiveContextId(data.searches[0].context_id);
        }
      }
    } catch (err) {
      console.error("Failed to load search history:", err);
    }
  }

  useEffect(() => {
    loadHistory();
  }, []);

  async function loadDocuments(contextId: string) {
    if (!isProbablyUrlSet(urls.SEARCH_DOCUMENTS_API)) {
      return;
    }

    setDocumentsLoading(true);
    try {
      const res = await fetch(
        `${urls.SEARCH_DOCUMENTS_API}?user_id=demo-user&context_id=${encodeURIComponent(contextId)}`
      );
      const text = await res.text();
      const data = safeJsonParse<any>(text, null);
      if (res.ok && data?.ok) {
        setDocuments(Array.isArray(data.documents) ? data.documents : []);
      }
    } catch (err) {
      console.error("Failed to load documents:", err);
    } finally {
      setDocumentsLoading(false);
    }
  }

  useEffect(() => {
    if (effectiveContextId) loadDocuments(effectiveContextId);
  }, [effectiveContextId]);

  useEffect(() => {
    if (!activeContextId || activeContextId.startsWith("DRAFT-")) {
      setJobMessages([]);
      return;
    }

    fetch(`${SEARCH_API}/messages?search_id=${activeContextId}`)
      .then((r) => r.json())
      .then((d) => setJobMessages(d.messages || []))
      .catch((err) => {
        console.error("Failed to load job messages:", err);
        setJobMessages([]);
      });
  }, [activeContextId]);

  async function sendJobMessage(text: string) {
    if (!activeContextId || activeContextId.startsWith("DRAFT-")) return;

    try {
      const payload = {
        user_id: "demo-user",
        trigger: "chat",
        search_id: activeContextId,
        query: { text },
      };

      const { data } = await postJsonWithProdFallback(SEARCH_API, payload);

      if (data?.message) {
        setJobMessages((prev) => [...prev, data.message]);
      }
    } catch (err) {
      console.error("Failed to send job message:", err);
    }
  }

  async function loadAuthoritativePlanning(searchId: string) {
    setLoading(true);
    setError(null);

    try {
      const { res, data, text } = await postJsonWithProdFallback(urls.SEARCH_API, {
        user_id: "demo-user",
        trigger: "search_id",
        query: { search_id: searchId },
        user_intent: userQuestion,
      });

      const parsed = data ?? safeJsonParse<any>(text, null);
      if (!res.ok || !parsed?.ok) return;

      const p = parsed.planning || {};

      setPlanningLga(p.lga?.name ?? null);
      setPlanningScheme(p.planning_scheme?.name ?? null);

      if (Array.isArray(p.zones) && p.zones.length > 0) setZones(p.zones);
      if (Array.isArray(p.overlays) && p.overlays.length > 0) setOverlays(p.overlays);

      setPlanningAddress(p.address || null);
      setPlanningIndicative((prev) => (prev === false ? false : parsed.planning?.indicative !== false));
    } catch (err: any) {
      console.error("Authoritative planning load failed:", err);
      setError(err?.message || "Failed to load authoritative planning data");
    } finally {
      setLoading(false);
    }
  }

  async function refreshDocMeta(metaKey: string) {
    if (!metaKey) return;

    if (!isProbablyUrlSet(urls.META_READ_API)) {
      setError("META_READ_API not wired yet.");
      return;
    }

    try {
      const res = await fetch(urls.META_READ_API, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          bucket: "planning-searches-prod",
          meta_key: metaKey,
        }),
      });

      const text = await res.text();
      const data = safeJsonParse<any>(text, null);

      if (!res.ok || !data?.ok) {
        console.warn("Meta read failed:", text);
        return;
      }

      await loadDocuments(effectiveContextId);

      if (data.document) {
        setDocuments((prev) =>
          prev.map((d) =>
            d.meta_key === data.document.meta_key
              ? {
                  ...d,
                  meta: data.meta,
                  confidence: data.meta?.confidence,
                  category: data.meta?.category ?? d.category,
                }
              : d
          )
        );

        if (
          data.document.category === "vicplan" &&
          data.document.confidence === "high"
        ) {
          handleVicPlanReady({
            ...data.document,
            meta: data.meta,
          });
        }
      }
    } catch (err) {
      console.error("refreshDocMeta failed:", err);
    }
  }

  function handleVicPlanReady(doc: any) {
    setDraftError(null);

    const draft = buildDraftFromDoc(doc);
    if (draft) {
      setDraftProperty(draft);
      if (draft.spi) setSpi(draft.spi);
      if (draft.address) setAddress(draft.address);
      if (draft.lga) setPlanningLga(draft.lga);
      if (draft.planningScheme) setPlanningScheme(draft.planningScheme);
    }

    setAuthoritativeDoc(doc);
    setPlanningIndicative(false);
  }

  function buildDraftFromDoc(doc: any): DraftProperty | null {
    const meta = doc?.meta || {};
    const signals = meta?.signals || {};

    const spi =
      signals?.spi?.value ||
      meta?.spi ||
      meta?.lot_plan ||
      meta?.lotPlan;

    const address =
      signals?.address?.value ||
      meta?.address ||
      meta?.property_address;

    const zones = Array.isArray(meta?.zones) ? meta.zones : [];
    const overlays = Array.isArray(meta?.overlays) ? meta.overlays : [];

    if (!spi && !address) return null;

    return {
      source: "vicplan",
      spi,
      address,
      lga: meta?.lga,
      planningScheme: meta?.planning_scheme || meta?.scheme,
      zones,
      overlays,
      evidence: {
        filename: doc?.filename,
        key: doc?.meta_key,           // ← changed from doc?.key
        meta_key: doc?.meta_key,
        category: meta?.category,
        confidence: meta?.confidence,
      },
    };
  }

  async function createJobFromDraft(draft: DraftProperty) {
    setCreatingJob(true);
    setDraftError(null);
    try {
      const payload: any = {
        user_id: "demo-user",
        user_intent: "Create job from uploaded VicPlan report",
      };

      if (draft.address) {
        payload.trigger = "address";
        payload.query = { address: draft.address };
      } else if (draft.spi) {
        payload.trigger = "spi";
        payload.query = { spi: draft.spi };
      } else {
        throw new Error("Draft property missing address/SPI.");
      }

      const { res, data, text } = await postJsonWithProdFallback(SEARCH_API, payload);
      const parsed = data ?? safeJsonParse<any>(text, null) ?? {};

      if (!res.ok || !parsed?.ok) {
        throw new Error(parsed?.error || parsed?.message || `Create job failed (${res.status})`);
      }

      const searchId = parsed?.search?.search_id;
      if (searchId) setActiveContextId(searchId);
      setHasSubmitted(true);

      setPlanningIndicative(false);

      const p = parsed.planning || {};
      setPlanningAddress(p.address || draft.address || null);
      setPlanningLga(p.lga?.name ?? draft.lga ?? null);
      setPlanningScheme(p.planning_scheme?.name ?? draft.planningScheme ?? null);
      if (Array.isArray(p.zones)) setZones(p.zones);
      if (Array.isArray(p.overlays)) setOverlays(p.overlays);

      if (!Array.isArray(p.zones) && Array.isArray(draft.zones)) setZones(draft.zones as any);
      if (!Array.isArray(p.overlays) && Array.isArray(draft.overlays)) setOverlays(draft.overlays as any);

      setDraftProperty(null);
    } catch (e: any) {
      setDraftError(e?.message || "Failed to create job");
    } finally {
      setCreatingJob(false);
    }
  }

  function approvePromotion(searchId: string) {
    setActiveContextId(searchId);
    loadHistory();
  }

  async function submit() {
    setLoading(true);
    setError(null);
    try {
      const payload: any = {
        user_id: "demo-user",
        user_intent: userQuestion,
      };

      if (inputMode === "spi") {
        const spiNorm = normalizeSpiInput(spi || "");
        if (!spiNorm) throw new Error("Enter an SPI (e.g. 1\\TP579566)");
        payload.trigger = "spi";
        payload.query = { spi: spiNorm };
      } else if (inputMode === "address") {
        const addr = address?.trim();
        if (!addr) throw new Error("Enter an address");
        payload.trigger = "address";
        payload.query = { address: addr };
      } else if (inputMode === "map") {
        if (!latLng) throw new Error("Click on the map first");
        payload.trigger = "map_click";
        payload.query = { lat: latLng.lat, lon: latLng.lon };
      } else {
        payload.trigger = "general";
        payload.query = { text: userQuestion };
      }

      const { res, data, text, url } = await postJsonWithProdFallback(urls.SEARCH_API, payload);

      const parsed = data ?? safeJsonParse<any>(text, null) ?? {};
      if (!res.ok || !parsed?.ok) {
        const msg =
          parsed?.error || parsed?.message || `Search failed (${res.status}). URL tried: ${url}`;
        throw new Error(msg);
      }

      setHasSubmitted(true);

      if (parsed.search?.search_id) {
        setActiveContextId(parsed.search.search_id);
        loadHistory();
      }

      const p = parsed.planning || {};

      setPlanningLga(p.lga?.name ?? null);
      setPlanningScheme(p.planning_scheme?.name ?? null);

      const nextSpi = p.spi || "";
      const nextAddr = p.address || null;
      if (nextSpi) setSpi(nextSpi);
      if (nextAddr) setPlanningAddress(nextAddr);
      else if (address?.trim()) setPlanningAddress(address.trim());
      else setPlanningAddress(null);

      const nextZones: PlanningZone[] = Array.isArray(p.zones) ? p.zones : [];
      const nextOverlays: PlanningOverlay[] = Array.isArray(p.overlays) ? p.overlays : [];

      setZones(nextZones);
      if (planningIndicative) setOverlays(nextOverlays);

      setPlanningIndicative((prev) => (prev === false ? false : parsed.planning?.indicative !== false));

      if (parsed.search?.search_id) {
        loadDocuments(parsed.search.search_id);
      }
    } catch (e: any) {
      setError(e.message || "Search failed");
    } finally {
      setLoading(false);
    }
  }

  function onMapSelect(lat: number, lon: number) {
    setLatLng({ lat, lon });
    setInputMode("map");

    setHasSubmitted(false);
    setError(null);

    setZones([]);
    setOverlays([]);
    setPlanningAddress(null);
    setPlanningLga(null);
    setPlanningScheme(null);
  }

  const uploadApiWired = isProbablyUrlSet(urls.UPLOAD_API);

  return (
    <div style={{ maxWidth: 980, padding: 40 }}>
      <h1>VIC Planning Assistant</h1>

      <div style={{ marginBottom: 12, color: "#444" }}>
        User: <strong>{"demo-user"}</strong> · Context: <strong>{effectiveContextId}</strong>
      </div>

      {loadError && (
        <div
          style={{
            padding: 12,
            marginBottom: 12,
            border: "1px solid #f5c2c7",
            background: "#f8d7da",
          }}
        >
          ❌ Google Maps failed to load.{" "}
          <span style={{ opacity: 0.85 }}>
            {String(loadError?.message || loadError)}
          </span>
        </div>
      )}

      {!loadError && !isLoaded && (
        <div
          style={{
            padding: 12,
            marginBottom: 12,
            border: "1px solid #ddd",
            background: "#fafafa",
          }}
        >
          Loading Google Maps…
        </div>
      )}

      <div
        style={{
          padding: 14,
          border: "1px solid #ddd",
          borderRadius: 10,
          background: "#fff",
          marginBottom: 16,
        }}
      >
        <h3 style={{ marginTop: 0 }}>Start a job</h3>

        <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
          <button
            onClick={() => setInputMode("spi")}
            style={{
              padding: "8px 10px",
              borderRadius: 8,
              border: "1px solid #ccc",
              background: inputMode === "spi" ? "#eef6ff" : "#fff",
            }}
          >
            Lot / Plan (SPI)
          </button>

          <button
            onClick={() => setInputMode("address")}
            style={{
              padding: "8px 10px",
              borderRadius: 8,
              border: "1px solid #ccc",
              background: inputMode === "address" ? "#eef6ff" : "#fff",
            }}
          >
            Address
          </button>

          <button
            onClick={() => setInputMode("map")}
            style={{
              padding: "8px 10px",
              borderRadius: 8,
              border: "1px solid #ccc",
              background: inputMode === "map" ? "#eef6ff" : "#fff",
            }}
          >
            Map click
          </button>
        </div>

        {inputMode === "spi" && (
          <div style={{ marginTop: 12 }}>
            <label style={{ display: "block", fontSize: 12, color: "#666" }}>SPI (Lot/Plan)</label>
            <input
              value={spi ?? ""}
              onChange={(e) => setSpi(e.target.value || undefined)}
              placeholder="e.g. 1\\TP579566"
              style={{ width: "100%", padding: 10, borderRadius: 8, border: "1px solid #ccc" }}
            />
          </div>
        )}

        {inputMode === "address" && (
          <div style={{ marginTop: 12 }}>
            <label style={{ display: "block", fontSize: 12, color: "#666" }}>Address</label>

            {isLoaded ? (
              <AddressSearchInput
                value={address ?? ""}
                onChange={(val) => setAddress(val || undefined)}
                onSelect={({ address, lat, lon }) => {
                  setAddress(address || undefined);
                  setLatLng({ lat, lon });
                  setInputMode("map");
                }}
              />
            ) : (
              <input
                value={address ?? ""}
                onChange={(e) => setAddress(e.target.value || undefined)}
                placeholder="Loading address search…"
                style={{ width: "100%", padding: 10, borderRadius: 8, border: "1px solid #ccc" }}
              />
            )}
          </div>
        )}

        {inputMode === "map" && (
          <div style={{ marginTop: 12 }}>
            {isLoaded ? (
              <MapSelector onSelect={onMapSelect} />
            ) : (
              <div style={{ fontSize: 13, color: "#666" }}>
                Map is loading… (once loaded, click to drop a pin)
              </div>
            )}
          </div>
        )}

        <textarea
          value={userQuestion}
          onChange={(e) => setUserQuestion(e.target.value)}
          rows={3}
          style={{ width: "100%", marginTop: 12 }}
        />

        <button onClick={submit} disabled={loading} style={{ marginTop: 10 }}>
          {loading ? "Submitting…" : "Submit"}
        </button>

        {inputMode === "map" && latLng && !hasSubmitted && (
          <div
            style={{
              marginTop: 10,
              padding: "10px 12px",
              borderRadius: 8,
              background: "#eef6ff",
              border: "1px solid #cfe3ff",
              color: "#1a4d8f",
              fontSize: 13,
            }}
          >
            📍 <strong>Pin selected</strong> — click <strong>Submit</strong> to fetch planning controls.
          </div>
        )}

        {error && <div style={{ color: "crimson", marginTop: 10 }}>{error}</div>}
      </div>

      {effectiveContextId && (
        <DocumentUploadPanel
          uploadApiUrl={urls.UPLOAD_API}
          userId={"demo-user"}
          contextId={effectiveContextId}
          defaultDocKind="vicplan"
          onUploaded={({ metaKey }) => {
            if (metaKey) refreshDocMeta(metaKey);
          }}
        />
      )}

      {draftProperty && (
        <DraftPropertyDetailsPanel
          draft={draftProperty}
          creating={creatingJob}
          error={draftError}
          onCreateJob={() => createJobFromDraft(draftProperty)}
        />
      )}

      {hasSubmitted && planningIndicative && (
        <div
          style={{
            marginTop: 12,
            marginBottom: 12,
            padding: 12,
            borderRadius: 10,
            border: "1px solid #ffe8a3",
            background: "#fff8db",
            color: "#4f3b00",
          }}
        >
          <strong>Important:</strong> Zone results are usually reliable, but{" "}
          <strong>overlays and schedules are indicative only</strong> from ArcGIS. For accurate overlays +
          clause/schedule analysis, <strong>upload a VicPlan Planning Property Report (PPR)</strong>.
          <div style={{ marginTop: 8 }}>
            <a
              href={buildVicPlanPprUrl(spi, planningAddress || address)}
              target="_blank"
              rel="noreferrer"
              style={{ fontWeight: 600 }}
            >
              Open VicPlan Planning Property Report ↗
            </a>
          </div>
        </div>
      )}

      {hasSubmitted && (
        <>
          <PropertySummaryPanel
            spi={spi}
            address={planningAddress || address}
            lga={planningLga}
            planningScheme={planningScheme}
          />

          <div
            style={{
              marginTop: 16,
              padding: 14,
              border: "1px solid #ddd",
              borderRadius: 8,
              background: "#fdfefe",
            }}
          >
            <h3 style={{ marginTop: 0 }}>Planning (zones & overlays)</h3>

            <div style={{ marginLeft: 12, marginBottom: 12 }}>
              <PlanningStatusBadge indicative={planningIndicative} />
              <div style={{ fontSize: 12, color: "#555", marginLeft: 12, marginTop: 4 }}>
                {planningSourceLabel(planningIndicative)}
              </div>

              {!planningIndicative && authoritativeDoc && (
                <div style={{ marginTop: 6, fontSize: 13, color: "#2e7d32" }}>
                  Evidence: <strong>{authoritativeDoc.filename}</strong>
                </div>
              )}
            </div>

            <div style={{ marginTop: 8 }}>
              <strong>Zones:</strong>
              <ul style={{ marginTop: 6 }}>
                {zones.length ? (
                  zones.map((z, i) => (
                    <li key={i}>
                      <code>{z.code}</code>
                      {z.name ? ` — ${z.name}` : ""}
                    </li>
                  ))
                ) : (
                  <li>—</li>
                )}
              </ul>

              <strong>
                Overlays{" "}
                {planningIndicative ? (
                  <span style={{ color: "#a15c00" }}>(indicative)</span>
                ) : (
                  <span style={{ color: "#1b5e20" }}>(authoritative)</span>
                )}
                :
              </strong>

              <ul style={{ marginTop: 6 }}>
                {overlays.length ? (
                  overlays.map((o, i) => (
                    <li key={i}>
                      <code>{o.code}</code>
                      {o.name ? ` — ${o.name}` : ""}
                    </li>
                  ))
                ) : (
                  <li>
                    —{" "}
                    <span style={{ color: "#666" }}>(Upload VicPlan PPR for authoritative overlays)</span>
                  </li>
                )}
              </ul>

              {!planningIndicative && (
                <div style={{ fontSize: 12, color: "#2e7d32", marginTop: 6 }}>
                  Evidence sourced from uploaded VicPlan Planning Property Report.
                </div>
              )}
            </div>
          </div>
        </>
      )}

      {activeContextId && !activeContextId.startsWith("DRAFT-") && (
        <div style={{ marginTop: 24, padding: 16, border: "1px solid #ddd", borderRadius: 8 }}>
          <h3>Job Chat</h3>
          <div style={{ maxHeight: 300, overflowY: "auto", marginBottom: 16 }}>
            {jobMessages.map((msg, i) => (
              <div key={i} style={{ marginBottom: 12 }}>
                <strong>{msg.role === "user" ? "You" : "Assistant"}:</strong> {msg.content}
              </div>
            ))}
          </div>

          <input
            type="text"
            placeholder="Ask something about this property…"
            onKeyDown={(e) => {
              if (e.key === "Enter" && e.currentTarget.value.trim()) {
                sendJobMessage(e.currentTarget.value.trim());
                e.currentTarget.value = "";
              }
            }}
            style={{ width: "100%", padding: 10, borderRadius: 8, border: "1px solid #ccc" }}
          />
        </div>
      )}

      {documents?.length > 0 && (
        <DocumentListPanel
          documents={documents}
          loading={documentsLoading}
          activeContextId={effectiveContextId}
          onRefreshMeta={refreshDocMeta}
          onApprovePromotion={approvePromotion}
          onVicPlanReady={handleVicPlanReady}
        />
      )}

      <details style={{ marginTop: 18 }}>
        <summary>Debug (URLs)</summary>
        <pre style={{ whiteSpace: "pre-wrap" }}>{JSON.stringify(urls, null, 2)}</pre>
      </details>
    </div>
  );
}