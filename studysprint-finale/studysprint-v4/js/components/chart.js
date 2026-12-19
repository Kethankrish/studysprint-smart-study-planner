/* chart.js — "This week at a glance": a 7-day spike chart (one glowing
 * bar per day, oldest to newest, today highlighted) showing minutes
 * studied that day. Replaces the old per-subject bar chart — the
 * per-subject breakdown still lives on, in colorForSubject form, in
 * the history list, chips, and the exported report; this card's job is
 * a single glance at the week's rhythm, not a subject breakdown.
 */
(function () {
  'use strict';
  const S = window.StudySprintStats;
  window.SubjectChart = {
    render(view) {
      const el = document.getElementById('subject-chart');
      const days = view.last7Days;
      el.innerHTML = '';

      const hasAnyData = days.some((d) => d.minutes > 0);
      if (!hasAnyData) {
        el.innerHTML =
          '<div class="chart-empty">' +
          '<div class="chart-empty-icon">📊</div>' +
          '<p class="chart-empty-title">Nothing charted yet</p>' +
          '<p class="muted">Log or start your first session — this fills in automatically, day by day.</p>' +
          '</div>';
        return;
      }

      const max = Math.max(1, ...days.map((d) => d.minutes));
      const track = document.createElement('div');
      track.className = 'spike-track';

      for (const day of days) {
        const col = document.createElement('div');
        col.className = 'spike-col' + (day.isToday ? ' spike-today' : '');

        const valueLabel = document.createElement('div');
        valueLabel.className = 'spike-value';
        valueLabel.textContent = day.minutes > 0 ? day.minutes + 'm' : '';

        const barWrap = document.createElement('div');
        barWrap.className = 'spike-bar-wrap';
        const bar = document.createElement('div');
        bar.className = 'spike-bar';
        const heightPct = day.minutes > 0 ? Math.max(6, (day.minutes / max) * 100) : 2;
        bar.style.height = heightPct + '%';
        barWrap.appendChild(bar);

        const dayLabel = document.createElement('div');
        dayLabel.className = 'spike-day-label';
        dayLabel.textContent = day.label;

        col.appendChild(valueLabel);
        col.appendChild(barWrap);
        col.appendChild(dayLabel);
        track.appendChild(col);
      }
      el.appendChild(track);
    },
  };
})();
