// Run from the repository root with Node 22.18+.
import { createServer } from "node:http";
import { createReadStream, statSync } from "node:fs";
import { extname } from "node:path";
import { albums } from "../catalog.js";

const prefix = "/my-music-collection/";
const allowed = new Set(["index.html", "style.css", "mark.svg",
  "dm-sans-latin-wght-normal.woff2", "app.js", "icons.js", "catalog.js", "library.js", "player.js",
  ...albums.map(a => "scenes/" + a.id + ".webp"),
  ...albums.flatMap(a => [a.cover, ...a.tracks.map(t => t.src)].map(decodeURIComponent))]);
const types = { js: "text/javascript", css: "text/css", html: "text/html", woff2: "font/woff2",
  svg: "image/svg+xml", webp: "image/webp", jpg: "image/jpeg", png: "image/png",
  mp3: "audio/mpeg", m4a: "audio/mp4", flac: "audio/flac", wav: "audio/wav" };

createServer((req, res) => {
  const path = req.url.split("?")[0];
  if (path === "/") return res.writeHead(302, { Location: prefix }).end();
  let file;
  try { file = decodeURIComponent(path.slice(prefix.length)) || "index.html"; }
  catch { return res.writeHead(400).end(); }
  if (!path.startsWith(prefix) || !allowed.has(file)) return res.writeHead(404).end();
  const stat = statSync(file, { throwIfNoEntry: false });
  if (!stat) return res.writeHead(404).end();
  const size = stat.size;
  const range = /^bytes=(\d+)-(\d*)$/.exec(req.headers.range);
  const start = range ? Number(range[1]) : 0;
  const end = range?.[2] ? Math.min(Number(range[2]), size - 1) : size - 1;
  if (start > end) return res.writeHead(416, { "Content-Range": "bytes */" + size }).end();
  res.setHeader("Content-Type", types[extname(file).slice(1).toLowerCase()]);
  res.setHeader("Accept-Ranges", "bytes");
  res.setHeader("Content-Length", end - start + 1);
  res.setHeader("Cache-Control", "no-store");
  if (range) res.setHeader("Content-Range", `bytes ${start}-${end}/${size}`);
  res.writeHead(range ? 206 : 200);
  if (req.method === "HEAD") return res.end();
  const stream = createReadStream(file, { start, end });
  res.on("close", () => stream.destroy());
  stream.on("error", () => res.destroy());
  stream.pipe(res);
}).listen(8765, "127.0.0.1", () => console.log("http://127.0.0.1:8765" + prefix));
