// Camera input is separate from film choreography. Capture pages never attach it.
const clamp = (value, min, max) => Math.max(min, Math.min(max, value));

export function createViewControls(canvas, {onPick, onInteract, reducedMotion = false} = {}) {
  const state = {yaw: 0, pitch: 0, zoom: 1, parallaxX: 0, parallaxY: 0};
  const pointers = new Map();
  let hoverX = 0, hoverY = 0, dragDistance = 0, pinchDistance = 0, lastTick = 0;
  const handlers = [];
  // Inside the dashboard iframe, plain wheel scrolling must keep scrolling the page.
  const embedded = (() => {try {return window.self !== window.top;} catch {return true;}})();
  let engaged = false;
  const listen = (name, listener, options) => {
    canvas.addEventListener(name, listener, options);
    handlers.push(() => canvas.removeEventListener(name, listener, options));
  };
  const distance = () => {
    const [a, b] = [...pointers.values()];
    return a && b ? Math.hypot(a.x - b.x, a.y - b.y) : 0;
  };
  canvas.style.touchAction = 'none';
  canvas.style.cursor = 'grab';
  canvas.tabIndex = 0;
  canvas.setAttribute('aria-label', '3D model. Drag to rotate, hold Control or Command and scroll to zoom, click a part to inspect. Arrow keys rotate, plus and minus zoom, Home resets.');

  listen('pointerdown', event => {
    if (event.pointerType === 'mouse' && event.button !== 0) return;
    event.preventDefault();
    canvas.focus({preventScroll: true});
    engaged = true;
    if (!pointers.size) {dragDistance = 0; onInteract?.();}
    pointers.set(event.pointerId, {x: event.clientX, y: event.clientY});
    canvas.setPointerCapture(event.pointerId);
    canvas.style.cursor = 'grabbing';
    if (pointers.size > 1) {pinchDistance = distance(); dragDistance = 10;}
  });
  listen('pointermove', event => {
    const bounds = canvas.getBoundingClientRect();
    if (event.pointerType !== 'touch') {
      hoverX = clamp((event.clientX - bounds.left) / bounds.width * 2 - 1, -1, 1);
      hoverY = clamp((event.clientY - bounds.top) / bounds.height * 2 - 1, -1, 1);
    }
    const previous = pointers.get(event.pointerId);
    if (!previous) return;
    event.preventDefault();
    const dx = event.clientX - previous.x, dy = event.clientY - previous.y;
    pointers.set(event.pointerId, {x: event.clientX, y: event.clientY});
    dragDistance += Math.hypot(dx, dy);
    if (pointers.size > 1) {
      const nextDistance = distance();
      if (pinchDistance > 0 && nextDistance > 0) state.zoom = clamp(state.zoom * pinchDistance / nextDistance, .55, 2.4);
      pinchDistance = nextDistance;
    } else {
      state.yaw -= dx * .006;
      state.pitch = clamp(state.pitch + dy * .004, -.82, .82);
    }
  });
  const release = (event, cancelled) => {
    if (!pointers.has(event.pointerId)) return;
    const isClick = !cancelled && pointers.size === 1 && dragDistance < 5;
    pointers.delete(event.pointerId);
    if (canvas.hasPointerCapture(event.pointerId)) canvas.releasePointerCapture(event.pointerId);
    pinchDistance = 0;
    if (!pointers.size) canvas.style.cursor = 'grab';
    if (isClick) onPick?.(event.clientX, event.clientY);
  };
  listen('pointerup', event => release(event, false));
  listen('pointercancel', event => release(event, true));
  listen('lostpointercapture', event => {
    pointers.delete(event.pointerId);
    if (!pointers.size) canvas.style.cursor = 'grab';
  });
  listen('pointerleave', () => {hoverX = 0; hoverY = 0; if (!pointers.size) engaged = false;});
  listen('blur', () => {engaged = false;});
  listen('wheel', event => {
    if (embedded && !engaged && !event.ctrlKey && !event.metaKey) return;
    event.preventDefault();
    onInteract?.();
    const unit = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? canvas.clientHeight : 1;
    state.zoom = clamp(state.zoom * Math.exp(clamp(event.deltaY * unit, -1000, 1000) * .001), .55, 2.4);
  }, {passive: false});
  listen('keydown', event => {
    if (!['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', '+', '=', '-', '_', 'Home'].includes(event.key)) return;
    event.preventDefault();
    onInteract?.();
    if (event.key === 'ArrowLeft') state.yaw -= .12;
    if (event.key === 'ArrowRight') state.yaw += .12;
    if (event.key === 'ArrowUp') state.pitch = clamp(state.pitch + .08, -.82, .82);
    if (event.key === 'ArrowDown') state.pitch = clamp(state.pitch - .08, -.82, .82);
    if (event.key === '+' || event.key === '=') state.zoom = clamp(state.zoom * .9, .55, 2.4);
    if (event.key === '-' || event.key === '_') state.zoom = clamp(state.zoom / .9, .55, 2.4);
    if (event.key === 'Home') reset();
  });
  function reset() {
    Object.assign(state, {yaw: 0, pitch: 0, zoom: 1, parallaxX: 0, parallaxY: 0});
    hoverX = hoverY = 0;
  }
  return {
    state,
    reset,
    tick(now) {
      const elapsed = lastTick ? Math.min(100, now - lastTick) : 16;
      lastTick = now;
      const mix = 1 - Math.exp(-elapsed / 95);
      state.parallaxX += ((reducedMotion ? 0 : hoverX * .07) - state.parallaxX) * mix;
      state.parallaxY += ((reducedMotion ? 0 : hoverY * .04) - state.parallaxY) * mix;
    },
    dispose() {handlers.forEach(remove => remove()); pointers.clear();},
  };
}
