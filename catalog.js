import { releases } from "./library.js";

export function seconds(value) {
  return value.split(":").reduce((sum, part) => sum * 60 + Number(part), 0);
}

export const pad = n => String(n).padStart(2, "0");
export function clock(value) {
  const s = Math.max(0, Math.round(value));
  const m = Math.floor(s / 60);
  return (m >= 60 ? Math.floor(m / 60) + ":" + pad(m % 60) : m) + ":" + pad(s % 60);
}

export const albums = releases.map(release => {
  const { folder, cover, master, chapters } = release;
  const url = file => [folder, file].map(encodeURIComponent).join("/");
  const tracks = master
    ? chapters.flatMap(([chapter, songs]) => songs.map(([start, title]) =>
        ({ title, chapter, start: seconds(start), src: url(master) })))
    : release.tracks.map(([title, file, duration, artist]) =>
        ({ title, src: url(file), duration, artist, start: 0 }));
  const total = master ? seconds(release.end) : tracks.reduce((n, t) => n + t.duration, 0);
  return { ...release, cover: url(cover), tracks, total };
});

export function duration(album, index) {
  const t = album.tracks[index];
  return t.duration ?? ((album.tracks[index + 1]?.start ?? album.total) - t.start);
}

export function atTime(album, time) {
  for (let i = album.tracks.length - 1; i > 0; i--) {
    if (time >= album.tracks[i].start) return i;
  }
  return 0;
}
