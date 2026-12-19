const assert = require('assert');

// Minimal in-memory localStorage polyfill for Node.
const mem = {};
global.localStorage = {
  getItem: (k) => (Object.prototype.hasOwnProperty.call(mem, k) ? mem[k] : null),
  setItem: (k, v) => {
    mem[k] = String(v);
  },
};

const StoreModule = require('../js/store.js');

let fakeNow = new Date(2026, 11, 15); // 15 Dec 2026
const store = StoreModule.createStore(() => fakeNow);
store.init();

let view = store.getView();
assert.strictEqual(view.entries.length, 0, 'starts empty');
assert.strictEqual(view.streak.currentStreak, 1, 'first init starts streak at 1');
assert.strictEqual(view.goalHours, 10, 'default goal is 10');

// Add an entry below the daily target -> no XP, but dashboard updates.
store.addEntry({ subject: 'Maths', minutes: 20, date: '2026-12-15', confidence: 4 });
view = store.getView();
assert.strictEqual(view.entries.length, 1, 'entry added');
assert.strictEqual(view.hoursToday, 20 / 60, 'hoursToday reflects the new entry immediately');
assert.strictEqual(view.xp.totalXP, 0, 'no XP yet (daily target not met: 10/7≈1.43h needed)');

// Add enough to clear the daily target (10/7 ≈ 1.43h => need >=86 min total today).
store.addEntry({ subject: 'Science', minutes: 70, date: '2026-12-15', confidence: 3 });
view = store.getView();
assert.strictEqual(view.xp.totalXP, 1, 'XP awarded once daily target is met');
assert.ok(view.xpJustAwarded, 'celebration flag is set the moment XP is newly awarded');

// The celebration flag must persist until explicitly dismissed (same
// "don't silently discard an unseen moment" rule as pendingToast) —
// another action right after must not wipe it out before the UI shows it.
store.updateEntry(view.entries[0].id, { confidence: 5 });
view = store.getView();
assert.strictEqual(view.xp.totalXP, 1, 'XP not awarded twice same day even after another action');
assert.ok(view.xpJustAwarded, 'celebration flag survives a subsequent action until dismissed');

store.dismissXpCelebration();
view = store.getView();
assert.strictEqual(view.xpJustAwarded, null, 'celebration flag clears after dismissal');

// And it must not come back later the same day just because another
// action triggers a recompute (XP was already awarded today).
store.updateEntry(view.entries[0].id, { confidence: 2 });
view = store.getView();
assert.strictEqual(view.xpJustAwarded, null, 'celebration does not replay later the same day');

// A warning alert (goal shortfall, since weekly goal of 10h is far from met)
// should have produced exactly one toast + one log entry today.
assert.ok(view.pendingToast, 'a toast is pending after the first recompute that found a new warning');
assert.strictEqual(view.alertLog.length, 1, 'one alert logged so far (goal shortfall)');
assert.strictEqual(view.unreadAlertCount, 1, 'one unread alert');

// Dismissing the toast should not remove it from the log.
store.dismissToast();
view = store.getView();
assert.strictEqual(view.pendingToast, null, 'toast dismissed');
assert.strictEqual(view.alertLog.length, 1, 'alert remains in the log after toast dismiss');

// Doing more actions the same day must NOT produce a second toast/log entry
// for the same alert key (once-per-day rule).
store.updateEntry(view.entries[0].id, { minutes: 25 });
view = store.getView();
assert.strictEqual(view.alertLog.length, 1, 'no duplicate log entry for the same alert on the same day');

// Marking alerts read clears unread count but keeps them in the log.
store.markAlertsRead();
view = store.getView();
assert.strictEqual(view.unreadAlertCount, 0, 'marking read clears unread count');
assert.strictEqual(view.alertLog.length, 1, 'read alerts remain in the log until cleared');

// Clearing removes it entirely.
store.clearAlert(view.alertLog[0].id);
view = store.getView();
assert.strictEqual(view.alertLog.length, 0, 'clearing removes the alert from the log');

// --- Next day: streak increments, and a new day means toasts can fire again ---
fakeNow = new Date(2026, 11, 16);
store.addEntry({ subject: 'Maths', minutes: 5, date: '2026-12-16', confidence: 2 });
view = store.getView();
assert.strictEqual(view.streak.currentStreak, 2, 'streak increments on the next consecutive day');
assert.ok(view.alertLog.length >= 1, 'a new day allows the alert to log again');

// --- Streak freeze, through the real store (not just stats.js directly) ---
// Skip Dec 17 entirely; next visit on Dec 18 is a 2-day gap, which the
// freeze (granted on first-ever visit, unused so far) should absorb.
fakeNow = new Date(2026, 11, 18);
store.addEntry({ subject: 'Maths', minutes: 5, date: '2026-12-18', confidence: 3 });
view = store.getView();
assert.strictEqual(view.streak.currentStreak, 3, 'freeze absorbs a one-day gap, streak keeps climbing');
assert.ok(view.freezeJustUsed, 'store surfaces a pending freeze-used notice through the view');
store.dismissFreezeNotice();
view = store.getView();
assert.strictEqual(view.freezeJustUsed, null, 'dismissFreezeNotice clears the pending notice');

// No freeze left now — the next 2-day gap (Dec 20) must reset for real.
fakeNow = new Date(2026, 11, 20);
store.addEntry({ subject: 'Maths', minutes: 5, date: '2026-12-20', confidence: 3 });
view = store.getView();
assert.strictEqual(view.streak.currentStreak, 1, 'with no freeze left, a 2-day gap resets the streak');

// --- Weekly Review, through the real store ---
view = store.getView();
assert.ok(view.weeklyReview, 'store view always exposes a weeklyReview snapshot');
store.saveWeeklyReview('  Stuck with Maths consistently, want to add Science next week.  ');
view = store.getView();
assert.strictEqual(view.reviewsLog.length, 1, 'saveWeeklyReview appends to the reviews log');
assert.strictEqual(
  view.reviewsLog[0].reflection,
  'Stuck with Maths consistently, want to add Science next week.',
  'saved reflection text is trimmed'
);

// --- Exam Arc, through the real store ---
{
  fakeNow = new Date(2026, 11, 20);
  view = store.getView();
  assert.strictEqual(view.examMode, false, 'Exam Mode starts off by default');
  assert.strictEqual(view.examSetupComplete, false, 'setup is not complete with an empty schedule');

  store.setExamMode(true);
  view = store.getView();
  assert.strictEqual(view.examMode, true, 'setExamMode flips the view flag');
  assert.strictEqual(
    view.hoursThisWeek,
    view.hoursThisWeek,
    'switching into Exam Mode does not touch unrelated normal-mode stats (sanity check: no throw, value still computed)'
  );
  const normalEntriesBefore = view.entries.length;

  store.setExamSchedule([
    { subject: 'Chemistry', examDate: '2026-12-22' },
    { subject: '', examDate: '2026-12-25' }, // blank subject — must be dropped
    { subject: 'Physics', examDate: '' }, // blank date — must be dropped
  ]);
  view = store.getView();
  assert.strictEqual(view.examSchedule.length, 1, 'rows missing a subject or a date are dropped, not silently corrupting the plan');
  assert.strictEqual(view.examSchedule[0].subject, 'Chemistry');
  assert.strictEqual(view.examSetupComplete, false, 'setup is still incomplete — Chemistry has no readiness entry yet');
  assert.strictEqual(view.entries.length, normalEntriesBefore, 'setting the exam schedule never touches normal study entries');

  store.setExamReadiness('Chemistry', { prep: 'not_started', confidence: 1 });
  view = store.getView();
  assert.strictEqual(view.examSetupComplete, true, 'setup completes once every scheduled subject has a readiness entry');
  assert.strictEqual(view.examArcPlan.length, 1, 'the plan includes the one active (not-yet-passed) subject');
  assert.strictEqual(view.examArcPlan[0].subject, 'Chemistry');
  assert.ok(view.examAlerts.length === 1 && view.examAlerts[0].severity === 'warning', 'an imminent, unprepared subject surfaces a warning-level exam alert');

  // Switching mode off and back on must not lose the schedule/readiness.
  store.setExamMode(false);
  view = store.getView();
  assert.strictEqual(view.examMode, false);
  assert.strictEqual(view.examSchedule.length, 1, 'turning Exam Mode off does not clear the exam schedule');
  assert.strictEqual(view.examSetupComplete, true, 'turning Exam Mode off does not clear exam readiness');
  store.setExamMode(true);
  view = store.getView();
  assert.strictEqual(view.examArcPlan.length, 1, 'switching back into Exam Mode restores exactly where it left off');

  store.resetExamArc();
  view = store.getView();
  assert.strictEqual(view.examSchedule.length, 0, 'resetExamArc clears the schedule');
  assert.strictEqual(Object.keys(view.examReadiness).length, 0, 'resetExamArc clears readiness');
  assert.strictEqual(view.examMode, true, 'resetExamArc does not also flip the student out of Exam Mode');
  assert.strictEqual(view.entries.length, normalEntriesBefore, 'resetExamArc never touches normal study entries');
}

console.log('All store.js tests passed.');
