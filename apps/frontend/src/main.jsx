import { useEffect, useState } from "react";
import { createRoot } from "react-dom/client";

function App() {
  const [notes, setNotes] = useState([]);
  const [text, setText] = useState("");

  async function load() {
    const res = await fetch("/api/notes");
    setNotes(await res.json());
  }

  async function addNote() {
    if (!text.trim()) return;
    await fetch("/api/notes", { method: "POST", headers: {"Content-Type":"application/json"}, body: JSON.stringify({ text })});
    setText("");
    load();
  }

  useEffect(() => { load(); }, []);
  return (
    <div style={{maxWidth: 600, margin:"40px auto", fontFamily:"sans-serif"}}>
      <h1>Notes</h1>
      <div style={{display:"flex", gap:8}}>
        <input value={text} onChange={e=>setText(e.target.value)} placeholder="Write something..." style={{flex:1}} />
        <button onClick={addNote}>Add</button>
      </div>
      <ul>
        {notes.map(n => <li key={n.id}>{n.text}</li>)}
      </ul>
    </div>
  );
}

createRoot(document.getElementById("root")).render(<App />);
