#!/usr/bin/env node
// Publish a video to the library.
//
//   node scripts/add-video.mjs path/to/video.mp4 \
//     --college "PES University" --course UE26MA141A \
//     --unit 1 --number 1.4 --title "Total derivative and chain rule" \
//     [--short "Chain rule"] [--source ../chain_rule_video] [--at 62]
//
//   --short   a shorter title for the small cards
//   --source  the video's working folder (narration.md + muxed/ scenes), for chapters
//   --at      the second to take the card still from; left out, the script picks one
//   --crop    x,y,w,h in the video's pixels, to frame the card picture by hand
//   --scenes  JSON such as '{"3":"Why rt − s^{2} works"}' to replace spoken scene headings
//
//   node scripts/add-video.mjs --batch scripts/import-ue26ma141a.json
//
// For each video it writes, under public/media/<college>/<course>/<number>/:
//   video.mp4    the film, remuxed so it starts playing before it has fully downloaded
//   poster.jpg   a full 16:9 still
//   art.jpg      the same still cropped to the figure, for the card front
//   preview.mp4  a short silent clip, framed like art.jpg, that plays when a card is hovered
// and adds the entry to src/data/library.json. Needs ffmpeg and ffprobe on PATH.

import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const SITE = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const LIBRARY = join(SITE, 'src/data/library.json');
const MEDIA = join(SITE, 'public/media');

const slugify = (s) =>
  String(s).toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '').replace(/['’]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');

const run = (cmd, args, opts = {}) =>
  execFileSync(cmd, args, { stdio: ['ignore', 'pipe', 'pipe'], encoding: 'utf8', maxBuffer: 64 * 1024 * 1024, ...opts });

function probeDuration(file) {
  const out = run('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', file]);
  const d = parseFloat(out);
  if (!Number.isFinite(d)) throw new Error(`Could not read the duration of ${file}`);
  return d;
}

// One small raw RGB frame, for measuring.
function rawFrame(file, t, w, h) {
  const res = spawnSync('ffmpeg', ['-v', 'error', '-ss', t.toFixed(2), '-i', file, '-frames:v', '1', '-vf', `scale=${w}:${h}`, '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-'], { maxBuffer: 16 * 1024 * 1024 });
  return res.status === 0 && res.stdout.length === w * h * 3 ? res.stdout : null;
}

// The card front wants a figure, not a wall of formulas: pick the moment with the most coloured area
// (surfaces, curves and graphs are coloured; equations are mostly white).
function pickStillTime(file, duration) {
  const w = 160, h = 90, samples = 28;
  let best = { t: duration * 0.4, score: -1 };
  for (let i = 0; i < samples; i++) {
    const t = duration * (0.06 + (0.88 * i) / (samples - 1));
    const px = rawFrame(file, t, w, h);
    if (!px) continue;
    let coloured = 0;
    for (let p = 0; p < px.length; p += 3) {
      const mx = Math.max(px[p], px[p + 1], px[p + 2]);
      const mn = Math.min(px[p], px[p + 1], px[p + 2]);
      if (mx > 70 && mx - mn > 45) coloured++;
    }
    if (coloured > best.score) best = { t, score: coloured };
  }
  return Math.round(best.t * 10) / 10;
}

// The box around everything that is not background, so the card shows the figure and not empty black.
function figureCrop(file, t) {
  const w = 480, h = 270, W = 1920, H = 1080;
  const px = rawFrame(file, t, w, h);
  if (!px) return null;
  let x0 = w, y0 = h, x1 = -1, y1 = -1;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const p = (y * w + x) * 3;
    if (Math.max(px[p], px[p + 1], px[p + 2]) > 34) {
      if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
    }
  }
  if (x1 < 0) return null;
  const k = W / w;
  const pad = Math.round(Math.max(x1 - x0, y1 - y0) * k * 0.08) + 12;
  const x = Math.max(0, Math.round(x0 * k) - pad), y = Math.max(0, Math.round(y0 * k) - pad);
  const cw = Math.min(W - x, Math.round((x1 - x0 + 1) * k) + pad * 2), ch = Math.min(H - y, Math.round((y1 - y0 + 1) * k) + pad * 2);
  if (cw * ch > W * H * 0.8) return null;
  return { w: cw - (cw % 2), h: ch - (ch % 2), x, y };
}

function readChapters(sourceDir) {
  if (!sourceDir || !existsSync(sourceDir)) return [];
  const listFile = join(sourceDir, 'muxed/list.txt');
  let clips = [];
  if (existsSync(listFile)) {
    clips = readFileSync(listFile, 'utf8').split('\n').map((l) => (l.match(/file '(.+?)'/) || [])[1]).filter(Boolean);
  } else if (existsSync(join(sourceDir, 'muxed'))) {
    clips = readdirSync(join(sourceDir, 'muxed')).filter((f) => f.endsWith('.mp4')).sort();
  }
  const scenes = new Map();
  const narration = join(sourceDir, 'narration.md');
  if (existsSync(narration)) {
    const parts = readFileSync(narration, 'utf8').split(/^##\s+/m).slice(1);
    for (const part of parts) {
      const [head, ...rest] = part.split('\n');
      const m = head.match(/Scene\s+(\d+)\s*[—–-]\s*(.+)/i);
      if (m) scenes.set(Number(m[1]), { title: m[2].trim(), text: rest.join('\n').trim() });
    }
  }
  const chapters = [];
  let t = 0;
  clips.forEach((clip, i) => {
    const file = join(sourceDir, 'muxed', clip);
    if (!existsSync(file)) return;
    const n = Number((basename(clip).match(/^[A-Za-z]+(\d+)/) || [])[1]) || i + 1;
    const scene = scenes.get(n) || scenes.get(i + 1);
    chapters.push({
      t: Math.round(t * 10) / 10,
      title: scene ? scene.title : basename(clip, '.mp4').replace(/^[A-Za-z]+\d+_/, '').replace(/([a-z])([A-Z])/g, '$1 $2'),
      ...(scene && scene.text ? { text: scene.text } : {}),
    });
    t += probeDuration(file);
  });
  return chapters;
}

const naturalKey = (n) => String(n).split('.').map((p) => String(Number(p) || 0).padStart(6, '0')).join('.');

function publish(entry, root) {
  for (const k of ['file', 'college', 'course', 'unit', 'number', 'title']) {
    if (entry[k] === undefined || entry[k] === '') throw new Error(`Missing "${k}" for ${entry.file || entry.title || 'a video'}`);
  }
  const file = resolve(root, entry.file);
  if (!existsSync(file)) throw new Error(`No such file: ${file}`);
  const source = entry.source ? resolve(root, entry.source) : null;

  const collegeSlug = slugify(entry.college);
  const courseSlug = slugify(entry.course);
  const number = String(entry.number);
  const rel = `media/${collegeSlug}/${courseSlug}/${number}`;
  const out = join(SITE, 'public', rel);
  mkdirSync(out, { recursive: true });

  // Cloudflare Pages, where the site is published, refuses any single file over 25 MiB.
  const sizeMiB = statSync(file).size / 1024 / 1024;
  if (sizeMiB > 25) {
    console.warn(`warning: ${basename(file)} is ${sizeMiB.toFixed(1)} MiB. Files over 25 MiB cannot be published; "npm run deploy" will stop until it is re-encoded smaller.`);
  } else if (sizeMiB > 22) {
    console.warn(`note: ${basename(file)} is ${sizeMiB.toFixed(1)} MiB, close to the 25 MiB publishing limit.`);
  }

  const duration = probeDuration(file);
  const still = entry.at !== undefined ? Number(entry.at) : pickStillTime(file, duration);

  run('ffmpeg', ['-v', 'error', '-y', '-i', file, '-c', 'copy', '-movflags', '+faststart', join(out, 'video.mp4')]);
  run('ffmpeg', ['-v', 'error', '-y', '-ss', String(still), '-i', file, '-frames:v', '1', '-vf', 'scale=1280:-2', '-q:v', '3', join(out, 'poster.jpg')]);

  // --crop x,y,w,h (in the video's own pixels) frames the card picture by hand.
  const manual = entry.crop ? String(entry.crop).split(',').map(Number) : null;
  if (manual && (manual.length !== 4 || manual.some((n) => !Number.isFinite(n)))) throw new Error(`--crop wants x,y,w,h for ${entry.title}`);
  const box = manual ? { x: manual[0], y: manual[1], w: manual[2] - (manual[2] % 2), h: manual[3] - (manual[3] % 2) } : figureCrop(file, still);
  const artFilter = box ? `crop=${box.w}:${box.h}:${box.x}:${box.y},scale='min(1000,iw)':-2` : 'scale=1000:-2';
  run('ffmpeg', ['-v', 'error', '-y', '-ss', String(still), '-i', file, '-frames:v', '1', '-vf', artFilter, '-q:v', '3', join(out, 'art.jpg')]);
  const artSize = run('ffprobe', ['-v', 'error', '-select_streams', 'v:0', '-show_entries', 'stream=width,height', '-of', 'csv=p=0', join(out, 'art.jpg')]).trim().split(',').map(Number);

  const previewStart = Math.max(0, Math.min(duration - 7, still - 3.5));
  // Same framing as the card still, so the still comes alive in place.
  const previewFilter = (box ? `crop=${box.w}:${box.h}:${box.x}:${box.y},` : '') + "scale='min(640,iw)':-2,fps=24";
  run('ffmpeg', ['-v', 'error', '-y', '-ss', previewStart.toFixed(2), '-i', file, '-t', '6', '-an', '-vf', previewFilter, '-c:v', 'libx264', '-preset', 'slow', '-crf', '30', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', join(out, 'preview.mp4')]);

  // Narration headings are written to be spoken ("r t minus s squared"). "scenes" replaces a heading
  // with one written to be read, by position: { "3": "Why rt − s^{2} works" }. _{..} and ^{..} set
  // subscripts and superscripts. The spoken heading is kept for screen readers.
  const chapters = readChapters(source);
  const retitle = typeof entry.scenes === 'string' ? JSON.parse(entry.scenes) : entry.scenes || {};
  chapters.forEach((c, i) => {
    const shown = retitle[String(i + 1)];
    if (shown) { c.spoken = c.title; c.title = shown; }
  });

  const library = existsSync(LIBRARY) ? JSON.parse(readFileSync(LIBRARY, 'utf8')) : { site: { name: 'Math Explainers' }, colleges: [] };
  let college = library.colleges.find((c) => c.slug === collegeSlug);
  if (!college) library.colleges.push((college = { slug: collegeSlug, name: entry.college, courses: [] }));
  let course = college.courses.find((c) => c.slug === courseSlug);
  if (!course) college.courses.push((course = { slug: courseSlug, code: entry.course, units: [] }));
  if (entry.courseTitle) course.title = entry.courseTitle;
  let unit = course.units.find((u) => String(u.number) === String(entry.unit));
  if (!unit) course.units.push((unit = { number: Number(entry.unit) || entry.unit, videos: [] }));
  if (entry.unitTitle) unit.title = entry.unitTitle;
  course.units.sort((a, b) => naturalKey(a.number).localeCompare(naturalKey(b.number)));

  const previous = unit.videos.find((v) => v.number === number);
  const video = {
    number,
    slug: slugify(`${number.replace(/\./g, '-')}-${entry.short || entry.title}`),
    title: entry.title,
    ...(entry.short ? { short: entry.short } : {}),
    duration: Math.round(duration * 10) / 10,
    media: `/${rel}`,
    art: { width: artSize[0], height: artSize[1] },
    still,
    added: previous?.added || new Date().toISOString().slice(0, 10),
    chapters,
  };
  unit.videos = unit.videos.filter((v) => v.number !== number).concat(video).sort((a, b) => naturalKey(a.number).localeCompare(naturalKey(b.number)));

  mkdirSync(dirname(LIBRARY), { recursive: true });
  writeFileSync(LIBRARY, JSON.stringify(library, null, 2) + '\n');
  console.log(`${previous ? 'updated' : 'added  '} ${entry.course} ${number}  ${entry.title}  (${Math.floor(duration / 60)}:${String(Math.round(duration % 60)).padStart(2, '0')}, ${chapters.length} scenes, still at ${still}s)`);
}

function parseArgs(argv) {
  const entry = {};
  const rest = [];
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a.startsWith('--')) {
      const key = a.slice(2).replace(/-([a-z])/g, (_, c) => c.toUpperCase());
      entry[key] = argv[i + 1] && !argv[i + 1].startsWith('--') ? argv[++i] : true;
    } else rest.push(a);
  }
  if (rest[0]) entry.file = rest[0];
  return entry;
}

const args = parseArgs(process.argv.slice(2));
try {
  if (args.help || (!args.file && !args.batch)) {
    console.log(readFileSync(fileURLToPath(import.meta.url), 'utf8').split('\n').filter((l) => l.startsWith('//')).map((l) => l.slice(3)).join('\n'));
    process.exit(args.help ? 0 : 1);
  }
  if (args.batch) {
    const batchFile = resolve(process.cwd(), args.batch);
    const batch = JSON.parse(readFileSync(batchFile, 'utf8'));
    const root = resolve(dirname(batchFile), batch.root || '.');
    for (const v of batch.videos) publish({ ...batch.defaults, ...v }, root);
  } else {
    publish(args, process.cwd());
  }
  console.log('Done. Run "npm run build" to rebuild the site.');
} catch (e) {
  console.error(`add-video: ${e.message}`);
  process.exit(1);
}
