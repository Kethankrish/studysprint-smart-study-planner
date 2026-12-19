/* focusTimer.js — the live Pomodoro-style focus timer. This is the
 * primary, hands-on way to log a session: pick a subject, start the
 * timer, actually study while it runs, and it auto-fills the minutes
 * when you stop (no guessing/rounding). Manual "Log Past Session"
 * (modals.js) stays available for backfilling a session after the fact.
 *
 * This component owns its own short-lived timer state (idle / running
 * / paused) entirely in memory — nothing here touches localStorage
 * until the moment a finished session is saved, at which point it goes
 * through the normal store.addEntry() just like the manual form does.
 */
(function () {
  'use strict';

  const S = window.StudySprintStats;
  const CYCLE_SECONDS = 25 * 60; // classic Pomodoro work interval
  const MIN_LOGGABLE_SECONDS = 30; // shorter than this = accidental start, don't log
  const BURNOUT_SECONDS = 3 * 60 * 60; // 3 hours straight — flag it, don't force a stop
  const RING_CIRCUMFERENCE = 2 * Math.PI * 100;

  function openModal(id) {
    document.getElementById(id).classList.remove('hidden');
  }
  function closeModal(id) {
    document.getElementById(id).classList.add('hidden');
  }
  function formatClock(totalSeconds) {
    const h = Math.floor(totalSeconds / 3600);
    const m = Math.floor((totalSeconds % 3600) / 60);
    const s = totalSeconds % 60;
    // The burnout check-in exists specifically for multi-hour sessions,
    // so past 60 minutes this must read as a sane H:MM:SS, not an
    // ever-growing two-digit minute count like "180:00".
    if (h > 0) {
      return String(h) + ':' + String(m).padStart(2, '0') + ':' + String(s).padStart(2, '0');
    }
    return String(m).padStart(2, '0') + ':' + String(s).padStart(2, '0');
  }

  window.FocusTimer = {
    init(store) {
      const el = {
        openFocusBtn: document.getElementById('open-focus-btn'),

        introModal: document.getElementById('focus-intro-modal'),
        beginIntroBtn: document.getElementById('begin-focus-intro-btn'),

        setupModal: document.getElementById('focus-setup-modal'),
        setupSubjectInput: document.getElementById('focus-subject-input'),
        setupChips: document.getElementById('focus-subject-chips'),
        setupError: document.getElementById('focus-setup-error'),
        cancelSetupBtn: document.getElementById('cancel-focus-setup-btn'),
        beginBtn: document.getElementById('begin-focus-btn'),

        overlay: document.getElementById('focus-timer-overlay'),
        subjectLabel: document.getElementById('focus-subject-label'),
        timeEl: document.getElementById('focus-time'),
        ringProgress: document.getElementById('focus-ring-progress'),
        cycleLabel: document.getElementById('focus-cycle-label'),
        pauseBtn: document.getElementById('focus-pause-btn'),
        stopBtn: document.getElementById('focus-stop-btn'),
        breakBanner: document.getElementById('focus-break-banner'),
        awayBanner: document.getElementById('focus-away-banner'),

        rateModal: document.getElementById('focus-rate-modal'),
        rateSummary: document.getElementById('focus-rate-summary'),
        confidenceInput: document.getElementById('focus-confidence-input'),
        confidenceValue: document.getElementById('focus-confidence-value'),
        discardBtn: document.getElementById('discard-focus-btn'),
        saveBtn: document.getElementById('save-focus-btn'),

        stopConfirmCancelBtn: document.getElementById('stop-confirm-cancel-btn'),
        stopConfirmOkBtn: document.getElementById('stop-confirm-ok-btn'),

        burnoutContinueBtn: document.getElementById('burnout-continue-btn'),
        burnoutStopBtn: document.getElementById('burnout-stop-btn'),
      };

      el.ringProgress.style.strokeDasharray = String(RING_CIRCUMFERENCE);

      let subject = '';
      let elapsedSeconds = 0;
      let state = 'idle'; // idle | running | paused
      let tickTimer = null;
      let breakBannerTimer = null;
      let burnoutShown = false; // resets per session; fires once at the 3h mark

      function renderSubjectChips() {
        const subjects = S.distinctSubjects(store.getView().entries);
        el.setupChips.innerHTML = '';
        for (const s of subjects) {
          const chip = document.createElement('button');
          chip.type = 'button';
          chip.className = 'chip';
          chip.style.borderLeft = `3px solid ${S.colorForSubject(s)}`;
          chip.textContent = s;
          chip.addEventListener('click', () => {
            el.setupSubjectInput.value = s;
          });
          el.setupChips.appendChild(chip);
        }
      }

      function openSetup() {
        el.setupSubjectInput.value = '';
        el.setupError.textContent = '';
        renderSubjectChips();
        openModal('focus-setup-modal');
      }

      // The Pomodoro explainer shows exactly once, ever, before the
      // first focus session a user starts — after that it goes straight
      // to setup like normal.
      function openFocusFlow() {
        if (!store.getView().focusIntroSeen) {
          openModal('focus-intro-modal');
        } else {
          openSetup();
        }
      }

      function updateDisplay() {
        el.timeEl.textContent = formatClock(elapsedSeconds);
        const inCycleSeconds = elapsedSeconds % CYCLE_SECONDS;
        const fraction = inCycleSeconds / CYCLE_SECONDS;
        el.ringProgress.style.strokeDashoffset = String(RING_CIRCUMFERENCE * (1 - fraction));
        const cycleNumber = Math.floor(elapsedSeconds / CYCLE_SECONDS) + 1;
        const remaining = CYCLE_SECONDS - inCycleSeconds;
        el.cycleLabel.textContent = `Focus cycle ${cycleNumber} — next break in ${formatClock(remaining)}`;
      }

      function showBreakBanner() {
        el.breakBanner.classList.remove('hidden');
        clearTimeout(breakBannerTimer);
        breakBannerTimer = setTimeout(() => el.breakBanner.classList.add('hidden'), 8000);
      }

      function tick() {
        elapsedSeconds += 1;
        if (elapsedSeconds > 0 && elapsedSeconds % CYCLE_SECONDS === 0) {
          showBreakBanner();
        }
        if (elapsedSeconds >= BURNOUT_SECONDS && !burnoutShown) {
          burnoutShown = true;
          // Freeze the clock the instant the threshold is crossed (same
          // pattern as the stop-confirm dialog) so the time spent reading
          // this check-in never gets counted as studied time. Session
          // state/labels are untouched — from the user's perspective
          // they're still "in a running session," just interrupted by a
          // well-being nudge, not a pause.
          stopTicking();
          openModal('burnout-warning-modal');
        }
        updateDisplay();
      }

      function startTicking() {
        clearInterval(tickTimer);
        tickTimer = setInterval(tick, 1000);
      }
      function stopTicking() {
        clearInterval(tickTimer);
        tickTimer = null;
      }

      function beginSession() {
        const value = el.setupSubjectInput.value.trim();
        if (!value) {
          el.setupError.textContent = 'Pick or type a subject to focus on.';
          return;
        }
        subject = value;
        elapsedSeconds = 0;
        state = 'running';
        burnoutShown = false;
        el.subjectLabel.textContent = subject;
        el.overlay.classList.remove('running', 'paused');
        el.overlay.classList.add('running');
        el.pauseBtn.textContent = 'Pause';
        el.awayBanner.classList.add('hidden');
        el.breakBanner.classList.add('hidden');
        updateDisplay();
        closeModal('focus-setup-modal');
        openModal('focus-timer-overlay');
        startTicking();
      }

      function pauseSession(auto) {
        if (state !== 'running') return;
        state = 'paused';
        stopTicking();
        el.overlay.classList.remove('running');
        el.overlay.classList.add('paused');
        el.pauseBtn.textContent = 'Resume';
        if (auto) el.awayBanner.classList.remove('hidden');
      }

      function resumeSession() {
        if (state !== 'paused') return;
        state = 'running';
        el.overlay.classList.remove('paused');
        el.overlay.classList.add('running');
        el.pauseBtn.textContent = 'Pause';
        el.awayBanner.classList.add('hidden');
        startTicking();
      }

      function resetToIdle() {
        state = 'idle';
        elapsedSeconds = 0;
        stopTicking();
        clearTimeout(breakBannerTimer);
        el.overlay.classList.remove('running', 'paused');
        closeModal('focus-timer-overlay');
      }

      function stopSession() {
        stopTicking();
        const finalSeconds = elapsedSeconds;
        closeModal('focus-timer-overlay');

        if (finalSeconds < MIN_LOGGABLE_SECONDS) {
          resetToIdle();
          return; // too short to be worth logging — a false start, not a session
        }

        const minutes = Math.max(1, Math.round(finalSeconds / 60));
        el.rateSummary.textContent = `You studied ${subject} for ${minutes} min.`;
        el.confidenceInput.value = 3;
        el.confidenceValue.textContent = '3';
        openModal('focus-rate-modal');

        // Stash for the Save handler; reset the live-timer state now so a
        // stray re-open of the overlay can't show stale numbers.
        pendingSession = { subject, minutes };
        state = 'idle';
        elapsedSeconds = 0;
      }

      let pendingSession = null;

      el.openFocusBtn.addEventListener('click', openFocusFlow);
      el.beginIntroBtn.addEventListener('click', () => {
        store.markFocusIntroSeen();
        closeModal('focus-intro-modal');
        openSetup();
      });
      el.cancelSetupBtn.addEventListener('click', () => closeModal('focus-setup-modal'));
      el.beginBtn.addEventListener('click', beginSession);
      el.setupSubjectInput.addEventListener('keydown', (ev) => {
        if (ev.key === 'Enter') {
          ev.preventDefault();
          beginSession();
        }
      });

      el.pauseBtn.addEventListener('click', () => {
        if (state === 'running') pauseSession(false);
        else if (state === 'paused') resumeSession();
      });
      // Confirm before ending the session — stopping is easy to hit by
      // accident, and (unlike Pause) it can't be undone. Uses the app's
      // own modal, not a native window.confirm() popup, so it looks and
      // behaves consistently with the rest of the UI. Freeze the clock
      // the instant Stop is clicked, before the dialog even opens, so
      // time spent deciding never gets counted as studied time; resume
      // it only if the user backs out and the timer was running before.
      let wasRunningBeforeStopConfirm = false;
      el.stopBtn.addEventListener('click', () => {
        wasRunningBeforeStopConfirm = state === 'running';
        stopTicking();
        openModal('stop-confirm-modal');
      });
      el.stopConfirmOkBtn.addEventListener('click', () => {
        closeModal('stop-confirm-modal');
        stopSession();
      });
      el.stopConfirmCancelBtn.addEventListener('click', () => {
        closeModal('stop-confirm-modal');
        if (wasRunningBeforeStopConfirm) startTicking();
      });

      // Burnout check-in: purely informational — "Continue anyway" just
      // resumes the clock exactly where it left off. There is no forced
      // stop; the goal is a nudge, not a restriction.
      el.burnoutContinueBtn.addEventListener('click', () => {
        closeModal('burnout-warning-modal');
        if (state === 'running') startTicking();
      });
      el.burnoutStopBtn.addEventListener('click', () => {
        closeModal('burnout-warning-modal');
        stopSession(); // clock is already frozen at the real elapsed time
      });

      el.confidenceInput.addEventListener('input', () => {
        el.confidenceValue.textContent = el.confidenceInput.value;
      });
      el.discardBtn.addEventListener('click', () => {
        pendingSession = null;
        closeModal('focus-rate-modal');
      });
      el.saveBtn.addEventListener('click', () => {
        if (!pendingSession) {
          closeModal('focus-rate-modal');
          return;
        }
        store.addEntry({
          subject: pendingSession.subject,
          minutes: pendingSession.minutes,
          date: S.toDateString(new Date()),
          confidence: Number(el.confidenceInput.value),
        });
        pendingSession = null;
        closeModal('focus-rate-modal');
      });

      // A genuinely useful nudge, not just decoration: if the tab/window
      // is backgrounded mid-session, auto-pause so logged time reflects
      // actual focused study, not "left the tab open."
      document.addEventListener('visibilitychange', () => {
        if (document.hidden && state === 'running') {
          pauseSession(true);
        }
      });

      return {}; // no shared renderAll hook needed — purely self-contained UI state
    },
  };
})();
