function toast(message, kind) {
  let root = document.getElementById('toast-root');
  if (!root) {
    root = document.createElement('div');
    root.id = 'toast-root';
    document.body.appendChild(root);
  }
  const el = document.createElement('div');
  el.className = 'toast' + (kind === 'error' ? ' error' : '');
  el.textContent = message;
  root.appendChild(el);
  setTimeout(() => el.remove(), 4000);
}

async function api(path, options) {
  const res = await fetch(path, {
    headers: { 'Content-Type': 'application/json' },
    ...options,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || `Request failed (${res.status})`);
  return data;
}

function fmtDate(iso) {
  if (!iso) return '';
  const d = new Date(iso);
  return d.toLocaleString(undefined, { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });
}

function escapeHtml(str) {
  const div = document.createElement('div');
  div.textContent = str || '';
  return div.innerHTML;
}

(async function initStatus() {
  const dot = document.getElementById('status-dot');
  const label = document.getElementById('status-label');
  if (!dot) return;
  try {
    const data = await api('/api/status');
    if (data.agentUsed) {
      dot.classList.add('live');
      label.textContent = 'Agent connected';
    } else {
      label.textContent = 'Heuristic mode (no API key)';
    }
  } catch {
    label.textContent = 'Server unreachable';
  }
})();
