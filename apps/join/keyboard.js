export function keepInputVisible(input, viewport) {
  if (!input?.getBoundingClientRect || !input.scrollIntoView || !viewport) return false;

  const bounds = input.getBoundingClientRect();
  const top = viewport.offsetTop ?? 0;
  const bottom = top + viewport.height;
  if (bounds.top >= top && bounds.bottom <= bottom) return false;

  input.scrollIntoView({ block: 'nearest', behavior: 'auto' });
  return true;
}

export function installKeyboardVisibility(document, window) {
  const viewport = window.visualViewport;
  const update = (input) => {
    if (!input || !['INPUT', 'SELECT', 'TEXTAREA'].includes(input.tagName)) return;
    window.requestAnimationFrame(() =>
      keepInputVisible(input, viewport || { offsetTop: 0, height: window.innerHeight }),
    );
  };

  document.addEventListener('focusin', (event) => update(event.target));
  if (viewport) {
    viewport.addEventListener('resize', () => update(document.activeElement));
    viewport.addEventListener('scroll', () => update(document.activeElement));
  } else {
    window.addEventListener('resize', () => update(document.activeElement));
  }
}
