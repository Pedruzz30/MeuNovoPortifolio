/* Editorial chapter entrances, separate from navigation and accordion logic. */
(() => {
  const gsap = window.gsap;
  if (!gsap || !document.documentElement.classList.contains("sections--gsap")) return;
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  const items = [...document.querySelectorAll(".chapter-section [data-reveal]")];
  const seen = new WeakSet();
  const active = new Map();
  let observer;

  function finish(item, record, state) {
    record?.tween?.kill();
    item.style.removeProperty("transform");
    item.style.removeProperty("opacity");
    active.delete(item);
    item.dataset.revealState = state;
  }

  function reveal(item) {
    if (reduced.matches || document.hidden || seen.has(item)) return;
    seen.add(item);
    observer?.unobserve(item);
    // Keyboard navigation always exposes a stable, immediately usable target.
    if (item.contains(document.activeElement)) {
      item.dataset.revealState = "static";
      return;
    }
    const desktop = innerWidth > 760;
    const title = item.matches(".chapter-header, #contact-title");
    const portrait = item.matches(".about__portrait");
    const distance = title ? 22 : portrait ? 16 : 12;
    const record = { tween: null };
    active.set(item, record);
    item.dataset.revealState = "running";
    try {
      record.tween = gsap.fromTo(item, {
        y: desktop ? distance : Math.min(8, distance), opacity: title ? 0.86 : 0.9,
      }, {
        y: 0, opacity: 1, duration: title ? 0.76 : 0.58,
        ease: "power3.out", clearProps: "transform,opacity",
        onComplete: () => {
          active.delete(item);
          item.dataset.revealState = "complete";
        },
      });
    } catch (error) {
      finish(item, record, "error");
      console.error("Editorial section motion failed", error);
    }
  }

  function configure() {
    observer?.disconnect();
    for (const [item, record] of active) finish(item, record, "static");
    items.forEach(item => { item.dataset.revealState = "static"; });
    if (reduced.matches || !("IntersectionObserver" in window)) return;
    observer = new IntersectionObserver(entries => {
      for (const entry of entries) if (entry.isIntersecting) reveal(entry.target);
    }, { rootMargin: "0px 0px -10% 0px" });
    items.forEach(item => {
      if (seen.has(item)) return;
      item.dataset.revealState = "ready";
      observer.observe(item);
    });
  }

  document.addEventListener("focusin", event => {
    for (const [item, record] of active) {
      if (item.contains(event.target)) finish(item, record, "static");
    }
  });
  document.addEventListener("visibilitychange", () => {
    if (document.hidden || reduced.matches) return;
    for (const item of items) {
      const rect = item.getBoundingClientRect();
      if (rect.bottom > 0 && rect.top < innerHeight) reveal(item);
    }
  });
  reduced.addEventListener("change", configure);
  configure();
})();
