/* One-time GSAP reveals. Layout, iframe scale and hover remain owned by CSS. */
(() => {
  const work = document.querySelector("#work");
  const { gsap, ScrollTrigger } = window;
  if (!work || !work.classList.contains("work--gsap") || !gsap || !ScrollTrigger) return;
  gsap.registerPlugin(ScrollTrigger);

  const chapters = [...work.querySelectorAll(".work__header, .project")];
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  const seen = new WeakSet();
  const running = new Map();
  let observer;
  let triggers = [];

  function reveal(chapter) {
    if (reduced.matches || document.hidden || seen.has(chapter)) return;
    const rect = chapter.getBoundingClientRect();
    if (rect.bottom <= 0 || rect.top >= innerHeight) return;
    seen.add(chapter);
    observer?.unobserve(chapter);

    const selector = chapter.classList.contains("work__header")
      ? ".work__title > span, .work__chapter, .work__intro, .work__disciplines"
      : ".project__info > .project__index, .project__info > .project__title, .project__info > .project__type, .project__info > .project__description, .project__info > .project__meta, .github-showcase__head, .github-showcase__list > li";
    const targets = [...chapter.querySelectorAll(selector)].filter(el => getComputedStyle(el).display !== "none");
    const frame = chapter.querySelector(".project__iframe-frame");
    if (frame) targets.push(frame);
    if (!targets.length) {
      chapter.dataset.revealState = "static";
      return;
    }

    chapter.dataset.revealState = "running";
    const record = { targets, tween: null };
    running.set(chapter, record);
    // A single tween, not nested timelines or a clip mask on a live document.
    // The independent translate property does not override layout transforms.
    try {
      record.tween = gsap.fromTo(targets, {
        y: innerWidth > 760 ? 14 : 8, opacity: 0.84,
      }, {
        y: 0, opacity: 1, duration: 0.64, stagger: 0.045, ease: "power3.out",
        overwrite: "auto", clearProps: "transform,opacity",
        onComplete: () => {
          running.delete(chapter);
          chapter.dataset.revealState = "complete";
        },
      });
    } catch (error) {
      restore(chapter, record);
      chapter.dataset.revealState = "error";
      console.error("Portfolio chapter motion failed", error);
    }
  }

  function restore(chapter, record) {
    record.tween?.kill();
    for (const target of record.targets) {
      target.style.removeProperty("transform");
      target.style.removeProperty("opacity");
    }
    running.delete(chapter);
  }

  function stop() {
    observer?.disconnect();
    observer = undefined;
    triggers.forEach(trigger => trigger.kill());
    triggers = [];
    for (const [chapter, record] of running) restore(chapter, record);
    chapters.forEach(chapter => { chapter.dataset.revealState = "static"; });
  }

  function start() {
    stop();
    if (reduced.matches) return;
    if ("IntersectionObserver" in window) {
      observer = new IntersectionObserver(entries => {
        for (const entry of entries) if (entry.isIntersecting) reveal(entry.target);
      }, { rootMargin: "0px 0px -12% 0px" });
    }
    for (const chapter of chapters) {
      if (seen.has(chapter)) continue;
      chapter.dataset.revealState = "ready";
      observer?.observe(chapter);
      triggers.push(ScrollTrigger.create({
        trigger: chapter, start: "top 84%", once: true,
        onEnter: () => reveal(chapter), onEnterBack: () => reveal(chapter),
      }));
    }
  }

  reduced.addEventListener("change", start);
  document.addEventListener("visibilitychange", () => {
    if (!document.hidden && !reduced.matches) {
      for (const chapter of chapters) reveal(chapter);
    }
  });
  start();
})();
