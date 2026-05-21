import { useState, useRef, useEffect } from "react";

const DEFAULT_LISTS = [
  { id: "media", name: "Media Platform", color: "#7b9e87" },
  { id: "wc", name: "Women's Collective", color: "#c17b8a" },
  { id: "growth", name: "My Growth", color: "#e8a838" },
];

const DEFAULT_TASKS = [
  { id: 1, listId: "media", title: "H1 checkpoint status", context: "Check Jira for DESIC and Tiger team H1 milestones", sources: [], date: "", status: "idle", messages: [], fileData: null },
  { id: 2, listId: "wc", title: "WLTA retro follow-up", context: "Check Slack for outstanding WLTA action items", sources: [], date: "", status: "idle", messages: [], fileData: null },
  { id: 3, listId: "growth", title: "LinkedIn article draft", context: "", sources: [], date: "", status: "idle", messages: [], fileData: null },
];

const MCP_SERVERS = [
  { type: "url", url: "https://mcp.slack.com/mcp", name: "slack" },
  { type: "url", url: "https://drivemcp.googleapis.com/mcp/v1", name: "google-drive" },
  { type: "url", url: "https://mcp.atlassian.com/v1/mcp", name: "atlassian" },
  { type: "url", url: "https://mcp.canva.com/mcp", name: "canva" },
  { type: "url", url: "https://gmailmcp.googleapis.com/mcp/v1", name: "gmail" },
];

const LIST_COLORS = [
  "#7b9e87","#c17b8a","#e8a838","#7b8fbe","#b07b5e","#5e9eae","#9e7bb0","#7b9e9e"
];

const STATUS_CONFIG = {
  idle: { color: "#d4cfc7", glow: false },
  running: { color: "#e8a838", glow: true },
  done: { color: "#7b9e87", glow: false },
  error: { color: "#c0504d", glow: false },
};

function useLocalStorage(key, defaultValue) {
  const [value, setValue] = useState(() => {
    try {
      const stored = localStorage.getItem(key);
      return stored ? JSON.parse(stored) : defaultValue;
    } catch {
      return defaultValue;
    }
  });

  useEffect(() => {
    try {
      localStorage.setItem(key, JSON.stringify(value));
    } catch {}
  }, [key, value]);

  return [value, setValue];
}

async function callClaude(messages, context, fileData, onDone) {
  const systemPrompt = [
    "You are a personal assistant helping Cheryl, an Engineering Manager at Canva in Perth.",
    "You have access to Slack, Google Drive, Atlassian/Jira, Canva, and Gmail connectors.",
    "Use them proactively when the task requires it.",
    context ? `Task context: ${context}` : ""
  ].filter(Boolean).join("\n");

  const apiMessages = messages.map((m, i) => {
    if (m.role === "user" && fileData && i === 0) {
      return {
        role: "user",
        content: [
          { type: "document", source: { type: "base64", media_type: fileData.type, data: fileData.data } },
          { type: "text", text: m.content }
        ]
      };
    }
    return { role: m.role, content: m.content };
  });

  const response = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      model: "claude-sonnet-4-20250514",
      max_tokens: 1000,
      system: systemPrompt,
      messages: apiMessages,
      mcp_servers: MCP_SERVERS,
    })
  });

  const data = await response.json();
  if (data.error) throw new Error(data.error.message);
  const text = data.content.filter(b => b.type === "text").map(b => b.text).join("\n");
  onDone(text);
  return text;
}

function ListColumn({ list, tasks, onTaskClick, onAddTask, onRenameList, onDeleteList, onColorChange }) {
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState(list.name);
  const [showColors, setShowColors] = useState(false);

  const saveEdit = () => { setEditing(false); onRenameList(list.id, name); };

  return (
    <div style={{ flex: "0 0 280px", display: "flex", flexDirection: "column", position: "relative" }}>
      <div style={{ marginBottom: 12, display: "flex", alignItems: "center", gap: 8 }}>
        <div
          style={{ width: 12, height: 12, borderRadius: "50%", background: list.color, cursor: "pointer", flexShrink: 0, border: "2px solid rgba(255,255,255,0.6)", boxShadow: `0 0 0 2px ${list.color}40` }}
          onClick={() => setShowColors(v => !v)}
        />
        {showColors && (
          <div style={{ position: "absolute", top: 20, left: 0, zIndex: 50, background: "white", borderRadius: 8, padding: 8, boxShadow: "0 4px 16px rgba(0,0,0,0.15)", display: "flex", gap: 6, flexWrap: "wrap", width: 128 }}>
            {LIST_COLORS.map(c => (
              <div key={c} onClick={() => { onColorChange(list.id, c); setShowColors(false); }}
                style={{ width: 20, height: 20, borderRadius: "50%", background: c, cursor: "pointer", border: c === list.color ? "2px solid #2c2c2c" : "2px solid transparent" }} />
            ))}
          </div>
        )}
        {editing ? (
          <input autoFocus value={name} onChange={e => setName(e.target.value)} onBlur={saveEdit} onKeyDown={e => e.key === "Enter" && saveEdit()}
            style={{ border: "none", borderBottom: `2px solid ${list.color}`, background: "transparent", fontSize: "16px", fontFamily: "'Caveat', cursive", fontWeight: 700, color: "#2c2c2c", outline: "none", flex: 1 }} />
        ) : (
          <span onClick={() => setEditing(true)}
            style={{ fontSize: "16px", fontWeight: 700, color: "#2c2c2c", fontFamily: "'Caveat', cursive", cursor: "text", borderBottom: `2px solid ${list.color}`, flex: 1, paddingBottom: 1 }}>
            {list.name}
          </span>
        )}
        <span style={{ fontSize: "11px", color: "#bbb", fontFamily: "monospace", background: "rgba(255,255,255,0.5)", borderRadius: 8, padding: "1px 6px" }}>{tasks.length}</span>
        <button onClick={() => onDeleteList(list.id)} style={{ background: "none", border: "none", cursor: "pointer", color: "#ccc", fontSize: "16px", padding: "0 2px", lineHeight: 1 }} title="Remove list">×</button>
      </div>

      <div style={{ flex: 1 }}>
        {tasks.map(task => (
          <TaskCard key={task.id} task={task} listColor={list.color} onClick={onTaskClick} />
        ))}
      </div>

      <button onClick={() => onAddTask(list.id)}
        style={{ width: "100%", background: "none", border: `1px dashed ${list.color}80`, borderRadius: "3px", padding: "7px", cursor: "pointer", fontFamily: "'Caveat', cursive", fontSize: "14px", color: `${list.color}aa`, marginTop: 6, transition: "all 0.15s" }}
        onMouseEnter={e => e.currentTarget.style.background = `${list.color}15`}
        onMouseLeave={e => e.currentTarget.style.background = "none"}>
        + add task
      </button>
    </div>
  );
}

function TaskCard({ task, listColor, onClick }) {
  const s = STATUS_CONFIG[task.status];
  return (
    <div onClick={() => onClick(task)}
      style={{ background: "rgba(255,255,255,0.72)", borderRadius: "3px", padding: "10px 12px 8px", marginBottom: 7, cursor: "pointer", borderLeft: `3px solid ${listColor}`, boxShadow: "1px 2px 8px rgba(0,0,0,0.06)", transition: "transform 0.1s, box-shadow 0.1s", backdropFilter: "blur(4px)" }}
      onMouseEnter={e => { e.currentTarget.style.transform = "translateY(-1px)"; e.currentTarget.style.boxShadow = "2px 5px 14px rgba(0,0,0,0.11)"; }}
      onMouseLeave={e => { e.currentTarget.style.transform = "translateY(0)"; e.currentTarget.style.boxShadow = "1px 2px 8px rgba(0,0,0,0.06)"; }}>
      <div style={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between", gap: 8 }}>
        <span style={{ fontSize: "17px", fontWeight: 600, color: "#2c2c2c", fontFamily: "'Caveat', cursive", lineHeight: 1.2, flex: 1 }}>{task.title}</span>
        <span style={{ width: 9, height: 9, borderRadius: "50%", background: s.color, flexShrink: 0, marginTop: 4, boxShadow: s.glow ? `0 0 7px ${s.color}` : "none", animation: s.glow ? "pulse 1.4s ease-in-out infinite" : "none" }} />
      </div>
      {task.context && (
        <div style={{ fontSize: "13px", color: "#999", marginTop: 3, fontFamily: "'Caveat', cursive", lineHeight: 1.3 }}>
          {task.context.length > 55 ? task.context.slice(0, 55) + "…" : task.context}
        </div>
      )}
      <div style={{ display: "flex", gap: 8, marginTop: 5, alignItems: "center" }}>
        {task.fileData && <span style={{ fontSize: "11px", color: "#aaa", fontFamily: "monospace", background: "#f0ece3", padding: "1px 5px", borderRadius: 3 }}>📄 doc</span>}
        {task.sources?.length > 0 && <span style={{ fontSize: "11px", color: "#aaa", fontFamily: "monospace", background: "#f0ece3", padding: "1px 5px", borderRadius: 3 }}>🔗 {task.sources.length}</span>}
        {task.date && <span style={{ fontSize: "11px", color: "#ccc", fontFamily: "monospace" }}>{task.date}</span>}
        {task.messages.length > 0 && <span style={{ fontSize: "11px", color: "#ccc", fontFamily: "monospace", marginLeft: "auto" }}>{task.messages.length} msgs</span>}
      </div>
    </div>
  );
}

function ChatPanel({ task, listColor, onClose, onUpdate }) {
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [localMsgs, setLocalMsgs] = useState(task.messages || []);
  const [context, setContext] = useState(task.context || "");
  const [editingCtx, setEditingCtx] = useState(false);
  const [sources, setSources] = useState(task.sources || []);
  const [newSource, setNewSource] = useState("");
  const [fileData, setFileData] = useState(task.fileData || null);
  const bottomRef = useRef(null);
  const fileRef = useRef(null);

  useEffect(() => { bottomRef.current?.scrollIntoView({ behavior: "smooth" }); }, [localMsgs, loading]);
  useEffect(() => {
    setLocalMsgs(task.messages || []);
    setContext(task.context || "");
    setSources(task.sources || []);
    setFileData(task.fileData || null);
  }, [task.id]);

  const saveContext = () => { setEditingCtx(false); onUpdate(task.id, { context, sources, fileData }); };

  const addSource = () => {
    if (!newSource.trim()) return;
    const updated = [...sources, newSource.trim()];
    setSources(updated); setNewSource(""); onUpdate(task.id, { sources: updated });
  };

  const removeSource = (i) => {
    const updated = sources.filter((_, idx) => idx !== i);
    setSources(updated); onUpdate(task.id, { sources: updated });
  };

  const handleFile = (e) => {
    const file = e.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const fd = { name: file.name, type: file.type, data: reader.result.split(",")[1] };
      setFileData(fd); onUpdate(task.id, { fileData: fd });
    };
    reader.readAsDataURL(file);
  };

  const removeFile = () => { setFileData(null); onUpdate(task.id, { fileData: null }); };

  const send = async (text) => {
    if (!text.trim() || loading) return;
    const fullContext = [context, sources.length ? `Context sources: ${sources.join(", ")}` : ""].filter(Boolean).join("\n");
    const userMsg = { role: "user", content: text };
    const newMsgs = [...localMsgs, userMsg];
    setLocalMsgs(newMsgs); setInput(""); setLoading(true);
    onUpdate(task.id, { messages: newMsgs, status: "running" });
    try {
      let reply = "";
      await callClaude(newMsgs, fullContext, localMsgs.length === 0 ? fileData : null, r => { reply = r; });
      const aMsg = { role: "assistant", content: reply };
      const final = [...newMsgs, aMsg];
      setLocalMsgs(final);
      onUpdate(task.id, { messages: final, status: "done" });
    } catch (err) {
      const final = [...newMsgs, { role: "assistant", content: `⚠️ ${err.message}` }];
      setLocalMsgs(final);
      onUpdate(task.id, { messages: final, status: "error" });
    }
    setLoading(false);
  };

  return (
    <div style={{ position: "fixed", top: 0, right: 0, width: 440, height: "100vh", background: "#faf8f4", borderLeft: "1px solid #e8e2d8", display: "flex", flexDirection: "column", zIndex: 100, boxShadow: "-8px 0 40px rgba(0,0,0,0.13)", animation: "slideIn 0.18s ease-out" }}>
      <div style={{ padding: "14px 18px 10px", borderBottom: "1px solid #ece7de", background: "#f5f2ec", flexShrink: 0 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 8 }}>
          <div style={{ width: 10, height: 10, borderRadius: "50%", background: listColor, flexShrink: 0 }} />
          <div style={{ fontFamily: "'Caveat', cursive", fontSize: "21px", fontWeight: 700, color: "#2c2c2c", flex: 1, lineHeight: 1.1 }}>{task.title}</div>
          <button onClick={onClose} style={{ background: "none", border: "none", cursor: "pointer", color: "#bbb", fontSize: "18px", padding: "0 4px" }}>✕</button>
        </div>
        {editingCtx ? (
          <textarea autoFocus value={context} onChange={e => setContext(e.target.value)} onBlur={saveContext}
            placeholder="Context or instructions for this task…"
            style={{ width: "100%", border: "1px solid #ddd", borderRadius: 4, padding: "6px 8px", fontSize: "13px", fontFamily: "'Caveat', cursive", background: "white", resize: "vertical", minHeight: 56, outline: "none", color: "#555", boxSizing: "border-box", marginBottom: 6 }} />
        ) : (
          <div onClick={() => setEditingCtx(true)}
            style={{ fontSize: "13px", fontFamily: "'Caveat', cursive", color: context ? "#666" : "#bbb", cursor: "text", padding: "4px 0", lineHeight: 1.4, borderBottom: "1px dashed #ddd", marginBottom: 8 }}>
            {context || "＋ Add context or instructions…"}
          </div>
        )}
        <div style={{ marginBottom: 6 }}>
          {sources.map((s, i) => (
            <div key={i} style={{ display: "inline-flex", alignItems: "center", gap: 4, background: "#ede9e0", borderRadius: 10, padding: "2px 8px", fontSize: "11px", fontFamily: "monospace", color: "#777", marginRight: 4, marginBottom: 4 }}>
              🔗 {s.length > 28 ? s.slice(0, 28) + "…" : s}
              <span onClick={() => removeSource(i)} style={{ cursor: "pointer", color: "#bbb" }}>×</span>
            </div>
          ))}
          <div style={{ display: "flex", gap: 4, marginTop: 2 }}>
            <input value={newSource} onChange={e => setNewSource(e.target.value)} onKeyDown={e => e.key === "Enter" && addSource()}
              placeholder="＋ Jira ticket, Slack channel, Drive link…"
              style={{ flex: 1, border: "none", borderBottom: "1px dashed #ddd", background: "transparent", fontSize: "12px", fontFamily: "'Caveat', cursive", outline: "none", color: "#888", padding: "2px 0" }} />
          </div>
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
          {fileData ? (
            <div style={{ display: "flex", alignItems: "center", gap: 6, background: "#ede9e0", borderRadius: 6, padding: "3px 8px", fontSize: "12px", fontFamily: "monospace", color: "#666" }}>
              📄 {fileData.name}
              <span onClick={removeFile} style={{ cursor: "pointer", color: "#bbb" }}>×</span>
            </div>
          ) : (
            <button onClick={() => fileRef.current.click()}
              style={{ background: "none", border: "1px dashed #ccc", borderRadius: 4, padding: "3px 10px", cursor: "pointer", fontSize: "12px", fontFamily: "'Caveat', cursive", color: "#bbb" }}>
              ＋ upload doc
            </button>
          )}
          <input ref={fileRef} type="file" accept=".pdf,.txt,.md,.doc,.docx" onChange={handleFile} style={{ display: "none" }} />
          <div style={{ marginLeft: "auto", display: "flex", gap: 5 }}>
            {["Slack","Jira","Drive","Canva","Gmail"].map(c => (
              <span key={c} style={{ fontSize: "10px", padding: "1px 5px", borderRadius: 8, background: "#e8e2d8", color: "#999", fontFamily: "monospace" }}>{c}</span>
            ))}
          </div>
        </div>
      </div>

      <div style={{ flex: 1, overflowY: "auto", padding: "14px 18px" }}>
        {localMsgs.length === 0 && (
          <div style={{ textAlign: "center", color: "#ccc", fontFamily: "'Caveat', cursive", fontSize: "15px", marginTop: 48, lineHeight: 1.8 }}>
            What should the agent do<br />with this task?
          </div>
        )}
        {localMsgs.map((m, i) => (
          <div key={i} style={{ marginBottom: 12, display: "flex", justifyContent: m.role === "user" ? "flex-end" : "flex-start" }}>
            <div style={{ maxWidth: "87%", padding: "9px 13px", borderRadius: m.role === "user" ? "14px 14px 2px 14px" : "14px 14px 14px 2px", background: m.role === "user" ? "#2c2c2c" : "white", color: m.role === "user" ? "white" : "#2c2c2c", fontSize: "13.5px", lineHeight: 1.55, fontFamily: m.role === "user" ? "'Caveat', cursive" : "Georgia, serif", boxShadow: "0 1px 4px rgba(0,0,0,0.07)", whiteSpace: "pre-wrap" }}>
              {m.content}
            </div>
          </div>
        ))}
        {loading && (
          <div style={{ display: "flex", gap: 5, padding: "8px 0" }}>
            {[0,1,2].map(i => (
              <div key={i} style={{ width: 7, height: 7, borderRadius: "50%", background: listColor, animation: `bounce 1.2s ease-in-out ${i * 0.18}s infinite` }} />
            ))}
          </div>
        )}
        <div ref={bottomRef} />
      </div>

      <div style={{ padding: "10px 14px 14px", borderTop: "1px solid #ece7de", background: "#f5f2ec", flexShrink: 0 }}>
        <div style={{ display: "flex", gap: 8, alignItems: "flex-end" }}>
          <textarea value={input} onChange={e => setInput(e.target.value)}
            onKeyDown={e => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); send(input); }}}
            placeholder="Tell the agent what to do…" disabled={loading} rows={2}
            style={{ flex: 1, border: "1px solid #ddd", borderRadius: 8, padding: "9px 12px", fontSize: "14px", fontFamily: "'Caveat', cursive", background: "white", resize: "none", outline: "none", color: "#2c2c2c", lineHeight: 1.4 }} />
          <button onClick={() => send(input)} disabled={loading || !input.trim()}
            style={{ background: input.trim() && !loading ? listColor : "#ddd", color: "white", border: "none", borderRadius: 8, width: 44, height: 44, cursor: input.trim() && !loading ? "pointer" : "default", fontSize: "18px", transition: "background 0.2s", flexShrink: 0 }}>→</button>
        </div>
      </div>
    </div>
  );
}

function AddTaskModal({ listId, listName, listColor, onAdd, onClose }) {
  const [title, setTitle] = useState("");
  const [context, setContext] = useState("");
  const [date, setDate] = useState("");
  return (
    <div style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,0.28)", display: "flex", alignItems: "center", justifyContent: "center", zIndex: 200 }} onClick={onClose}>
      <div style={{ background: "#faf8f4", borderRadius: 8, padding: "24px 26px", width: 380, boxShadow: "0 12px 40px rgba(0,0,0,0.18)", borderTop: `4px solid ${listColor}` }} onClick={e => e.stopPropagation()}>
        <div style={{ fontFamily: "'Caveat', cursive", fontSize: "13px", color: "#bbb", marginBottom: 4, fontWeight: 600, letterSpacing: 1, textTransform: "uppercase" }}>{listName}</div>
        <input autoFocus value={title} onChange={e => setTitle(e.target.value)}
          onKeyDown={e => e.key === "Enter" && title.trim() && (onAdd({ title, context, date, listId }), onClose())}
          placeholder="Task name…"
          style={{ width: "100%", border: "none", borderBottom: `2px solid ${listColor}`, padding: "6px 0", fontSize: "20px", fontFamily: "'Caveat', cursive", background: "transparent", outline: "none", marginBottom: 14, color: "#2c2c2c", boxSizing: "border-box" }} />
        <textarea value={context} onChange={e => setContext(e.target.value)} placeholder="Context or agent instructions…"
          style={{ width: "100%", border: "1px solid #e0dbd2", borderRadius: 4, padding: "8px 10px", fontSize: "14px", fontFamily: "'Caveat', cursive", background: "white", resize: "vertical", minHeight: 72, outline: "none", marginBottom: 10, color: "#555", boxSizing: "border-box" }} />
        <input type="date" value={date} onChange={e => setDate(e.target.value)}
          style={{ border: "1px solid #e0dbd2", borderRadius: 4, padding: "5px 8px", fontSize: "13px", background: "white", outline: "none", marginBottom: 18, color: "#777", fontFamily: "monospace" }} />
        <div style={{ display: "flex", gap: 8, justifyContent: "flex-end" }}>
          <button onClick={onClose} style={{ padding: "8px 16px", borderRadius: 4, border: "1px solid #ddd", background: "white", cursor: "pointer", fontFamily: "'Caveat', cursive", fontSize: "15px", color: "#777" }}>Cancel</button>
          <button onClick={() => { if (title.trim()) { onAdd({ title, context, date, listId }); onClose(); }}}
            style={{ padding: "8px 22px", borderRadius: 4, border: "none", background: listColor, color: "white", cursor: "pointer", fontFamily: "'Caveat', cursive", fontSize: "15px" }}>Add</button>
        </div>
      </div>
    </div>
  );
}

export default function App() {
  const [lists, setLists] = useLocalStorage("myboard-lists", DEFAULT_LISTS);
  const [tasks, setTasks] = useLocalStorage("myboard-tasks", DEFAULT_TASKS);
  const [activeTask, setActiveTask] = useState(null);
  const [addingTo, setAddingTo] = useState(null);
  const nextId = useRef(Math.max(...(tasks.map(t => t.id) || [0])) + 1);

  const updateTask = (id, updates) => {
    setTasks(prev => prev.map(t => t.id === id ? { ...t, ...updates } : t));
    setActiveTask(prev => prev?.id === id ? { ...prev, ...updates } : prev);
  };

  const addTask = ({ title, context, date, listId }) => {
    setTasks(prev => [...prev, { id: nextId.current++, listId, title, context, date, status: "idle", messages: [], sources: [], fileData: null }]);
  };

  const addList = () => {
    setLists(prev => [...prev, { id: `list_${Date.now()}`, name: "New List", color: LIST_COLORS[prev.length % LIST_COLORS.length] }]);
  };

  const renameList = (id, name) => setLists(prev => prev.map(l => l.id === id ? { ...l, name } : l));
  const colorList = (id, color) => setLists(prev => prev.map(l => l.id === id ? { ...l, color } : l));
  const deleteList = (id) => {
    setLists(prev => prev.filter(l => l.id !== id));
    setTasks(prev => prev.filter(t => t.listId !== id));
    if (activeTask?.listId === id) setActiveTask(null);
  };

  const openTask = (task) => {
    const list = lists.find(l => l.id === task.listId);
    setActiveTask({ ...task, _listColor: list?.color || "#888" });
  };

  const runningCount = tasks.filter(t => t.status === "running").length;
  const doneCount = tasks.filter(t => t.status === "done").length;
  const addingList = addingTo ? lists.find(l => l.id === addingTo) : null;

  return (
    <div style={{ minHeight: "100vh", background: "#eee9df", backgroundImage: "repeating-linear-gradient(0deg, transparent, transparent 27px, rgba(170,160,145,0.2) 27px, rgba(170,160,145,0.2) 28px)", padding: "24px 28px", paddingRight: activeTask ? "468px" : "28px", transition: "padding-right 0.2s ease", boxSizing: "border-box", overflowX: "auto" }}>
      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=Caveat:wght@400;600;700&display=swap');
        @keyframes pulse { 0%,100%{opacity:1;transform:scale(1)} 50%{opacity:0.5;transform:scale(0.85)} }
        @keyframes bounce { 0%,100%{transform:translateY(0)} 50%{transform:translateY(-6px)} }
        @keyframes slideIn { from{transform:translateX(30px);opacity:0} to{transform:translateX(0);opacity:1} }
        * { box-sizing: border-box; }
        ::-webkit-scrollbar{width:4px;height:4px} ::-webkit-scrollbar-track{background:transparent} ::-webkit-scrollbar-thumb{background:#ccc;border-radius:2px}
      `}</style>

      <div style={{ marginBottom: 28, display: "flex", alignItems: "baseline", gap: 20 }}>
        <h1 style={{ fontFamily: "'Caveat', cursive", fontSize: "34px", fontWeight: 700, color: "#2c2c2c", margin: 0 }}>My Board</h1>
        <span style={{ fontFamily: "monospace", fontSize: "12px", color: "#bbb" }}>
          {new Date().toLocaleDateString("en-AU", { weekday: "long", day: "numeric", month: "long" })}
        </span>
        {runningCount > 0 && <span style={{ fontFamily: "monospace", fontSize: "12px", color: "#e8a838" }}>● {runningCount} running</span>}
        {doneCount > 0 && <span style={{ fontFamily: "monospace", fontSize: "12px", color: "#7b9e87" }}>✓ {doneCount} done</span>}
      </div>

      <div style={{ display: "flex", gap: 22, alignItems: "flex-start", overflowX: "auto", paddingBottom: 16 }}>
        {lists.map(list => (
          <ListColumn key={list.id} list={list} tasks={tasks.filter(t => t.listId === list.id)}
            onTaskClick={openTask} onAddTask={id => setAddingTo(id)}
            onRenameList={renameList} onDeleteList={deleteList} onColorChange={colorList} />
        ))}
        <button onClick={addList}
          style={{ flex: "0 0 200px", background: "rgba(255,255,255,0.35)", border: "1px dashed #ccc", borderRadius: 6, padding: "14px 20px", cursor: "pointer", fontFamily: "'Caveat', cursive", fontSize: "16px", color: "#bbb", transition: "all 0.15s", alignSelf: "flex-start" }}
          onMouseEnter={e => { e.currentTarget.style.background = "rgba(255,255,255,0.6)"; e.currentTarget.style.color = "#999"; }}
          onMouseLeave={e => { e.currentTarget.style.background = "rgba(255,255,255,0.35)"; e.currentTarget.style.color = "#bbb"; }}>
          ＋ new list
        </button>
      </div>

      {activeTask && <ChatPanel task={activeTask} listColor={activeTask._listColor} onClose={() => setActiveTask(null)} onUpdate={updateTask} />}
      {addingTo && addingList && <AddTaskModal listId={addingTo} listName={addingList.name} listColor={addingList.color} onAdd={addTask} onClose={() => setAddingTo(null)} />}
    </div>
  );
}
