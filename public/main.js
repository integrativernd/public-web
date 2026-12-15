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
      const pauseIcon = toggle.querySelector(".motion-toggle__pause");
      const playIcon = toggle.querySelector(".motion-toggle__play");
      toggle.addEventListener("click", () => {
        userPaused = !userPaused;
        toggle.setAttribute(
          "aria-label",
          userPaused ? "Resume background animation" : "Pause background animation"
        );
        if (pauseIcon) pauseIcon.hidden = userPaused;
        if (playIcon) playIcon.hidden = !userPaused;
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

  /* ───────────────────────── Scroll reveal ───────────────────────── */
  const initReveal = () => {
    const targets = document.querySelectorAll(
      ".section .eyebrow, .section h2, .section__lede, .subhead, .card, .tenet, .disciplines li, .network-prose h3, .network-prose p, .network-figure, .section-figure"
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
