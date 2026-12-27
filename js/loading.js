// Tiny loading overlay controller for lazy-loaded modes (Garage Showroom & Stage 2 City).
let overlayEl = null;
let labelEl = null;

function ensureOverlay() {
  if (overlayEl) return overlayEl;
  overlayEl = document.getElementById('mode-loading');
  labelEl = document.getElementById('mode-loading-label');
  return overlayEl;
}

export function showModeLoading(label = 'LOADING...') {
  const el = ensureOverlay();
  if (!el) return;
  if (labelEl) labelEl.textContent = label;
  el.hidden = false;
  el.setAttribute('aria-busy', 'true');
}

export function hideModeLoading() {
  const el = ensureOverlay();
  if (!el) return;
  el.hidden = true;
  el.removeAttribute('aria-busy');
}

// Paints the loading overlay for at least one frame before running synchronous Three.js construction.
export async function runWithModeLoading(label, fn) {
  showModeLoading(label);
  await new Promise(resolve => {
    if (typeof requestAnimationFrame === 'function') {
      requestAnimationFrame(() => setTimeout(resolve, 0));
    } else {
      setTimeout(resolve, 0);
    }
  });
  try {
    return await fn();
  } finally {
    hideModeLoading();
  }
}
