/* dailyTip.js — shows today's tip from the local curated bank
 * (js/tips.js). Deterministic by calendar date, not by app state, so
 * it doesn't need to hook into the store's render loop — it's set
 * once per load and is naturally correct again on the next day's load.
 */
(function () {
  'use strict';
  window.DailyTip = {
    init() {
      const el = document.getElementById('daily-tip-text');
      if (!el) return;
      const tip = window.StudySprintTips.dailyTip(new Date());
      el.textContent = tip.text;
    },
  };
})();
