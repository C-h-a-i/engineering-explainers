// Behaviour every card shares: foil once watched, tilt under the pointer, a silent preview.
import { calm, finePointer } from './progress';

const lightsDown = () => document.documentElement.hasAttribute('data-playing');

export function markFoil(card: Element | null) {
  if (!card) return;
  card.classList.add('is-foil');
  card.querySelector('[data-tick]')?.removeAttribute('hidden');
}

// --- silent previews -------------------------------------------------------
export function startPreview(card: HTMLElement) {
  if (calm() || lightsDown()) return;
  const frame = card.querySelector<HTMLElement>('.card__art');
  const src = card.dataset.preview;
  if (!frame || !src) return;
  let clip = frame.querySelector('video');
  if (!clip) {
    clip = document.createElement('video');
    clip.muted = true;
    clip.loop = true;
    clip.playsInline = true;
    clip.preload = 'auto';
    clip.setAttribute('aria-hidden', 'true');
    clip.tabIndex = -1;
    clip.addEventListener('playing', () => frame.classList.add('is-live'));
    frame.append(clip);
  }
  if (clip.getAttribute('src') !== src) {
    frame.classList.remove('is-live');
    clip.src = src;
  }
  clip.play().catch(() => {});
}

export function stopPreview(card: HTMLElement) {
  const frame = card.querySelector<HTMLElement>('.card__art');
  const clip = frame?.querySelector('video');
  if (!frame || !clip) return;
  frame.classList.remove('is-live');
  clip.pause();
}

// --- tilt and glare --------------------------------------------------------
if (finePointer() && !calm()) {
  let current: HTMLElement | null = null;
  let timer = 0;

  const release = (seat: HTMLElement) => {
    const card = seat.querySelector<HTMLElement>('.card');
    if (!card) return;
    for (const p of ['--rx', '--ry', '--gx', '--gy']) card.style.removeProperty(p);
    if (!card.hasAttribute('data-big')) stopPreview(card);
  };

  document.addEventListener('pointermove', (e) => {
    const seat = (e.target as Element | null)?.closest?.<HTMLElement>('[data-seat]') ?? null;
    if (current && current !== seat) {
      clearTimeout(timer);
      release(current);
    }
    if (seat && seat !== current) {
      const card = seat.querySelector<HTMLElement>('.card');
      if (card && !card.hasAttribute('data-big')) timer = window.setTimeout(() => startPreview(card), 160);
    }
    current = seat;
    if (!seat || lightsDown()) return;
    const card = seat.querySelector<HTMLElement>('.card');
    if (!card) return;
    const box = seat.getBoundingClientRect();
    const x = Math.min(1, Math.max(0, (e.clientX - box.left) / box.width));
    const y = Math.min(1, Math.max(0, (e.clientY - box.top) / box.height));
    const reach = card.hasAttribute('data-big') ? 9 : 14;
    card.style.setProperty('--ry', `${((x - 0.5) * reach).toFixed(2)}deg`);
    card.style.setProperty('--rx', `${((0.5 - y) * reach).toFixed(2)}deg`);
    card.style.setProperty('--gx', `${(x * 100).toFixed(1)}%`);
    card.style.setProperty('--gy', `${(y * 100).toFixed(1)}%`);
  }, { passive: true });

  document.addEventListener('pointerleave', () => {
    if (current) release(current);
    current = null;
  });
}

// --- touch: the card nearest the middle of the screen comes alive ----------
if (!finePointer() && !calm() && 'IntersectionObserver' in window) {
  const seen = new Set<HTMLElement>();
  let live: HTMLElement | null = null;
  let queued = false;

  const choose = () => {
    queued = false;
    const mid = innerHeight / 2;
    let best: HTMLElement | null = null;
    let bestGap = Infinity;
    if (!lightsDown()) {
      seen.forEach((card) => {
        const box = card.getBoundingClientRect();
        const gap = Math.abs(box.top + box.height / 2 - mid) + Math.abs(box.left + box.width / 2 - innerWidth / 2) * 0.15;
        if (gap < bestGap) { bestGap = gap; best = card; }
      });
    }
    if (best === live) return;
    if (live) stopPreview(live);
    live = best;
    if (live) startPreview(live);
  };
  const queue = () => { if (!queued) { queued = true; requestAnimationFrame(choose); } };

  const watcher = new IntersectionObserver((entries) => {
    entries.forEach((e) => {
      const card = e.target as HTMLElement;
      if (e.isIntersecting) seen.add(card); else { seen.delete(card); if (card === live) { stopPreview(card); live = null; } }
    });
    queue();
  }, { threshold: 0.6 });
  document.querySelectorAll<HTMLElement>('[data-slot] > .card').forEach((card) => watcher.observe(card));
  addEventListener('scroll', queue, { passive: true });
}

// A card that was clicked should start playing when its page opens.
document.addEventListener('click', (e) => {
  const card = (e.target as Element | null)?.closest?.<HTMLElement>('[data-card], [data-next]');
  if (card?.dataset.id) {
    try { sessionStorage.setItem('mx.autoplay', card.dataset.id); } catch {}
  }
});
