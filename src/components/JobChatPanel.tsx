type ChatMessage = {
  role: "user" | "assistant";
  content: string;
};

type Props = {
  messages: ChatMessage[];
  onSend: (message: string) => void;
};

export default function JobChatPanel({ messages, onSend }: Props) {
  const [input, setInput] = useState("");

  return (
    <div style={{ marginTop: 20 }}>
      <h3>Planning advice</h3>

      <div
        style={{
          maxHeight: 260,
          overflowY: "auto",
          border: "1px solid #ccc",
          borderRadius: 8,
          padding: 10,
          background: "#fff",
        }}
      >
        {messages.map((m, i) => (
          <div key={i} style={{ marginBottom: 8 }}>
            <strong>{m.role === "user" ? "You" : "Assistant"}:</strong>{" "}
            {m.content}
          </div>
        ))}
      </div>

      <textarea
        value={input}
        onChange={(e) => setInput(e.target.value)}
        rows={3}
        style={{ width: "100%", marginTop: 8 }}
      />

      <button
        onClick={() => {
          if (!input.trim()) return;
          onSend(input);
          setInput("");
        }}
        style={{ marginTop: 8 }}
      >
        Ask question
      </button>
    </div>
  );
}
