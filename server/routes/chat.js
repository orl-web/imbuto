const express = require('express');
const router = express.Router();
const agent = require('../agent');

router.post('/', async (req, res) => {
  try {
    const { message, history } = req.body || {};
    if (!message || !message.trim()) return res.status(400).json({ error: 'message is required' });
    const result = await agent.chat({ message, history: history || [] });
    res.json({ ...result, agentUsed: agent.hasKey() });
  } catch (err) {
    console.error('[chat]', err);
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;
