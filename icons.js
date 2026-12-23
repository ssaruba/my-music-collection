const paths = {
  play: '<path fill="currentColor" stroke="none" d="M6 4.7Q6 2.8 7.8 3.8L21 11q1.6 1 0 2L7.8 20.2Q6 21.2 6 19.3Z"/>',
  pause: '<path stroke-width="4.5" d="M8 5v14m8-14v14"/>',
  next: '<path fill="currentColor" d="m5 5 11 7-11 7z"/><path stroke-width="3" d="M19 5v14"/>',
  prev: '<path fill="currentColor" d="M19 5 8 12l11 7z"/><path stroke-width="3" d="M5 5v14"/>',
  left: '<path d="m15 6-6 6 6 6"/>',
  right: '<path d="m9 6 6 6-6 6"/>',
  down: '<path d="m5 9 7 7 7-7"/>',
  arrow: '<path d="M4 12h16m-6-6 6 6-6 6"/>',
  external: '<path d="M6 18 18 6M7 6h11v11"/>',
  close: '<path d="m6 6 12 12M6 18 18 6"/>',
  search: '<circle cx="10.5" cy="10.5" r="7"/><path d="m16 16 5 5"/>',
  wave: '<path d="M2 10v4m5-9v14m5-17v20m5-15v10m5-7v4"/>',
  collection: '<path d="M4 4v16M9 4v16m5-15 6 14"/>',
  youtube: '<path stroke="none" fill="currentColor" fill-rule="evenodd" d="M12 4c10.8 0 11.5.4 11.5 8s-.7 8-11.5 8S.5 19.6.5 12 1.2 4 12 4ZM10 8.5v7l6-3.5Z"/>',
  grid: '<g fill="currentColor" stroke="none"><rect x="3" y="3" width="7.5" height="7.5" rx="1.3"/><rect x="13.5" y="3" width="7.5" height="7.5" rx="1.3"/><rect x="13.5" y="13.5" width="7.5" height="7.5" rx="1.3"/><rect x="3" y="13.5" width="7.5" height="7.5" rx="1.3"/></g>',
  list: '<path d="M4 6h.5M4 12h.5M4 18h.5M9 6h11M9 12h11M9 18h11" stroke-width="2.2"/>',
  queue: '<path d="M3 5h17M3 11h10M3 17h7"/><path fill="currentColor" d="m16 14 5 3-5 3z"/>',
  expand: '<path d="M14 4h6v6M20 4l-6 6M4 14v6h6m-6 0 6-6"/>',
  shuffle: '<path d="M3 6h2c6 0 8 12 14 12h2m-3-3 3 3-3 3M3 18h2q2.5 0 5-3m4-6q2-3 5-3h2m-3-3 3 3-3 3"/>',
  repeat: '<path d="m14 2 3 3-3 3M17 5H7a4 4 0 0 0-4 4v4m7 9-3-3 3-3m-3 3h10a4 4 0 0 0 4-4v-4"/>',
  speaker: '<path d="M3 9h4l5-4v14l-5-4H3z"/>',
  volume: '<path d="M16 8q3.5 4 0 8m3-11q6 7 0 14"/>',
  muted: '<path d="m16 10 5 5m0-5-5 5"/>',
  link: '<path d="m9 15 6-6m-5-2 2-2a5 5 0 0 1 7 7l-2 2m-3 3-2 2a5 5 0 0 1-7-7l2-2"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
};
export function icon(name) {
  const speaker = ["muted", "volume"].includes(name) ? paths.speaker : "";
  return `<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round">${speaker}${paths[name]}</svg>`;
}
