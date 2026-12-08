export function triggerGentleHaptic(pattern: number | number[] = 12): void {
  try {
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      navigator.vibrate(pattern);
    }
  } catch {
    // Ignore vibration unsupported/blocked errors
  }
}

function isLightSurface(bgColor: string): boolean {
  const match = bgColor.match(/rgba?\((\d+),\s*(\d+),\s*(\d+)(?:,\s*([\d.]+))?\)/i);
  if (!match) return true;
  const r = Number(match[1]);
  const g = Number(match[2]);
  const b = Number(match[3]);
  const a = match[4] !== undefined ? Number(match[4]) : 1;
  if (a < 0.15) return true;
  const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  return luminance > 0.68;
}

export function spawnButtonRipple(
  target: HTMLElement,
  clientX: number,
  clientY: number
): void {
  if (typeof window === 'undefined' || typeof document === 'undefined') return;
  if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;

  const rect = target.getBoundingClientRect();
  if (rect.width <= 0 || rect.height <= 0) return;

  const computed = window.getComputedStyle(target);
  const layer = document.createElement('div');
  layer.className = 'rafiqi-ripple-layer';
  layer.style.left = `${rect.left}px`;
  layer.style.top = `${rect.top}px`;
  layer.style.width = `${rect.width}px`;
  layer.style.height = `${rect.height}px`;
  layer.style.borderRadius = computed.borderRadius || '12px';

  const hasPointerCoords = clientX > 0 || clientY > 0;
  const originX = hasPointerCoords ? clientX - rect.left : rect.width / 2;
  const originY = hasPointerCoords ? clientY - rect.top : rect.height / 2;
  const diameter = Math.max(rect.width, rect.height) * 2.4;

  const wave = document.createElement('span');
  wave.className = isLightSurface(computed.backgroundColor)
    ? 'rafiqi-ripple-wave rafiqi-ripple-wave-dark'
    : 'rafiqi-ripple-wave rafiqi-ripple-wave-light';
  wave.style.width = `${diameter}px`;
  wave.style.height = `${diameter}px`;
  wave.style.left = `${originX - diameter / 2}px`;
  wave.style.top = `${originY - diameter / 2}px`;

  layer.appendChild(wave);
  document.body.appendChild(layer);

  window.setTimeout(() => {
    layer.remove();
  }, 580);
}

declare global {
  interface Window {
    __rafiqiInteractiveButtonsInit?: boolean;
  }
}

export function initInteractiveButtons(): void {
  if (typeof window === 'undefined' || typeof document === 'undefined') return;
  if (window.__rafiqiInteractiveButtonsInit) return;
  window.__rafiqiInteractiveButtonsInit = true;

  let activeEl: HTMLElement | null = null;
  let clearTimer: number | null = null;

  const clearPressed = () => {
    if (clearTimer !== null) {
      window.clearTimeout(clearTimer);
      clearTimer = null;
    }
    if (activeEl) {
      activeEl.classList.remove('is-pressed');
      activeEl = null;
    }
  };

  document.addEventListener(
    'pointerdown',
    (ev) => {
      const target = (ev.target as HTMLElement | null)?.closest(
        'button, [role="button"]'
      ) as HTMLElement | null;

      if (!target) return;
      if (
        (target as HTMLButtonElement).disabled ||
        target.getAttribute('aria-disabled') === 'true'
      ) {
        return;
      }

      clearPressed();
      activeEl = target;
      target.classList.add('is-pressed');
      clearTimer = window.setTimeout(clearPressed, 280);

      triggerGentleHaptic(12);
      spawnButtonRipple(target, ev.clientX, ev.clientY);
    },
    { passive: true, capture: true }
  );

  document.addEventListener('pointerup', clearPressed, {
    passive: true,
    capture: true,
  });
  document.addEventListener('pointercancel', clearPressed, {
    passive: true,
    capture: true,
  });
  window.addEventListener('blur', clearPressed, { passive: true });
}
