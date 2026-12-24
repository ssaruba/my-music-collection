// Run with Node. No decoding, audio device, or network required.
import assert from "node:assert/strict";
import { Player } from "../player.js";
import { albums } from "../catalog.js";
globalThis.document = new EventTarget();
const [gpr, album] = albums;

class Media extends EventTarget {
  paused = true;
  muted = false;
  seeking = false;
  duration = album.total;
  readyState = 0;
  sourceChanges = 0;
  writes = [];
  position = 0;
  seekable = { length: 0, start: () => 0, end: () => this.rangeEnd };
  get volume() { return 1; }
  set volume(v) {} // hardware-controlled
  getAttribute() { return this.file; }
  set src(value) {
    this.sourceChanges++;
    this.file = value;
    this.readyState = this.position = this.seekable.length = 0;
    this.seeking = false;
  }
  get currentTime() { return this.position; }
  set currentTime(t) {
    this.writes.push(t);
    if (this.readyState < 2) this.broken = true;
    if (this.broken || this.drop) return;
    this.seeking = true;
    this.position = t;
  }
  emit(type) { this.dispatchEvent(new Event(type)); }
  async play() { this.paused = false; this.emit("play"); }
  pause() { this.paused = true; this.emit("pause"); }
  metadata() { this.readyState = 1; this.emit("loadedmetadata"); }
  ready(end = this.duration) {
    this.readyState = 4;
    this.seekable.length = 1;
    this.rangeEnd = end;
    this.emit("canplay");
  }
  land() { this.seeking = false; this.emit("seeked"); }
}

const media = new Media();
const player = new Player(media, album);
assert.equal(player.canAdjust, false);
const last = album.tracks.length - 1;
player.select(album, last - 1);
media.metadata();
assert.deepEqual(media.writes, [], "Seeking during loadedmetadata poisons the simulated decoder");
media.ready(10);
media.emit("playing");
media.emit("timeupdate");
assert.equal(media.muted, true);
assert.equal(player.index, last - 1);
assert.deepEqual(media.writes, []);
player.step(1);
media.ready();
assert.deepEqual(media.writes, [album.tracks[last].start]);
media.land();
assert.equal(media.muted, false);
assert.equal(player.index, last);
assert.equal(player.pending, null);

media.drop = true;
player.select(album, 2);
media.position = 0;
media.emit("timeupdate");
assert.equal(player.index, 2);
assert(media.muted);
media.drop = false;
player.lastSeek -= 600;
media.emit("progress");
media.land();
assert.equal(media.currentTime, album.tracks[2].start);
assert(!media.muted);
assert.equal(media.sourceChanges, 1);

player.select(album, 5);
player.select(album, 8);
player.select(album, 12);
media.land();
media.land();
assert.equal(media.currentTime, album.tracks[12].start);
assert.equal(player.index, 12);
player.pause();
player.setMuted(true);
player.seekAlbum(album.tracks[15].start + 8.25);
media.land();
assert.equal(player.index, 15);
assert.equal(player.elapsed, 8.25);
assert(media.muted && media.paused);
player.setMuted(false);
player.play();

media.drop = true;
player.step(1);
for (let i = 0; i < 3; i++) {
  player.lastSeek -= 600;
  media.emit("timeupdate");
}
assert(player.failed && media.paused);
assert.equal(player.index, 16);
media.drop = false;
player.toggle();
media.metadata();
media.ready();
media.land();
assert.equal(media.sourceChanges, 2);
assert.equal(media.currentTime, album.tracks[16].start);
assert(!media.muted && !media.paused && !player.failed);

player.select(album, 0);
media.land();
const writes = media.writes.length;
for (const [i,t] of album.tracks.entries()) {
  media.position = t.start + .05;
  media.emit("timeupdate");
  assert.equal(player.index, i);
  assert(!media.paused && !media.muted);
}
assert.equal(media.writes.length, writes);
media.readyState = 0;
player.select(album, 20);
player.select(gpr, 1);
media.duration = gpr.tracks[1].duration;
media.metadata();
media.ready();
assert.equal(player.index, 1);
assert.equal(player.pending, null);
assert(!media.muted && !media.broken);

media.emit("ended"); // stale event
assert.equal(player.index, 1);
media.ended = true;
media.emit("ended");
media.ended = false;
assert.equal(player.index, 2);
player.toggleShuffle();
assert.equal(player.order[0], 2);
assert.equal(new Set(player.order).size, gpr.tracks.length);
player.select(album, 3);
assert.equal(player.shuffle, false);
media.duration = album.total;
media.ready(4);
player.seekDeadline = performance.now() - 1;
media.emit("progress");
assert(player.failed && !media.muted && media.paused);
player.toggle();
media.ready();
media.land();
assert.equal(player.index, 3);
assert.equal(player.elapsed, 0);
player.cycleRepeat();
media.ended = true;
player.index = album.tracks.length - 1;
media.emit("ended");
media.ended = false;
media.land();
assert.equal(player.index, 0);
player.cycleRepeat();
media.position = album.tracks[1].start + .05;
media.emit("timeupdate");
media.land();
assert.equal(player.index, 0);
assert.equal(media.currentTime, 0);
media.error = { code: 4 };
media.emit("error");
assert(player.failed && media.paused && player.message.includes("unsupported"));
console.log("Passed delayed ranges, dropped jumps, rapid changes, pause, recovery, all boundaries, album switch, advancement, shuffle, repeat and unavailable media.");
