/* Hero-only effects: one pointer update per frame, no offscreen animation. */
(() => {
  const hero = document.querySelector("#hero");
  if (!hero) return;

  const glow = hero.querySelector(".cursor-glow");
  const portrait = hero.querySelector(".hero__figure");
  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
  const finePointer = window.matchMedia("(pointer: fine) and (min-width: 761px)");
  let inView = true;
  let frame = null;
  let point = null;

  const resetPointerEffects = () => {
    if (frame !== null) cancelAnimationFrame(frame);
    frame = null;
    point = null;
    if (glow) {
      glow.style.opacity = "0";
      glow.style.transform = "";
    }
    if (portrait) portrait.style.transform = "";
  };

  const active = () => inView && !document.hidden && !reducedMotion.matches;

  const syncEffects = () => {
    hero.classList.toggle("hero--effects-paused", !active());
    if (!active() || !finePointer.matches) resetPointerEffects();
  };

  if ("IntersectionObserver" in window) {
    const observer = new IntersectionObserver(([entry]) => {
      inView = entry.isIntersecting;
      syncEffects();
    });
    observer.observe(hero);
  }

  document.addEventListener("visibilitychange", syncEffects);
  reducedMotion.addEventListener("change", syncEffects);
  finePointer.addEventListener("change", syncEffects);
  syncEffects();

  if (!glow || !portrait) return;

  hero.addEventListener("pointermove", (event) => {
    if (!active() || !finePointer.matches || event.pointerType === "touch") return;
    point = { x: event.clientX, y: event.clientY };
    if (frame !== null) return;

    frame = requestAnimationFrame(() => {
      frame = null;
      if (!point || !active() || !finePointer.matches) return;

      // Read layout before writing styles; transforms avoid layout changes.
      const rect = hero.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      const x = point.x - rect.left;
      const y = point.y - rect.top;
      const nx = (x / rect.width - 0.5) * 2;
      const ny = (y / rect.height - 0.5) * 2;

      glow.style.transform = `translate3d(${x}px, ${y}px, 0) translate(-50%, -50%)`;
      glow.style.opacity = "1";
      portrait.style.transform = `translateX(-50%) translate3d(${nx * -7}px, ${ny * -5}px, 0) scale(1.015)`;
    });
  }, { passive: true });

  hero.addEventListener("pointerleave", resetPointerEffects);
  hero.addEventListener("pointercancel", resetPointerEffects);
})();
