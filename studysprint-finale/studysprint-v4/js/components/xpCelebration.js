/* xpCelebration.js — a proper celebratory dialog (confetti blast + a
 * dismissible card) the moment the store awards daily XP, i.e. the
 * instant the day's study-time goal is actually met. This is the one
 * moment the app most wants to feel rewarding, so it's a real dialog
 * the user acknowledges, not a toast that flickers by unnoticed.
 */
(function () {
  'use strict';

  const S = window.StudySprintStats;
  const CONFETTI_COLORS = ['#22d3ee', '#a855f7', '#f472b6', '#fbbf24', '#34d399', '#f87171'];
  const CONFETTI_COUNT = 36;

  window.XpCelebration = {
    init(store) {
      const el = document.getElementById('xp-celebration');
      const field = document.getElementById('confetti-field');
      const subtext = document.getElementById('goal-celebration-subtext');
      const closeBtn = document.getElementById('goal-celebration-close-btn');

      // Built once; re-triggered by replaying the CSS animation (toggling
      // the piece's own class off/on), not by rebuilding the DOM every
      // time — cheaper, and avoids any layout thrash.
      function buildConfettiPieces() {
        field.innerHTML = '';
        for (let i = 0; i < CONFETTI_COUNT; i++) {
          const piece = document.createElement('span');
          piece.className = 'confetti-piece';
          const angle = (360 / CONFETTI_COUNT) * i + (Math.random() * 10 - 5);
          const distance = 120 + Math.random() * 110;
          const rad = (angle * Math.PI) / 180;
          piece.style.setProperty('--dx', (Math.cos(rad) * distance).toFixed(1) + 'px');
          piece.style.setProperty('--dy', (Math.sin(rad) * distance).toFixed(1) + 'px');
          piece.style.setProperty('--spin', (Math.random() * 720 - 360).toFixed(0) + 'deg');
          piece.style.setProperty('--delay', (Math.random() * 0.15).toFixed(2) + 's');
          piece.style.background = CONFETTI_COLORS[i % CONFETTI_COLORS.length];
          field.appendChild(piece);
        }
      }
      buildConfettiPieces();

      function close() {
        el.classList.add('hidden');
        store.dismissXpCelebration();
      }
      closeBtn.addEventListener('click', close);

      let shownFor = null; // guards against re-opening for the same award

      return {
        render(view) {
          if (view.xpJustAwarded && shownFor !== view.xpJustAwarded.at) {
            shownFor = view.xpJustAwarded.at;
            subtext.textContent = `You studied ${S.formatHours(view.hoursToday)}h today — goal met.`;
            buildConfettiPieces();
            el.classList.remove('hidden');
            // Force reflow so the confetti animation restarts cleanly
            // even if triggered twice in quick succession.
            void field.offsetWidth;
            el.classList.add('goal-celebration-play');
          } else if (!view.xpJustAwarded) {
            el.classList.remove('goal-celebration-play');
          }
        },
      };
    },
  };
})();
