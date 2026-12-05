/* UEBA-SIEM console — interface behaviour.
   Clock, counters, card tilt, nav toggle, toasts, keyboard shortcuts. */

(function () {
  "use strict";

  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  /* ------------------------------------------------------------------ clock */
  const clock = document.getElementById("clock");
  if (clock) {
    const tick = () => {
      const now = new Date();
      clock.textContent = now.toLocaleTimeString("en-GB", { hour12: false });
      clock.title = now.toLocaleDateString("en-GB", { weekday: "long", day: "2-digit", month: "short", year: "numeric" });
    };
    tick();
    setInterval(tick, 1000);
  }

  /* --------------------------------------------------------------- counters */
  function countUp(el) {
    const target = parseFloat(el.dataset.count);
    if (Number.isNaN(target)) return;
    const decimals = (el.dataset.count.split(".")[1] || "").length;
    if (reduceMotion) { el.textContent = target.toFixed(decimals); return; }
    const start = performance.now();
    const duration = 900;
    function frame(now) {
      const p = Math.min(1, (now - start) / duration);
      const eased = 1 - Math.pow(1 - p, 3);
      el.textContent = (target * eased).toFixed(decimals);
      if (p < 1) requestAnimationFrame(frame);
    }
    requestAnimationFrame(frame);
  }
  document.querySelectorAll("[data-count]").forEach(countUp);

  /* ------------------------------------------------------------- card tilt */
  if (!reduceMotion && window.matchMedia("(hover: hover)").matches) {
    document.querySelectorAll("[data-tilt]").forEach((card) => {
      const strength = 6;
      card.addEventListener("mousemove", (ev) => {
        const r = card.getBoundingClientRect();
        const px = (ev.clientX - r.left) / r.width - 0.5;
        const py = (ev.clientY - r.top) / r.height - 0.5;
        card.style.transform =
          `perspective(900px) rotateX(${(-py * strength).toFixed(2)}deg) rotateY(${(px * strength).toFixed(2)}deg) translateY(-4px)`;
      });
      card.addEventListener("mouseleave", () => { card.style.transform = ""; });
    });
  }

  /* ------------------------------------------------------------- nav toggle */
  const toggle = document.querySelector("[data-nav-toggle]");
  const sidebar = document.querySelector(".sidebar");
  if (toggle && sidebar) {
    toggle.addEventListener("click", () => sidebar.classList.toggle("is-open"));
    document.addEventListener("click", (ev) => {
      if (window.innerWidth > 860) return;
      if (sidebar.contains(ev.target) || toggle.contains(ev.target)) return;
      sidebar.classList.remove("is-open");
    });
  }

  /* ----------------------------------------------------------------- toasts */
  document.querySelectorAll(".toast").forEach((toast, i) => {
    const close = () => {
      toast.style.transition = "opacity .25s ease, transform .25s ease";
      toast.style.opacity = "0";
      toast.style.transform = "translateY(8px)";
      setTimeout(() => toast.remove(), 260);
    };
    toast.querySelector("[data-close]")?.addEventListener("click", close);
    setTimeout(close, 5200 + i * 600);
  });

  /* -------------------------------------------------------------- shortcuts */
  document.addEventListener("keydown", (ev) => {
    const tag = (ev.target.tagName || "").toLowerCase();
    const typing = tag === "input" || tag === "textarea" || tag === "select";
    if (ev.key === "/" && !typing) {
      const input = document.querySelector(".search input");
      if (input) { ev.preventDefault(); input.focus(); }
    }
    if (ev.key === "Escape" && typing && ev.target.classList.contains("search-input")) ev.target.blur();
  });

  /* ------------------------------------------------------------ copy button */
  document.querySelectorAll("[data-copy]").forEach((btn) => {
    btn.addEventListener("click", async () => {
      const sel = btn.dataset.copy;
      const node = document.querySelector(sel);
      if (!node) return;
      try {
        await navigator.clipboard.writeText(node.innerText);
        const old = btn.textContent;
        btn.textContent = "Copied";
        setTimeout(() => { btn.textContent = old; }, 1400);
      } catch (err) {
        btn.textContent = "Copy failed";
      }
    });
  });

  /* --------------------------------------------------------- filter helpers */
  const searchInput = document.querySelector(".search input");
  if (searchInput && searchInput.dataset.autosubmit !== "false") {
    searchInput.addEventListener("keydown", (ev) => {
      if (ev.key === "Enter") searchInput.form?.submit();
    });
  }
})();
