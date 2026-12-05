/* UEBA-SIEM console — canvas charts.
   Small, dependency-free renderer: line/area, bars, donut, gauge, sparkline.
   Every chart is DPR-aware, redraws on resize, animates once, and shows a tooltip. */

(function () {
  "use strict";

  const FONT = "11px 'IBM Plex Mono', monospace";
  const GRID = "rgba(14,17,22,0.10)";
  const AXIS = "#6a6a61";
  const INK = "#0e1116";
  const PAPER = "#f2efe6";

  function setup(canvas, height) {
    const dpr = window.devicePixelRatio || 1;
    const w = canvas.parentElement.clientWidth || 600;
    const h = height || canvas.dataset.height && +canvas.dataset.height || 240;
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    canvas.style.height = h + "px";
    const ctx = canvas.getContext("2d");
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);
    return { ctx, w, h };
  }

  function anim(duration, onFrame) {
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduce) { onFrame(1); return; }
    const start = performance.now();
    function tick(now) {
      const p = Math.min(1, (now - start) / duration);
      onFrame(1 - Math.pow(1 - p, 3));
      if (p < 1) requestAnimationFrame(tick);
    }
    requestAnimationFrame(tick);
  }

  function tooltip(canvas) {
    const wrap = canvas.parentElement;
    let el = wrap.querySelector(".chart-tip");
    if (!el) {
      el = document.createElement("div");
      el.className = "chart-tip";
      wrap.appendChild(el);
    }
    return el;
  }

  function niceMax(value) {
    if (value <= 5) return 5;
    const pow = Math.pow(10, Math.floor(Math.log10(value)));
    const n = value / pow;
    return Math.ceil(n * 2) / 2 * pow;
  }

  /* ------------------------------------------------------------------ line */
  function line(canvas, opts) {
    const height = opts.height || 250;
    let geo = null;

    function render(progress) {
      const { ctx, w, h } = setup(canvas, height);
      const pad = { l: 46, r: 16, t: 18, b: 30 };
      const iw = w - pad.l - pad.r;
      const ih = h - pad.t - pad.b;
      const series = opts.series;
      const labels = opts.labels;
      const max = opts.max || niceMax(Math.max(1, ...series.flatMap((s) => s.values)));
      const n = labels.length;

      ctx.font = FONT;
      ctx.textBaseline = "middle";

      // grid + y labels
      for (let i = 0; i <= 4; i++) {
        const y = pad.t + (ih * i) / 4;
        ctx.strokeStyle = GRID;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(pad.l, y + 0.5);
        ctx.lineTo(w - pad.r, y + 0.5);
        ctx.stroke();
        ctx.fillStyle = AXIS;
        ctx.textAlign = "right";
        ctx.fillText(String(Math.round(max - (max * i) / 4)), pad.l - 10, y);
      }

      const xAt = (i) => pad.l + (n <= 1 ? iw / 2 : (iw * i) / (n - 1));
      const yAt = (v) => pad.t + ih - (v / max) * ih;

      // x labels (every k-th)
      const step = Math.max(1, Math.ceil(n / 8));
      ctx.textAlign = "center";
      ctx.fillStyle = AXIS;
      labels.forEach((lab, i) => {
        if (i % step !== 0 && i !== n - 1) return;
        ctx.fillText(lab, xAt(i), h - pad.b / 2 + 2);
      });

      series.forEach((s) => {
        const pts = s.values.map((v, i) => [xAt(i), yAt(v * progress)]);
        if (!pts.length) return;
        if (opts.area !== false) {
          const grad = ctx.createLinearGradient(0, pad.t, 0, pad.t + ih);
          grad.addColorStop(0, s.fill || "rgba(27,69,224,0.20)");
          grad.addColorStop(1, "rgba(27,69,224,0)");
          ctx.beginPath();
          ctx.moveTo(pts[0][0], pad.t + ih);
          pts.forEach(([x, y]) => ctx.lineTo(x, y));
          ctx.lineTo(pts[pts.length - 1][0], pad.t + ih);
          ctx.closePath();
          ctx.fillStyle = grad;
          ctx.fill();
        }
        ctx.beginPath();
        pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
        ctx.strokeStyle = s.color;
        ctx.lineWidth = 3;
        ctx.lineJoin = "round";
        ctx.stroke();
      });

      geo = { pad, iw, ih, xAt, yAt, max, n };
      canvas._geo = geo;
      canvas._opts = opts;
    }

    anim(800, render);
    canvas._last = () => line(canvas, opts);

    if (canvas._wired) return;
    canvas._wired = true;
    canvas.addEventListener("mousemove", (ev) => {
      if (!geo || !canvas._opts) return;
      const rect = canvas.getBoundingClientRect();
      const x = ev.clientX - rect.left;
      const i = Math.round(((x - geo.pad.l) / Math.max(1, geo.iw)) * (geo.n - 1));
      const idx = Math.max(0, Math.min(geo.n - 1, i));
      const tip = tooltip(canvas);
      const rows = canvas._opts.series
        .map((s) => `<b style="color:${s.color}">${s.values[idx]}</b> ${s.name}`)
        .join(" · ");
      tip.innerHTML = `<div style="color:#8ea0bf">${canvas._opts.labels[idx]}</div>${rows}`;
      tip.style.left = geo.xAt(idx) + "px";
      tip.style.top = geo.yAt(canvas._opts.series[0].values[idx]) + "px";
      tip.classList.add("is-on");
    });
    canvas.addEventListener("mouseleave", () => {
      const tip = canvas.parentElement.querySelector(".chart-tip");
      if (tip) tip.classList.remove("is-on");
    });
  }

  /* ------------------------------------------------------------------ bars */
  function bars(canvas, opts) {
    canvas._last = () => bars(canvas, opts);
    const height = opts.height || 240;
    const values = opts.values;
    const max = Math.max(1, ...values);

    anim(700, (progress) => {
      const { ctx, w, h } = setup(canvas, height);
      const pad = { l: 8, r: 8, t: 16, b: 30 };
      const iw = w - pad.l - pad.r;
      const ih = h - pad.t - pad.b;
      const slot = iw / values.length;
      const bw = Math.min(38, slot * 0.52);
      ctx.font = FONT;
      ctx.textAlign = "center";

      values.forEach((v, i) => {
        const bh = (v / max) * ih * progress;
        const x = pad.l + slot * i + slot / 2 - bw / 2;
        const y = pad.t + ih - bh;
        const grad = ctx.createLinearGradient(0, y, 0, pad.t + ih);
        const color = (opts.colors && opts.colors[i]) || "#1b45e0";
        grad.addColorStop(0, color);
        grad.addColorStop(1, color);
        ctx.fillStyle = grad;
        ctx.fillRect(x, y, bw, bh);
        ctx.strokeStyle = INK;
        ctx.lineWidth = 1.5;
        ctx.strokeRect(x + 0.75, y + 0.75, bw - 1.5, Math.max(0, bh - 1.5));

        ctx.fillStyle = AXIS;
        if (values.length <= 14 || i % (opts.labelEvery || 1) === 0) ctx.fillText(String(v), x + bw / 2, y - 9);
        ctx.fillStyle = "rgba(147,164,196,0.6)";
        const every = opts.labelEvery || 1;
        if (i % every === 0 || i === values.length - 1) ctx.fillText(opts.labels[i], pad.l + slot * i + slot / 2, h - pad.b / 2 + 2);
      });
    });
  }

  /* ----------------------------------------------------------------- donut */
  function donut(canvas, opts) {
    canvas._last = () => donut(canvas, opts);
    const height = opts.height || 200;
    const items = opts.items.filter((i) => i.value > 0);
    const total = items.reduce((a, b) => a + b.value, 0) || 1;

    anim(800, (progress) => {
      const { ctx, w, h } = setup(canvas, height);
      const cx = w / 2;
      const cy = h / 2;
      const r = Math.min(w, h) / 2 - 12;
      const thick = Math.max(12, r * 0.28);
      let angle = -Math.PI / 2;
      ctx.lineCap = "butt";

      items.forEach((item) => {
        const sweep = (item.value / total) * Math.PI * 2 * progress;
        ctx.beginPath();
        ctx.arc(cx, cy, r - thick / 2, angle + 0.02, angle + sweep - 0.02);
        ctx.strokeStyle = item.color;
        ctx.lineWidth = thick;
        ctx.stroke();
        angle += sweep;
      });
    });
  }

  /* ----------------------------------------------------------------- gauge */
  function gauge(canvas, opts) {
    canvas._last = () => gauge(canvas, opts);
    const size = opts.size || 190;
    const value = Math.max(0, Math.min(opts.max || 100, opts.value));
    const start = Math.PI * 0.75;
    const end = Math.PI * 2.25;

    anim(900, (progress) => {
      const { ctx, w, h } = setup(canvas, size);
      const cx = w / 2;
      const cy = h / 2;
      const r = Math.min(w, h) / 2 - 14;

      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.arc(cx, cy, r, start, end);
      ctx.strokeStyle = "rgba(14,17,22,0.10)";
      ctx.lineWidth = 12;
      ctx.stroke();

      const sweep = (end - start) * (value / (opts.max || 100)) * progress;
      const grad = ctx.createLinearGradient(0, 0, w, h);
      grad.addColorStop(0, opts.color || "#2fe4ff");
      grad.addColorStop(1, opts.color2 || "#8b5cf6");
      ctx.beginPath();
      ctx.arc(cx, cy, r, start, start + sweep);
      ctx.strokeStyle = opts.color || "#1b45e0";
      ctx.lineWidth = 14;
      ctx.stroke();

      // tick marks
      for (let i = 0; i <= 10; i++) {
        const a = start + ((end - start) * i) / 10;
        const x1 = cx + Math.cos(a) * (r - 20);
        const y1 = cy + Math.sin(a) * (r - 20);
        const x2 = cx + Math.cos(a) * (r - 26);
        const y2 = cy + Math.sin(a) * (r - 26);
        ctx.beginPath();
        ctx.moveTo(x1, y1);
        ctx.lineTo(x2, y2);
        ctx.strokeStyle = "rgba(14,17,22,0.22)";
        ctx.lineWidth = 1.5;
        ctx.stroke();
      }
    });
  }


  /* --------------------------------------------------------------- scatter */
  function scatter(canvas, opts) {
    const height = opts.height || 250;
    let geo = null;

    function render(progress) {
      const { ctx, w, h } = setup(canvas, height);
      const pad = { l: 44, r: 18, t: 18, b: 30 };
      const iw = w - pad.l - pad.r;
      const ih = h - pad.t - pad.b;
      const pts = opts.points;
      const xs = pts.map((p) => +new Date(p.x));
      const minX = Math.min(...xs);
      const maxX = Math.max(...xs);
      const yMax = opts.max || 100;
      const xAt = (t) => pad.l + (maxX === minX ? iw / 2 : ((t - minX) / (maxX - minX)) * iw);
      const yAt = (v) => pad.t + ih - (v / yMax) * ih;

      ctx.font = FONT;
      ctx.textBaseline = "middle";
      for (let i = 0; i <= 4; i++) {
        const y = pad.t + (ih * i) / 4;
        ctx.strokeStyle = GRID;
        ctx.beginPath();
        ctx.moveTo(pad.l, y + 0.5);
        ctx.lineTo(w - pad.r, y + 0.5);
        ctx.stroke();
        ctx.fillStyle = AXIS;
        ctx.textAlign = "right";
        ctx.fillText(String(Math.round(yMax - (yMax * i) / 4)), pad.l - 10, y);
      }

      // x labels: first, middle, last
      ctx.textAlign = "center";
      ctx.fillStyle = AXIS;
      [0, 0.5, 1].forEach((f) => {
        const t = minX + (maxX - minX) * f;
        const d = new Date(t);
        ctx.fillText(d.toISOString().slice(5, 10), pad.l + iw * f, h - pad.b / 2 + 2);
      });

      pts.forEach((p, i) => {
        const x = xAt(+new Date(p.x));
        const y = yAt(p.y * progress);
        const r = 3.4 + Math.min(7, (p.r || 1) * 0.9);
        ctx.beginPath();
        ctx.arc(x, y, r, 0, Math.PI * 2);
        ctx.fillStyle = p.color;
        ctx.fill();
        ctx.strokeStyle = INK;
        ctx.lineWidth = 1.5;
        ctx.stroke();
      });

      geo = { xAt, yAt, minX, maxX, iw, pad };
      canvas._geo = geo;
      canvas._pts = pts;
    }

    anim(800, render);
    canvas._last = () => scatter(canvas, opts);
    if (canvas._wired) return;
    canvas._wired = true;

    canvas.addEventListener("mousemove", (ev) => {
      if (!canvas._geo) return;
      const rect = canvas.getBoundingClientRect();
      const mx = ev.clientX - rect.left;
      const my = ev.clientY - rect.top;
      let best = null;
      let bestD = Infinity;
      canvas._pts.forEach((p) => {
        const x = canvas._geo.xAt(+new Date(p.x));
        const y = canvas._geo.yAt(p.y);
        const d = (x - mx) ** 2 + (y - my) ** 2;
        if (d < bestD) { bestD = d; best = { p, x, y }; }
      });
      const tip = tooltip(canvas);
      if (!best || bestD > 1600) { tip.classList.remove("is-on"); return; }
      tip.innerHTML = `<div style="color:#8ea0bf">${best.p.label}</div><b style="color:${best.p.color}">${best.p.y}</b> risk · ${best.p.r} signals`;
      tip.style.left = best.x + "px";
      tip.style.top = best.y + "px";
      tip.classList.add("is-on");
    });
    canvas.addEventListener("mouseleave", () => {
      const tip = canvas.parentElement.querySelector(".chart-tip");
      if (tip) tip.classList.remove("is-on");
    });
  }

  /* ------------------------------------------------------------- sparkline */
  function spark(canvas, opts) {
    canvas._last = () => spark(canvas, opts);
    const height = opts.height || 40;
    const values = opts.values.length ? opts.values : [0, 0];
    const max = Math.max(1, ...values);

    anim(700, (progress) => {
      const { ctx, w, h } = setup(canvas, height);
      const pad = 4;
      const xAt = (i) => pad + ((w - pad * 2) * i) / Math.max(1, values.length - 1);
      const yAt = (v) => h - pad - ((v / max) * (h - pad * 2)) * progress;
      const grad = ctx.createLinearGradient(0, 0, 0, h);
      grad.addColorStop(0, (opts.color || "#2fe4ff") + "55");
      grad.addColorStop(1, "transparent");
      ctx.beginPath();
      ctx.moveTo(xAt(0), h);
      values.forEach((v, i) => ctx.lineTo(xAt(i), yAt(v)));
      ctx.lineTo(xAt(values.length - 1), h);
      ctx.closePath();
      ctx.fillStyle = grad;
      ctx.fill();
      ctx.beginPath();
      values.forEach((v, i) => (i ? ctx.lineTo(xAt(i), yAt(v)) : ctx.moveTo(xAt(i), yAt(v))));
      ctx.strokeStyle = opts.color || "#1b45e0";
      ctx.lineWidth = 2;
      ctx.stroke();
    });
  }

  let resizeTimer = null;
  window.addEventListener("resize", () => {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(() => {
      document.querySelectorAll("canvas[data-chart]").forEach((c) => {
        if (c._last) c._last();
      });
    }, 140);
  });

  window.UEBACharts = { line, bars, donut, gauge, spark, scatter };
})();
