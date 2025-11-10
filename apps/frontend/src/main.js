async function fetchNotes() {
  const status = document.getElementById('status');
  status.textContent = 'Loading notes...';
  try {
    const r = await fetch('/api/notes');
    const data = await r.json();
    status.textContent = '';
    const ul = document.getElementById('list');
    ul.innerHTML = '';
    data.forEach(n => {
      const li = document.createElement('li');
      li.textContent = `${n.id}: ${n.text}`;
      ul.appendChild(li);
    });
  } catch (e) {
    document.getElementById('status').textContent = 'Error: ' + e.message;
    console.error(e);
  }
}

document.getElementById('form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const txt = document.getElementById('noteText').value.trim();
  if (!txt) return;
  try {
    const r = await fetch('/api/notes', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text: txt })
    });
    if (!r.ok) {
      const err = await r.text();
      throw new Error(`POST failed: ${r.status} ${err}`);
    }
    document.getElementById('noteText').value = '';
    await fetchNotes();
  } catch (e) {
    document.getElementById('status').textContent = 'Error: ' + e.message;
    console.error(e);
  }
});

fetchNotes();
