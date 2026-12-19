/* weeklyReview.js — the Weekly Review screen. Always accessible (not
 * gated behind waiting a real week out), so it's both genuinely useful
 * day-to-day and demoable on the spot. Recaps the most recently closed
 * 7-day window and saves a short reflection against it.
 */
(function () {
  'use strict';

  function openModal(id) {
    document.getElementById(id).classList.remove('hidden');
  }
  function closeModal(id) {
    document.getElementById(id).classList.add('hidden');
  }

  window.WeeklyReview = {
    init(store) {
      const el = {
        openBtn: document.getElementById('open-weekly-review-btn'),
        closeBtn: document.getElementById('close-weekly-review-btn'),
        saveBtn: document.getElementById('save-weekly-review-btn'),
        empty: document.getElementById('weekly-review-empty'),
        content: document.getElementById('weekly-review-content'),
        range: document.getElementById('review-range'),
        hours: document.getElementById('review-hours'),
        topSubject: document.getElementById('review-top-subject'),
        weakestSubject: document.getElementById('review-weakest-subject'),
        dropped: document.getElementById('review-dropped'),
        reflectionInput: document.getElementById('review-reflection-input'),
        pastList: document.getElementById('review-past-list'),
      };

      function renderPastList(reviewsLog) {
        el.pastList.innerHTML = '';
        if (reviewsLog.length === 0) return;
        const heading = document.createElement('h3');
        heading.className = 'review-past-heading';
        heading.textContent = 'Past reflections';
        el.pastList.appendChild(heading);
        for (const r of reviewsLog.slice(0, 5)) {
          const item = document.createElement('div');
          item.className = 'review-past-item';
          const meta = document.createElement('div');
          meta.className = 'review-past-meta';
          meta.textContent = `${r.windowStart} to ${r.windowEnd} — ${r.totalHours.toFixed(1)}h`;
          const text = document.createElement('div');
          text.className = 'review-past-text';
          text.textContent = r.reflection || '(no note left)';
          item.appendChild(meta);
          item.appendChild(text);
          el.pastList.appendChild(item);
        }
      }

      function open() {
        const view = store.getView();
        const review = view.weeklyReview;

        if (!review.hasData) {
          el.empty.classList.remove('hidden');
          el.content.classList.add('hidden');
        } else {
          el.empty.classList.add('hidden');
          el.content.classList.remove('hidden');
          el.range.textContent = `${review.windowStart} \u2192 ${review.windowEnd}`;
          el.hours.textContent = review.totalHours.toFixed(1);
          el.topSubject.textContent = review.topSubject || '—';
          el.weakestSubject.textContent = review.weakestSubject
            ? `${review.weakestSubject.subject} (${review.weakestSubject.avgConfidence.toFixed(1)}/5)`
            : '—';
          el.dropped.textContent =
            review.droppedSubjects.length > 0
              ? `You studied ${review.droppedSubjects.join(', ')} last week but haven't touched it this week.`
              : '';
          el.reflectionInput.value = '';
        }

        renderPastList(view.reviewsLog);
        openModal('weekly-review-modal');
      }

      el.openBtn.addEventListener('click', open);
      el.closeBtn.addEventListener('click', () => closeModal('weekly-review-modal'));
      el.saveBtn.addEventListener('click', () => {
        store.saveWeeklyReview(el.reflectionInput.value);
        closeModal('weekly-review-modal');
      });

      return {}; // self-contained, same pattern as focusTimer.js
    },
  };
})();
