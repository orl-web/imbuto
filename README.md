# imbuto

A funnel for anything. Send text, a photo, a sketch, a voice note or a video clip through one page, and an agent sorts it into a linked, graph-visualized note vault — the Obsidian idea (plain linked markdown notes you can graph), with a capture page built for throwing things in fast.

## Run it

```
npm install
npm start
```

Then open http://localhost:4173

- **/index.html** — the start page: a force-directed graph of everything in your vault. Drag nodes, scroll to zoom, click a node to read it, search/filter by tag or title, or switch to a flat list view.
- **/capture.html** — the funnel: the only page wired to the agent. One chat thread plus five capture tools (Camera, Draw, Audio, Video, File — drag in anything: a PDF, a document, a photo from disk). Anything you send here gets classified (title, tags, summary, related notes) and dropped into the vault.

## The vault

Everything lands in `vault/notes/*.md` as plain markdown files with YAML frontmatter (id, title, type, tags, source, created, media, links) — the same shape Obsidian uses, so you can open the `vault` folder directly as an Obsidian vault if you want. Captured photos/sketches/audio/video live alongside in `vault/media/`.

## Smarter sorting (optional)

Without any setup, the agent sorts things with a simple keyword heuristic — it works, but it's not smart. Copy `.env.example` to `.env` and add a real key to turn on actual classification and conversation:

```
ANTHROPIC_API_KEY=sk-ant-...
```

Restart the server after adding it. The status dot in the top-right of either page shows whether the real agent is connected.

## Notes on browser permissions

Camera/mic/video capture use standard browser APIs (`getUserMedia`, `MediaRecorder`) and need the browser's permission the first time you use each tool. They only work over `localhost` or HTTPS.
