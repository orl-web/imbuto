const fs = require('fs');
const path = require('path');
const matter = require('gray-matter');

const ROOT = path.join(__dirname, '..', 'vault');
const NOTES_DIR = path.join(ROOT, 'notes');
const MEDIA_DIR = path.join(ROOT, 'media');

function ensureDirs() {
  fs.mkdirSync(NOTES_DIR, { recursive: true });
  fs.mkdirSync(MEDIA_DIR, { recursive: true });
}

function slugify(title) {
  return (
    (title || 'note')
      .toLowerCase()
      .trim()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/(^-|-$)/g, '')
      .slice(0, 50) || 'note'
  );
}

function makeId(seed) {
  const stamp = new Date()
    .toISOString()
    .replace(/[-:T.Z]/g, '')
    .slice(0, 14);
  const rand = Math.random().toString(36).slice(2, 6);
  return `${stamp}-${slugify(seed)}-${rand}`;
}

function notePath(id) {
  return path.join(NOTES_DIR, `${id}.md`);
}

function saveNote({ id, title, type, tags, source, media, links, body, created, filename }) {
  ensureDirs();
  const frontmatter = {
    id,
    title: title || 'Untitled',
    type: type || 'text',
    tags: tags || [],
    source: source || 'chat',
    created: created || new Date().toISOString(),
    media: media || null,
    filename: filename || null,
    links: links || [],
  };
  const content = matter.stringify(body || '', frontmatter);
  fs.writeFileSync(notePath(id), content, 'utf8');
  return loadNote(id);
}

function loadNote(id) {
  const p = notePath(id);
  if (!fs.existsSync(p)) return null;
  const raw = fs.readFileSync(p, 'utf8');
  const parsed = matter(raw);
  return { ...parsed.data, body: parsed.content.trim() };
}

function listNotes() {
  ensureDirs();
  return fs
    .readdirSync(NOTES_DIR)
    .filter((f) => f.endsWith('.md'))
    .map((f) => loadNote(f.replace(/\.md$/, '')))
    .filter(Boolean)
    .sort((a, b) => new Date(b.created) - new Date(a.created));
}

function deleteNote(id) {
  const p = notePath(id);
  if (fs.existsSync(p)) fs.unlinkSync(p);
}

function addLinks(id, newLinks) {
  const note = loadNote(id);
  if (!note || !newLinks?.length) return note;
  const links = Array.from(new Set([...(note.links || []), ...newLinks]));
  return saveNote({ ...note, links });
}

function saveMedia(id, ext, buffer) {
  ensureDirs();
  const filename = `${id}.${ext}`;
  fs.writeFileSync(path.join(MEDIA_DIR, filename), buffer);
  return `media/${filename}`;
}

module.exports = {
  ensureDirs,
  makeId,
  saveNote,
  loadNote,
  listNotes,
  deleteNote,
  addLinks,
  saveMedia,
  MEDIA_DIR,
  NOTES_DIR,
};
