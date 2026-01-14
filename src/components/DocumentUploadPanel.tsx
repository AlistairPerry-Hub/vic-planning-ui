import { useMemo, useRef, useState } from "react";

type UploadResult = {
  metaKey?: string;
  bucket?: string;
  key?: string;
  contextId?: string;
};

type Props = {
  uploadApiUrl: string;
  userId: string;
  contextId: string;
  defaultDocKind?: string; // e.g. "vicplan"
  onUploaded?: (result: UploadResult) => void;
};

type PresignResponse = {
  ok?: boolean;
  error?: string;
  message?: string;
  context?: { id?: string; user_id?: string; type?: string };
  upload?: {
    method?: string;
    url?: string;
    headers?: Record<string, string>;
    bucket?: string;
    key?: string;
    meta_key?: string;        // current shape
    upload_url?: string;      // legacy shape
    metaKey?: string;         // possible camelCase variant
  };
};

function isProbablyUrlSet(url: string) {
  return Boolean(url && url.startsWith("https://"));
}

// Fetch helper that never throws “silently”
async function fetchJson(url: string, payload: any): Promise<{ res: Response; data: any; text: string }> {
  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });

  const text = await res.text();
  let data: any = null;
  try {
    data = JSON.parse(text);
  } catch {
    // keep text for error reporting
  }
  return { res, data, text };
}

// XHR upload with progress reporting
function xhrPut(
  url: string,
  file: File,
  headers: Record<string, string>,
  onProgress?: (pct: number) => void
): Promise<void> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("PUT", url, true);

    Object.entries(headers || {}).forEach(([k, v]) => {
      try {
        xhr.setRequestHeader(k, v);
      } catch {
        // ignore invalid header names/values
      }
    });

    xhr.upload.onprogress = (evt) => {
      if (!evt.lengthComputable) return;
      const pct = Math.round((evt.loaded / evt.total) * 100);
      onProgress?.(pct);
    };

    xhr.onerror = () => reject(new Error("Network error during upload (XHR onerror)"));
    xhr.onabort = () => reject(new Error("Upload aborted"));
    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) return resolve();
      reject(new Error(`Upload failed (HTTP ${xhr.status}) ${xhr.responseText || ""}`.trim()));
    };

    xhr.send(file);
  });
}

export default function DocumentUploadPanel({
  uploadApiUrl,
  userId,
  contextId,
  defaultDocKind = "vicplan",
  onUploaded,
}: Props) {
  const inputRef = useRef<HTMLInputElement | null>(null);

  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState<number | null>(null);
  const [uiError, setUiError] = useState<string | null>(null);
  const [uiInfo, setUiInfo] = useState<string | null>(null);

  const wired = useMemo(() => isProbablyUrlSet(uploadApiUrl), [uploadApiUrl]);

  async function handleFile(file: File) {
    setUiError(null);
    setUiInfo(null);
    setProgress(null);

    if (!file) return;

    if (!wired) {
      setUiError("Upload API is not configured (uploadApiUrl is missing or not a valid https URL).");
      return;
    }

    setBusy(true);

    try {
      // 1) Get presigned upload URL + metadata
      const presignPayload = {
        user_id: userId,
        context_id: contextId,
        doc_kind: defaultDocKind,
        filename: file.name,
        content_type: file.type || "application/octet-stream",
      };

      console.log("📤 Presign request", presignPayload);

      const { res, data, text } = await fetchJson(uploadApiUrl, presignPayload);
      const parsed: PresignResponse = (data || {}) as any;

      console.log("📥 Presign response", parsed || text);

      if (!res.ok || !parsed?.ok) {
        const msg = parsed?.error || parsed?.message || `Presign failed (HTTP ${res.status})`;
        throw new Error(msg);
      }

      const upload = parsed.upload || {};
      const putUrl = upload.url || upload.upload_url;
      const bucket = upload.bucket;
      const key = upload.key;

      // Robust meta_key resolution (current shape + legacy + fallback)
      const metaKey =
        upload.meta_key ||
        upload.metaKey ||
        (key ? `${key}.meta.json` : undefined);

      if (!putUrl || !bucket || !key || !metaKey) {
        throw new Error(
          "Presign response missing required fields (url/bucket/key/meta_key). " +
            "Please check the backend presign endpoint response format."
        );
      }

      console.log("Using meta_key:", metaKey);

      // 2) Perform the actual file upload to S3
      const headers: Record<string, string> = {
        ...(upload.headers || {}),
      };

      if (!headers["Content-Type"]) {
        headers["Content-Type"] = file.type || "application/octet-stream";
      }

      console.log("⬆️ Starting S3 upload →", putUrl);

      await xhrPut(putUrl, file, headers, (pct) => setProgress(pct));

      setUiInfo("Upload successful ✓");
      console.log("✅ File uploaded successfully");

      // Reset input
      if (inputRef.current) inputRef.current.value = "";

      // Notify parent component
      onUploaded?.({
        metaKey,
        bucket,
        key,
        contextId: parsed?.context?.id || contextId,
      });

      console.log("onUploaded called with metaKey:", metaKey);
    } catch (err: any) {
      console.error("❌ Upload process failed", err);
      setUiError(err?.message || "Upload failed. Please try again.");
    } finally {
      setBusy(false);
      setProgress(null);
    }
  }

  return (
    <div
      style={{
        marginTop: 16,
        padding: 14,
        border: "1px solid #ddd",
        borderRadius: 10,
        background: "#fff",
      }}
    >
      <h3 style={{ marginTop: 0, marginBottom: 10 }}>Upload documents</h3>

      {/* Small debug/status line */}
      <div style={{ fontSize: 12, color: "#666", marginBottom: 10 }}>
        Panel ready · context: <code>{contextId}</code> · API:{" "}
        <strong>{wired ? "connected" : "not configured"}</strong>
      </div>

      <div style={{ display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap" }}>
        <input
          ref={inputRef}
          type="file"
          accept=".pdf,application/pdf"
          disabled={busy}
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) handleFile(f);
          }}
        />

        {busy && (
          <span style={{ fontSize: 13, color: "#1a4d8f" }}>
            Uploading{progress !== null ? `… ${progress}%` : "…"}
          </span>
        )}
      </div>

      {uiError && (
        <div
          style={{
            marginTop: 10,
            padding: "10px 12px",
            borderRadius: 8,
            border: "1px solid #f5c2c7",
            background: "#f8d7da",
            color: "#842029",
            fontSize: 13,
            whiteSpace: "pre-wrap",
          }}
        >
          {uiError}
        </div>
      )}

      {uiInfo && (
        <div
          style={{
            marginTop: 10,
            padding: "10px 12px",
            borderRadius: 8,
            border: "1px solid #cfe3ff",
            background: "#eef6ff",
            color: "#1a4d8f",
            fontSize: 13,
          }}
        >
          {uiInfo}
        </div>
      )}

      {!wired && (
        <div style={{ marginTop: 10, fontSize: 12, color: "#666" }}>
          Note: Upload functionality is disabled because <code>uploadApiUrl</code> is not a valid HTTPS URL.
        </div>
      )}
    </div>
  );
}