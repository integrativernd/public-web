/* Integrative R&D — site behavior
   - Animated node network in the hero (respects prefers-reduced-motion,
     and exposes a pause/resume control as WCAG 2.2.2 requires)
   - Scroll reveal for sections
   - Sticky header hairline
*/
(() => {
  "use strict";

  const prefersReducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
  const forcedColors = window.matchMedia("(forced-colors: active)");

  /* ───────────────────────── Hero network ───────────────────────── */
  const initNetwork = () => {
    const canvas = document.getElementById("network-canvas");
    const toggle = document.getElementById("motion-toggle");
    if (!canvas) return;

    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const host = canvas.parentElement;

    // Density-based count so the wider hero doesn't look sparse, with a cap
    // to keep the O(n^2) edge pass cheap.
    const NODE_DENSITY = 1 / 13000; // nodes per px^2
    const MIN_NODES = 28;
    const MAX_NODES = 110;
    const MAX_DIST = 165;
    const BASE_SPEED = 0.28;

    /* These alphas are relative to each other only. The absolute luminance
       ceiling is the canvas element's CSS opacity (0.15), which caps the
       composite no matter how many nodes and edges overlap a given pixel —
       the worst case is opaque white at 0.15 over --bg-hero, i.e.
       rgb(43,43,45), against which the quietest hero text (--text-muted)
       measures 5.4:1. Overlap stacking inside the canvas cannot escape
       that bound, so hero text stays above WCAG AA at every viewport.
       Raising the canvas opacity in style.css would break the guarantee. */
    const NODE_ALPHA = 1;
    const POINTER_ALPHA = 0.9;
    const EDGE_ALPHA = 0.6;

    let width = 0;
    let height = 0;
    let nodes = [];
    let mouse = { x: -9999, y: -9999 };
    let rafId = null;

    // Reasons the animation may be held: an explicit user request to pause,
    // the hero being offscreen, or the tab being hidden.
    let userPaused = false;
    let inView = true;

    const resize = () => {
      const rect = host.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      width = rect.width;
      height = rect.height;
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    const createNodes = () => {
      const target = Math.round(width * height * NODE_DENSITY);
      const count = Math.max(MIN_NODES, Math.min(MAX_NODES, target));
      nodes = [];
      for (let i = 0; i < count; i++) {
        nodes.push({
          x: Math.random() * width,
          y: Math.random() * height,
          vx: (Math.random() - 0.5) * BASE_SPEED,
          vy: (Math.random() - 0.5) * BASE_SPEED,
          r: Math.random() * 1.4 + 0.9,
        });
      }
    };

    const update = () => {
      for (const n of nodes) {
        n.x += n.vx;
        n.y += n.vy;
        if (n.x <= 0 || n.x >= width) n.vx *= -1;
        if (n.y <= 0 || n.y >= height) n.vy *= -1;
      }
    };

    const draw = () => {
      ctx.clearRect(0, 0, width, height);

      // Edges between nearby nodes
      ctx.lineWidth = 0.5;
      for (let i = 0; i < nodes.length; i++) {
        for (let j = i + 1; j < nodes.length; j++) {
          const dx = nodes[i].x - nodes[j].x;
          const dy = nodes[i].y - nodes[j].y;
          const distSq = dx * dx + dy * dy;
          if (distSq < MAX_DIST * MAX_DIST) {
            const alpha = (1 - Math.sqrt(distSq) / MAX_DIST) * EDGE_ALPHA;
            ctx.beginPath();
            ctx.moveTo(nodes[i].x, nodes[i].y);
            ctx.lineTo(nodes[j].x, nodes[j].y);
            ctx.strokeStyle = `rgba(255, 255, 255, ${alpha})`;
            ctx.stroke();
          }
        }
      }

      // Lines drawn toward the pointer
      const reach = MAX_DIST * 1.5;
      for (const n of nodes) {
        const dx = n.x - mouse.x;
        const dy = n.y - mouse.y;
        const dist = Math.sqrt(dx * dx + dy * dy);
        if (dist < reach) {
          ctx.beginPath();
          ctx.moveTo(n.x, n.y);
          ctx.lineTo(mouse.x, mouse.y);
          ctx.strokeStyle = `rgba(255, 255, 255, ${(1 - dist / reach) * POINTER_ALPHA})`;
          ctx.stroke();
        }
      }

      // Nodes
      ctx.fillStyle = `rgba(255, 255, 255, ${NODE_ALPHA})`;
      for (const n of nodes) {
        ctx.beginPath();
        ctx.arc(n.x, n.y, n.r, 0, Math.PI * 2);
        ctx.fill();
      }
    };

    const loop = () => {
      update();
      draw();
      rafId = requestAnimationFrame(loop);
    };

    const start = () => {
      if (rafId === null) rafId = requestAnimationFrame(loop);
    };

    const stop = () => {
      if (rafId !== null) {
        cancelAnimationFrame(rafId);
        rafId = null;
      }
    };

    // Motion is allowed only when nothing is holding it back. A paused
    // animation leaves the last frame on screen as a static graphic.
    const mayAnimate = () =>
      !userPaused && !prefersReducedMotion.matches && inView && !document.hidden;

    const sync = () => (mayAnimate() ? start() : stop());

    const rebuild = () => {
      resize();
      createNodes();
      if (!mayAnimate()) draw();
    };

    /* Pause / resume control (WCAG 2.2.2 Pause, Stop, Hide).
       Offered only when there is motion to stop: not when the user has
       asked for reduced motion, and not in forced-colors mode, where the
       canvas is hidden entirely. */
    const syncToggleVisibility = () => {
      if (!toggle) return;
      const relevant = !prefersReducedMotion.matches && !forcedColors.matches;
      toggle.hidden = !relevant;
    };

    if (toggle) {
      toggle.addEventListener("click", () => {
        userPaused = !userPaused;
        toggle.textContent = userPaused
          ? "Resume background animation"
          : "Pause background animation";
        sync();
        if (userPaused) draw();
      });
      syncToggleVisibility();
      forcedColors.addEventListener("change", syncToggleVisibility);
    }

    // Pointer tracking (skipped entirely when motion is reduced)
    if (!prefersReducedMotion.matches) {
      host.addEventListener("pointermove", (e) => {
        const rect = host.getBoundingClientRect();
        mouse.x = e.clientX - rect.left;
        mouse.y = e.clientY - rect.top;
      });
      host.addEventListener("pointerleave", () => {
        mouse.x = -9999;
        mouse.y = -9999;
      });
    }

    // Debounced resize
    let resizeTimer;
    window.addEventListener("resize", () => {
      clearTimeout(resizeTimer);
      resizeTimer = setTimeout(rebuild, 150);
    });

    // Pause the loop when the hero is offscreen or the tab is hidden
    if ("IntersectionObserver" in window) {
      new IntersectionObserver(
        ([entry]) => {
          inView = entry.isIntersecting;
          sync();
        },
        { threshold: 0 }
      ).observe(host);
    }

    document.addEventListener("visibilitychange", sync);

    // Re-evaluate if the user changes their motion preference
    prefersReducedMotion.addEventListener("change", () => {
      stop();
      syncToggleVisibility();
      rebuild();
      sync();
    });

    rebuild();
    sync();
  };

  /* Diagram geometry follows scroll position; no autonomous animation loop.
     The authored SVG remains useful without JS or with reduced motion. */
  const initSystemsStory = () => {
    const story = document.querySelector(".systems-story");
    const svg = document.getElementById("systems-map");
    const toggle = document.getElementById("systems-motion-toggle");
    if (!story || !svg || !toggle) return;
    const nodes = [...svg.querySelectorAll(".systems-nodes circle")];
    const edges = [...svg.querySelectorAll(".systems-edges line")];
    const steps = [...story.querySelectorAll(".systems-step")];
    const compact = window.matchMedia("(max-width: 760px), (max-height: 650px)");
    const initial = nodes.map(n => ({ x: +n.getAttribute("cx"), y: +n.getAttribute("cy") }));
    let paused = false;
    let frame = null;
    const clamp = n => Math.max(0, Math.min(1, n));
    const smooth = n => n * n * (3 - 2 * n);
    const render = () => {
      frame = null;
      if (paused) return;
      const staticView = prefersReducedMotion.matches || forcedColors.matches;
      let progress = 0;
      if (!staticView) {
        const first = steps[0].getBoundingClientRect().top;
        const last = steps[2].getBoundingClientRect().top;
        progress = clamp((window.innerHeight * 0.45 - first) / Math.max(1, last - first)) * 2;
        // On compact layouts the diagram flows before the prose. Its passage
        // through the viewport shows the same transformation without covering text.
        if (compact.matches) {
          const rect = svg.getBoundingClientRect();
          progress = clamp((window.innerHeight * 0.8 - rect.top) / Math.max(1, window.innerHeight * 0.65)) * 2;
        }
      }
      const phase = Math.min(1, Math.floor(progress));
      const mix = smooth(progress - phase);
      const positions = initial.map((point, i) => {
        const angle = i * 2.399963;
        const radius = 65 + (i % 7) * 17;
        const tangled = { x: 240 + Math.cos(angle) * radius, y: 210 + Math.sin(angle) * radius };
        const orbit = -Math.PI / 2 + i * Math.PI * 2 / nodes.length;
        const distance = i % 2 ? 152 : 100;
        const mapped = { x: 240 + Math.cos(orbit) * distance, y: 210 + Math.sin(orbit) * distance };
        const from = phase === 0 ? point : tangled;
        const to = phase === 0 ? tangled : mapped;
        return { x: from.x + (to.x - from.x) * mix, y: from.y + (to.y - from.y) * mix };
      });
      positions.push({ x: 240, y: 210 });
      nodes.forEach((node, i) => {
        node.setAttribute("cx", positions[i].x.toFixed(2));
        node.setAttribute("cy", positions[i].y.toFixed(2));
      });
      edges.forEach(edge => {
        const from = positions[+edge.dataset.from];
        const to = positions[+edge.dataset.to];
        edge.setAttribute("x1", from.x.toFixed(2));
        edge.setAttribute("y1", from.y.toFixed(2));
        edge.setAttribute("x2", to.x.toFixed(2));
        edge.setAttribute("y2", to.y.toFixed(2));
      });
    };
    const schedule = () => {
      if (frame === null) frame = requestAnimationFrame(render);
    };
    const syncPreference = () => {
      toggle.hidden = prefersReducedMotion.matches || forcedColors.matches;
      if (toggle.hidden) paused = false;
      toggle.textContent = paused ? "Resume diagram motion" : "Pause diagram motion";
      schedule();
    };
    toggle.addEventListener("click", () => {
      paused = !paused;
      syncPreference();
    });
    window.addEventListener("scroll", schedule, { passive: true });
    window.addEventListener("resize", schedule);
    prefersReducedMotion.addEventListener("change", syncPreference);
    forcedColors.addEventListener("change", syncPreference);
    syncPreference();
  };

  /* Shared inquiry stays central while a scroll-driven marker traces the
     learning cycle. A changing boundary represents revisiting the frame. */
  const initIntegrativeCycle = () => {
    const story = document.querySelector(".integrative-story");
    const svg = document.getElementById("integrative-cycle");
    const toggle = document.getElementById("cycle-motion-toggle");
    if (!story || !svg || !toggle) return;
    const steps = [...story.querySelectorAll(".systems-step")];
    const traveler = svg.querySelector(".cycle-traveler");
    const boundary = svg.querySelector(".cycle-boundary");
    const threads = svg.querySelector(".cycle-threads");
    const compact = window.matchMedia("(max-width: 760px), (max-height: 650px)");
    let paused = false;
    let frame = null;
    const render = () => {
      frame = null;
      if (paused) return;
      let progress = 0;
      if (!prefersReducedMotion.matches && !forcedColors.matches) {
        const first = steps[0].getBoundingClientRect().top;
        const last = steps[3].getBoundingClientRect();
        // The final paragraph closes the loop and returns to understanding.
        progress = (innerHeight * 0.45 - first) / Math.max(1, last.bottom - first - innerHeight * 0.2);
        if (compact.matches) {
          progress = (innerHeight * 0.8 - svg.getBoundingClientRect().top) / Math.max(1, innerHeight * 0.65);
        }
      }
      progress = Math.max(0, Math.min(1, progress));
      const angle = progress * Math.PI * 2 - Math.PI / 2;
      traveler.setAttribute("cx", (240 + Math.cos(angle) * 146).toFixed(2));
      traveler.setAttribute("cy", (220 + Math.sin(angle) * 146).toFixed(2));
      boundary.setAttribute("r", (84 + Math.sin(progress * Math.PI) * 24).toFixed(2));
      boundary.setAttribute("transform", `rotate(${progress * 90} 240 220)`);
      // Curves open and return as the collective framing changes.
      const bend = (Math.sin(progress * Math.PI * 2) * 28).toFixed(2);
      threads.setAttribute("transform", `rotate(${bend} 240 220)`);
    };
    const schedule = () => {
      if (frame === null) frame = requestAnimationFrame(render);
    };
    const sync = () => {
      toggle.hidden = prefersReducedMotion.matches || forcedColors.matches;
      if (toggle.hidden) paused = false;
      toggle.textContent = paused ? "Resume cycle motion" : "Pause cycle motion";
      schedule();
    };
    toggle.addEventListener("click", () => { paused = !paused; sync(); });
    window.addEventListener("scroll", schedule, { passive: true });
    window.addEventListener("resize", schedule);
    prefersReducedMotion.addEventListener("change", sync);
    forcedColors.addEventListener("change", sync);
    sync();
  };

  /* Scroll brings separate groups into a shared constellation, then into
     new collaborations. Existing relationships persist across the changes. */
  const initCollective = () => {
    const story = document.querySelector(".collective-story");
    const svg = document.getElementById("collective-map");
    const toggle = document.getElementById("collective-motion-toggle");
    if (!story || !svg || !toggle) return;
    const people = [...svg.querySelectorAll(".collective-people > g")];
    const links = [...svg.querySelectorAll(".collective-links line")];
    const signals = [...svg.querySelectorAll(".collective-signals circle")];
    const steps = [...story.querySelectorAll(".systems-step")];
    const compact = window.matchMedia("(max-width: 760px), (max-height: 650px)");
    const clamp = n => Math.max(0, Math.min(1, n));
    const groupPoint = (group, member, rotation = 0) => {
      const angle = -Math.PI / 2 + group * Math.PI * 2 / 3 + rotation;
      const local = member * Math.PI * 2 / 5;
      return { x: 240 + 104 * Math.cos(angle) + 47 * Math.cos(local),
        y: 220 + 104 * Math.sin(angle) + 47 * Math.sin(local) };
    };
    let paused = false;
    let frame = null;
    const render = () => {
      frame = null;
      if (paused) return;
      const staticView = prefersReducedMotion.matches || forcedColors.matches;
      let progress = 1;
      if (!staticView) {
        const first = steps[0].getBoundingClientRect().top;
        const last = steps[2].getBoundingClientRect().top;
        progress = clamp((innerHeight * 0.45 - first) / Math.max(1, last - first)) * 2;
        if (compact.matches) {
          progress = clamp((innerHeight * 0.8 - svg.getBoundingClientRect().top) / Math.max(1, innerHeight * 0.65)) * 2;
        }
      }
      const phase = Math.min(1, Math.floor(progress));
      const fraction = progress - phase;
      const blend = fraction * fraction * (3 - 2 * fraction);
      const points = people.map((person, i) => {
        const initial = groupPoint(Math.floor(i / 5), i % 5);
        const angle = i * Math.PI * 2 / 15 - Math.PI / 2;
        const radius = i % 3 === 0 ? 80 : 145;
        const shared = { x: 240 + radius * Math.cos(angle), y: 220 + radius * Math.sin(angle) };
        const renewed = groupPoint(i % 3, Math.floor(i / 3), Math.PI / 6);
        const from = phase === 0 ? initial : shared;
        const to = phase === 0 ? shared : renewed;
        const point = { x: from.x + (to.x - from.x) * blend, y: from.y + (to.y - from.y) * blend };
        person.setAttribute("transform", `translate(${point.x.toFixed(2)} ${point.y.toFixed(2)})`);
        return point;
      });
      links.forEach(link => {
        const from = points[+link.dataset.from];
        const to = points[+link.dataset.to];
        link.setAttribute("x1", from.x.toFixed(2));
        link.setAttribute("y1", from.y.toFixed(2));
        link.setAttribute("x2", to.x.toFixed(2));
        link.setAttribute("y2", to.y.toFixed(2));
        if (link.classList.contains("collective-bridge")) {
          link.style.opacity = String(0.25 + clamp(progress) * 0.75);
        }
      });
      signals.forEach((signal, i) => {
        const from = points[i * 5];
        const to = points[(i * 5 + 5) % people.length];
        const travel = staticView ? 0.5 : (progress * 1.5 + i / 3) % 1;
        signal.setAttribute("cx", (from.x + (to.x - from.x) * travel).toFixed(2));
        signal.setAttribute("cy", (from.y + (to.y - from.y) * travel).toFixed(2));
      });
    };
    const schedule = () => {
      if (frame === null) frame = requestAnimationFrame(render);
    };
    const sync = () => {
      toggle.hidden = prefersReducedMotion.matches || forcedColors.matches;
      if (toggle.hidden) paused = false;
      toggle.textContent = paused ? "Resume collaboration motion" : "Pause collaboration motion";
      schedule();
    };
    toggle.addEventListener("click", () => { paused = !paused; sync(); });
    window.addEventListener("scroll", schedule, { passive: true });
    window.addEventListener("resize", schedule);
    prefersReducedMotion.addEventListener("change", sync);
    forcedColors.addEventListener("change", sync);
    sync();
  };

  /* ───────────────────────── Scroll reveal ───────────────────────── */
  const initReveal = () => {
    const targets = document.querySelectorAll(
      ".section .eyebrow, .section h2, .section__lede, .systems-step h3, .systems-step p:not(.eyebrow), .why-research h3, .card, .tenet, .disciplines li"
    );
    if (!targets.length) return;

    if (prefersReducedMotion.matches || !("IntersectionObserver" in window)) {
      targets.forEach((el) => el.classList.add("is-visible"));
      return;
    }

    targets.forEach((el) => el.classList.add("reveal"));

    // threshold 0 with a bottom inset: an element taller than the viewport
    // still reveals, so text can never be left permanently at opacity 0.
    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (!entry.isIntersecting) return;
          entry.target.classList.add("is-visible");
          observer.unobserve(entry.target);
        });
      },
      { rootMargin: "0px 0px -8% 0px", threshold: 0 }
    );

    targets.forEach((el) => observer.observe(el));

    // Safety net: if anything is still hidden once the page has settled,
    // show it rather than risk invisible content.
    window.addEventListener("load", () => {
      setTimeout(() => {
        targets.forEach((el) => {
          const rect = el.getBoundingClientRect();
          if (rect.top < window.innerHeight && rect.bottom > 0) {
            el.classList.add("is-visible");
          }
        });
      }, 400);
    });
  };

  /* ───────────────────────── Sticky header hairline ───────────────────────── */
  const initHeader = () => {
    const header = document.querySelector(".site-header");
    if (!header) return;

    const onScroll = () => {
      header.classList.toggle("is-stuck", window.scrollY > 8);
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    onScroll();
  };

  /* ───────────────────────── Footer year ───────────────────────── */
  const initYear = () => {
    const el = document.getElementById("year");
    if (el) el.textContent = String(new Date().getFullYear());
  };

  const init = () => {
    initNetwork();
    initSystemsStory();
    initIntegrativeCycle();
    initCollective();
    initReveal();
    initHeader();
    initYear();
  };

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
