/* dashboard.js — renders stats cards, progress bar, streak + XP pills.
 * Pure render(view) function: never mutates state, only reads it.
 */
(function () {
  'use strict';

  window.Dashboard = {
    render(view) {
      document.getElementById('stat-hours-week').textContent = view.hoursThisWeek.toFixed(1);
      document.getElementById('stat-goal-hours').textContent = view.goalHours.toFixed(0) + ' h';

      const weakestEl = document.getElementById('stat-weakest-subject');
      weakestEl.textContent = view.weakestSubject
        ? `${view.weakestSubject.subject} (${view.weakestSubject.avgConfidence.toFixed(1)}/5)`
        : '—';

      const fill = document.getElementById('progress-bar-fill');
      fill.style.width = (view.weeklyProgressRatio * 100).toFixed(0) + '%';
      const rawPct = view.goalHours > 0 ? (view.hoursThisWeek / view.goalHours) * 100 : 0;
      document.getElementById('progress-label').textContent =
        `${view.hoursThisWeek.toFixed(1)} / ${view.goalHours.toFixed(0)} hours ` +
        `(${Math.max(0, rawPct).toFixed(0)}%)`;

      document.getElementById('streak-current').textContent = view.streak.currentStreak;
      document.getElementById('streak-best').textContent = view.streak.bestStreak;
      document.getElementById('xp-total').textContent = view.xp.totalXP;

      // Anchored to the day this browser first opened the app — never a
      // calendar day name — so starting on a Friday still means a full,
      // visible 7-day cycle, not "2 days left till Sunday."
      const wc = view.weekCycle;
      const fmt = (iso) => {
        const [y, m, d] = iso.split('-').map(Number);
        return new Date(y, m - 1, d).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
      };
      const dayWord = wc.daysLeft === 1 ? 'day' : 'days';
      document.getElementById('week-cycle-label').textContent =
        `Week ${wc.weekNumber} · ${fmt(wc.startDate)} – ${fmt(wc.endDate)} · ${wc.daysLeft} ${dayWord} left in this cycle`;
    },
  };
})();
