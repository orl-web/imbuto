const vault = require('./vault');

const MODEL = 'claude-sonnet-5-5';

const STOPWORDS = new Set([
  'the', 'a', 'an', 'and', 'or', 'but', 'to', 'of', 'in', 'on', 'for', 'with', 'is', 'are',
  'it', 'this', 'that', 'i', 'you', 'we', 'was', 'were', 'be', 'been', 'at', 'as', 'by',
  'di', 'la', 'il', 'che', 'per', 'con', 'un', 'una', 'le', 'gli', 'lo', 'e', 'non', 'mi',
  'ti', 'si', 'ma', 'come', 'da', 'del', 'della', 'dei', 'delle', 'sono', 'ho', 'hai', 'ha',
]);

function extractKeywords(text, max = 6) {
  const freq = {};
  const words = (text || '').toLowerCase().match(/[a-zà-ÿ0-9]+/g) || [];
  words.forEach((w) => {
    if (w.length < 3 || STOPWORDS.has(w)) return;
    freq[w] = (freq[w] || 0) + 1;
  });
  return Object.entries(freq)
    .sort((a, b) => b[1] - a[1])
    .slice(0, max)
    .map(([w]) => w);
}

function heuristicTitle(text, type) {
  const fallback = { image: 'Photo', drawing: 'Sketch', audio: 'Voice note', video: 'Video clip', text: 'Note' };
  if (!text || !text.trim()) return fallback[type] || 'Note';
  const firstLine = text.split(/\n/)[0].trim();
  return firstLine.slice(0, 60) || fallback[type] || 'Note';
}

function hasKey() {
  return Boolean(process.env.ANTHROPIC_API_KEY);
}

async function classify({ type, text, source }) {
  if (hasKey()) {
    try {
      return await classifyWithClaude({ type, text, source });
    } catch (err) {
      console.error('[agent] Claude classification failed, using heuristic:', err.message);
    }
  }
  return classifyHeuristic({ type, text });
}

function classifyHeuristic({ type, text }) {
  return {
    title: heuristicTitle(text, type),
    tags: extractKeywords(text),
    summary: (text || '').slice(0, 400),
    category: type,
    links: [],
  };
}

async function classifyWithClaude({ type, text, source }) {
  const Anthropic = require('@anthropic-ai/sdk');
  const client = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY });
  const existing = vault.listNotes().slice(0, 40).map((n) => ({ id: n.id, title: n.title, tags: n.tags }));

  const prompt = `You are the sorting agent for "imbuto", a personal information funnel/organizer. A new item just came in through the funnel.
Type: ${type}
Source control used: ${source}
Content or transcript/description: ${text && text.trim() ? text : '(no text was given, just raw media)'}

Existing notes already in the vault (id, title, tags only - use ids to link, never invent one):
${JSON.stringify(existing)}

Reply with ONLY compact JSON, no prose, no markdown fences:
{"title": string (short, specific), "tags": string[] (3-6 short lowercase single-or-two-word tags), "summary": string (1-3 sentences, written as a note, not as "the user..."), "category": string (one word), "links": string[] (ids from the existing notes list that this clearly relates to, 0-3, empty array if none)}`;

  const msg = await client.messages.create({
    model: MODEL,
    max_tokens: 500,
    messages: [{ role: 'user', content: prompt }],
  });
  const raw = msg.content?.[0]?.text || '{}';
  const jsonMatch = raw.match(/\{[\s\S]*\}/);
  const parsed = JSON.parse(jsonMatch ? jsonMatch[0] : raw);
  return {
    title: parsed.title || heuristicTitle(text, type),
    tags: Array.isArray(parsed.tags) ? parsed.tags.slice(0, 6) : [],
    summary: parsed.summary || '',
    category: parsed.category || type,
    links: Array.isArray(parsed.links) ? parsed.links.slice(0, 3) : [],
  };
}

async function chat({ message, history }) {
  if (hasKey()) {
    try {
      return await chatWithClaude({ message, history });
    } catch (err) {
      console.error('[agent] Claude chat failed, using heuristic:', err.message);
    }
  }
  return { reply: heuristicChatReply(message) };
}

async function chatWithClaude({ message, history }) {
  const Anthropic = require('@anthropic-ai/sdk');
  const client = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY });
  const notes = vault
    .listNotes()
    .slice(0, 30)
    .map((n) => `- [${n.id}] ${n.title} (${(n.tags || []).join(', ')})`)
    .join('\n');
  const system = `You are the agent inside "imbuto", a personal funnel/organizer app. People send you anything - text, photos, sketches, voice and video clips - through the capture tools on this page, and you help them capture, clarify and file it away. Be brief, warm, and concrete. Do not use markdown headers. Current vault:\n${notes || '(empty - nothing captured yet)'}`;
  const msg = await client.messages.create({
    model: MODEL,
    max_tokens: 400,
    system,
    messages: [...(history || []), { role: 'user', content: message }],
  });
  return { reply: msg.content?.[0]?.text || '...' };
}

function heuristicChatReply(message) {
  const tags = extractKeywords(message, 3);
  const tagLine = tags.length ? ` I'd tag it: ${tags.join(', ')}.` : '';
  return `Noted.${tagLine} (Running without an ANTHROPIC_API_KEY right now, so I'm sorting with simple keyword matching - drop a key in a .env file for smarter sorting and real conversation.)`;
}

module.exports = { classify, chat, extractKeywords, hasKey };
