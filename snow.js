/* Лёгкий снегопад на canvas: не перехватывает клики, лежит под контентом. */
(() => {
  const canvas = document.getElementById("snow");
  if (!canvas || !canvas.getContext) return;
  if (window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const ctx = canvas.getContext("2d");
  let w = 0, h = 0, flakes = [], raf = 0;
  function resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    w = canvas.clientWidth; h = canvas.clientHeight;
    canvas.width = w * dpr; canvas.height = h * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const count = Math.max(30, Math.min(70, Math.round(w / 22)));
    flakes = Array.from({length: count}, () => spawn(true));
  }
  function spawn(anywhere) {
    return {x: Math.random() * w, y: anywhere ? Math.random() * h : -10, r: 1.2 + Math.random() * 2.8,
      vy: 0.25 + Math.random() * 0.7, sway: Math.random() * Math.PI * 2, swaySpeed: 0.004 + Math.random() * 0.01,
      amp: 0.2 + Math.random() * 0.5, a: 0.35 + Math.random() * 0.5};
  }
  function frame() {
    ctx.clearRect(0, 0, w, h);
    for (const f of flakes) {
      f.y += f.vy; f.sway += f.swaySpeed; f.x += Math.sin(f.sway) * f.amp;
      if (f.y > h + 10) Object.assign(f, spawn(false));
      if (f.x < -10) f.x = w + 10; else if (f.x > w + 10) f.x = -10;
      ctx.beginPath(); ctx.arc(f.x, f.y, f.r, 0, Math.PI * 2);
      ctx.fillStyle = `rgba(255,255,255,${f.a})`; ctx.fill();
    }
    raf = requestAnimationFrame(frame);
  }
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) { cancelAnimationFrame(raf); raf = 0; } else if (!raf) raf = requestAnimationFrame(frame);
  });
  window.addEventListener("resize", resize);
  resize(); raf = requestAnimationFrame(frame);
})();
