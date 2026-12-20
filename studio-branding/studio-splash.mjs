const launched = new WeakSet          ();
const loadBudgetMs = 1_000;
const maximumMs = 3_000;

/** Call once from the document entry point, alongside application startup. */
export function launchStudioSplash({ imageUrl, durationMs = 2_000, focusTarget }                     )       {
  if (launched.has(document)) return;
  launched.add(document);
  const [navigation] = performance.getEntriesByType('navigation')                                 ;
  if (navigation?.type === 'reload' || navigation?.type === 'back_forward' || document.hidden) return;

  let asset     ;
  try {
    asset = new URL(imageUrl, document.baseURI);
  } catch {
    return;
  }
  if (asset.origin !== location.origin || !['https:', 'http:'].includes(asset.protocol)) return;

  const dialog = document.createElement('dialog');
  if (typeof dialog.showModal !== 'function') return;
  dialog.className = 'ems-splash';
  dialog.setAttribute('aria-label', 'Edinburgh Manor Studios');

  const image = document.createElement('img');
  image.alt = '';
  image.width = 1280;
  image.height = 720;
  const skip = document.createElement('button');
  skip.type = 'button';
  skip.textContent = 'Skip studio splash';
  skip.autofocus = true;
  dialog.append(image, skip);

  const started = performance.now();
  const targetDuration = Number.isFinite(durationMs) ? Math.min(maximumMs, Math.max(0, durationMs)) : 2_000;
  if (targetDuration === 0) return;

  const events = new AbortController();
  const { signal } = events;
  let timer = window.setTimeout(() => dismiss(false), loadBudgetMs);

  function dismiss(restoreFocus = true) {
    if (signal.aborted) return;
    window.clearTimeout(timer);
    events.abort();
    if (!dialog.open) {
      dialog.remove();
      return;
    }
    dialog.close();
    dialog.remove();
    if (restoreFocus && !document.hidden) focusTarget?.()?.focus({ preventScroll: true });
  }

  skip.addEventListener('click', () => dismiss(), { signal });
  dialog.addEventListener('cancel', event => {
    event.preventDefault();
    dismiss();
  }, { signal });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) dismiss(false);
  }, { signal });
  window.addEventListener('pagehide', () => dismiss(false), { signal });

  image.src = asset.href;
  void image.decode().then(() => {
    const elapsed = performance.now() - started;
    if (signal.aborted || document.hidden || elapsed >= loadBudgetMs) {
      dismiss(false);
      return;
    }
    window.clearTimeout(timer);
    document.body.append(dialog);
    try {
      dialog.showModal();
    } catch {
      dismiss(false);
      return;
    }
    timer = window.setTimeout(() => dismiss(), Math.min(targetDuration, maximumMs - (performance.now() - started)));
  }, () => dismiss(false));
}
