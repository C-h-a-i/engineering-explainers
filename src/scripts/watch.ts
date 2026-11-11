// The watch page: remember the place, light the current scene, drop the house lights.
import { clock, readAll, save } from './progress';
import { markFoil } from './cards';

const root = document.querySelector<HTMLElement>('[data-watch]');
const film = document.querySelector<HTMLVideoElement>('#film');

if (root && film) {
  const id = root.dataset.id!;
  const seeks = [...root.querySelectorAll<HTMLButtonElement>('[data-seek]')];
  const segs = [...root.querySelectorAll<HTMLElement>('.seg')];
  const rows = [...root.querySelectorAll<HTMLElement>('.scenes li')];
  const notice = root.querySelector<HTMLElement>('[data-resume]');
  const saved = readAll()[id];
  let done = !!saved?.done;
  let lastSave = 0;

  const length = () => (Number.isFinite(film.duration) && film.duration > 0 ? film.duration : Number(root.dataset.duration) || 0);

  const paint = () => {
    const t = film.currentTime;
    segs.forEach((seg) => {
      const a = Number(seg.dataset.seek), b = Number(seg.dataset.end);
      const part = Math.min(1, Math.max(0, (t - a) / Math.max(0.1, b - a)));
      (seg.firstElementChild as HTMLElement).style.transform = `scaleX(${part})`;
      seg.classList.toggle('is-now', t >= a && t < b);
    });
    rows.forEach((row) => {
      const b = row.querySelector<HTMLElement>('[data-seek]')!;
      const now = t >= Number(b.dataset.seek) && t < Number(b.dataset.end);
      row.classList.toggle('is-now', now);
      if (now) b.setAttribute('aria-current', 'true'); else b.removeAttribute('aria-current');
    });
  };

  const remember = (force = false) => {
    const now = Date.now();
    if (!force && now - lastSave < 1500) return;
    lastSave = now;
    const d = length();
    if (!d) return;
    if (film.currentTime / d > 0.92) done = true;
    save(id, { t: film.currentTime, d, done });
  };

  const start = () => {
    // A time in the address wins: .../#t=95
    const hash = Number((location.hash.match(/t=(\d+(\.\d+)?)/) || [])[1]);
    if (hash > 0 && hash < length()) {
      film.currentTime = hash;
    } else if (saved && !saved.done && saved.t > 5 && saved.t < length() - 8) {
      film.currentTime = saved.t;
      if (notice) {
        notice.querySelector('[data-resume-at]')!.textContent = clock(saved.t);
        notice.hidden = false;
      }
    }
    paint();
    let wanted = false;
    try { wanted = sessionStorage.getItem('mx.autoplay') === id; sessionStorage.removeItem('mx.autoplay'); } catch {}
    if (wanted) film.play().catch(() => {});
  };
  if (film.readyState >= 1) start(); else film.addEventListener('loadedmetadata', start, { once: true });

  film.addEventListener('timeupdate', () => { paint(); remember(); });
  film.addEventListener('seeked', paint);
  film.addEventListener('pause', () => remember(true));
  film.addEventListener('ended', () => {
    done = true;
    save(id, { t: 0, d: length(), done: true });
    root.classList.add('is-over');
  });
  addEventListener('pagehide', () => remember(true));

  // House lights.
  const lights = () => document.documentElement.toggleAttribute('data-playing', !film.paused && !film.ended);
  for (const ev of ['play', 'playing', 'pause', 'ended']) film.addEventListener(ev, lights);

  seeks.forEach((b) => b.addEventListener('click', () => {
    film.currentTime = Number(b.dataset.seek) + 0.01;
    film.play().catch(() => {});
  }));

  root.querySelector('[data-restart]')?.addEventListener('click', () => {
    film.currentTime = 0;
    if (notice) notice.hidden = true;
    film.play().catch(() => {});
  });

  const rates = [...root.querySelectorAll<HTMLButtonElement>('[data-rate]')];
  const setRate = (r: number) => {
    film.playbackRate = r;
    rates.forEach((b) => b.setAttribute('aria-pressed', String(Number(b.dataset.rate) === r)));
    try { localStorage.setItem('mx.rate', String(r)); } catch {}
  };
  rates.forEach((b) => b.addEventListener('click', () => setRate(Number(b.dataset.rate))));
  try {
    const r = Number(localStorage.getItem('mx.rate'));
    if (rates.some((b) => Number(b.dataset.rate) === r)) setRate(r);
  } catch {}

  if (done) markFoil(document.querySelector(`[data-slot][data-id="${CSS.escape(id)}"] .card`));
}
