/* examArc.js — Exam Arc: a switchable planning mode for exam crunch
 * time. Three sub-views:
 *   1. Setup     — build the exam schedule (subject + date rows)
 *   2. Readiness — step through each subject, rate preparation + confidence
 *   3. Plan      — the resulting priority-ordered study plan
 *
 * Entirely separate storage from the normal study log (see store.js) —
 * the mode switch is a pure view toggle, so flipping back and forth
 * between Normal and Exam Mode can never lose or corrupt either side's
 * data. All math lives in stats.js; this file is DOM wiring only.
 *
 * Sub-view is an explicit local state machine (`currentSubView`),
 * changed only at deliberate action points (Done, Finish, Edit,
 * Reset, entering Exam Mode) — NOT recomputed from data on every
 * render. An earlier version derived it from data each render, which
 * had a real bug: saving the current subject's (still-default,
 * unedited) readiness when the student clicked "Back" could complete
 * the whole schedule a step early and yank them into the Plan view
 * mid-review, instead of just showing the previous subject. Back must
 * never, by itself, be able to leave the readiness view.
 */
(function () {
  'use strict';

  const S = window.StudySprintStats;

  function uid() {
    return 'x_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 6);
  }

  window.ExamArc = {
    init(store) {
      const el = {
        toggle: document.getElementById('exam-mode-toggle'),
        modeLabel: document.getElementById('mode-switch-label'),
        modeHint: document.getElementById('mode-switch-hint'),
        normalRoot: document.getElementById('normal-mode-root'),
        examRoot: document.getElementById('exam-arc-root'),

        setupView: document.getElementById('exam-setup-view'),
        scheduleRows: document.getElementById('exam-schedule-rows'),
        addRowBtn: document.getElementById('add-exam-row-btn'),
        setupError: document.getElementById('exam-setup-error'),
        setupDoneBtn: document.getElementById('exam-setup-done-btn'),

        readinessView: document.getElementById('exam-readiness-view'),
        readinessProgress: document.getElementById('exam-readiness-progress'),
        readinessSubject: document.getElementById('exam-readiness-subject'),
        readinessDate: document.getElementById('exam-readiness-date'),
        prepOptions: document.getElementById('exam-prep-options'),
        confidenceInput: document.getElementById('exam-confidence-input'),
        confidenceValue: document.getElementById('exam-confidence-value'),
        readinessBackBtn: document.getElementById('exam-readiness-back-btn'),
        readinessNextBtn: document.getElementById('exam-readiness-next-btn'),

        planView: document.getElementById('exam-plan-view'),
        planList: document.getElementById('exam-plan-list'),
        editBtn: document.getElementById('exam-edit-btn'),
        resetBtn: document.getElementById('exam-reset-btn'),
      };

      // --- Explicit sub-view state machine ---
      // 'setup' | 'readiness' | 'plan' | null (null = not yet entered
      // Exam Mode this session, so the next entry computes it fresh).
      let currentSubView = null;
      let stepperIndex = 0;

      function showSubView(name) {
        currentSubView = name;
        el.setupView.classList.toggle('hidden', name !== 'setup');
        el.readinessView.classList.toggle('hidden', name !== 'readiness');
        el.planView.classList.toggle('hidden', name !== 'plan');
      }

      // Used only at deliberate entry points (switching Exam Mode on,
      // or finishing Setup) — never on an ordinary re-render.
      function computeInitialSubView(view) {
        if (view.examSchedule.length === 0) return 'setup';
        if (!view.examSetupComplete) return 'readiness';
        return 'plan';
      }

      // --- Setup sub-view state (local, uncommitted until "Done") ---
      let localRows = []; // [{ id, subject, examDate }]

      function blankRow() {
        return { id: uid(), subject: '', examDate: '' };
      }

      function loadRowsFromSchedule(schedule) {
        localRows = schedule.length > 0 ? schedule.map((r) => ({ id: uid(), ...r })) : [blankRow()];
      }

      function renderScheduleRows(minDate) {
        el.scheduleRows.innerHTML = '';
        for (const row of localRows) {
          const rowEl = document.createElement('div');
          rowEl.className = 'exam-schedule-row';

          const subjectInput = document.createElement('input');
          subjectInput.type = 'text';
          subjectInput.placeholder = 'Subject (e.g. Chemistry)';
          subjectInput.value = row.subject;
          subjectInput.addEventListener('input', () => {
            row.subject = subjectInput.value;
          });

          const dateInput = document.createElement('input');
          dateInput.type = 'date';
          dateInput.value = row.examDate;
          if (minDate) dateInput.min = minDate;
          dateInput.addEventListener('input', () => {
            row.examDate = dateInput.value;
          });

          const removeBtn = document.createElement('button');
          removeBtn.type = 'button';
          removeBtn.className = 'icon-btn exam-row-remove-btn';
          removeBtn.title = 'Remove this exam';
          removeBtn.textContent = '✕';
          removeBtn.disabled = localRows.length <= 1; // always keep at least one row to edit
          removeBtn.addEventListener('click', () => {
            localRows = localRows.filter((r) => r.id !== row.id);
            if (localRows.length === 0) localRows = [blankRow()];
            renderScheduleRows(minDate);
          });

          rowEl.appendChild(subjectInput);
          rowEl.appendChild(dateInput);
          rowEl.appendChild(removeBtn);
          el.scheduleRows.appendChild(rowEl);
        }
      }

      el.addRowBtn.addEventListener('click', () => {
        localRows.push(blankRow());
        renderScheduleRows(store.getView().firstUseDate);
      });

      el.setupDoneBtn.addEventListener('click', () => {
        const cleaned = localRows
          .map((r) => ({ subject: r.subject.trim(), examDate: r.examDate }))
          .filter((r) => r.subject || r.examDate); // drop fully-blank rows silently

        if (cleaned.length === 0) {
          el.setupError.textContent = 'Add at least one exam before continuing.';
          return;
        }
        if (cleaned.some((r) => !r.subject || !r.examDate)) {
          el.setupError.textContent = 'Every row needs both a subject and a date — remove any you don\u2019t need yet.';
          return;
        }
        const names = cleaned.map((r) => r.subject.toLowerCase());
        if (new Set(names).size !== names.length) {
          el.setupError.textContent = 'Each subject can only appear once \u2014 merge or rename the duplicate.';
          return;
        }
        el.setupError.textContent = '';
        store.setExamSchedule(cleaned); // notifies synchronously
        const freshView = store.getView();
        stepperIndex = Math.max(0, freshView.examSchedule.findIndex((r) => !freshView.examReadiness[r.subject]));
        showSubView(computeInitialSubView(freshView));
        if (currentSubView === 'readiness') renderStepper(freshView);
        else if (currentSubView === 'plan') renderPlan(freshView);
      });

      // --- Readiness stepper ---

      function renderPrepOptions(selectedKey) {
        el.prepOptions.innerHTML = '';
        for (const level of S.PREP_LEVELS) {
          const btn = document.createElement('button');
          btn.type = 'button';
          btn.className = 'exam-prep-option' + (level.key === selectedKey ? ' selected' : '');
          btn.textContent = level.label;
          btn.dataset.key = level.key;
          btn.addEventListener('click', () => {
            el.prepOptions.querySelectorAll('.exam-prep-option').forEach((b) => b.classList.remove('selected'));
            btn.classList.add('selected');
          });
          el.prepOptions.appendChild(btn);
        }
      }

      function currentSelectedPrepKey() {
        const sel = el.prepOptions.querySelector('.exam-prep-option.selected');
        return sel ? sel.dataset.key : S.PREP_LEVELS[0].key;
      }

      function renderStepper(view) {
        const schedule = view.examSchedule;
        stepperIndex = Math.max(0, Math.min(stepperIndex, schedule.length - 1));
        const row = schedule[stepperIndex];
        if (!row) return;

        el.readinessProgress.textContent = `Subject ${stepperIndex + 1} of ${schedule.length}`;
        el.readinessSubject.textContent = row.subject;
        const [y, m, d] = row.examDate.split('-').map(Number);
        el.readinessDate.textContent = new Date(y, m - 1, d).toLocaleDateString(undefined, {
          weekday: 'short',
          month: 'short',
          day: 'numeric',
        });

        const existing = view.examReadiness[row.subject];
        renderPrepOptions(existing ? existing.prep : S.PREP_LEVELS[0].key);
        const conf = existing ? existing.confidence : 3;
        el.confidenceInput.value = conf;
        el.confidenceValue.textContent = String(conf);

        el.readinessBackBtn.disabled = stepperIndex === 0;
        el.readinessNextBtn.textContent = stepperIndex === schedule.length - 1 ? 'Finish' : 'Next';
      }

      el.confidenceInput.addEventListener('input', () => {
        el.confidenceValue.textContent = el.confidenceInput.value;
      });

      // Next/Finish is the ONLY action allowed to complete the stepper
      // and reveal the Plan view — a deliberate forward action, never
      // an incidental side effect of Back.
      el.readinessNextBtn.addEventListener('click', () => {
        const view = store.getView();
        const row = view.examSchedule[stepperIndex];
        const isLast = stepperIndex >= view.examSchedule.length - 1;
        const prep = currentSelectedPrepKey();
        const confidence = Number(el.confidenceInput.value);
        if (!isLast) stepperIndex += 1;
        store.setExamReadiness(row.subject, { prep, confidence }); // notifies synchronously
        if (isLast) {
          showSubView('plan');
          renderPlan(store.getView());
        } else {
          renderStepper(store.getView());
        }
      });

      // Back always saves the subject being left (so edits aren't
      // lost) but NEVER changes currentSubView — reviewing a previous
      // answer can never itself complete the setup or jump the view.
      el.readinessBackBtn.addEventListener('click', () => {
        if (stepperIndex === 0) return;
        const view = store.getView();
        const row = view.examSchedule[stepperIndex];
        const prep = currentSelectedPrepKey();
        const confidence = Number(el.confidenceInput.value);
        stepperIndex -= 1;
        store.setExamReadiness(row.subject, { prep, confidence }); // notifies synchronously
        renderStepper(store.getView());
      });

      // --- Plan sub-view ---
      function renderPlan(view) {
        el.planList.innerHTML = '';
        if (view.examArcPlan.length === 0) {
          el.planList.innerHTML =
            '<p class="muted">Every exam on your schedule has already passed. Reset to plan your next one.</p>';
          return;
        }
        view.examArcPlan.forEach((item, idx) => {
          const card = document.createElement('div');
          card.className = 'exam-plan-item';

          const rank = document.createElement('div');
          rank.className = 'exam-plan-rank';
          rank.textContent = '#' + (idx + 1);

          const body = document.createElement('div');
          body.className = 'exam-plan-item-body';

          const title = document.createElement('div');
          title.className = 'exam-plan-item-title';
          title.textContent = item.subject;

          const meta = document.createElement('div');
          meta.className = 'exam-plan-item-meta';
          const dayWord = item.daysLeft === 0 ? 'today' : item.daysLeft === 1 ? 'tomorrow' : `in ${item.daysLeft} days`;
          meta.textContent = `Exam ${dayWord} \u00b7 ${item.prepLabel} \u00b7 Confidence ${item.confidence}/5`;

          const barTrack = document.createElement('div');
          barTrack.className = 'exam-readiness-track';
          const bar = document.createElement('div');
          bar.className = 'exam-readiness-fill';
          bar.style.width = item.readinessPercent + '%';
          barTrack.appendChild(bar);

          const suggestion = document.createElement('div');
          suggestion.className = 'exam-plan-suggestion';
          suggestion.textContent =
            item.suggestedMinutesToday > 0
              ? `Suggested today: ${item.suggestedMinutesToday} min`
              : 'Set a daily goal (in Normal Mode) to get a suggested time split';

          body.appendChild(title);
          body.appendChild(meta);
          body.appendChild(barTrack);
          body.appendChild(suggestion);
          card.appendChild(rank);
          card.appendChild(body);
          el.planList.appendChild(card);
        });
      }

      el.editBtn.addEventListener('click', () => {
        const view = store.getView();
        loadRowsFromSchedule(view.examSchedule);
        renderScheduleRows(view.firstUseDate);
        el.setupError.textContent = '';
        showSubView('setup');
      });

      el.resetBtn.addEventListener('click', () => {
        if (
          !window.confirm(
            'Reset your exam schedule and readiness? This only affects Exam Arc \u2014 your normal study history is never touched.'
          )
        ) {
          return;
        }
        store.resetExamArc(); // notifies synchronously
        stepperIndex = 0;
        loadRowsFromSchedule([]);
        renderScheduleRows(store.getView().firstUseDate);
        el.setupError.textContent = '';
        showSubView('setup');
      });

      // Entering Exam Mode (by switching the toggle on, or by having
      // it already on from a previous visit when the page loads) is a
      // deliberate point where the sub-view is (re)computed fresh from
      // current data — exactly where the student left off, never a
      // blank slate if they already have a schedule.
      function enterExamModeFresh() {
        const view = store.getView();
        const sub = computeInitialSubView(view);
        if (sub === 'setup') {
          loadRowsFromSchedule(view.examSchedule);
          renderScheduleRows(view.firstUseDate);
          el.setupError.textContent = '';
        } else if (sub === 'readiness') {
          stepperIndex = Math.max(0, view.examSchedule.findIndex((r) => !view.examReadiness[r.subject]));
          renderStepper(view);
        } else {
          renderPlan(view);
        }
        showSubView(sub);
      }

      // --- Mode switch ---
      el.toggle.addEventListener('change', () => {
        const turningOn = el.toggle.checked;
        store.setExamMode(turningOn); // notifies synchronously
        if (turningOn) enterExamModeFresh();
      });

      // Programmatically setting el.toggle.checked (done in render(),
      // below) never fires a 'change' event — only a real user click
      // does. So a returning user whose last session left Exam Mode on
      // needs this handled once, explicitly, right here on load, or
      // every sub-view would stay hidden forever (all three default to
      // hidden in the HTML) with nothing to ever reveal one of them.
      if (store.getView().examMode) enterExamModeFresh();

      return {
        render(view) {
          el.toggle.checked = view.examMode;
          el.modeLabel.textContent = view.examMode ? 'Exam Mode' : 'Normal Mode';
          el.modeHint.textContent = view.examMode ? '\u2190 Back to Normal' : 'Switch to Exam Arc \u2192';
          el.normalRoot.classList.toggle('hidden', view.examMode);
          el.examRoot.classList.toggle('hidden', !view.examMode);
          // Everything else about which sub-view is showing, and its
          // content, is handled at the specific action points above —
          // this render() is only responsible for the Normal/Exam Mode
          // split itself, which really is safe to recompute every time.
        },
      };
    },
  };
})();
