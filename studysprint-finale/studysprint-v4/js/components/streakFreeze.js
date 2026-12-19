/* streakFreeze.js — shows how many streak freezes are banked (the small
 * 🧊 badge next to the streak pill) and a one-shot toast the moment a
 * freeze actually gets used to save a streak. This is the UI half of
 * the freeze logic in stats.js/store.js.
 */
(function () {
  'use strict';

  window.StreakFreeze = {
    init(store) {
      const badge = document.getElementById('streak-freeze-count');
      const toastEl = document.getElementById('freeze-toast');
      let showing = false;
      let hideTimer = null;

      function showToast() {
        showing = true;
        toastEl.textContent = '🧊 Streak freeze used — a missed day didn\u2019t cost you your streak!';
        toastEl.classList.remove('hidden');
        void toastEl.offsetWidth;
        toastEl.classList.add('toast-visible');
        clearTimeout(hideTimer);
        hideTimer = setTimeout(() => {
          toastEl.classList.remove('toast-visible');
          setTimeout(() => toastEl.classList.add('hidden'), 300);
          showing = false;
          store.dismissFreezeNotice();
        }, 4500);
      }

      return {
        render(view) {
          badge.textContent = String(view.streak.freezesAvailable != null ? view.streak.freezesAvailable : 0);
          if (view.freezeJustUsed && !showing) showToast();
        },
      };
    },
  };
})();
