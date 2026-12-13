require('dotenv').config();
const express = require('express');
const path = require('path');

const vault = require('./vault');
const captureRouter = require('./routes/capture');
const notesRouter = require('./routes/notes');
const graphRouter = require('./routes/graph');
const chatRouter = require('./routes/chat');

vault.ensureDirs();

const app = express();
const PORT = process.env.PORT || 4173;

app.use(express.json({ limit: '30mb' }));

app.use('/vault/media', express.static(vault.MEDIA_DIR));
app.use(express.static(path.join(__dirname, '..', 'public')));

app.use('/api/capture', captureRouter);
app.use('/api/notes', notesRouter);
app.use('/api/graph', graphRouter);
app.use('/api/chat', chatRouter);

app.get('/api/status', (req, res) => {
  const agent = require('./agent');
  res.json({ ok: true, agentUsed: agent.hasKey() });
});

app.listen(PORT, () => {
  console.log(`imbuto running at http://localhost:${PORT}`);
});
