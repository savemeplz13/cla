// App-style gestures on both the owner and shared calendar pages.
// Do not intercept single-finger scrolling, pointer-driven calendar ranges,
// form editing or clipboard fallback in the readonly share URL field.
(() => {
  const editable = target => target instanceof Element &&
    !!target.closest('input,textarea,[contenteditable="true"]');
  const stop = e => { if (e.cancelable) e.preventDefault(); };
  for (const type of ['gesturestart', 'gesturechange', 'gestureend']) {
    document.addEventListener(type, stop, {passive: false});
  }
  document.addEventListener('touchmove', e => {
    if (e.touches.length > 1) stop(e);
  }, {passive: false});
  document.addEventListener('wheel', e => {
    if (e.ctrlKey || e.metaKey) stop(e);
  }, {passive: false});
  document.addEventListener('keydown', e => {
    if ((e.ctrlKey || e.metaKey) &&
        ['+', '=', '-', '0'].includes(e.key)) stop(e);
  });
  document.addEventListener('dblclick', e => {
    if (!editable(e.target)) stop(e);
  });
  document.addEventListener('selectstart', e => {
    if (!editable(e.target)) stop(e);
  });
  document.addEventListener('dragstart', stop);
})();
