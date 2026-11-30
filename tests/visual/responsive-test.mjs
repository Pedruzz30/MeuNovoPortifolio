import assert from "node:assert/strict";
import { mkdir, writeFile } from "node:fs/promises";

const target = new URL(process.argv[2] ?? "http://127.0.0.1:5501/");
const cdp = process.env.CHROME_DEBUG_URL ?? "http://127.0.0.1:9222";
const pages = await fetch(`${cdp}/json/list`).then((r) => r.json());
const page = pages.find((entry) => entry.type === "page");
assert(page, "Chrome CDP must have an open page");

const socket = new WebSocket(page.webSocketDebuggerUrl);
const pending = new Map();
const subscriptions = new Map();
let seq = 0;

socket.addEventListener("message", (event) => {
  const payload = JSON.parse(event.data);
  if (payload.id && pending.has(payload.id)) {
    const { resolve, reject } = pending.get(payload.id);
    pending.delete(payload.id);
    if (payload.error) reject(new Error(payload.error.message));
    else resolve(payload.result);
  } else {
    for (const callback of subscriptions.get(payload.method) ?? []) callback(payload.params);
  }
});
await new Promise((resolve, reject) => {
  socket.addEventListener("open", resolve, { once: true });
  socket.addEventListener("error", reject, { once: true });
});

function command(method, params = {}) {
  const id = ++seq;
  return new Promise((resolve, reject) => {
    pending.set(id, { resolve, reject });
    socket.send(JSON.stringify({ id, method, params }));
  });
}
function once(method) {
  return new Promise((resolve) => {
    const callbacks = subscriptions.get(method) ?? new Set();
    const cb = (value) => { callbacks.delete(cb); resolve(value); };
    callbacks.add(cb);
    subscriptions.set(method, callbacks);
  });
}
async function evaluate(code) {
  const value = await command("Runtime.evaluate", {
    expression: `(async () => JSON.stringify(await (async () => { ${code} })()))()`,
    returnByValue: true,
    awaitPromise: true,
  });
  if (value.exceptionDetails) throw new Error(value.exceptionDetails.text);
  return JSON.parse(value.result.value);
}
async function navigate(width, height = 900, reduce = false) {
  await command("Emulation.setDeviceMetricsOverride", {
    width, height, deviceScaleFactor: 1, mobile: width <= 760,
  });
  await command("Emulation.setEmulatedMedia", {
    features: [{ name: "prefers-reduced-motion", value: reduce ? "reduce" : "no-preference" }],
  });
  const loaded = once("Page.loadEventFired");
  await command("Page.navigate", { url: target.href });
  await loaded;
  // Wait for measured iframe previews and browser layout to settle.
  await evaluate("return document.fonts.ready.then(() => true);");
}
const runtimeErrors = [];
subscriptions.set("Runtime.exceptionThrown", new Set([({exceptionDetails}) => {
  if (!exceptionDetails.url || exceptionDetails.url.startsWith(target.origin)) {
    runtimeErrors.push(exceptionDetails.exception?.description ?? exceptionDetails.text);
  }
}]));
await Promise.all([command("Page.enable"), command("Runtime.enable")]);
await mkdir("/tmp/portfolio-shots", { recursive: true });

// Collect initial-load lab metrics in the top-level document, before user input.
await command("Page.addScriptToEvaluateOnNewDocument", {
  source: `(() => {
    if (window.top !== window) return;
    const metrics = { lcpMs: null, cls: 0, longTasks: 0, longTaskMs: 0, supported: [] };
    window.__portfolioLab = metrics;
    let sessionStart = -Infinity, lastShift = -Infinity, sessionValue = 0;
    const observe = (type, consume) => {
      if (!PerformanceObserver.supportedEntryTypes.includes(type)) return;
      metrics.supported.push(type);
      const observer = new PerformanceObserver((list) => list.getEntries().forEach(consume));
      observer.observe({ type, buffered: true });
    };
    observe("largest-contentful-paint", (entry) => { metrics.lcpMs = entry.startTime; });
    observe("layout-shift", (entry) => {
      if (entry.hadRecentInput) return;
      if (entry.startTime - lastShift >= 1000 || entry.startTime - sessionStart >= 5000) {
        sessionStart = entry.startTime;
        sessionValue = 0;
      }
      sessionValue += entry.value;
      lastShift = entry.startTime;
      metrics.cls = Math.max(metrics.cls, sessionValue);
    });
    observe("longtask", (entry) => {
      metrics.longTasks++;
      metrics.longTaskMs += entry.duration;
    });
  })();`,
});
const labSamples = [];

try {
  for (const [width, height] of [[320,568],[360,800],[390,844],[430,932],[768,1024],[1024,768],[1280,720],[1366,768],[1440,900],[1920,1080],[2560,1440],[3440,1440]]) {
    await navigate(width, height);
    const stats = await evaluate(`
      const root = document.documentElement;
      const button = document.querySelector(".menu-btn");
      const title = document.querySelector(".hero__title");
      const role = document.querySelector(".hero__role");
      const tagline = document.querySelector(".hero__tagline");
      const titleBox = title.getBoundingClientRect();
      return {
        viewport: window.innerWidth,
        scrollWidth: root.scrollWidth,
        heroTitleBounds: [titleBox.left, titleBox.right],
        roleFontSize: parseFloat(getComputedStyle(role).fontSize),
        taglineFontSize: parseFloat(getComputedStyle(tagline).fontSize),
        menuVisible: getComputedStyle(button).display !== "none",
        imagesBroken: [...document.images]
          .filter((img) => img.complete && img.naturalWidth === 0)
          .map((img) => img.src),
        studies: document.querySelectorAll(".project-story").length,
      };
    `);
    assert(stats.scrollWidth <= stats.viewport + 2,
      `Horizontal overflow at ${width}px: ${JSON.stringify(stats)}`);
    assert(stats.heroTitleBounds[0] >= -3 && stats.heroTitleBounds[1] <= stats.viewport + 3,
      `Hero title leaves screen at ${width}px: ${JSON.stringify(stats)}`);
    assert.equal(stats.imagesBroken.length, 0, `Broken image at ${width}px`);
    assert.equal(stats.studies, 2, "Missing case studies");
    if (width <= 390) {
      assert(stats.roleFontSize >= 10, "Mobile role text too small");
      assert(stats.taglineFontSize >= 10, "Mobile tagline too small");
    }
    if (width === 390 || width === 1440) {
      // Sample after fonts are ready and the initial viewport has settled.
      await new Promise((resolve) => setTimeout(resolve, 1200));
      const sample = await evaluate(`
        const resources = performance.getEntriesByType("resource");
        const local = resources.filter((entry) => new URL(entry.name).origin === location.origin);
        const nav = performance.getEntriesByType("navigation")[0];
        return {
          viewport: { width: innerWidth, height: innerHeight },
          sampleAtMs: Math.round(performance.now()),
          ...window.__portfolioLab,
          fcpMs: performance.getEntriesByName("first-contentful-paint")[0]?.startTime ?? null,
          domContentLoadedMs: nav?.domContentLoadedEventEnd ?? null,
          loadMs: nav?.loadEventEnd ?? null,
          localResourceCount: local.length,
          localResourceTransferBytes: local.reduce((sum, entry) => sum + entry.transferSize, 0),
          externalResourceCount: resources.length - local.length,
          fonts: [...document.fonts].map(({family, weight, style, status}) => ({family, weight, style, status})),
          fontRequests: resources.filter((entry) => /fonts\\.(googleapis|gstatic)\\.com/.test(entry.name))
            .map(({name, duration, transferSize}) => ({name, duration, transferSize})),
          activePreviews: document.querySelectorAll(".project__iframe[src]").length,
        };
      `);
      labSamples.push(sample);
      console.log("LAB initial viewport (provisional metrics): " + JSON.stringify(sample));
      await writeFile("/tmp/portfolio-shots/performance-baseline.json", JSON.stringify({
        methodology: "Single initial-viewport sample per size, existing Chrome QA session; cache and network not controlled. LCP/CLS provisional, not field data or Lighthouse; cross-origin transfer size may be unavailable. INP not measured.",
        samples: labSamples,
      }, null, 2));
    }
    if (width <= 760) {
      assert(stats.menuVisible, "Missing mobile menu");
      const menu = await evaluate(`
        const button = document.querySelector(".menu-btn");
        const first = document.querySelector(".pill-nav a");
        button.click();
        const opened = document.body.classList.contains("is-menu-open")
          && button.getAttribute("aria-expanded") === "true"
          && document.activeElement === first;
        document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
        return { opened, closed: !document.body.classList.contains("is-menu-open"),
          restored: document.activeElement === button };
      `);
      assert(menu.opened && menu.closed && menu.restored,
        `Mobile keyboard navigation failed: ${JSON.stringify(menu)}`);
    }
    if (width === 360 || width === 1440) {
      await new Promise(resolve => setTimeout(resolve, 900));
      const { data } = await command("Page.captureScreenshot", {
        format: "png", captureBeyondViewport: false,
      });
      await writeFile(`/tmp/portfolio-shots/portfolio-${width}.png`, Buffer.from(data, "base64"));
    }
    console.log(`PASS viewport=${width}x${height}, role=${stats.roleFontSize}px, tagline=${stats.taglineFontSize}px`);
  }

  assert.equal(await evaluate('return document.fonts.check("400 100px Bodoni Moda", "PEDRO PIMENTA") && document.fonts.check("400 16px IBM Plex Mono", "SISTEMAS");'), true, "Local fonts failed to load");
  assert.equal(await evaluate('return performance.getEntriesByType("resource").some(entry => entry.name.includes("fonts.googleapis.com") || entry.name.includes("fonts.gstatic.com"));'), false, "External font request detected");
  console.log("PASS local typography without Google Fonts runtime requests");

  // The grain must stop when its hero is no longer visible and resume on return.
  await navigate(1440, 900);
  const waitFor = async (code, message) => {
    for (let attempt = 0; attempt < 80; attempt++) {
      if (await evaluate(code)) return;
      await new Promise((resolve) => setTimeout(resolve, 75));
    }
    const diagnostics = await evaluate(`return { scrollY, viewport: innerHeight, project: document.querySelector(".project--space")?.dataset.revealState, projectTop: document.querySelector(".project--space")?.getBoundingClientRect().top, tweens: window.gsap?.globalTimeline.getChildren(true,true,true).map(t => ({progress:t.progress(),duration:t.duration(),paused:t.paused()})).slice(0,20), triggers: window.ScrollTrigger?.getAll().map(t => ({ start: t.start, end: t.end, progress: t.progress, target: t.trigger?.id })) };`);
    assert.fail(message + ": " + JSON.stringify({ ...diagnostics, runtimeErrors }));
  };
  const paused = `return document.querySelector("#hero").classList.contains("hero--effects-paused");`;
  const playing = `return !document.querySelector("#hero").classList.contains("hero--effects-paused");`;
  await evaluate('window.scrollTo(0, document.querySelector("#hero").offsetHeight + 100); return true;');
  await waitFor(paused, "Offscreen hero animation was not paused");
  assert.equal(await evaluate('return getComputedStyle(document.querySelector(".hero__grain")).animationPlayState;'), "paused");
  await evaluate('window.scrollTo(0, 0); return true;');
  await waitFor(playing, "Hero animation did not resume");
  console.log("PASS offscreen hero animation suspension and resume");

  // The opening animation must finish without leaving inline positioning styles.
  await navigate(1440, 900);
  assert.equal(await evaluate('return window.gsap?.version;'), "3.15.1", "GSAP must load locally");
  await waitFor('return document.querySelector("#hero").dataset.motionState === "complete";', "Opening motion did not finish");
  assert.equal(await evaluate('return document.querySelector(".hero__title").style.transform;'), "", "Opening left inline title transforms");
  assert.equal(await evaluate('return getComputedStyle(document.querySelector(".hero__title")).opacity;'), "1", "Title must remain visible");
  console.log("PASS opening motion completes and restores baseline styles");

  // ScrollTrigger must reveal the chapter without altering the virtual iframe scale.
  await navigate(1440, 900);
  assert.equal(await evaluate('return Boolean(window.ScrollTrigger);'), false, "ScrollTrigger should not compete with the initial hero");
  assert.equal(await evaluate('return document.querySelector("#work").classList.contains("work--gsap");'), true);
  await evaluate('const project = document.querySelector(".project--space"); window.scrollTo({top: window.scrollY + project.getBoundingClientRect().top - 100, behavior:"instant"}); return true;');
  await waitFor('return window.ScrollTrigger?.version === "3.15.1";', "Desktop ScrollTrigger did not load near work");
  await waitFor('return document.querySelector(".project--space").dataset.revealState === "complete";', "Project motion did not complete");
  assert.equal(await evaluate('return document.querySelector(".project--space .project__iframe-frame").style.clipPath;'), "", "Project mask was not cleared");
  assert.equal(await evaluate('return document.querySelector(".project--space .project__title").style.transform;'), "", "Project text transform was not cleared");
  assert.equal(await evaluate('return document.querySelector(".project--space .project__iframe-frame").style.getPropertyValue("--iframe-scale") !== "";'), true, "Missing iframe scale after motion");
  await evaluate('window.scrollTo({top:0,behavior:"instant"}); return true;');
  await evaluate('const project = document.querySelector(".project--space"); window.scrollTo({top:window.scrollY + project.getBoundingClientRect().top - 100,behavior:"instant"}); return true;');
  assert.equal(await evaluate('return document.querySelector(".project--space").dataset.revealState;'), "complete", "Project reveal must not replay");
  assert.equal(runtimeErrors.length, 0, JSON.stringify(runtimeErrors));
  console.log("PASS ScrollTrigger project reveal and cleanup");

  // External previews must be activated by proximity, even with reduced motion.
  await navigate(1440, 900);
  assert.equal(await evaluate('return document.querySelectorAll(".project__iframe[data-src]").length;'), 3);
  assert.equal(await evaluate('return [...document.querySelectorAll(".project__iframe")].at(-1).hasAttribute("src");'), false,
    "Distant preview must not load at the top of the page");
  await evaluate('document.querySelector(".project__iframe-frame").scrollIntoView({block:"center", behavior:"instant"}); return true;');
  await waitFor('return document.querySelector(".project__iframe").hasAttribute("src");', "First preview did not activate near viewport");
  assert.equal(await evaluate('const iframe = document.querySelector(".project__iframe"); return iframe.getAttribute("src") === iframe.dataset.src;'), true);
  console.log("PASS proximity loading of live project previews");

  // No full-page animation surfaces: static grain and offscreen marquee.
  await navigate(1440, 900);
  assert.equal(await evaluate('return getComputedStyle(document.querySelector(".work__grain")).animationName;'), "none");
  assert.equal(await evaluate('return [...document.querySelectorAll(".chapter-noise")].every(el => getComputedStyle(el).animationName === "none");'), true);
  assert.equal(await evaluate('return getComputedStyle(document.querySelector(".about__marquee div")).animationPlayState;'), "paused");
  await evaluate('document.querySelector(".work__header").scrollIntoView({block:"center",behavior:"instant"}); return true;');
  await waitFor('return window.ScrollTrigger?.version === "3.15.1";', "Desktop plugin should activate");
  await command("Emulation.setEmulatedMedia", { features: [{ name: "prefers-reduced-motion", value: "reduce" }] });
  await waitFor('return (window.ScrollTrigger?.getAll() ?? []).filter(t => t.trigger?.closest("#work")).length === 0;', "Live reduced-motion change should remove work triggers");
  console.log("PASS static chapter textures and live reduced-motion cleanup");

  // Mobile retains motion without the extra desktop plugin.
  await navigate(390, 844);
  assert.equal(await evaluate('return getComputedStyle(document.querySelector(".hero__grain")).animationName;'), "none");
  await evaluate('document.querySelector(".project--space").scrollIntoView({block:"center",behavior:"instant"}); return true;');
  await waitFor('return document.querySelector(".project--space").dataset.revealState === "complete";', "Mobile project motion did not finish");
  assert.equal(await evaluate('return Boolean(window.ScrollTrigger);'), false, "Mobile must not download ScrollTrigger");
  console.log("PASS mobile GSAP reveals without desktop plugin");

  // Every editorial chapter must complete its entrance and clear inline styles.
  await navigate(1440, 900);
  for (const id of ["about", "stacks", "notes", "contact"]) {
    const selector = "#" + id + " .chapter-header";
    await evaluate(`document.querySelector(${JSON.stringify(selector)}).scrollIntoView({block:"center", behavior:"instant"}); return true;`);
    await waitFor(`return document.querySelector(${JSON.stringify(selector)}).dataset.revealState === "complete";`, "Chapter motion did not finish: " + id);
    assert.equal(await evaluate(`return document.querySelector(${JSON.stringify(selector)}).style.transform;`), "");
    assert.equal(await evaluate(`return document.querySelector(${JSON.stringify(selector)}).style.opacity;`), "");
    const { data } = await command("Page.captureScreenshot", { format: "png", captureBeyondViewport: false });
    await writeFile(`/tmp/portfolio-shots/chapter-${id}-1440.png`, Buffer.from(data, "base64"));
    console.log("PASS editorial chapter: " + id);
  }
  assert.equal(runtimeErrors.length, 0, JSON.stringify(runtimeErrors));

  await navigate(390, 900, true);
  assert.equal(await evaluate('return document.querySelector("#hero").classList.contains("hero--effects-paused");'), true,
    "Reduced motion should suspend hero effects");
  assert.equal(await evaluate('return document.querySelector("#hero").dataset.motionState;'), "static", "Reduced motion must skip opening animation");
  assert.equal(await evaluate('return document.querySelector(".hero__title").style.transform;'), "", "Reduced motion left inline title transforms");
  assert.equal(await evaluate('return (window.ScrollTrigger?.getAll() ?? []).filter(t => t.trigger?.closest("#work")).length;'), 0, "Reduced motion must not register project reveals");
  assert.equal(await evaluate('return [...document.querySelectorAll(".chapter-section [data-reveal]")].every(item => item.dataset.revealState === "static");'), true, "Reduced motion must leave editorial chapters static");
  const reduced = await evaluate(`
    const preview = document.querySelector(".project__iframe");
    const frame = document.querySelector(".project__iframe-frame");
    const style = getComputedStyle(preview);
    const story = document.querySelector(".project-story");
    story.querySelector("summary").click();
    return { transform: style.transform, scale: frame.style.getPropertyValue("--iframe-scale"),
      storyOpen: story.open };
  `);
  assert(reduced.transform !== "none", "Reduced motion cropped the iframe preview");
  await evaluate('document.querySelector(".project__iframe-frame").scrollIntoView({block:"center", behavior:"instant"}); return true;');
  await waitFor('return document.querySelector(".project__iframe").hasAttribute("src");', "Reduced motion blocked preview loading");
  assert(reduced.storyOpen, "Native details does not expand");
  console.log(`PASS reduced-motion iframe layout and case-study disclosure: ${JSON.stringify(reduced)}`);
} finally {
  socket.close();
}
