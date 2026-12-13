const express = require('express');
const router = express.Router();
const vault = require('../vault');
const agent = require('../agent');

function extFor(type, mime, filename) {
  if (type === 'drawing') return 'png';
  if (type === 'file' && filename && filename.includes('.')) {
    return filename.split('.').pop().toLowerCase().slice(0, 10);
  }
  if (mime?.includes('png')) return 'png';
  if (mime?.includes('jpeg') || mime?.includes('jpg')) return 'jpg';
  if (mime?.includes('webm')) return 'webm';
  if (mime?.includes('wav')) return 'wav';
  if (mime?.includes('ogg')) return 'ogg';
  if (mime?.includes('mp4')) return 'mp4';
  if (mime?.includes('pdf')) return 'pdf';
  return 'bin';
}

router.post('/', async (req, res) => {
  try {
    const { type, text, dataUrl, note, filename } = req.body || {};
    if (!type) return res.status(400).json({ error: 'type is required' });

    const combinedText = [filename, text, note].filter(Boolean).join('\n\n').trim();
    const id = vault.makeId(combinedText || type);

    let mediaPath = null;
    if (dataUrl) {
      const match = /^data:([^;]+);base64,(.*)$/.exec(dataUrl);
      if (!match) return res.status(400).json({ error: 'invalid dataUrl' });
      const buffer = Buffer.from(match[2], 'base64');
      mediaPath = vault.saveMedia(id, extFor(type, match[1], filename), buffer);
    } else if (type !== 'text') {
      return res.status(400).json({ error: 'dataUrl is required for non-text captures' });
    }

    const result = await agent.classify({ type, text: combinedText, source: type });

    const savedNote = vault.saveNote({
      id,
      title: filename && type === 'file' ? filename : result.title,
      type,
      tags: result.tags,
      source: type,
      media: mediaPath,
      filename: filename || null,
      links: result.links || [],
      body: result.summary || combinedText || '',
    });

    (result.links || []).forEach((targetId) => vault.addLinks(targetId, [id]));

    res.json({ note: savedNote, agentUsed: agent.hasKey() });
  } catch (err) {
    console.error('[capture]', err);
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;
