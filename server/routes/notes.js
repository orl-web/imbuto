const express = require('express');
const router = express.Router();
const vault = require('../vault');

router.get('/', (req, res) => {
  res.json({ notes: vault.listNotes() });
});

router.get('/:id', (req, res) => {
  const note = vault.loadNote(req.params.id);
  if (!note) return res.status(404).json({ error: 'not found' });
  res.json({ note });
});

router.delete('/:id', (req, res) => {
  vault.deleteNote(req.params.id);
  res.json({ ok: true });
});

module.exports = router;
