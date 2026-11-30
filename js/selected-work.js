/* =========================================================
   PEDRO PIMENTA — SELECTED WORK
   Interactions for the selected-work section.
   ========================================================= */

(() => {

  /* =======================================================
     ELEMENTS
     ======================================================= */

  const work = document.querySelector("#work");

  if (!work) return;


  const projects = [
    ...work.querySelectorAll(".project")
  ];

  const workHeader = work.querySelector(".work__header");

  const workTitle = work.querySelector(".work__title");

  const orb = work.querySelector(".work__orb");

  const caseLinks = [
    ...work.querySelectorAll(".case-link")
  ];

  const motionPreference = matchMedia("(prefers-reduced-motion: reduce)");
  const finePointer = matchMedia("(hover: hover) and (pointer: fine) and (min-width: 761px)");
  const prefersReducedMotion = motionPreference.matches;
  const pointerEnabled = () => !motionPreference.matches && finePointer.matches && !document.hidden;

  let workInView = true;
  function syncGrain() {
    work.classList.toggle("work--effects-paused", !workInView || document.hidden || motionPreference.matches);
  }
  if ("IntersectionObserver" in window) {
    new IntersectionObserver(([entry]) => {
      workInView = entry.isIntersecting;
      syncGrain();
    }, { rootMargin: "-1px 0px -1px 0px" }).observe(work);
  }
  document.addEventListener("visibilitychange", syncGrain);
  motionPreference.addEventListener("change", syncGrain);
  syncGrain();


  /* =======================================================
     JS ACTIVE
     ======================================================= */

  document.documentElement.classList.add("js");

  work.classList.add("work--js");
  const useEditorialMotion = Boolean(window.gsap && window.ScrollTrigger);
  if (useEditorialMotion) work.classList.add("work--gsap");


  /* =======================================================
     IFRAME PREVIEW — VIEWPORT VIRTUAL DESKTOP

     Cada preview roda o site real dentro de uma
     viewport virtual fixa de 1440 x 900.

     O iframe NUNCA recebe a largura física do card:
     ele continua tendo 1440px de viewport e é
     reduzido proporcionalmente por transform: scale(),
     como uma miniatura de monitor.

     scale = larguraDoFrame / 1440

     Isso roda ANTES do early return de reduced motion,
     porque o scale não é animação — é layout.
     ======================================================= */

  const PREVIEW_WIDTH = 1440;
  const PREVIEW_HEIGHT = 900;


  const iframeFrames = [
    ...work.querySelectorAll(".project__iframe-frame")
  ];


  /*
    Recebe a largura já medida quando ela vem
    do ResizeObserver (valor pré-transform,
    imune à rotação sutil dos previews).
  */

  function updateIframeScale(frame, measuredWidth) {

    if (!frame) return;


    const width =
      typeof measuredWidth === "number" &&
      measuredWidth > 0
        ? measuredWidth
        : frame.clientWidth;


    /*
      Frame ainda sem layout (display:none,
      aba em background, etc.) — mantém o
      último valor válido.
    */

    if (!width) return;


    const scale = width / PREVIEW_WIDTH;


    frame.style.setProperty(
      "--iframe-scale",
      scale.toFixed(6)
    );

  }


  if (iframeFrames.length) {

    /*
      Expõe a viewport virtual para o CSS,
      mantendo uma única fonte de verdade.
    */

    iframeFrames.forEach((frame) => {

      frame.style.setProperty(
        "--iframe-viewport-w",
        String(PREVIEW_WIDTH)
      );

      frame.style.setProperty(
        "--iframe-viewport-h",
        String(PREVIEW_HEIGHT)
      );

      updateIframeScale(frame);

    });


    if ("ResizeObserver" in window) {

      /*
        Um único observer para os três previews.
        Cobre resize de janela, mudança de
        breakpoint, reflow e zoom — sem
        requestAnimationFrame contínuo e sem
        listener de resize pesado.
      */

      const previewObserver =
        new ResizeObserver((entries) => {

          entries.forEach((entry) => {

            let width = 0;


            /*
              contentBoxSize é fracionário e
              pré-transform; contentRect é o
              fallback para browsers antigos.
            */

            if (entry.contentBoxSize) {

              const box =
                Array.isArray(entry.contentBoxSize)
                  ? entry.contentBoxSize[0]
                  : entry.contentBoxSize;

              width = box ? box.inlineSize : 0;

            }


            if (!width && entry.contentRect) {
              width = entry.contentRect.width;
            }


            updateIframeScale(
              entry.target,
              width
            );

          });

        });


      iframeFrames.forEach((frame) => {
        previewObserver.observe(frame);
      });

    } else {

      /*
        Fallback: só entra em browsers sem
        ResizeObserver.
      */

      let scaleRaf = null;


      const recalcAllScales = () => {

        scaleRaf = null;

        iframeFrames.forEach((frame) => {
          updateIframeScale(frame);
        });

      };


      window.addEventListener(
        "resize",
        () => {

          if (scaleRaf) return;

          scaleRaf =
            requestAnimationFrame(
              recalcAllScales
            );

        },
        {
          passive: true
        }
      );

    }

  }


  /* =======================================================
     REDUCED MOTION
     ======================================================= */

  /* Explicit proximity loading: remote sites cannot start during HTML parsing.
     Keep initialized previews alive to avoid reloads and visual flicker on return. */
  const pendingPreviews = iframeFrames
    .map((frame) => frame.querySelector("iframe[data-src]"))
    .filter(Boolean);

  function activatePreview(preview) {
    if (preview.hasAttribute("src")) return;
    preview.src = preview.dataset.src;
  }

  if ("IntersectionObserver" in window) {
    const loadObserver = new IntersectionObserver((entries, observer) => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        const preview = entry.target.querySelector("iframe[data-src]");
        if (preview) activatePreview(preview);
        observer.unobserve(entry.target);
      }
    }, { rootMargin: "600px 0px", threshold: 0 });
    pendingPreviews.forEach((preview) => loadObserver.observe(preview.parentElement));
  } else {
    pendingPreviews.forEach(activatePreview);
  }

  if (prefersReducedMotion || !("IntersectionObserver" in window)) {

    work.classList.add("work--reduced-motion");

    projects.forEach((project) => {
      project.classList.add("is-visible");
    });

    workHeader?.classList.add("is-visible");

    return;
  }


  /* =======================================================
     HEADER REVEAL
     ======================================================= */

  if (useEditorialMotion) {
    workHeader?.classList.add("is-visible");
    projects.forEach((project) => project.classList.add("is-visible"));
  } else if (workHeader) {

    const headerObserver =
      new IntersectionObserver(

        (entries, observer) => {

          entries.forEach((entry) => {

            if (!entry.isIntersecting) return;

            workHeader.classList.add(
              "is-visible"
            );

            observer.unobserve(entry.target);

          });

        },

        {
          threshold: 0.18
        }

      );

    headerObserver.observe(workHeader);

  }


  /* =======================================================
     PROJECT REVEAL
     ======================================================= */

  if (!useEditorialMotion) {
  const projectObserver =
    new IntersectionObserver(

      (entries, observer) => {

        entries.forEach((entry) => {

          if (!entry.isIntersecting) return;

          const project = entry.target;

          project.classList.add(
            "is-visible"
          );

          observer.unobserve(project);

        });

      },

      {
        threshold: 0.16,
        rootMargin:
          "0px 0px -8% 0px"
      }

    );


  projects.forEach((project) => {

    projectObserver.observe(project);

  });
  }


  /* Pointer microinteractions are frame-batched and restricted to fine pointers.
     The orb reacts only in its own header. Keep the links' hit areas stationary. */
  const resetters = [];
  function bindPointer(surface, target, strength, scale) {
    if (!surface || !target) return;
    let pending = null;
    let point = null;
    const reset = () => {
      if (pending !== null) cancelAnimationFrame(pending);
      pending = null;
      point = null;
      target.style.removeProperty("transform");
    };
    resetters.push(reset);
    surface.addEventListener("pointermove", event => {
      if (!pointerEnabled() || event.pointerType === "touch") return;
      point = { x: event.clientX, y: event.clientY };
      if (pending !== null) return;
      pending = requestAnimationFrame(() => {
        pending = null;
        if (!point || !pointerEnabled()) return;
        const rect = surface.getBoundingClientRect();
        if (!rect.width || !rect.height) return;
        const clamp = value => Math.max(-1, Math.min(1, value));
        const x = clamp((point.x - rect.left) / rect.width * 2 - 1) * strength;
        const y = clamp((point.y - rect.top) / rect.height * 2 - 1) * strength;
        target.style.transform = `translate3d(${x}px, ${y}px, 0) scale(${scale})`;
      });
    }, { passive: true });
    surface.addEventListener("pointerleave", reset);
    surface.addEventListener("pointercancel", reset);
    surface.addEventListener("focusout", reset);
  }
  bindPointer(workHeader, orb, 9, 1);
  for (const link of caseLinks) bindPointer(link, link.querySelector(".case-link__circle"), 7, 1.06);
  const resetPointerEffects = () => {
    if (!pointerEnabled()) resetters.forEach(reset => reset());
  };
  motionPreference.addEventListener("change", resetPointerEffects);
  finePointer.addEventListener("change", resetPointerEffects);
  document.addEventListener("visibilitychange", resetPointerEffects);

  /* =======================================================
     SCROLL-BASED SUBTLE MOVEMENT
     ======================================================= */

  let scrollRaf = null;


  const updateScrollMotion = () => {

    scrollRaf = null;


    const rect =
      work.getBoundingClientRect();


    const viewportHeight =
      window.innerHeight;


    const total =
      rect.height +
      viewportHeight;


    const progress =
      Math.min(
        1,
        Math.max(
          0,
          (
            viewportHeight -
            rect.top
          ) / total
        )
      );


    work.style.setProperty(
      "--work-progress",
      progress.toFixed(4)
    );


    /*
      Movimento extremamente sutil
      no título da section.
    */

    if (workTitle) {

      const offset =
        (progress - 0.25) * -18;


      workTitle.style.setProperty(
        "--work-title-shift",
        `${offset}px`
      );

    }

  };


  const requestScrollMotion =
    () => {

      if (scrollRaf || motionPreference.matches || document.hidden || !workInView) return;

      scrollRaf =
        requestAnimationFrame(
          updateScrollMotion
        );

    };


  if (!useEditorialMotion) {
  window.addEventListener(
    "scroll",
    requestScrollMotion,
    {
      passive: true
    }
  );


  window.addEventListener(
    "resize",
    requestScrollMotion,
    {
      passive: true
    }
  );


  updateScrollMotion();
  }


  /* =======================================================
     PROJECT HOVER STATE
     ======================================================= */

  projects.forEach(
    (project) => {

      const visual =
        project.querySelector(
          ".project__visual"
        );

      if (!visual) return;


      visual.addEventListener(
        "pointerenter",
        () => {

          if (!pointerEnabled()) return;
          project.classList.add(
            "is-hovered"
          );

        }
      );


      visual.addEventListener(
        "pointerleave",
        () => {

          project.classList.remove(
            "is-hovered"
          );

        }
      );

    }
  );


})();
