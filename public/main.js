/* Integrative R&D — site behavior
   - Animated node network in the hero (respects prefers-reduced-motion)
   - Scroll reveal for sections
   - Sticky header hairline
*/
(() => {
  "use strict";

  const prefersReducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");

  /* ───────────────────────── Hero network ───────────────────────── */
  const initNetwork = () => {
    const canvas = document.getElementById("network-canvas");
    if (!canvas) return;

    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const host = canvas.parentElement;

    // Density-based count so the wider hero doesn't look sparse, with a cap
    // to keep the O(n^2) edge pass cheap.
    const NODE_DENSITY = 1 / 13000; // nodes per px^2
    const MIN_NODES = 45;
    const MAX_NODES = 110;
    const MAX_DIST = 165;
    const BASE_SPEED = 0.28;

    let width = 0;
    let height = 0;
    let nodes = [];
    let mouse = { x: -9999, y: -9999 };
    let rafId = null;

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
            const alpha = (1 - Math.sqrt(distSq) / MAX_DIST) * 0.14;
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
          ctx.strokeStyle = `rgba(255, 255, 255, ${(1 - dist / reach) * 0.26})`;
          ctx.stroke();
        }
      }

      // Nodes
      ctx.fillStyle = "rgba(255, 255, 255, 0.46)";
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

    const rebuild = () => {
      resize();
      createNodes();
      if (prefersReducedMotion.matches) draw();
    };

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
    if ("IntersectionObserver" in window && !prefersReducedMotion.matches) {
      new IntersectionObserver(
        ([entry]) => (entry.isIntersecting ? start() : stop()),
        { threshold: 0 }
      ).observe(host);
    }

    document.addEventListener("visibilitychange", () => {
      if (prefersReducedMotion.matches) return;
      document.hidden ? stop() : start();
    });

    // Re-evaluate if the user changes their motion preference
    prefersReducedMotion.addEventListener("change", () => {
      stop();
      rebuild();
      if (!prefersReducedMotion.matches) start();
    });

    rebuild();
    if (!prefersReducedMotion.matches) start();
  };

  /* ───────────────────────── Scroll reveal ───────────────────────── */
  const initReveal = () => {
    const targets = document.querySelectorAll(
      ".section .eyebrow, .section h2, .section__lede, .card, .tenet, .disciplines li, .contact-email"
    );
    if (!targets.length) return;

    if (prefersReducedMotion.matches || !("IntersectionObserver" in window)) {
      targets.forEach((el) => el.classList.add("is-visible"));
      return;
    }

    targets.forEach((el) => el.classList.add("reveal"));

    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (!entry.isIntersecting) return;
          entry.target.classList.add("is-visible");
          observer.unobserve(entry.target);
        });
      },
      { rootMargin: "0px 0px -8% 0px", threshold: 0.08 }
    );

    targets.forEach((el) => observer.observe(el));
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
