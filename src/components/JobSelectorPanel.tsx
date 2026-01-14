type Job = {
  context_id: string;
  address?: string;
  spi?: string;
  updated_at?: string;
};

type Props = {
  jobs: Job[];
  activeContextId?: string | null;
  onSelect: (contextId: string) => void;
};

export default function JobSelectorPanel({
  jobs,
  activeContextId,
  onSelect,
}: Props) {
  if (!jobs.length) return null;

  return (
    <div style={{ marginBottom: 16 }}>
      <h3>Saved jobs</h3>

      <ul style={{ paddingLeft: 0, listStyle: "none" }}>
        {jobs.map((job) => {
          const isActive = job.context_id === activeContextId;
          return (
            <li
              key={job.context_id}
              style={{
                padding: "10px 12px",
                borderRadius: 8,
                border: isActive ? "2px solid #1a73e8" : "1px solid #ccc",
                marginBottom: 8,
                cursor: "pointer",
                background: isActive ? "#eef6ff" : "#fff",
              }}
              onClick={() => onSelect(job.context_id)}
            >
              <strong>
                {job.address || job.spi || job.context_id}
              </strong>
              <div style={{ fontSize: 12, color: "#666" }}>
                {job.context_id}
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
