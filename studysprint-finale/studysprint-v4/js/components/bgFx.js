/* bgFx.js — purely decorative animated background (canvas particles +
 * drifting glow orbs). Never reads from the store, never affects app
 * logic — safe to delete/replace without touching anything else.
 */
(function () {
  'use strict';

  window.BgFx = {
    start() {
      const canvas = document.getElementById('bg-canvas');
      if (!canvas) return;
      const ctx = canvas.getContext('2d');
      let w, h, particles;

      function resize() {
        w = canvas.width = window.innerWidth;
        h = canvas.height = window.innerHeight;
      }
      window.addEventListener('resize', resize);
      resize();

      const COUNT = Math.min(70, Math.floor((w * h) / 18000));
      particles = Array.from({ length: COUNT }, () => ({
        x: Math.random() * w,
        y: Math.random() * h,
        r: Math.random() * 1.6 + 0.4,
        vx: (Math.random() - 0.5) * 0.15,
        vy: (Math.random() - 0.5) * 0.15,
        hue: Math.random() < 0.5 ? 265 : 190, // violet or cyan
        twinkleOffset: Math.random() * Math.PI * 2,
      }));

      const LINK_DIST = 120;
      let t = 0;

      function frame() {
        t += 0.016;
        ctx.clearRect(0, 0, w, h);

        // drift + wrap
        for (const p of particles) {
          p.x += p.vx;
          p.y += p.vy;
          if (p.x < 0) p.x = w;
          if (p.x > w) p.x = 0;
          if (p.y < 0) p.y = h;
          if (p.y > h) p.y = 0;
        }

        // constellation links between nearby particles
        ctx.lineWidth = 1;
        for (let i = 0; i < particles.length; i++) {
          for (let j = i + 1; j < particles.length; j++) {
            const a = particles[i], b = particles[j];
            const dx = a.x - b.x, dy = a.y - b.y;
            const dist = Math.sqrt(dx * dx + dy * dy);
            if (dist < LINK_DIST) {
              const alpha = (1 - dist / LINK_DIST) * 0.12;
              ctx.strokeStyle = `rgba(167, 139, 250, ${alpha})`;
              ctx.beginPath();
              ctx.moveTo(a.x, a.y);
              ctx.lineTo(b.x, b.y);
              ctx.stroke();
            }
          }
        }

        // glowing dots
        for (const p of particles) {
          const twinkle = 0.55 + 0.45 * Math.sin(t * 1.5 + p.twinkleOffset);
          ctx.beginPath();
          ctx.fillStyle = `hsla(${p.hue}, 90%, 70%, ${0.5 * twinkle})`;
          ctx.arc(p.x, p.y, p.r * 2, 0, Math.PI * 2);
          ctx.fill();
        }

        requestAnimationFrame(frame);
      }
      requestAnimationFrame(frame);
    },
  };
})();
