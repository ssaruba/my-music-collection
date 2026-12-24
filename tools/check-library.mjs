// Run from the project root. Compare case-sensitive Git paths even on Windows.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { statSync } from "node:fs";
import { albums, atTime, clock, duration } from "../catalog.js";

const paths = execFileSync("git", ["ls-files", "-z", "--cached", "--others", "--exclude-standard"],
  { encoding: "utf8" }).split("\0").filter(Boolean);
const files = new Set();
let bytes = 0;
for (const path of paths) {
  const stat = statSync(path, { throwIfNoEntry: false });
  if (!stat) continue;
  assert(stat.size <= 100 * 1024 ** 2, "Over the GitHub file limit: " + path);
  files.add(path);
  bytes += stat.size;
}
assert(bytes < 1_000_000_000, "Over the conservative Pages budget of 1 GB");
assert.equal(new Set(albums.map(a => a.id)).size, albums.length);
assert.deepEqual(albums.slice(0, 2).map(a => a.id), ["gpr", "destroy-create"]);
assert.deepEqual(albums[0].tracks.map(t => t.title), [
  "GPR - emehT niaM", "A World Between (Overworld Theme)", "Fragmented Echoes",
  "The Body Still Warm", "The Gears Of Time", "Plastic Moon Raccoon",
  "The Drowned Machine", "Down to Bone", "Her", "Reprise",
]);
assert.equal(albums[1].chapters.length, 7);
assert.equal(albums[1].tracks.length, 36);
const audio = new Set();
let count = 0;
for (const a of albums) {
  assert.match(a.id, /^[a-z0-9-]+$/);
  if (a.period) assert.match(a.period, /^\d{4}$/, "Use the latest year for " + a.id);
  assert.match(clock(a.total), /^\d+(:\d{2}){1,2}$/, "Show album duration in whole seconds");
  assert(files.has(decodeURIComponent(a.cover)), "Missing cover: " + a.cover);
  assert(a.tracks.length && a.tracks[0].start === 0);
  let length = 0;
  a.tracks.forEach((t, i) => {
    const file = decodeURIComponent(t.src);
    assert(files.has(file), "Missing or ignored audio: " + file);
    audio.add(file);
    const d = duration(a, i);
    assert(t.title && Number.isFinite(d) && d > 0, "Invalid metadata: " + file);
    if (a.master) {
      assert.equal(t.src, a.tracks[0].src);
      assert.equal(atTime(a, t.start), i);
      assert.equal(atTime(a, t.start + d - .001), i);
    }
    length += d;
    count++;
  });
  assert(Math.abs(length - a.total) < .001);
}
console.log(`${albums.length} albums, ${count} tracks, ${audio.size} audio files. Working tree for Pages: ${bytes} bytes.`);
