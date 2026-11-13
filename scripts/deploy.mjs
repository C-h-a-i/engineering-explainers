#!/usr/bin/env node
// Build the site and publish it to Cloudflare Pages.
//
//   npm run deploy            build, check, upload
//   npm run deploy -- --check build and check only; uploads nothing
//
// The project name is the first part of the public address (<name>.pages.dev).
// Change it here, or set PAGES_PROJECT for one run.
const PROJECT = process.env.PAGES_PROJECT || 'math-explainers';

// Cloudflare Pages limits on the free plan.
const MAX_FILE = 25 * 1024 * 1024; // 25 MiB per file
const MAX_FILES = 20000;

import { spawnSync } from 'node:child_process';
import { readdirSync, statSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const SITE = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const DIST = join(SITE, 'dist');
const checkOnly = process.argv.includes('--check');
const sh = (cmd, args) => spawnSync(cmd, args, { cwd: SITE, stdio: 'inherit' }).status ?? 1;

if (sh('npx', ['astro', 'build']) !== 0) process.exit(1);

const files = [];
(function walk(dir) {
  for (const name of readdirSync(dir)) {
    const path = join(dir, name);
    const info = statSync(path);
    if (info.isDirectory()) walk(path); else files.push({ path, size: info.size });
  }
})(DIST);

const mb = (n) => `${(n / 1024 / 1024).toFixed(1)} MiB`;
const tooBig = files.filter((f) => f.size > MAX_FILE);
const totalSize = files.reduce((s, f) => s + f.size, 0);
const largest = files.reduce((a, b) => (b.size > a.size ? b : a));
console.log(`\n${files.length} files, ${mb(totalSize)} in all. Largest: ${relative(DIST, largest.path)} (${mb(largest.size)}).`);

if (tooBig.length || files.length > MAX_FILES) {
  for (const f of tooBig) console.error(`Too large for Cloudflare Pages (limit ${mb(MAX_FILE)}): ${relative(DIST, f.path)} is ${mb(f.size)}`);
  if (files.length > MAX_FILES) console.error(`Too many files: ${files.length} (limit ${MAX_FILES}).`);
  console.error('Nothing was uploaded. Re-encode the video smaller and add it again, for example:\n  ffmpeg -i big.mp4 -c:v libx264 -crf 26 -preset slow -c:a aac -b:a 128k smaller.mp4');
  process.exit(1);
}

if (checkOnly) {
  console.log('Check passed. Nothing was uploaded.');
  process.exit(0);
}

process.exit(sh('npx', ['wrangler', 'pages', 'deploy', 'dist', '--project-name', PROJECT, '--branch', 'main', '--commit-dirty=true']));
