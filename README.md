# Sam’s Sound Vault

[Listen to the collection](https://ssaruba.github.io/my-music-collection/) · [Destroy&Create](https://ssaruba.github.io/my-music-collection/#destroy-create)

A personal record collection hosted on GitHub Pages. One native audio player stays active while you browse. The site serves its own music, artwork and fonts, with no build step or backend.

## Listening

Select a cover to open the tracklist. **Play album** starts from the beginning. Select a track or chapter to jump to it, or select the active track to pause and resume. Tap the bottom player’s artwork to open Now Playing and see the playback order.

| Key | Action |
| --- | --- |
| Space or K | Play or pause |
| Left or right | Seek five seconds |
| Shift + left or right | Previous or next track |
| Up or down | Adjust volume |
| M | Mute or unmute |
| Escape | Close a dialog |

Focused controls keep their native keyboard behavior. On devices that reserve volume for hardware controls, use the device buttons. The player skips fades on those devices.

## Local preview

With Node.js 22.18 or newer, run this from the repository root.

```sh
node tools/preview.mjs
```

Open [the local collection](http://127.0.0.1:8765/my-music-collection/) or [Destroy&Create](http://127.0.0.1:8765/my-music-collection/#destroy-create). The preview serves the site under its GitHub Pages path and supports byte ranges for seeking. Restart it after adding or renaming files. Press Ctrl+C to stop.

## Add an album or edit tracks

1. Put the cover and web audio files in one album folder. Keep source masters and alternate mixes outside Git.
2. In [library.js](library.js), copy a conventional album entry such as `christmas` into `releases`. The array controls the carousel and collection order.
3. Give the album a permanent lowercase `id` using letters, numbers and hyphens. Set `title`, `folder`, `cover` and a six-digit `tint`. Optional fields include `artist`, `period` and `description`. For `period`, use the latest year as a four-digit string or omit it if unknown.
4. Enter the tracks in playback order. Each row contains the title, exact filename, duration in seconds and an optional artist override.

```js
["Display title", "Exact file name.mp3", 123.456, "Artist"]
```

Match capitalization and punctuation on disk. The site handles URL encoding. To measure a track with FFprobe, run

```sh
ffprobe -v error -show_entries format=duration -of default=nw=1:nk=1 "path/to/track.mp3"
```

For a custom backdrop, save a wide WebP in `scenes/<id>.webp` and add a matching `[data-release=…]` rule in [style.css](style.css). The current images are 1800 × 700. Without a backdrop, the site uses the album tint.

## Update Destroy&Create

Keep the album ID `destroy-create` so [the cassette link](https://ssaruba.github.io/my-music-collection/#destroy-create) stays valid across masters.

The whole album plays from one file. Natural chapter and track transitions only update the display. Manual jumps beyond Intro fade in on supported devices. Shuffle is disabled and repeat-one loops the selected section.

- Edit `continuous.chapters` in [library.js](library.js). Each chapter contains ordered pairs of start time and title. Start at zero and use increasing timestamps in `mm:ss.sss` or `hh:mm:ss.sss` format. Fractional seconds are optional. The next start determines each duration. The last track runs to the end of the file.
- Put one continuous MP3 named `*-web.mp3` in `destroy&create/`. Keep the lossless source backed up separately. If a web encode is needed, this example creates one without overwriting an existing file.

```sh
ffmpeg -n -i "destroy&create/final.wav" -map_metadata -1 -codec:a libmp3lame -b:a 192k "destroy&create/final-web.mp3"
```

- Set `master` to the new filename and `end` to the measured runtime. The player uses the media duration once loaded. Adjust `fade` in seconds or set it to zero.
- Test the new timestamps and archive the superseded web encode outside the repository before publishing.

## Check and publish

```sh
node tools/check-library.mjs
node tools/check-seeking.mjs
```

These checks validate catalog paths, track order, timestamps, size and simulated playback. Optional browser playback tests require Playwright and Google Chrome. With the preview running, use `node tools/check-playback.cjs` in a second terminal.

Review the staged files with `git diff --cached --stat`. Keep each file below [GitHub’s file limit](https://docs.github.com/en/repositories/working-with-files/managing-large-files/about-large-files-on-github) and the site within [GitHub Pages limits](https://docs.github.com/en/pages/getting-started-with-github-pages/github-pages-limits).

GitHub Pages publishes from the root of `main`. Commit the reviewed files and push to `origin main`. After deployment, check the collection and cassette links above on a phone, including a direct jump to a late track.

DM Sans is bundled under the [SIL Open Font License](DM-Sans-LICENSE.txt).
