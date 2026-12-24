import { atTime, duration } from "./catalog.js";

const clamp = (n, end) => Math.min(end, Math.max(0, n));
const skipFadeMs = 100;
const seekTimeoutMs = 15000;
const smooth = x => x * x * (3 - 2 * x);

export class Player extends EventTarget {
  repeat = "off";
  shuffle = false;
  volume = 1;
  gain = 1;
  muted = false;
  pending = null;
  message = "";
  request = 0;
  completed = false;
  started = false;

  constructor(audio, album) {
    super();
    this.audio = audio;
    // Some mobile implementations ignore writes or reject them altogether.
    try {
      audio.volume = 0.5;
      this.canAdjust = Math.abs(audio.volume - 0.5) < 0.01;
      audio.volume = 1;
    } catch { this.canAdjust = false; }
    this.cue(album);
    const on = (name, fn) => audio.addEventListener(name, fn);
    on("loadedmetadata", () => {
      if (!audio.readyState || this.switching) return;
      if (Number.isFinite(audio.duration) && audio.duration > 0) {
        if (this.album.master) this.album.total = audio.duration;
        else this.track.duration = audio.duration;
      }
      // Changing currentTime in loadedmetadata can disable seeking in WebKit
      // (bug 261512). Wait for playable data and a usable time range instead.
      this.update();
    });
    for (const event of ["loadeddata", "canplay", "progress"]) {
      on(event, () => this.checkSeek());
    }
    on("timeupdate", () => this.tick());
    on("seeked", () => { this.tick(); this.update(); });
    on("waiting", () => { if (!audio.paused) this.status("Buffering…"); });
    on("playing", () => {
      this.checkSeek();
      if (this.pending !== null || this.failed) return;
      if (this.fadeStart != null) this.runFade();
      this.status("");
    });
    on("play", () => this.update());
    on("pause", () => {
      if (!audio.paused || audio.ended || audio.error) return;
      if (this.switching) this.finishSwitch(false);
      clearInterval(this.fadeTimer);
      if (!this.failed) this.message = "";
      this.update();
    });
    on("ended", () => {
      if (!audio.ended) return;
      if (this.switching) this.finishSwitch();
      else if (this.pending === null) this.advance();
    });
    on("error", () => {
      if (!audio.error) return;
      if (this.switching) this.finishSwitch();
      else this.error();
    });
    // Hidden tabs can suspend timers. Never leave a background listener at zero gain.
    document.addEventListener("visibilitychange", () => {
      if (!document.hidden) return;
      if (this.switching) this.finishSwitch();
      this.stopFade();
    });
    this.bindSession();
  }

  get track() { return this.album.tracks[this.index]; }
  get length() { return duration(this.album, this.index); }
  get playing() { return !this.audio.paused && !this.audio.ended && !this.failed; }
  get time() { return this.pending ?? this.audio.currentTime; }
  get elapsed() { return clamp(this.time - this.track.start, this.length); }

  cue(album) {
    this.album = album;
    this.index = 0;
    this.shuffle = false;
    this.order = album.tracks.map((_, i) => i);
    this.update();
  }

  update() {
    this.syncSession();
    this.dispatchEvent(new Event("change"));
  }

  status(text) {
    this.message = text;
    this.update();
  }

  error(message = "Audio unavailable or unsupported. Press play to retry or skip ahead.") {
    this.failed = true;
    this.retryPosition = this.pending;
    this.audio.pause();
    this.clearSeek();
    this.stopFade();
    this.status(message);
  }

  play() {
    if (this.switching) return;
    if (!this.started || this.failed || this.completed) {
      this.select(this.album, this.completed ? this.order[0] : this.index,
        { position: this.failed ? this.retryPosition : undefined });
      return;
    }
    if (this.pending !== null) {
      this.seekDeadline = performance.now() + seekTimeoutMs;
      this.checkSeek();
      if (this.failed) return;
    }
    const token = ++this.request;
    this.audio.play().catch(error => {
      if (token !== this.request || error.name === "AbortError") return;
      if (error.name === "NotAllowedError") this.status("Press play to continue.");
      else this.error();
    });
    this.update();
  }

  pause() {
    this.request++;
    this.audio.pause();
    if (this.switching) this.finishSwitch(false);
    this.update();
  }

  toggle() { this.playing ? this.pause() : this.play(); }

  select(album, index, { manual = true, position, reset = false } = {}) {
    const { audio } = this;
    this.request++;
    const audible = this.playing && !audio.muted && audio.volume > 0 && audio.readyState >= 2;
    if (reset || this.album !== album) {
      if (this.repeat === "track") this.repeat = "off";
      this.shuffle = false;
      this.order = album.tracks.map((_, i) => i);
    }
    this.album = album;
    this.index = index;
    this.started = true;
    this.completed = false;
    this.pending = position ?? this.track.start;
    clearTimeout(this.seekTimer);
    this.manual = manual;

    // Further taps change the destination, never restart the outgoing ramp.
    if (this.switching) return this.update();
    if (manual && audible && this.canAdjust && !document.hidden) {
      this.stopFade(false);
      const from = this.gain;
      const start = performance.now();
      this.switching = setInterval(() => {
        const x = clamp((performance.now() - start) / skipFadeMs, 1);
        this.gain = from * (1 - smooth(x));
        this.applyVolume();
        if (x === 1) this.finishSwitch();
      }, 8);
      this.update();
      return;
    }
    this.finishSwitch();
  }

  finishSwitch(resume = true) {
    clearInterval(this.switching);
    this.switching = null;
    const { audio, track, album, pending: target } = this;
    const reload = this.failed || audio.error || audio.getAttribute("src") !== track.src;
    this.failed = false;
    this.stopFade(false);
    // Silence the previous material before touching the decoder. Never briefly
    // restore full volume between an interrupted fade and the following jump.
    this.message = resume && (reload || audio.readyState < 3) ? "Loading…" : "";
    if (this.manual && album.master && this.index > 0) this.fade(target);
    if (reload) audio.src = track.src;
    if (reload && !target) this.clearSeek();
    else this.queueSeek(target);
    if (this.fadeStart == null && this.gain !== 1) {
      this.gain = 1;
      this.applyVolume();
    }
    if (resume && (reload || audio.paused)) this.play();
    else this.update();
  }

  // Keep the intended track selected until the decoder has actually landed.
  // A new tap replaces the outstanding target, including during buffering.
  queueSeek(target) {
    this.pending = target;
    this.seekAttempts = 0;
    this.seekDeadline = performance.now() + seekTimeoutMs;
    this.audio.muted = true;
    if (this.audio.readyState < 2 && !this.audio.paused) this.message = "Loading…";
    this.checkSeek();
  }

  clearSeek() {
    clearTimeout(this.seekTimer);
    this.pending = null;
    this.audio.muted = this.muted;
  }

  checkSeek() {
    if (this.pending === null || this.switching || this.failed) return;
    const { audio, pending: target } = this;
    const now = performance.now();
    clearTimeout(this.seekTimer);
    if (!audio.seeking && audio.readyState >= 2 && this.seekAttempts &&
        Math.abs(audio.currentTime - target) < .6) {
      this.clearSeek();
      if (this.fadeStart != null && !audio.paused) this.runFade();
      this.status("");
      return;
    }
    if (now >= this.seekDeadline) {
      if (!audio.paused || audio.ended) this.error("Couldn’t reach this position. Press play to reload and retry.");
      return;
    }
    if (!audio.paused && !this.message && this.seekDeadline - now < seekTimeoutMs - 700) this.status("Seeking…");
    if (!audio.seeking && audio.readyState >= 2 &&
        (!this.seekAttempts || now - this.lastSeek >= 500)) {
      const ranges = audio.seekable;
      for (let i = 0; i < ranges.length; i++) {
        if (target < ranges.start(i) || target > ranges.end(i)) continue;
        if (this.seekAttempts >= 3) {
          this.error("The jump didn’t work. Press play to reload this track.");
          return;
        }
        this.seekAttempts++;
        this.lastSeek = now;
        try { audio.currentTime = target; } catch { /* Range changed while buffering. */ }
        break;
      }
    }
    this.seekTimer = setTimeout(() => this.checkSeek(), 200);
  }

  // This is the only natural boundary path. Never touch playback for a title change.
  tick() {
    const { audio, album } = this;
    if (this.pending !== null) this.checkSeek();
    if (!audio.readyState || audio.seeking || this.pending !== null || this.failed) return;
    if (album.master && !audio.ended) {
      const index = atTime(album, audio.currentTime);
      if (index !== this.index) {
        if (this.repeat === "track" && index > this.index) {
          audio.currentTime = this.track.start;
          return;
        }
        this.index = index;
        this.update();
      }
    }
    this.dispatchEvent(new Event("progress"));
  }

  seek(elapsed) {
    if (this.switching) {
      this.pending = this.track.start + clamp(elapsed, this.length - 0.01);
      this.update();
      return;
    }
    const target = this.track.start + clamp(elapsed, this.length - 0.01);
    this.stopFade();
    this.completed = false;
    if (!this.started || this.failed) {
      this.select(this.album, this.index, { position: target, manual: false });
      return;
    }
    this.queueSeek(target);
    this.update();
  }

  seekAlbum(time) {
    const target = clamp(time, this.album.total - 0.01);
    const index = atTime(this.album, target);
    if (!this.playing && this.started && !this.failed) {
      this.index = index;
      this.seek(target - this.track.start);
      if (index) this.fade(target);
    } else this.select(this.album, index, { position: target });
  }

  advance() {
    if (this.repeat === "track") {
      this.select(this.album, this.index, { manual: false });
    } else if (this.order.at(-1) !== this.index || this.repeat === "album") {
      this.step(1, false);
    } else {
      this.completed = true;
      this.update();
    }
  }

  step(delta, manual = true) {
    const { order } = this;
    const next = (order.indexOf(this.index) + delta + order.length) % order.length;
    this.select(this.album, order[next], { manual });
  }

  toggleShuffle() {
    if (this.album.master) return;
    this.shuffle = !this.shuffle;
    const order = this.album.tracks.map((_, i) => i);
    if (this.shuffle) {
      order.splice(this.index, 1);
      for (let i = order.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [order[i], order[j]] = [order[j], order[i]];
      }
      order.unshift(this.index);
    }
    this.order = order;
    this.update();
  }

  cycleRepeat() {
    this.repeat = { off: "album", album: "track", track: "off" }[this.repeat];
    this.update();
  }

  setVolume(value) {
    this.volume = clamp(value, 1);
    this.setMuted(false);
    this.applyVolume();
    this.update();
  }

  setMuted(muted) {
    this.muted = muted;
    if (this.pending === null || this.switching) this.audio.muted = muted;
  }

  applyVolume() {
    if (!this.canAdjust) return;
    try { this.audio.volume = this.volume * this.gain; }
    catch { this.canAdjust = false; }
  }

  stopFade(restore = true) {
    if (this.fadeStart == null) return;
    clearInterval(this.fadeTimer);
    this.fadeStart = null;
    if (!restore) return;
    this.gain = 1;
    this.applyVolume();
  }

  fade(start) {
    if (!this.canAdjust || !this.album.fade || document.hidden) return;
    this.fadeStart = start;
    this.gain = 0;
    this.applyVolume();
    if (this.playing && this.pending === null) this.runFade();
  }

  runFade() {
    clearInterval(this.fadeTimer);
    // Media time freezes during stalls and pauses. Keep native background playback.
    this.fadeTimer = setInterval(() => {
      if (this.audio.seeking || this.pending !== null || this.audio.paused) return;
      const x = clamp((this.time - this.fadeStart) / this.album.fade, 1);
      if (x >= 1) this.stopFade();
      else {
        this.gain = smooth(x);
        this.applyVolume();
      }
    }, 24);
  }

  bindSession() {
    const actions = {
      play: () => this.play(), pause: () => this.pause(),
      previoustrack: () => this.step(-1), nexttrack: () => this.step(1),
      seekto: e => this.seek(e.seekTime),
      seekbackward: e => this.seek(this.elapsed - (e.seekOffset ?? 10)),
      seekforward: e => this.seek(this.elapsed + (e.seekOffset ?? 10)),
    };
    for (const [action, handler] of Object.entries(actions)) {
      try { navigator.mediaSession?.setActionHandler(action, handler); } catch { /* Optional action. */ }
    }
  }

  syncSession() {
    const session = navigator.mediaSession;
    if (!session || !this.started) return;
    const { album, track } = this;
    try {
      if (this.sessionTrack !== track && window.MediaMetadata) {
        session.metadata = new MediaMetadata({
          title: track.title, artist: track.artist || album.artist || "", album: album.title,
          artwork: [{ src: new URL(album.cover, document.baseURI).href }],
        });
        this.sessionTrack = track;
      }
      session.playbackState = this.playing ? "playing" : "paused";
      session.setPositionState?.({ duration: this.length, position: this.elapsed, playbackRate: 1 });
    } catch { /* Partial Media Session implementations must never block the UI. */ }
  }
}
