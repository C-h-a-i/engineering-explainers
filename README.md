# Math Explainers

**Short animated videos that explain first-semester engineering maths.** Watch them at [math-explainers.pages.dev](https://math-explainers.pages.dev).

There are 30 videos across the 4 units of PES University's Maths Semester 1 course, nearly 3 hours in total. They are animated with [manimGL](https://github.com/3b1b/manim), the library behind 3Blue1Brown, and based on the course's notes.

This repo holds the website, built with Astro and hosted on Cloudflare Pages. It shows the videos as a card album: college, then course, then unit, then video. The animation code and video files are not in this repo.

## How it was made

I chose the topics and directed the videos and the site. The code was written with Claude, and the voiceover is from ElevenLabs.

Made by Chaitanya Assudani, first-year CSE student at PES University, Bengaluru.

## Run it

```bash
npm install
npm run dev      # http://localhost:4321
npm run build    # writes the finished site to dist/
```

## Add a video

Needs `ffmpeg` and `ffprobe` on your PATH.

```bash
npm run add -- ../math-1.4.mp4 \
  --college "PES University" --course UE26MA141A \
  --unit 1 --number 1.4 --title "Total derivative and chain rule" \
  --short "Chain rule" --source ../chain_rule_video
```

- `--short` is a shorter title for the small cards (optional).
- `--source` is the video's working folder. If it has `narration.md` and `muxed/`, the scenes become chapters with timestamps (optional).
- `--at 62` takes the card picture from second 62. Left out, the script picks the most colourful moment.
- `--crop x,y,w,h` frames the card picture by hand, in the video's own pixels (1920 x 1080). Use it when the automatic picture is a wall of equations.
- `--scenes '{"3":"Why rt − s^{2} works"}'` replaces a scene heading that was written to be spoken with one written to be read, by position. `_{..}` and `^{..}` make subscripts and superscripts.
- A new college, course or unit is created the first time you name it. Running the command again for the same number replaces that video.

Several at once: list them in a JSON file like `scripts/import-ue26ma141a.json` and run

```bash
npm run add -- --batch scripts/import-ue26ma141a.json
```

Then publish (below).

## Publish

The site goes to Cloudflare Pages, uploaded straight from this folder.

One time only, sign in to Cloudflare (it opens your browser; a free account is enough):

```bash
npx wrangler login
```

Every time you want the live site updated:

```bash
npm run deploy
```

It builds the site, checks that no file is over Cloudflare's 25 MiB limit, and uploads `dist/`. The first run creates the project and prints its address, `https://math-explainers.pages.dev` unless that name is taken. To use another name, change `PROJECT` at the top of `scripts/deploy.mjs`.

`npm run deploy -- --check` builds and checks without uploading anything.

If a video is over 25 MiB, re-encode it smaller and add it again:

```bash
ffmpeg -i big.mp4 -c:v libx264 -crf 26 -preset slow -c:a aac -b:a 128k smaller.mp4
```

## Where things live

- `src/data/library.json`: every college, course, unit and video. Edit names and titles here (site name, a course `title`, a unit `title` or `color`).
- `public/media/<college>/<course>/<number>/`: `video.mp4`, `poster.jpg`, `art.jpg` (card picture), `preview.mp4` (silent hover clip).
- `functions/media/[[path]].js`: lets browsers fetch part of a video at a time, which Cloudflare Pages does not do on its own. Safari and iPhones need it to play the videos. Keep it when deploying.
- `src/styles/global.css`: all styling.

## Notes

- Watched and resume state is kept in the visitor's browser only.
- The home page lists every college as its own section, with its courses as decks of cards.
- A college with an empty `"courses": []` in `library.json` shows "Coming soon" (VTU Colleges does today). It fills in by itself the first time you add a video with that college's name.
- A course is shown by its `title` in `library.json` ("Maths Semester 1"). Its code stays in the address only.
- If you ever host it in a sub-folder instead (for example a GitHub Pages project site), set `base` in `astro.config.mjs`.
- Once the site has its public address, put it in `astro.config.mjs` as `site`.
