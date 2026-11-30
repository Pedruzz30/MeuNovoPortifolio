/* Opening chapter: progressive enhancement, no preloader or hidden primary content. */
(() => {
  const hero = document.querySelector("#hero");
  if (!hero) return;
  hero.dataset.motionState = "static";
  const gsap = window.gsap;
  if (!gsap || typeof gsap.matchMedia !== "function") return;

  const title = hero.querySelector(".hero__title");
  if (!title) return;

  // Keep pointer effects on the portrait and the cursor glow independent.
  // These targets have no existing animation ownership on the hero.
  const role = hero.querySelector(".hero__role");
  const tagline = hero.querySelector(".hero__tagline");
  const details = [...hero.querySelectorAll(".micro, .bottom-left, .bottom-right")]
    .filter((element) => getComputedStyle(element).display !== "none");

  let played = false;
  const media = gsap.matchMedia();
  media.add("(prefers-reduced-motion: no-preference)", () => {
    // No replay on preference changes, deep links or restored scroll position.
    if (played || location.hash || window.scrollY > 32 || document.hidden) return;
    played = true;
    hero.dataset.motionState = "running";

    const timeline = gsap.timeline({
      defaults: { ease: "power3.out", overwrite: "auto" },
      onComplete: () => { hero.dataset.motionState = "complete"; },
    });

    // The title stays readable throughout: no opacity:0 or delayed LCP.
    timeline.fromTo(title, { y: 12 }, {
      y: 0, duration: 0.78, clearProps: "transform",
    }, 0);

    if (role) timeline.fromTo(role, { y: 6, opacity: 0.8 }, {
      y: 0, opacity: 1, duration: 0.56, clearProps: "transform,opacity",
    }, 0.12);

    if (tagline) timeline.fromTo(tagline, { y: 5, opacity: 0.8 }, {
      y: 0, opacity: 1, duration: 0.56, clearProps: "transform,opacity",
    }, 0.22);

    if (details.length) timeline.fromTo(details, { opacity: 0.65 }, {
      opacity: 1, duration: 0.55, stagger: 0.04, clearProps: "opacity",
    }, 0.16);

    return () => { hero.dataset.motionState = "static"; };
  }, hero);
})();
