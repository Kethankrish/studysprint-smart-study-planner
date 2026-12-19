// Loads the real index.html + all real JS files in a headless DOM and
// simulates actual usage, to catch wiring bugs the logic tests can't see.
const fs = require('fs');
const path = require('path');
const { JSDOM } = require('jsdom');

async function main() {
  const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
  const scripts = [
    'js/stats.js',
    'js/tips.js',
    'js/storage.js',
    'js/store.js',
    'js/components/splash.js',
    'js/components/modals.js',
    'js/components/dashboard.js',
    'js/components/chart.js',
    'js/components/history.js',
    'js/components/alerts.js',
    'js/components/xpCelebration.js',
    'js/components/focusTimer.js',
    'js/components/weeklyReview.js',
    'js/components/exportReport.js',
    'js/components/streakFreeze.js',
    'js/components/examArc.js',
    'js/components/dailyTip.js',
    'js/main.js',
  ].map((p) => fs.readFileSync(path.join(__dirname, '..', p), 'utf8'));

  const dom = new JSDOM(html, { runScripts: 'outside-only', url: 'http://localhost/', pretendToBeVisual: true });
  const { window } = dom;

  // Freeze "now" to a fixed date (matching the hardcoded entry dates
  // used throughout this test, e.g. '2026-12-15') so the app's various
  // zero-arg `new Date()` calls — default date-input value, firstUseDate,
  // future-date validation, export's default range — are all consistent
  // with each other and with the dates this test writes, regardless of
  // whatever the real wall-clock date happens to be when the suite runs.
  const FIXED_NOW_MS = new window.Date(2026, 11, 15, 12, 0, 0).getTime();
  const RealDate = window.Date;
  class FixedDate extends RealDate {
    constructor(...args) {
      if (args.length === 0) super(FIXED_NOW_MS);
      else super(...args);
    }
    static now() {
      return FIXED_NOW_MS;
    }
  }
  window.Date = FixedDate;

  const store = {};
  window.localStorage = {
    getItem: (k) => (Object.prototype.hasOwnProperty.call(store, k) ? store[k] : null),
    setItem: (k, v) => { store[k] = String(v); },
  };
  window.confirm = () => true;
  window.alert = () => {};
  window.requestAnimationFrame = (fn) => setTimeout(fn, 0);

  // focusTimer.js is the only thing in the app using setInterval (the
  // XP-celebration/toast timings use setTimeout, untouched by this).
  // Faking it lets the test simulate minutes of elapsed focus time
  // instantly instead of actually waiting in real time.
  let lastIntervalCallback = null;
  let lastIntervalId = 0;
  window.setInterval = (fn) => {
    lastIntervalCallback = fn;
    return ++lastIntervalId;
  };
  window.clearInterval = () => {
    lastIntervalCallback = null;
  };
  function advanceFocusTicks(n) {
    for (let i = 0; i < n; i++) {
      if (!lastIntervalCallback) throw new Error('no active focus-timer interval to advance');
      lastIntervalCallback();
    }
  }

  for (const src of scripts) dom.window.eval(src);

  const doc = window.document;
  function assert(cond, msg) {
    if (!cond) throw new Error('FAILED: ' + msg);
    console.log('OK: ' + msg);
  }

  // Splash should be visible, app hidden, immediately after boot.
  assert(!doc.getElementById('splash-screen').classList.contains('hidden'), 'splash visible on boot');
  assert(doc.getElementById('app').classList.contains('hidden'), 'app hidden until splash finishes');

  // Dashboard should already reflect empty state even before splash ends
  // (render happens immediately; splash is purely visual).
  assert(doc.getElementById('stat-hours-week').textContent === '0.0', 'dashboard renders 0.0 hours initially');

  // First-run empty states (this is what a judge sees testing a fresh
  // incognito window) must read as a deliberate welcome, not a stale or
  // broken view — and the history one must not reference an outdated
  // button name.
  assert(doc.getElementById('empty-state').style.display === 'block', 'history empty state shows on a brand-new account');
  assert(doc.getElementById('empty-state').textContent.includes('Start Focus Session'), 'history empty state names the current primary button, not a stale one');
  assert(doc.getElementById('subject-chart').textContent.includes('Nothing charted yet'), 'chart shows an intentional empty state, not a blank div');

  // Daily Tip: local curated bank, no network call — must always show
  // real text on load, with no "undefined"/blank flash.
  assert(doc.getElementById('daily-tip-text').textContent.length > 20, 'Daily Tip card shows a real tip on load');

  // Open record modal, fill form, submit.
  doc.getElementById('open-record-btn').dispatchEvent(new window.Event('click'));
  assert(!doc.getElementById('record-modal').classList.contains('hidden'), 'record modal opens');

  doc.getElementById('subject-input').value = 'Maths';
  doc.getElementById('minutes-input').value = '90'; // >= 1.43h daily target for default 10h goal
  doc.getElementById('date-input').value = window.StudySprintStats.toDateString(new window.Date());
  doc.getElementById('entry-form').dispatchEvent(new window.Event('submit', { cancelable: true }));

  assert(doc.getElementById('record-modal').classList.contains('hidden'), 'modal closes after valid submit');
  assert(doc.getElementById('history-list').children.length === 1, 'entry appears in history');

  // The history list still shows a per-subject color dot (the "This
  // week at a glance" card is now a day-by-day spike chart instead, so
  // subject coloring is no longer illustrated there, by design).
  {
    const historyDot = doc.querySelector('#history-list .subject-dot');
    assert(historyDot, 'history entry shows a subject color dot');
  }

  // "This week at a glance" spike chart: one bar per day, today's bar
  // should reflect the entry just logged.
  {
    const todayCol = doc.querySelector('#subject-chart .spike-today');
    assert(todayCol, "the week chart highlights today's column");
    assert(todayCol.textContent.includes('90m'), "today's spike reflects the 90-minute entry just logged");
  }
  assert(doc.getElementById('stat-hours-week').textContent === '1.5', 'dashboard hours update immediately');

  // Week cycle is anchored to this browser's first-ever use, never a
  // calendar day name — so it reads as "Week N, X days left", not an
  // implied Mon-Sun reset that could leave someone only 2 days to work
  // with if they start on a Friday.
  assert(doc.getElementById('week-cycle-label').textContent.includes('Week 1'), 'week-cycle label shows the week number');
  assert(doc.getElementById('week-cycle-label').textContent.includes('days left'), 'week-cycle label shows a days-left countdown');

  // Tooltips on XP/streak pills must be real, inspectable content (not
  // just a native title attribute, which is slow and invisible on touch).
  assert(doc.getElementById('xp-pill').getAttribute('data-tooltip').length > 10, 'XP pill has a custom tooltip explaining what XP means');
  assert(doc.getElementById('streak-freeze-badge').getAttribute('data-tooltip').length > 10, 'freeze badge has a custom tooltip explaining what it means');
  assert(doc.getElementById('xp-total').textContent === '1', 'XP awarded for meeting daily goal (90min >= 1.43h*60)');
  assert(doc.getElementById('streak-current').textContent === '1', 'streak starts at 1 on first visit');
  assert(
    doc.getElementById('xp-celebration').classList.contains('goal-celebration-play'),
    'daily-goal celebration dialog plays immediately when XP is newly awarded'
  );
  assert(!doc.getElementById('xp-celebration').classList.contains('hidden'), 'the celebration is a real dialog, visible until dismissed');
  assert(doc.getElementById('confetti-field').children.length > 0, 'a confetti blast renders alongside the dialog');
  assert(doc.getElementById('goal-celebration-subtext').textContent.includes('1.5h'), "celebration names today's actual hours studied");
  doc.getElementById('goal-celebration-close-btn').dispatchEvent(new window.Event('click'));
  assert(doc.getElementById('xp-celebration').classList.contains('hidden'), 'clicking Nice! dismisses the celebration dialog');
  assert(doc.getElementById('level-pill') === null, 'Level concept has been fully removed from the DOM');

  // A toast should be showing now (goal-shortfall alert, since 1.5h << 10h weekly goal).
  assert(doc.getElementById('toast').classList.contains('toast-visible'), 'toast is visible after triggering a new alert');
  assert(!doc.getElementById('alerts-dot').classList.contains('hidden'), 'alerts dot shows unread alert');

  // Opening the alerts panel should mark it read (dot disappears).
  doc.getElementById('alerts-tab-btn').dispatchEvent(new window.Event('click'));
  assert(!doc.getElementById('alerts-panel-overlay').classList.contains('hidden'), 'alerts panel opens');
  assert(doc.getElementById('alerts-dot').classList.contains('hidden'), 'dot clears after opening panel (marked read)');
  assert(doc.getElementById('alerts-panel-list').children.length === 1, 'one alert entry shown in panel');

  // Clearing it removes it from the log.
  const clearBtn = doc.querySelector('.alert-log-item button');
  clearBtn.dispatchEvent(new window.Event('click'));
  assert(
    doc.getElementById('alerts-panel-list').textContent.includes('No alerts yet'),
    'alert log is empty after clearing'
  );

  // Validation: blank subject rejected.
  doc.getElementById('open-record-btn').dispatchEvent(new window.Event('click'));
  doc.getElementById('subject-input').value = '';
  doc.getElementById('minutes-input').value = '30';
  doc.getElementById('entry-form').dispatchEvent(new window.Event('submit', { cancelable: true }));
  assert(doc.getElementById('history-list').children.length === 1, 'blank subject rejected, still 1 entry');
  assert(doc.getElementById('form-error').textContent.length > 0, 'form error shown for blank subject');

  // Edit flow.
  doc.getElementById('cancel-edit-btn').dispatchEvent(new window.Event('click'));
  const editBtn = doc.querySelector('.entry-actions .icon-btn');
  editBtn.dispatchEvent(new window.Event('click'));
  assert(doc.getElementById('form-title').textContent.includes('Edit'), 'edit mode activates');
  doc.getElementById('minutes-input').value = '120';
  doc.getElementById('entry-form').dispatchEvent(new window.Event('submit', { cancelable: true }));
  assert(doc.getElementById('history-list').textContent.includes('120 min'), 'edited minutes reflected');
  assert(doc.getElementById('history-list').children.length === 1, 'edit does not duplicate the entry');

  // Goal edit flow.
  doc.getElementById('edit-goal-btn').dispatchEvent(new window.Event('click'));
  assert(!doc.getElementById('goal-modal').classList.contains('hidden'), 'goal modal opens');
  doc.getElementById('goal-input').value = '5';
  doc.getElementById('goal-form').dispatchEvent(new window.Event('submit', { cancelable: true }));
  assert(doc.getElementById('stat-goal-hours').textContent === '5 h', 'goal updates on dashboard');

  // --- Focus Timer ---
  const entryCountBefore = doc.getElementById('history-list').children.length;

  // 0) The very first time, a Pomodoro-technique intro must show before
  // setup — and never again after that.
  doc.getElementById('open-focus-btn').dispatchEvent(new window.Event('click'));
  assert(!doc.getElementById('focus-intro-modal').classList.contains('hidden'), 'Pomodoro intro shows before the first-ever focus session');
  assert(doc.getElementById('focus-setup-modal').classList.contains('hidden'), 'setup modal does not open until the intro is dismissed');
  doc.getElementById('begin-focus-intro-btn').dispatchEvent(new window.Event('click'));
  assert(doc.getElementById('focus-intro-modal').classList.contains('hidden'), 'intro closes after Begin');
  assert(!doc.getElementById('focus-setup-modal').classList.contains('hidden'), 'setup modal opens right after the intro is dismissed');
  doc.getElementById('cancel-focus-setup-btn').dispatchEvent(new window.Event('click'));
  doc.getElementById('open-focus-btn').dispatchEvent(new window.Event('click'));
  assert(doc.getElementById('focus-intro-modal').classList.contains('hidden'), 'the intro does not show again on a later session');
  assert(!doc.getElementById('focus-setup-modal').classList.contains('hidden'), 'later sessions go straight to setup');
  doc.getElementById('cancel-focus-setup-btn').dispatchEvent(new window.Event('click'));

  // 0b) Clicking Stop must open the app's own confirmation modal (not a
  // native window.confirm() popup), and declining it must leave the
  // session running untouched, with no time added for the decision.
  doc.getElementById('open-focus-btn').dispatchEvent(new window.Event('click'));
  doc.getElementById('focus-subject-input').value = 'Biology';
  doc.getElementById('begin-focus-btn').dispatchEvent(new window.Event('click'));
  advanceFocusTicks(40);
  doc.getElementById('focus-stop-btn').dispatchEvent(new window.Event('click'));
  assert(!doc.getElementById('stop-confirm-modal').classList.contains('hidden'), 'stop click opens the in-app confirm modal, not a native confirm()');
  // The timer interval itself is stopped the instant Stop is clicked
  // (before the dialog even opens) — there is no interval left to
  // advance, which is exactly the point: no "thinking time" can leak
  // into the logged session while the modal is up.
  assert(doc.getElementById('focus-time').textContent === '00:40', 'the clock is frozen while the stop-confirm modal is open');
  doc.getElementById('stop-confirm-cancel-btn').dispatchEvent(new window.Event('click'));
  assert(doc.getElementById('stop-confirm-modal').classList.contains('hidden'), 'confirm modal closes on Keep going');
  assert(!doc.getElementById('focus-timer-overlay').classList.contains('hidden'), 'declining the stop confirmation leaves the session running');
  assert(doc.getElementById('focus-time').textContent === '00:40', 'declined stop does not lose, or add to, the elapsed time');
  advanceFocusTicks(1);
  assert(doc.getElementById('focus-time').textContent === '00:41', 'ticking resumes normally after declining');
  doc.getElementById('focus-stop-btn').dispatchEvent(new window.Event('click'));
  doc.getElementById('stop-confirm-ok-btn').dispatchEvent(new window.Event('click'));
  assert(!doc.getElementById('focus-rate-modal').classList.contains('hidden'), 'confirming the stop proceeds to the rating step as normal');
  doc.getElementById('discard-focus-btn').dispatchEvent(new window.Event('click'));

  // 1) An accidental near-instant start+stop (under the 30s floor) must
  // discard quietly, not create an entry or open the rating step.
  doc.getElementById('open-focus-btn').dispatchEvent(new window.Event('click'));
  assert(!doc.getElementById('focus-setup-modal').classList.contains('hidden'), 'focus setup modal opens');
  doc.getElementById('focus-subject-input').value = 'Physics';
  doc.getElementById('begin-focus-btn').dispatchEvent(new window.Event('click'));
  assert(!doc.getElementById('focus-timer-overlay').classList.contains('hidden'), 'focus timer overlay opens on Begin');
  assert(doc.getElementById('focus-timer-overlay').classList.contains('running'), 'timer starts in running state');
  assert(doc.getElementById('focus-time').textContent === '00:00', 'timer starts at 00:00');
  doc.getElementById('focus-stop-btn').dispatchEvent(new window.Event('click'));
  doc.getElementById('stop-confirm-ok-btn').dispatchEvent(new window.Event('click'));
  assert(doc.getElementById('focus-timer-overlay').classList.contains('hidden'), 'timer overlay closes on stop');
  assert(doc.getElementById('focus-rate-modal').classList.contains('hidden'), 'a near-zero session skips the rating step entirely');
  assert(doc.getElementById('history-list').children.length === entryCountBefore, 'a too-short session is not logged');

  // 2) A real session (35 simulated seconds) should prompt for a rating
  // and, on Save, log through the normal store.addEntry path.
  doc.getElementById('open-focus-btn').dispatchEvent(new window.Event('click'));
  doc.getElementById('focus-subject-input').value = 'Physics';
  doc.getElementById('begin-focus-btn').dispatchEvent(new window.Event('click'));
  advanceFocusTicks(35);
  assert(doc.getElementById('focus-time').textContent === '00:35', 'timer display advances with simulated ticks');
  doc.getElementById('focus-stop-btn').dispatchEvent(new window.Event('click'));
  doc.getElementById('stop-confirm-ok-btn').dispatchEvent(new window.Event('click'));
  assert(!doc.getElementById('focus-rate-modal').classList.contains('hidden'), 'rate-this-session step opens for a real session');
  assert(doc.getElementById('focus-rate-summary').textContent.includes('Physics'), 'rating step names the studied subject');
  doc.getElementById('save-focus-btn').dispatchEvent(new window.Event('click'));
  assert(doc.getElementById('history-list').children.length === entryCountBefore + 1, 'saving a focus session logs a new entry');
  assert(doc.getElementById('focus-rate-modal').classList.contains('hidden'), 'rate modal closes after saving');

  // 3) Crossing a full 25-minute cycle should surface the break banner.
  doc.getElementById('open-focus-btn').dispatchEvent(new window.Event('click'));
  doc.getElementById('focus-subject-input').value = 'Chemistry';
  doc.getElementById('begin-focus-btn').dispatchEvent(new window.Event('click'));
  advanceFocusTicks(25 * 60);
  assert(!doc.getElementById('focus-break-banner').classList.contains('hidden'), 'break banner appears after a full 25-minute cycle');

  // 4) Backgrounding the tab mid-session must auto-pause (so logged
  // time reflects actual focus, not a tab left open).
  Object.defineProperty(doc, 'hidden', { value: true, configurable: true });
  doc.dispatchEvent(new window.Event('visibilitychange'));
  assert(doc.getElementById('focus-timer-overlay').classList.contains('paused'), 'tab going hidden auto-pauses the timer');
  assert(!doc.getElementById('focus-away-banner').classList.contains('hidden'), 'away banner shows after auto-pause');
  Object.defineProperty(doc, 'hidden', { value: false, configurable: true });

  // Clean up via Discard so this run doesn't log a stray entry.
  doc.getElementById('focus-stop-btn').dispatchEvent(new window.Event('click'));
  doc.getElementById('stop-confirm-ok-btn').dispatchEvent(new window.Event('click'));
  doc.getElementById('discard-focus-btn').dispatchEvent(new window.Event('click'));
  assert(doc.getElementById('history-list').children.length === entryCountBefore + 1, 'discarding a session does not log it');

  // 5) Burnout check-in fires once, exactly at 3 straight hours, and
  // "Continue anyway" resumes without losing or padding elapsed time.
  doc.getElementById('open-focus-btn').dispatchEvent(new window.Event('click'));
  doc.getElementById('focus-subject-input').value = 'Maths';
  doc.getElementById('begin-focus-btn').dispatchEvent(new window.Event('click'));
  advanceFocusTicks(3 * 60 * 60 - 1);
  assert(doc.getElementById('burnout-warning-modal').classList.contains('hidden'), 'burnout modal stays hidden one second before the 3h mark');
  advanceFocusTicks(1);
  assert(!doc.getElementById('burnout-warning-modal').classList.contains('hidden'), 'burnout modal opens exactly at the 3h mark');
  assert(doc.getElementById('focus-time').textContent === '3:00:00', 'elapsed time is frozen at exactly 3h while the modal is open');
  doc.getElementById('burnout-continue-btn').dispatchEvent(new window.Event('click'));
  assert(doc.getElementById('burnout-warning-modal').classList.contains('hidden'), 'burnout modal closes on Continue anyway');
  assert(!doc.getElementById('focus-timer-overlay').classList.contains('hidden'), 'the session keeps running after Continue anyway');
  advanceFocusTicks(5);
  assert(doc.getElementById('focus-time').textContent === '3:00:05', 'ticking resumes normally after the burnout check-in');
  // Clean up via the modal's own Discard-equivalent path.
  doc.getElementById('focus-stop-btn').dispatchEvent(new window.Event('click'));
  doc.getElementById('stop-confirm-ok-btn').dispatchEvent(new window.Event('click'));
  doc.getElementById('discard-focus-btn').dispatchEvent(new window.Event('click'));

  // --- Streak-freeze badge ---
  assert(doc.getElementById('streak-freeze-count').textContent === '1', 'a fresh streak starts with one freeze banked, shown in the header badge');

  // --- Weekly Review ---
  doc.getElementById('open-weekly-review-btn').dispatchEvent(new window.Event('click'));
  assert(!doc.getElementById('weekly-review-modal').classList.contains('hidden'), 'Weekly Review modal opens');
  // Fresh app, no entries from a prior week yet -> empty state, not stale/placeholder numbers.
  assert(!doc.getElementById('weekly-review-empty').classList.contains('hidden'), 'Weekly Review shows an empty state when there is nothing to review yet');
  doc.getElementById('review-reflection-input').value = 'Stayed consistent with Physics this week.';
  doc.getElementById('close-weekly-review-btn').dispatchEvent(new window.Event('click'));
  assert(doc.getElementById('weekly-review-modal').classList.contains('hidden'), 'Weekly Review modal closes');

  // Re-open and actually save a reflection (even with the empty-state data,
  // saving should still work against whatever the current window is).
  doc.getElementById('open-weekly-review-btn').dispatchEvent(new window.Event('click'));
  doc.getElementById('review-reflection-input').value = 'Want to spread sessions more evenly next week.';
  doc.getElementById('save-weekly-review-btn').dispatchEvent(new window.Event('click'));
  assert(doc.getElementById('weekly-review-modal').classList.contains('hidden'), 'modal closes after saving a reflection');
  doc.getElementById('open-weekly-review-btn').dispatchEvent(new window.Event('click'));
  assert(doc.getElementById('review-past-list').textContent.includes('Want to spread sessions more evenly'), 'a saved reflection appears in the past-reviews list');
  doc.getElementById('close-weekly-review-btn').dispatchEvent(new window.Event('click'));

  // --- Export Report ---
  doc.getElementById('open-export-btn').dispatchEvent(new window.Event('click'));
  assert(!doc.getElementById('export-modal').classList.contains('hidden'), 'Export Report modal opens');
  assert(doc.getElementById('export-start-input').value.length > 0, 'export date range defaults to a populated start date');
  assert(doc.getElementById('export-end-input').value.length > 0, 'export date range defaults to a populated end date');
  assert(doc.getElementById('export-start-input').min === '2026-12-15', "the date picker's min is floored to this browser's first-use date");
  assert(
    doc.getElementById('export-start-input').value >= doc.getElementById('export-start-input').min,
    'the default pre-filled start date is clamped so it is never earlier than first-use date (even on a brand-new account)'
  );

  // A start date before first-use must be rejected, not silently allowed.
  doc.getElementById('export-start-input').value = '2026-12-01';
  doc.getElementById('export-end-input').value = '2026-12-16';
  doc.getElementById('generate-export-btn').dispatchEvent(new window.Event('click'));
  assert(doc.getElementById('export-error').textContent.includes('before you started'), 'a start date before first-use is rejected with a clear message');

  // Invalid range (start after end) must be rejected with a message, not silently exported.
  doc.getElementById('export-start-input').value = '2026-12-20';
  doc.getElementById('export-end-input').value = '2026-12-16';
  doc.getElementById('generate-export-btn').dispatchEvent(new window.Event('click'));
  assert(doc.getElementById('export-error').textContent.length > 0, 'an inverted date range shows a validation error');
  assert(doc.getElementById('export-canvas').classList.contains('hidden'), 'no report is generated for an invalid range');
  assert(!doc.getElementById('export-modal').classList.contains('hidden'), 'the modal stays open when the range is invalid');

  // A valid range should clear the error, generate (canvas drawing
  // itself is a no-op under jsdom's unimplemented 2D context, but the
  // validation/flow logic around it is fully exercised here), AND close
  // the modal automatically once the download fires.
  doc.getElementById('export-start-input').value = '2026-12-15';
  doc.getElementById('export-end-input').value = '2026-12-18';
  doc.getElementById('generate-export-btn').dispatchEvent(new window.Event('click'));
  assert(doc.getElementById('export-error').textContent === '', 'a valid range clears the validation error');
  assert(doc.getElementById('export-modal').classList.contains('hidden'), 'the modal closes automatically right after a successful download');

  // --- Exam Arc: full end-to-end flow through real DOM wiring ---
  {
    // Starts off: Normal Mode visible, Exam Arc hidden.
    assert(doc.getElementById('exam-mode-toggle').checked === false, 'Exam Mode starts off');
    assert(!doc.getElementById('normal-mode-root').classList.contains('hidden'), 'Normal Mode content is visible by default');
    assert(doc.getElementById('exam-arc-root').classList.contains('hidden'), 'Exam Arc is hidden by default');
    assert(doc.getElementById('mode-switch-label').textContent === 'Normal Mode', 'the switch label reads Normal Mode by default');

    const normalEntryCountBefore = doc.getElementById('history-list').children.length;

    // Flip into Exam Mode.
    doc.getElementById('exam-mode-toggle').checked = true;
    doc.getElementById('exam-mode-toggle').dispatchEvent(new window.Event('change'));
    assert(doc.getElementById('normal-mode-root').classList.contains('hidden'), 'Normal Mode content hides once Exam Mode is switched on');
    assert(!doc.getElementById('exam-arc-root').classList.contains('hidden'), 'Exam Arc content shows once switched on');
    assert(doc.getElementById('mode-switch-label').textContent === 'Exam Mode', 'the switch label updates to Exam Mode');
    assert(!doc.getElementById('exam-setup-view').classList.contains('hidden'), 'a brand-new account lands on the schedule setup screen');
    assert(doc.getElementById('exam-schedule-rows').children.length >= 1, 'setup starts with at least one editable row');

    // Fill in the first row: Chemistry, exam in 2 days (Dec 17).
    let rows = doc.getElementById('exam-schedule-rows').children;
    rows[0].querySelector('input[type="text"]').value = 'Chemistry';
    rows[0].querySelector('input[type="text"]').dispatchEvent(new window.Event('input'));
    rows[0].querySelector('input[type="date"]').value = '2026-12-17';
    rows[0].querySelector('input[type="date"]').dispatchEvent(new window.Event('input'));

    // Add a second row: Maths, far off and low-stakes for priority contrast.
    doc.getElementById('add-exam-row-btn').dispatchEvent(new window.Event('click'));
    rows = doc.getElementById('exam-schedule-rows').children;
    assert(rows.length === 2, '"+ Add exam" adds another editable row');
    rows[1].querySelector('input[type="text"]').value = 'Maths';
    rows[1].querySelector('input[type="text"]').dispatchEvent(new window.Event('input'));
    rows[1].querySelector('input[type="date"]').value = '2026-12-30';
    rows[1].querySelector('input[type="date"]').dispatchEvent(new window.Event('input'));

    // Submitting with a half-filled third row must be rejected with a
    // clear message, not silently dropped or crashed on.
    doc.getElementById('add-exam-row-btn').dispatchEvent(new window.Event('click'));
    rows = doc.getElementById('exam-schedule-rows').children;
    rows[2].querySelector('input[type="text"]').value = 'Physics';
    rows[2].querySelector('input[type="text"]').dispatchEvent(new window.Event('input'));
    // no date given for Physics
    doc.getElementById('exam-setup-done-btn').dispatchEvent(new window.Event('click'));
    assert(doc.getElementById('exam-setup-error').textContent.length > 0, 'a row missing a date is rejected with a validation message');
    assert(!doc.getElementById('exam-setup-view').classList.contains('hidden'), 'the setup view stays open until the schedule is valid');

    // Remove the incomplete row, then submit the now-valid two-row schedule.
    rows[2].querySelector('.exam-row-remove-btn').dispatchEvent(new window.Event('click'));
    assert(doc.getElementById('exam-schedule-rows').children.length === 2, 'removing a row drops it from the editable table');
    doc.getElementById('exam-setup-done-btn').dispatchEvent(new window.Event('click'));

    assert(doc.getElementById('exam-setup-view').classList.contains('hidden'), 'setup view closes once the schedule is valid');
    assert(!doc.getElementById('exam-readiness-view').classList.contains('hidden'), 'a valid schedule moves straight to the readiness stepper');
    assert(doc.getElementById('exam-readiness-subject').textContent === 'Chemistry', 'the stepper starts on the first scheduled subject');
    assert(doc.getElementById('exam-readiness-progress').textContent.includes('1 of 2'), 'the stepper shows its position in the sequence');
    assert(doc.getElementById('exam-readiness-back-btn').disabled === true, 'Back is disabled on the very first subject');

    // Answer Chemistry: barely started, low confidence -> should become top priority.
    doc.getElementById('exam-prep-options').querySelector('[data-key="not_started"]').dispatchEvent(new window.Event('click'));
    doc.getElementById('exam-confidence-input').value = '1';
    doc.getElementById('exam-confidence-input').dispatchEvent(new window.Event('input'));
    assert(doc.getElementById('exam-confidence-value').textContent === '1', 'the confidence readout updates live with the slider');
    doc.getElementById('exam-readiness-next-btn').dispatchEvent(new window.Event('click'));

    assert(!doc.getElementById('exam-readiness-view').classList.contains('hidden'), 'after subject 1 of 2, the stepper stays open for the next subject');
    assert(doc.getElementById('exam-readiness-subject').textContent === 'Maths', 'the stepper advances to the second subject, not back to the first');
    assert(doc.getElementById('exam-readiness-progress').textContent.includes('2 of 2'), 'progress indicator advances to 2 of 2');
    assert(doc.getElementById('exam-readiness-next-btn').textContent === 'Finish', 'the last subject\'s button reads Finish, not Next');

    // Back up to Chemistry and confirm the previously-chosen answers were preserved, not lost.
    doc.getElementById('exam-readiness-back-btn').dispatchEvent(new window.Event('click'));
    assert(doc.getElementById('exam-readiness-subject').textContent === 'Chemistry', 'Back returns to the previous subject');
    assert(doc.getElementById('exam-prep-options').querySelector('.selected').dataset.key === 'not_started', "Chemistry's previously-chosen prep level is preserved when revisiting");
    assert(doc.getElementById('exam-confidence-input').value === '1', "Chemistry's previously-chosen confidence is preserved when revisiting");
    doc.getElementById('exam-readiness-next-btn').dispatchEvent(new window.Event('click')); // forward to Maths again

    // Answer Maths: nearly complete, high confidence -> should rank last.
    doc.getElementById('exam-prep-options').querySelector('[data-key="nearly_complete"]').dispatchEvent(new window.Event('click'));
    doc.getElementById('exam-confidence-input').value = '5';
    doc.getElementById('exam-confidence-input').dispatchEvent(new window.Event('input'));
    doc.getElementById('exam-readiness-next-btn').dispatchEvent(new window.Event('click')); // Finish

    assert(doc.getElementById('exam-readiness-view').classList.contains('hidden'), 'the stepper closes once every subject has an answer');
    assert(!doc.getElementById('exam-plan-view').classList.contains('hidden'), 'completing readiness for every subject reveals the plan view');
    const planItems = doc.getElementById('exam-plan-list').children;
    assert(planItems.length === 2, 'the plan lists both scheduled (not-yet-passed) subjects');
    assert(planItems[0].textContent.includes('Chemistry'), 'the soonest + least-prepared subject is ranked first in the plan');
    assert(planItems[1].textContent.includes('Maths'), 'the far-off + well-prepared subject is ranked last in the plan');
    assert(planItems[0].textContent.includes('tomorrow') === false && planItems[0].textContent.includes('in 2 days'), "the plan shows a correct, human-readable countdown ('in 2 days')");

    // The Exam Mode tab in Alerts must reflect the same live data.
    doc.getElementById('alerts-tab-btn').dispatchEvent(new window.Event('click'));
    assert(doc.getElementById('alerts-tab-general-btn').classList.contains('active'), 'opening Alerts always resets to the General tab, even in Exam Mode');
    doc.getElementById('alerts-tab-exam-btn').dispatchEvent(new window.Event('click'));
    assert(doc.getElementById('alerts-tab-exam-btn').classList.contains('active'), 'clicking Exam Mode activates that tab');
    assert(doc.getElementById('exam-alerts-panel-list').classList.contains('hidden') === false, 'the exam alerts list becomes visible');
    assert(doc.getElementById('alerts-panel-list').classList.contains('hidden') === true, 'the general alerts list hides while the Exam Mode tab is active');
    assert(doc.getElementById('clear-all-alerts-btn').classList.contains('hidden'), '"Clear all" is hidden on the Exam Mode tab — it has nothing persisted to clear');
    assert(doc.getElementById('exam-alerts-panel-list').textContent.includes('Chemistry'), 'the exam alerts tab surfaces a real, subject-named notification');
    doc.getElementById('close-alerts-btn').dispatchEvent(new window.Event('click'));

    // Editing the schedule must prefill the existing rows, not start blank.
    doc.getElementById('exam-edit-btn').dispatchEvent(new window.Event('click'));
    assert(!doc.getElementById('exam-setup-view').classList.contains('hidden'), '"Edit schedule" reopens the setup view');
    rows = doc.getElementById('exam-schedule-rows').children;
    assert(rows.length === 2, 'editing prefills the existing two rows, not a blank table');
    assert(rows[0].querySelector('input[type="text"]').value === 'Chemistry', 'the existing subject names are prefilled when editing');
    // Re-submitting unchanged must skip the stepper entirely and go
    // straight back to the plan, since every subject still has an
    // answered readiness entry.
    doc.getElementById('exam-setup-done-btn').dispatchEvent(new window.Event('click'));
    assert(!doc.getElementById('exam-plan-view').classList.contains('hidden'), 'resubmitting an unchanged schedule returns straight to the plan, skipping the stepper');

    // Switching back to Normal Mode must not disturb the normal study
    // log, and switching back into Exam Mode must restore the plan
    // exactly as it was left — nothing recomputed from scratch or lost.
    doc.getElementById('exam-mode-toggle').checked = false;
    doc.getElementById('exam-mode-toggle').dispatchEvent(new window.Event('change'));
    assert(!doc.getElementById('normal-mode-root').classList.contains('hidden'), 'switching back to Normal Mode restores the normal dashboard');
    assert(doc.getElementById('history-list').children.length === normalEntryCountBefore, 'switching modes never changes the normal study history');
    doc.getElementById('exam-mode-toggle').checked = true;
    doc.getElementById('exam-mode-toggle').dispatchEvent(new window.Event('change'));
    assert(!doc.getElementById('exam-plan-view').classList.contains('hidden'), 'switching back into Exam Mode restores exactly where it was left, not a blank setup screen');

    // Reset must ask for confirmation, then clear schedule+readiness
    // only — never flip the student back to Normal Mode on its own.
    window.confirm = () => false;
    doc.getElementById('exam-reset-btn').dispatchEvent(new window.Event('click'));
    assert(!doc.getElementById('exam-plan-view').classList.contains('hidden'), 'declining the reset confirmation leaves the existing plan untouched');
    window.confirm = () => true;
    doc.getElementById('exam-reset-btn').dispatchEvent(new window.Event('click'));
    assert(!doc.getElementById('exam-setup-view').classList.contains('hidden'), 'confirming the reset returns to a blank setup screen');
    assert(doc.getElementById('exam-schedule-rows').children.length === 1, 'reset leaves exactly one blank row to start over with');
    assert(
      doc.getElementById('exam-schedule-rows').children[0].querySelector('input[type="text"]').value === '',
      'the single row after reset is genuinely blank, not a leftover prefilled subject'
    );
    assert(doc.getElementById('exam-mode-toggle').checked === true, 'resetting the schedule does not also kick the student back to Normal Mode');

    // Leaving mid-stepper and coming back must resume at the right
    // subject, not restart from the first one or skip to the plan.
    // (The blank schedule from the reset above is still in place here.)
    const rows2 = doc.getElementById('exam-schedule-rows').children;
    rows2[0].querySelector('input[type="text"]').value = 'Biology';
    rows2[0].querySelector('input[type="text"]').dispatchEvent(new window.Event('input'));
    rows2[0].querySelector('input[type="date"]').value = '2026-12-19';
    rows2[0].querySelector('input[type="date"]').dispatchEvent(new window.Event('input'));
    doc.getElementById('add-exam-row-btn').dispatchEvent(new window.Event('click'));
    const rows2b = doc.getElementById('exam-schedule-rows').children;
    rows2b[1].querySelector('input[type="text"]').value = 'English';
    rows2b[1].querySelector('input[type="text"]').dispatchEvent(new window.Event('input'));
    rows2b[1].querySelector('input[type="date"]').value = '2026-12-25';
    rows2b[1].querySelector('input[type="date"]').dispatchEvent(new window.Event('input'));
    doc.getElementById('exam-setup-done-btn').dispatchEvent(new window.Event('click'));
    assert(doc.getElementById('exam-readiness-subject').textContent === 'Biology', 'fresh stepper starts on the first subject again');

    // Answer only the first subject, then leave before touching the second.
    doc.getElementById('exam-readiness-next-btn').dispatchEvent(new window.Event('click'));
    assert(doc.getElementById('exam-readiness-subject').textContent === 'English', 'now on the second, still-unanswered subject');

    doc.getElementById('exam-mode-toggle').checked = false;
    doc.getElementById('exam-mode-toggle').dispatchEvent(new window.Event('change'));
    doc.getElementById('exam-mode-toggle').checked = true;
    doc.getElementById('exam-mode-toggle').dispatchEvent(new window.Event('change'));
    assert(!doc.getElementById('exam-readiness-view').classList.contains('hidden'), 'returning to Exam Mode mid-assessment resumes the stepper, not the plan or setup');
    assert(doc.getElementById('exam-readiness-subject').textContent === 'English', 'it resumes on the actual next unanswered subject (English), not restarting from Biology');
  }

  console.log('\nAll smoke tests passed.');
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
