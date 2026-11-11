// The album page: deal the cards once per visit and keep the pulled-out card's figure moving.
// Which card is pulled out is decided before first paint, by the inline script in Base.astro.
import { calm } from './progress';
import { startPreview } from './cards';

const album = document.querySelector<HTMLElement>('[data-album]');
const big = album?.querySelector<HTMLElement>('[data-big]');

if (album && big && !calm()) {
  let dealt = false;
  try {
    dealt = sessionStorage.getItem('mx.dealt') === '1';
    sessionStorage.setItem('mx.dealt', '1');
  } catch {}
  if (!dealt) album.classList.add('is-dealing');
  startPreview(big);
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') startPreview(big);
  });
}
