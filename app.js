import { albums, pad, clock, duration } from "./catalog.js";
import { Player } from "./player.js";
import { icon } from "./icons.js";

const $ = selector => document.querySelector(selector);
const all = selector => document.querySelectorAll(selector);
const byId = id => albums.find(a => a.id === id);
const routeAlbum = () => byId(location.hash.slice(1));
const escape = text => String(text).replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll('"', "&quot;");
const button = (action, symbol, label, cls = "") =>
  `<button data-action="${action}" class="icon ${cls}" title="${escape(label)}" aria-label="${escape(label)}">${icon(symbol)}</button>`;
const player = new Player($("audio"), routeAlbum() || albums[0]);
const listening = $("#listening");
const queue = $("#queue");
const main = $("main");
let featured = 0;
let layout = "grid";
let viewed;
let dragging;
let noticeTimer;

function facts(a, compact = false) {
  const runtime = clock(a.total);
  const credit = [!compact && a.artist, a.period].filter(Boolean);
  const info = [!compact && a.type, !compact && a.master && a.chapters.length + " chapters",
    a.tracks.length + (a.tracks.length === 1 ? " track" : " tracks"), runtime].filter(Boolean);
  const group = items => `<span>${items.map(escape).join(" <i>·</i> ")}</span>`;
  return (credit.length ? group(credit) : "") + group(info);
}

function title(a) {
  return `<h1 class="${a.short ? "short" : ""}" aria-label="${escape(a.title)}">${escape(a.short || a.title)}</h1>` +
    (a.subtitle ? `<p class="subtitle">${escape(a.subtitle)}</p>` : "");
}

function startButton(a) {
  return `<button class="pill primary" data-action="album" data-album="${a.id}">${icon("play")}Play album</button>`;
}

function feature(direction = 0) {
  const a = albums[featured];
  const box = $(".feature");
  box.style.setProperty("--tint", a.tint);
  box.classList.toggle("browsing", !!direction);
  box.style.setProperty("--entry", direction * 72 + "px");
  main.dataset.release = a.id;
  box.innerHTML = `<div class="wrap stage">
    <div class="intro">
      <div class="eyebrow">From the vault <span>/</span> ${pad(featured + 1)}</div>
      ${title(a)}
      <div class="facts">${facts(a)}</div>
      <div class="actions">${startButton(a)}<a class="pill" href="#${a.id}">View album ${icon("arrow")}</a></div>
    </div>
    <a class="sleeve" draggable="false" href="#${a.id}" aria-label="View ${escape(a.title)}">
      <div class="disc" aria-hidden="true"><div class="label"></div></div>
      <img src="${a.cover}" draggable="false" fetchpriority="high" alt="">
    </a>
    <div class="pager">
      ${button("back", "left", "Previous featured album")}
      <div class="strip">${albums.map((item, i) => `<button data-action="feature" data-index="${i}"
        aria-pressed="${i === featured}" aria-label="Feature ${escape(item.title)}" title="${escape(item.title)}">
        <img src="${item.cover}" loading="lazy" decoding="async" alt=""></button>`).join("")}</div>
      ${button("forward", "right", "Next featured album")}
    </div>
  </div>`;
  syncRecord();
}

function browse(delta) {
  if (!delta) return;
  featured = (featured + delta + albums.length) % albums.length;
  feature(Math.sign(delta));
}

// Prefer the native touch sequence when available. It stays on the original
// target even if the browser cancels pointer delivery during a swipe.
function enableSwipe(box) {
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  let start, suppressClick = false;

  function reset() {
    start = null;
    box.style.removeProperty("--drag");
  }

  function begin(e, point) {
    reset();
    suppressClick = false;
    if (e.target.closest(".actions, .pager")) return;
    start = { x: point.clientX, y: point.clientY, pointer: e.pointerId ?? "touch" };
  }

  function move(e, point, end = false) {
    const dx = point.clientX - start.x;
    const dy = point.clientY - start.y;
    if (!suppressClick) {
      if (Math.max(Math.abs(dx), Math.abs(dy)) < 9) return;
      if (Math.abs(dy) >= Math.abs(dx)) return reset();
      if (!end && e.pointerType === "mouse") box.setPointerCapture(e.pointerId);
      suppressClick = true;
    }
    if (e.cancelable) e.preventDefault();
    if (end) {
      if (Math.abs(dx) >= 36 && Math.abs(dx) > Math.abs(dy)) browse(-Math.sign(dx));
    } else if (!reduced.matches) {
      box.style.setProperty("--drag", Math.min(95, Math.max(-95, dx * .55)) + "px");
    }
  }

  // A touchstart takes ownership from pointerdown. Never advance twice on
  // devices that emit both. Leave scrolling, pinch zoom and taps alone.
  box.addEventListener("touchstart", e => {
    if (e.touches.length !== 1) return reset();
    begin(e, e.touches[0]);
  }, { passive: true });
  box.addEventListener("touchmove", e => {
    if (start?.pointer !== "touch") return;
    if (e.touches.length !== 1) return reset();
    move(e, e.touches[0]);
  }, { passive: false });
  box.addEventListener("touchend", e => {
    if (start?.pointer !== "touch") return;
    if (!e.touches.length) move(e, e.changedTouches[0], true);
    reset();
  }, { passive: false });
  box.addEventListener("touchcancel", reset);

  box.onpointerdown = e => {
    if (!e.isPrimary) return reset();
    if (e.pointerType === "touch" && start?.pointer === "touch") return;
    if (e.button === 0) begin(e, e);
  };
  box.onpointermove = e => {
    if (start?.pointer === e.pointerId) move(e, e);
  };
  box.onpointercancel = box.onlostpointercapture = box.onpointerup = e => {
    if (start?.pointer !== e.pointerId) return;
    if (e.type === "pointerup") move(e, e, true);
    reset();
  };
  box.addEventListener("click", e => {
    if (e.detail && suppressClick) {
      e.preventDefault();
      e.stopPropagation();
    }
  }, true);
}

// Only the small paper label rotates. Stop when the artwork isn't visible.
let inView = false;
const observer = new IntersectionObserver(([entry]) => {
  inView = entry.isIntersecting;
  syncRecord();
});
function syncRecord() {
  const spinning = inView && !document.hidden && !listening.open && player.playing &&
    !player.message && player.album === albums[featured];
  $(".feature")?.classList.toggle("spinning", spinning);
}

function collection() {
  main.innerHTML = `<section class="feature atmosphere" aria-label="Featured albums" aria-live="polite"></section>
    <section class="wrap shelf" id="collection" aria-label="Collection">
      <div class="line">
        <h2>Collection <small>${albums.length} albums</small></h2>
        <div class="tools">
          ${button("search", "search", "Search albums and tracks")}
          <div class="switch">${button("grid", "grid", "Grid view")}${button("list", "list", "List view")}</div>
        </div>
      </div>
      <label class="search" hidden>${icon("search")}<input type="search" aria-label="Search albums and tracks" placeholder="Search albums and tracks…" autocomplete="off">${button("clear", "close", "Close search")}</label>
      <div class="cards"></div>
      <div class="results"></div>
    </section>`;
  feature();
  enableSwipe($(".feature"));
  observer.observe($(".feature"));
  $(".search input").oninput = filter;
  filter();
}

function filter() {
  const term = $(".search input").value.toLowerCase().trim();
  const matches = text => text?.toLowerCase().includes(term);
  const items = albums.filter(a => matches(a.title) || matches(a.artist));
  for (const b of all(".switch button")) b.setAttribute("aria-pressed", b.dataset.action === layout);
  $(".cards").className = "cards " + layout;
  $(".cards").innerHTML = items.map(a => `
    <article>
      <a href="#${a.id}">
        <img loading="lazy" decoding="async" src="${a.cover}" alt="">
        <div><h3>${escape(a.title)}</h3><div class="facts">${facts(a, layout === "grid")}</div></div>
      </a>
      <button class="icon quick" data-action="album" data-album="${a.id}" aria-label="Play ${escape(a.title)}">${icon("play")}</button>
    </article>`).join("");
  const songs = term ? albums.flatMap(a => a.tracks.map((t, i) =>
    matches(t.title) || matches(t.artist) ? row(a, i, true) : "")).join("") : "";
  $(".results").innerHTML = songs ? "<h2>Tracks</h2>" + songs : items.length ? "" : "<p>No albums or tracks found.</p>";
  highlight();
}

function row(a, index, showAlbum = false) {
  const t = a.tracks[index];
  return `<button class="row" data-album="${a.id}" data-index="${index}" data-action="track">
    <span class="num">${pad(index + 1)}</span><span class="track-state">${icon("play")}</span>
    <span>${escape(t.title)}${showAlbum ? "<small>" + escape(a.title) + "</small>" : ""}</span>
    <time>${clock(duration(a, index))}</time>
  </button>`;
}

function details(a) {
  main.dataset.release = a.id;
  observer.disconnect();
  inView = false;
  main.innerHTML = `<section class="detail atmosphere" style="--tint:${a.tint}">
    <div class="wrap">
      <a class="back" href="#collection">${icon("left")}Collection</a>
      <div class="album-info">
        <img src="${a.cover}" alt="${escape(a.title)} cover">
        <div>
          <div class="eyebrow">${a.master ? "Continuous album" : "Album"}</div>
          ${title(a)}
          <div class="facts">${facts(a)}</div>
          ${a.description ? '<p class="description">' + escape(a.description) + '</p>' : ''}
          <div class="actions">${startButton(a)}${button("link", "link", "Copy album link", "copy")}</div>
        </div>
      </div>
    </div>
  </section>
  <section class="wrap tracks" aria-label="Tracklist">
    <div class="line"><h2>Tracklist</h2>${icon("clock")}</div>
    ${a.tracks.map((t, i) => {
      const chapter = t.chapter && t.chapter !== a.tracks[i - 1]?.chapter;
      return (chapter ? `<h3><button data-action="chapter" data-index="${i}" data-album="${a.id}">${icon("play")}${escape(t.chapter)}<time>${clock(t.start)}</time></button></h3>` : "") + row(a, i);
    }).join("")}
  </section>`;
}

function navigate() {
  listening.close();
  queue.close();
  viewed = routeAlbum();
  document.title = (viewed ? viewed.title + " · " : "") + "Sam’s Sound Vault";
  if (!player.started) player.cue(viewed || albums[0]);
  if (viewed) details(viewed);
  else if (!$(".feature")) collection();
  highlight();
  if (location.hash === "#collection") $("#collection").scrollIntoView();
  else window.scrollTo(0, 0);
}

function timeline(kind) {
  return `<div class="timeline ${kind}">
    <time></time><input type="range" min="0" max="1" step="0.01" value="0" data-range="${kind}" aria-label="Seek within ${kind}"><time></time>
  </div>`;
}

function transport() {
  return `<div class="transport">
    ${button("shuffle", "shuffle", "Shuffle")}
    ${button("prev", "prev", "Previous track")}
    ${button("toggle", "play", "Play", "toggle")}
    ${button("next", "next", "Next track")}
    ${button("repeat", "repeat", "Repeat off")}
  </div>`;
}

function volume() {
  return player.canAdjust ? `<div class="volume">${button("mute", "volume", "Mute")}<input type="range" min="0" max="1" step="0.01" value="1" data-range="volume" aria-label="Volume"></div>` : "";
}

function setupPlayer() {
  for (const el of all("[data-icon]")) el.innerHTML = icon(el.dataset.icon);
  $(".dock").innerHTML = `
    <button class="mini" data-action="expand" title="Open Now Playing">
      <img class="art" alt="">
      <span><strong class="song"></strong><span class="artist"></span></span>
    </button>
    <div class="center">${transport()}${timeline("track")}</div>
    <div class="extras">${button("queue", "queue", "Playback order")}${volume()}${button("expand", "expand", "Expand player")}</div>
    <div class="status" role="status"></div>`;
  listening.innerHTML = `
    <div class="wrap">
      <div class="line">${button("collapse", "down", "Close Now Playing")}<div class="eyebrow">Now playing</div>${button("queue", "queue", "Playback order")}</div>
      <div class="full">
        <a class="to-album"><img class="art" alt="View album"></a>
        <div class="panel">
          <a class="to-album album-name"></a>
          <div class="section-name"></div>
          <h2 class="song"></h2>
          <div class="artist"></div>
          ${timeline("track")}${transport()}
          <div class="overall"><span>Full album</span>${timeline("album")}</div>
          <div class="sound">${volume()}<span class="repeat-mode" role="status"></span><small class="format"></small></div>
          <div class="status" role="status"></div>
        </div>
      </div>
    </div>`;
  queue.innerHTML = `<div class="line"><h2>Playback order</h2>${button("close", "close", "Close playback order")}</div><div class="order"></div>`;
  queue.addEventListener("click", e => { if (e.target === queue) queue.close(); });
  player.addEventListener("change", render);
  player.addEventListener("progress", progress);
}

function highlight() {
  const { album, index, playing } = player;
  for (const el of all(".row")) {
    const current = el.dataset.album === album.id && Number(el.dataset.index) === index;
    if (current) {
      el.setAttribute("aria-current", "true");
      el.querySelector(".track-state").innerHTML = icon(playing ? "pause" : "play");
      el.querySelector("time").textContent = clock(player.length);
    } else if (el.hasAttribute("aria-current")) {
      el.removeAttribute("aria-current");
      el.querySelector(".track-state").innerHTML = icon("play");
    }
  }
  for (const el of all("[data-action=chapter]")) {
    el.classList.toggle("active", album === viewed && album.tracks[el.dataset.index]?.chapter === player.track.chapter);
  }
}

function label(el, text, symbol) {
  if (el.title === text) return;
  el.title = text;
  el.setAttribute("aria-label", text);
  if (symbol) el.innerHTML = icon(symbol);
}

function render() {
  const { album, track, playing, shuffle, repeat } = player;
  syncRecord();
  for (const img of all(".art")) if (img.getAttribute("src") !== album.cover) img.src = album.cover;
  for (const el of all(".song")) el.textContent = track.title;
  for (const el of all(".artist")) el.textContent = track.artist || album.artist || album.title;
  for (const el of all(".status")) el.textContent = player.message;
  for (const el of all(".to-album")) el.href = "#" + album.id;
  $(".album-name").textContent = album.title;
  $(".section-name").textContent = track.chapter || "";
  $(".overall").hidden = !album.master;
  $(".format").textContent = track.src.split(".").pop().toUpperCase();
  if (listening.dataset.release !== album.id) {
    listening.dataset.release = $(".dock").dataset.release = queue.dataset.release = album.id;
    listening.style.setProperty("--tint", album.tint);
  }
  for (const el of all(".toggle")) label(el, playing ? "Pause" : "Play", playing ? "pause" : "play");
  for (const el of all("[data-action=shuffle]")) {
    el.disabled = !!album.master;
    label(el, album.master ? "Fixed order for this continuous album" : "Shuffle");
    el.setAttribute("aria-pressed", shuffle);
  }
  const repeatText = "Repeat " + (repeat === "track" && album.master ? "current section" : repeat);
  $(".repeat-mode").textContent = repeat === "off" ? "" : repeatText;
  for (const el of all("[data-action=repeat]")) {
    label(el, repeatText);
    el.classList.toggle("active", repeat !== "off");
    el.classList.toggle("one", repeat === "track");
  }
  const muted = player.muted || !player.volume;
  for (const el of all("[data-action=mute]")) label(el, muted ? "Unmute" : "Mute", muted ? "muted" : "volume");
  for (const el of all("[data-range=volume]")) setRange(el, muted ? 0 : player.volume, 1);
  if (queue.open && $(".order").source !== player.order) renderQueue();
  highlight();
  progress();
}

function renderQueue() {
  $(".order").source = player.order;
  $(".order").innerHTML = player.order.map(index => row(player.album, index)).join("");
}

function setRange(el, value, max) {
  if (el === dragging) return;
  el.max = max;
  el.value = value;
  paint(el);
}

function paint(el) {
  el.style.setProperty("--pct", 100 * el.value / el.max + "%");
  if (el.dataset.range === "volume") return;
  const time = clock(Math.floor(Number(el.value)));
  el.setAttribute("aria-valuetext", time + " of " + clock(Number(el.max)));
  el.previousElementSibling.textContent = time;
  el.nextElementSibling.textContent = clock(Number(el.max));
}

function progress() {
  if (document.hidden) return;
  const panel = listening.open ? listening : $(".dock");
  setRange(panel.querySelector("[data-range=track]"), player.elapsed, player.length);
  if (listening.open && player.album.master) setRange($("[data-range=album]"), player.time, player.album.total);
}

function refreshView() {
  syncRecord();
  progress();
}
document.addEventListener("visibilitychange", refreshView);
listening.addEventListener("close", refreshView);

function notice(text) {
  clearTimeout(noticeTimer);
  $(".notice").textContent = text;
  noticeTimer = setTimeout(() => $(".notice").textContent = "", 2200);
}

function mute() {
  if (player.volume === 0) player.setVolume(1);
  else {
    player.setMuted(!player.muted);
    render();
  }
}

document.addEventListener("click", async event => {
  if (event.target.closest(".to-album")) listening.close();
  const el = event.target.closest("[data-action]");
  if (!el) return;
  const { action, album, index } = el.dataset;
  switch (action) {
    case "back":
    case "forward":
      browse(action === "back" ? -1 : 1);
      $(`[data-action=${action}]`).focus({ preventScroll: true });
      break;
    case "feature":
      browse(Number(index) - featured);
      $('.strip [aria-pressed="true"]').focus({ preventScroll: true });
      break;
    case "grid":
    case "list": layout = action; filter(); break;
    case "search":
    case "clear": {
      const field = $(".search input");
      $(".search").hidden = !$(".search").hidden;
      field.value = "";
      filter();
      if ($(".search").hidden) $("[data-action=search]").focus();
      else field.focus();
      break;
    }
    case "link":
      try {
        await navigator.clipboard.writeText(location.href);
        notice("Album link copied");
      } catch { window.prompt("Copy album link", location.href); }
      break;
    case "album": player.select(byId(album), 0, { reset: true }); break;
    case "chapter": player.select(byId(album), Number(index)); break;
    case "track":
      if (player.started && player.album.id === album && player.index === Number(index)) player.toggle();
      else player.select(byId(album), Number(index));
      break;
    case "toggle": player.toggle(); break;
    case "next": player.step(1); break;
    case "prev": player.step(-1); break;
    case "shuffle": player.toggleShuffle(); break;
    case "repeat":
      player.cycleRepeat();
      if (!listening.open) notice(el.title);
      break;
    case "mute": mute(); break;
    case "queue":
      renderQueue();
      highlight();
      queue.showModal();
      $("#queue [aria-current]")?.scrollIntoView({ block: "center" });
      break;
    case "close": queue.close(); break;
    case "expand": listening.showModal(); refreshView(); break;
    case "collapse": listening.close(); break;
  }
});

document.addEventListener("input", ({ target }) => {
  if (!target.dataset.range) return;
  if (target.dataset.range === "volume") player.setVolume(Number(target.value));
  else { dragging = target; paint(target); }
});
document.addEventListener("change", ({ target }) => {
  dragging = null;
  if (target.dataset.range === "track") player.seek(Number(target.value));
  if (target.dataset.range === "album") player.seekAlbum(Number(target.value));
});
document.addEventListener("pointercancel", () => { dragging = null; });
document.addEventListener("keydown", event => {
  if (event.altKey || event.ctrlKey || event.metaKey || event.target.matches("input")) return;
  const key = event.key.toLowerCase();
  if (key === " " && event.target.closest("button, a")) return;
  const actions = {
    " ": () => player.toggle(), k: () => player.toggle(), m: mute,
    arrowleft: () => event.shiftKey ? player.step(-1) : player.seek(player.elapsed - 5),
    arrowright: () => event.shiftKey ? player.step(1) : player.seek(player.elapsed + 5),
    arrowup: () => player.setVolume(player.volume + 0.05),
    arrowdown: () => player.setVolume(player.volume - 0.05),
  };
  if (Object.hasOwn(actions, key)) {
    event.preventDefault();
    actions[key]();
  }
});

setupPlayer();
navigate();
render();
window.addEventListener("hashchange", navigate);
