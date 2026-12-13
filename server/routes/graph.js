const express = require('express');
const router = express.Router();
const vault = require('../vault');

router.get('/', (req, res) => {
  const notes = vault.listNotes();
  const ids = new Set(notes.map((n) => n.id));
  const nodes = notes.map((n) => ({
    id: n.id,
    title: n.title,
    type: n.type || 'text',
    tags: n.tags || [],
    created: n.created,
  }));

  const edgeMap = new Map();
  function addEdge(a, b, weight, kind) {
    if (a === b) return;
    const key = [a, b].sort().join('::');
    if (edgeMap.has(key)) {
      edgeMap.get(key).weight += weight;
    } else {
      edgeMap.set(key, { source: a, target: b, weight, kind });
    }
  }

  notes.forEach((n) => (n.links || []).forEach((target) => {
    if (ids.has(target)) addEdge(n.id, target, 3, 'link');
  }));

  for (let i = 0; i < notes.length; i++) {
    for (let j = i + 1; j < notes.length; j++) {
      const a = notes[i];
      const b = notes[j];
      const shared = (a.tags || []).filter((t) => (b.tags || []).includes(t));
      if (shared.length) addEdge(a.id, b.id, shared.length, 'tag');
    }
  }

  res.json({ nodes, edges: Array.from(edgeMap.values()) });
});

module.exports = router;
