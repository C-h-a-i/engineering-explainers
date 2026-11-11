# Math Explainers site

A static site (Astro) that shows the explainer videos as a card album: college, then course, then unit, then video.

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
- A new college, course or unit is created the first time you name it. Running the command again for the same number replaces that video.

Several at once: list them in a JSON file like `scripts/import-ue26ma141a.json` and run

```bash
npm run add -- --batch scripts/import-ue26ma141a.json
```

Then `npm run build` and upload `dist/`.

## Where things live

- `src/data/library.json`: every college, course, unit and video. Edit names and titles here (site name, a course `title`, a unit `title` or `color`).
- `public/media/<college>/<course>/<number>/`: `video.mp4`, `poster.jpg`, `art.jpg` (card picture), `preview.mp4` (silent hover clip).
- `src/styles/global.css`: all styling. `DESIGN.md` at the project root describes the design system.

## Notes

- Watched and resume state is kept in the visitor's browser only.
- With one course, the home page is that course's album. With more, home becomes the list of colleges and courses.
- Before deploying to a sub-folder (for example GitHub Pages project sites), set `base` in `astro.config.mjs`.
