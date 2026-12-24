# Sam’s Sound Vault

A static music library for GitHub Pages. The browser loads one native audio element on demand. The site has no build step, backend, third-party player, analytics, or runtime requests to a font provider.

## Preview on Windows

Open PowerShell in this folder. With Node.js 22.18 or newer, run

```powershell
node tools/preview.mjs
```

If you use Codex’s bundled Node runtime on Windows and PowerShell doesn't recognize `node`, run

```powershell
$node = "$HOME\.cache\codex-runtimes\codex-primary-runtime\dependencies\node\bin\node.exe"
& $node tools/preview.mjs
```

Open [the local collection](http://127.0.0.1:8765/my-music-collection/) or [Destroy&Create](http://127.0.0.1:8765/my-music-collection/#destroy-create). Stop the preview with Ctrl+C in the terminal. The preview serves only the application and catalogued media, with HTTP byte ranges for seeking. Restart it after adding or renaming files. Opening `index.html` directly can block JavaScript modules.

## Listening

- Swipe across the featured sleeve, drag it with the mouse, use the arrows or pick a miniature cover to browse without changing playback.
- On a jump, the player waits for playable data and a seekable range, then verifies the destination before restoring sound. If the browser drops the jump repeatedly or stalls for 15 seconds during playback, press Play to reload at the requested position.
- Select a cover for the tracklist. **Play album** starts from the beginning in the original order. Select a song or chapter to jump there. Select the active row again to pause or resume.
- When you skip while listening, the outgoing audio fades out over 100 ms. Multiple selections during that fade produce a single jump to the last selection. On Destroy&Create, manual jumps beyond Intro also fade in over 1.5 seconds. Hidden tabs and devices with fixed media volume skip these fades.
- Tap the title or artwork in the bottom player to expand it. In Now Playing, select the artwork to return to the album. The queue icon shows playback order and highlights the current track.
- Repeat cycles through off, album and track. On Destroy&Create, repeat-one loops the current section. It uses browser time updates, so the loop point can be slightly late. With repeat-one off, crossing a section simply changes the displayed metadata. There is no cut or fade.
- Use K or Space to play/pause, left/right to seek five seconds, Shift with left/right to change tracks, up/down for volume, M for mute and Escape to close a dialog. Space activates the focused button. Inputs keep their native keyboard behavior.
- Devices that reserve volume for hardware controls use the system volume and skip manual fades. Background playback and lock-screen controls depend on browser and OS support. If the browser blocks playback, press play. A missing or undecodable file can be retried or skipped.

## Edit releases

Edit [library.js](library.js) as UTF-8. Its `releases` array sets the order for the shelf and the featured carousel. Keep the first two positions for GPR and Destroy&Create. Album IDs are permanent URL fragments. Use unique lowercase letters, digits and hyphens. Keep IDs independent of audio versions.

The catalog tint works on its own. For a custom backdrop, save a wide, static WebP in `scenes/<id>.webp` and add a matching `[data-release=…]` rule in [style.css](style.css). The current prints are 1800 × 700. Put important detail near the middle for the phone crop. Keep the accent light enough for text on dark backgrounds.

For a new conventional release, put the cover and audio together in a repository folder. Copy an existing object such as `christmas` into `releases`. Set `id`, `title`, `folder`, `cover`, a six-digit `tint`, and the ordered `tracks`. Optional fields include `artist`, `period` and `description`. Each track uses this arrangement

```js
["Display title", "Exact file name.mp3", 123.456, "Optional artist override"]
```

Use the filename exactly as stored, including case and punctuation. The application handles URL encoding. Give the duration in seconds so the library can show it before making any audio requests. To measure it with FFprobe, use

```powershell
ffprobe -v error -show_entries format=duration -of default=nw=1:nk=1 "path/to/track.mp3"
```

The catalog preserves the previous track ordering, with purple tree and blind to all appended to Leftovers in the existing Untitled folder. Older artist credits come from tags where available. Dates on individual tracks aren't treated as release dates for an entire album.

GPR uses the ten selected MP3s. HerV2.mp3 is the closest match for Her at 72.829 seconds. Plastic Moon Racoon.mp3 is the supplied 141.479-second recording. Its spelling on screen follows the requested tracklist. Together the ten files run 17:48.224. Unselected variants and WAVs stay local. Creations uses its existing FLAC, M4A and MP3 files. There is no separate lossless toggle. Adding all ten GPR WAVs would add 188 MB and exceed the Pages budget.

## Update Destroy&Create

Keep the permanent URL `https://ssaruba.github.io/my-music-collection/#destroy-create` for the cassette. This link will point to the new view after publishing. The hash is handled locally, so it needs no rewrite rules.

1. In the `continuous` object in [library.js](library.js), edit `chapters`. Each entry pairs a chapter name with ordered start/title pairs. Times can use `mm:ss.sss` or `hh:mm:ss.sss`. The first starts at zero and the rest must strictly increase. For example, changing `"01:32"` to `"01:32.375"` changes both adjoining durations. RC03 times remain preliminary.
2. Keep the complete WAV and full-size MP3 backed up outside Git. They are preserved locally and ignored. Encode **one** continuous web MP3 directly from the WAV. For a final master of roughly the same length, this FFmpeg command creates a new file without overwriting an existing one.

```powershell
ffmpeg -n -i "destroy&create/final.wav" -map_metadata -1 -codec:a libmp3lame -b:a 192k "destroy&create/final-web.mp3"
```

3. Set `master` to the new filename, ending in `-web.mp3`. Set `end` to the measured full runtime for display before playback. The loaded audio duration is authoritative for the last track. Adjust `fade` in seconds if desired. Set it to zero to disable. Never split the master or add end times for individual tracks.
4. After confirming the replacement, archive the superseded web encode outside the repository so the published site includes only one master. Review ignored files with `git status --ignored --short`. Run the check below. If a longer master exceeds the limit, use a lower MP3 bitrate from the lossless source.

## Verify and publish after review

Run `node tools/check-seeking.mjs` to simulate delayed and ignored seeks, retries, rapid skips, continuous playback, repeat and error cases without using the network or an audio device.

From the repository root, run `node tools/check-library.mjs` (or `& $node tools/check-library.mjs` using the PowerShell variable above). It checks filenames against Git, timestamps, order and the combined working-tree size. If track counts or GPR ordering intentionally change, update those expectations in the check. The optional [browser checks](tools/check-playback.cjs) require Playwright and Google Chrome on the development machine. With the preview running, use `node tools/check-playback.cjs` in a second terminal where Playwright is available.

1. Review the local site, especially chapter boundaries, physical phone playback, and lock-screen behavior. Check `git status --short --untracked-files=all`. Only the intended web MP3, album art and selected tracks should be new media. Include the old album deletions and moved tracks. Keep the uncompressed masters, alternate mixes, test browser, and production sidecars out of Git.
2. When ready, stage the reviewed changes with Git or GitHub Desktop, inspect the staged filenames, commit to `main` and push to `origin`. If Pages already publishes from main, a push can update the public site immediately.
3. In the repository’s **Settings → Pages**, use **Deploy from a branch**, **main**, **/(root)** if needed. The included `.nojekyll` file keeps the site static. No Actions workflow or build command is required.
4. After the deployment succeeds, test the [public collection](https://ssaruba.github.io/my-music-collection/) and the [cassette link](https://ssaruba.github.io/my-music-collection/#destroy-create) in a fresh browser. Seek near the end, reload the link, and test a phone before printing the QR code.

GitHub [blocks files over 100 MiB](https://docs.github.com/en/repositories/working-with-files/managing-large-files/about-large-files-on-github). [Pages limits](https://docs.github.com/en/pages/getting-started-with-github-pages/github-pages-limits) include a 1 GB site size and a soft 100 GB monthly bandwidth allowance. Check the budget before adding albums or sharing widely.

DM Sans is bundled locally under the [SIL Open Font License](DM-Sans-LICENSE.txt).
