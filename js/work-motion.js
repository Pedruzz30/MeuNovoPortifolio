/* One-time editorial chapters. Never hide links or change the iframe's layout scale. */
(() => {
  const work = document.querySelector("#work");
  const { gsap, ScrollTrigger } = window;
  if (!work || !work.classList.contains("work--gsap") || !gsap || !ScrollTrigger) return;

  gsap.registerPlugin(ScrollTrigger);
  const media = gsap.matchMedia();
  const played = new WeakSet();
  const chapters = [...work.querySelectorAll(".work__header, .project")];
  const visible = (element) => getComputedStyle(element).display !== "none";

  chapters.forEach((chapter) => { chapter.dataset.revealState = "static"; });
  media.add("(prefers-reduced-motion: no-preference)", () => {
    const desktop = window.matchMedia("(min-width: 761px)").matches;
    const animated = [];
    const triggers = [];
    const animationContexts = [];
    const callbacks = new Map();
    // A viewport observer also covers direct anchor jumps and restored scroll.
    // Both paths share the same one-shot guard, so they cannot replay a reveal.
    const observer = "IntersectionObserver" in window ? new IntersectionObserver((entries) => {
      for (const entry of entries) {
        if (entry.isIntersecting) callbacks.get(entry.target)?.();
      }
    }, { rootMargin: "0px 0px -16% 0px", threshold: 0 }) : null;

    for (const chapter of chapters) {
      if (played.has(chapter)) continue;
      chapter.dataset.revealState = "ready";
      animated.push(chapter);

      const play = () => {
        if (played.has(chapter)) return;
        played.add(chapter);
        observer?.unobserve(chapter);
        chapter.dataset.revealState = "running";
        const animationContext = gsap.context(() => {

        const tl = gsap.timeline({
          defaults: { ease: "power3.out", overwrite: "auto" },
          onComplete: () => { chapter.dataset.revealState = "complete"; },
        });

        if (chapter.classList.contains("work__header")) {
          const lines = [...chapter.querySelectorAll(".work__title > span")];
          const details = [...chapter.querySelectorAll(".work__chapter, .work__intro, .work__disciplines")].filter(visible);
          if (lines.length) tl.fromTo(lines, { y: desktop ? 24 : 12, opacity: 0.82 }, {
            y: 0, opacity: 1, duration: 0.72, stagger: 0.09, clearProps: "transform,opacity",
          }, 0);
          if (details.length) tl.fromTo(details, { y: 8, opacity: 0.78 }, {
            y: 0, opacity: 1, duration: 0.55, stagger: 0.05, clearProps: "transform,opacity",
          }, 0.16);
        } else {
          const details = [...chapter.querySelectorAll(".project__info > .project__index, .project__info > .project__title, .project__info > .project__type, .project__info > .project__description, .project__info > .project__meta, .github-showcase__head, .github-showcase__list > li")].filter(visible);
          const frame = chapter.querySelector(".project__iframe-frame");
          if (details.length) tl.fromTo(details, { y: desktop ? 18 : 10, opacity: 0.8 }, {
            y: 0, opacity: 1, duration: 0.62, stagger: 0.065, clearProps: "transform,opacity",
          }, 0);
          // The mask is on a decorative frame, not on its iframe or focusable controls.
          if (frame) tl.fromTo(frame, { clipPath: "inset(0% 0% 12% 0%)", opacity: 0.82 }, {
            clipPath: "inset(0% 0% 0% 0%)", opacity: 1, duration: 0.86, clearProps: "clipPath,opacity",
          }, 0.06);
        }
        }, chapter);
        animationContexts.push(animationContext);
      };

      const enter = () => {
        if (played.has(chapter) || document.hidden) return;
        const rect = chapter.getBoundingClientRect();
        if (rect.bottom <= 0 || rect.top >= innerHeight) return;
        play();
      };
      callbacks.set(chapter, enter);
      observer?.observe(chapter);

      triggers.push(ScrollTrigger.create({
        trigger: chapter,
        start: "top 84%",
        once: true,
        onEnter: enter,
        onEnterBack: enter,
        onRefresh: enter,
      }));
    }

    return () => {
      observer?.disconnect();
      triggers.forEach((trigger) => trigger.kill());
      animationContexts.forEach((animationContext) => animationContext.revert());
      animated.forEach((chapter) => { chapter.dataset.revealState = "static"; });
    };
  });
})();
