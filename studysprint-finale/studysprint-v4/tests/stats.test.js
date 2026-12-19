const assert = require('assert');
const S = require('../js/stats.js');

const today = new Date(2026, 11, 15); // 15 Dec 2026

function d(offsetDays) {
  const dt = new Date(today);
  dt.setDate(dt.getDate() - offsetDays);
  return S.toDateString(dt);
}

// --- existing alert/dashboard logic (carried over, re-verify after edits) ---
const entries = [
  { subject: 'Maths', date: d(0), minutes: 45, confidence: 4 },
  { subject: 'Maths', date: d(1), minutes: 30, confidence: 3 },
  { subject: 'Science', date: d(5), minutes: 60, confidence: 2 },
];
assert.strictEqual(S.hoursThisWeek(entries, today), 2.25, 'hoursThisWeek');
assert.strictEqual(S.weakestSubject(entries).subject, 'Science', 'weakestSubject');

// --- daily goal ---
assert.strictEqual(S.dailyGoalHours(7), 1, 'dailyGoalHours splits weekly evenly');
assert.strictEqual(S.hoursToday(entries, today), 0.75, 'hoursToday sums only today\'s entries');
assert.strictEqual(S.isDailyGoalMet(entries, 7, today), false, 'daily goal not met (0.75h < 1h target)');
assert.strictEqual(S.isDailyGoalMet(entries, 3, today), true, 'daily goal met (0.75h >= ~0.43h target)');

// --- streaks ---
let streak = { lastVisitDate: null, currentStreak: 0, bestStreak: 0 };
streak = S.updateStreak(streak, today);
assert.strictEqual(streak.currentStreak, 1, 'first ever visit starts streak at 1');
assert.strictEqual(streak.bestStreak, 1, 'best streak matches current on first visit');

// same-day revisit should not double count
streak = S.updateStreak(streak, today);
assert.strictEqual(streak.currentStreak, 1, 'revisiting same day does not increment streak');

// next consecutive day increments
const tomorrow = new Date(today);
tomorrow.setDate(tomorrow.getDate() + 1);
streak = S.updateStreak(streak, tomorrow);
assert.strictEqual(streak.currentStreak, 2, 'consecutive day increments streak');
assert.strictEqual(streak.bestStreak, 2, 'best streak follows current when it is a new high');

// a 3-day gap breaks the streak back to 1, but best streak is preserved
const threeDaysLater = new Date(tomorrow);
threeDaysLater.setDate(threeDaysLater.getDate() + 3);
streak = S.updateStreak(streak, threeDaysLater);
assert.strictEqual(streak.currentStreak, 1, 'gap of more than 1 day resets current streak to 1');
assert.strictEqual(streak.bestStreak, 2, 'best streak is preserved after a reset');

// --- XP ---
let xp = { totalXP: 0, lastXPAwardDate: null };
let result = S.maybeAwardDailyXP(entries, 3, xp, today); // target ~0.43h, today has 0.75h -> met
assert.strictEqual(result.awarded, true, 'XP awarded when daily goal is met');
assert.strictEqual(result.totalXP, 1, 'XP incremented to 1');
xp = result;

// Calling again the same day must NOT award a second time.
result = S.maybeAwardDailyXP(entries, 3, xp, today);
assert.strictEqual(result.awarded, false, 'XP not awarded twice on the same day');
assert.strictEqual(result.totalXP, 1, 'XP stays at 1 on repeat check same day');

// Goal not met -> no award.
result = S.maybeAwardDailyXP(entries, 7, { totalXP: 5, lastXPAwardDate: null }, today);
assert.strictEqual(result.awarded, false, 'no XP awarded when daily goal is not met');
assert.strictEqual(result.totalXP, 5, 'XP unchanged when goal not met');

// --- streak freeze ---
{
  const day1 = new Date('2026-12-01');
  let fz = S.updateStreak({ lastVisitDate: null, currentStreak: 0, bestStreak: 0 }, day1);
  assert.strictEqual(fz.freezesAvailable, 1, 'a fresh streak starts with one freeze available');

  const day2 = new Date('2026-12-02');
  fz = S.updateStreak(fz, day2);
  assert.strictEqual(fz.currentStreak, 2, 'consecutive day increments normally');

  // Skip day 3 entirely — visit again on day 4 (exactly one day missed).
  const day4 = new Date('2026-12-04');
  fz = S.updateStreak(fz, day4);
  assert.strictEqual(fz.currentStreak, 3, 'missing exactly one day is absorbed by the freeze, streak keeps climbing');
  assert.strictEqual(fz.freezeUsed, true, 'freezeUsed is reported true the day a freeze is consumed');
  assert.strictEqual(fz.freezesAvailable, 0, 'the freeze is spent after absorbing one gap');

  // Skip two days in a row next — no freeze left, so this must reset.
  const day7 = new Date('2026-12-07');
  fz = S.updateStreak(fz, day7);
  assert.strictEqual(fz.currentStreak, 1, 'a 2+ day gap with no freeze available still resets the streak');
  assert.strictEqual(fz.freezeUsed, false, 'freezeUsed is false on a plain reset');

  // Freezes top back up weekly (capped at 1) even without a gap to use them on.
  const day14 = new Date('2026-12-14');
  fz = S.updateStreak(fz, day14);
  const day15 = new Date('2026-12-15');
  fz = S.updateStreak(fz, day15);
  assert.strictEqual(fz.freezesAvailable, 1, 'a freeze is auto-granted again a week later');
}

// --- weeklyReviewStats ---
{
  const reviewNow = new Date('2026-12-15'); // "this week" = Dec 9-15, so "last week" = Dec 2-8
  const reviewEntries = [
    { subject: 'Maths', date: '2026-12-02', minutes: 90, confidence: 4 },
    { subject: 'Maths', date: '2026-12-05', minutes: 60, confidence: 5 },
    { subject: 'History', date: '2026-12-03', minutes: 30, confidence: 2 },
    // Studied in the CURRENT week too, so History should not show as "dropped".
    { subject: 'History', date: '2026-12-14', minutes: 20, confidence: 3 },
    // Geography only appears in the prior week -> should show as dropped.
    { subject: 'Geography', date: '2026-12-06', minutes: 40, confidence: 3 },
  ];
  const review = S.weeklyReviewStats(reviewEntries, reviewNow);
  assert.strictEqual(review.windowStart, '2026-12-02', 'weeklyReviewStats windows the prior fully-closed 7 days');
  assert.strictEqual(review.windowEnd, '2026-12-08', 'weeklyReviewStats window ends 7 days before now');
  assert.strictEqual(review.hasData, true, 'hasData true when the prior week has entries');
  assert.strictEqual(review.topSubject, 'Maths', 'topSubject is the most-studied subject in that window');
  assert.ok(review.droppedSubjects.includes('Geography'), 'a subject only studied last week shows as dropped');
  assert.ok(!review.droppedSubjects.includes('History'), 'a subject studied again this week is not flagged as dropped');

  const emptyReview = S.weeklyReviewStats([], reviewNow);
  assert.strictEqual(emptyReview.hasData, false, 'hasData is false when there is nothing to review yet');
}

// --- exportRangeStats ---
{
  const exportEntries = [
    { subject: 'Maths', date: '2026-12-01', minutes: 60, confidence: 4 },
    { subject: 'Maths', date: '2026-12-10', minutes: 30, confidence: 2 },
    { subject: 'Science', date: '2026-12-05', minutes: 90, confidence: 3 },
  ];
  const range = S.exportRangeStats(exportEntries, '2026-12-01', '2026-12-06');
  assert.strictEqual(range.entryCount, 2, 'exportRangeStats only counts entries inside the inclusive range');
  assert.strictEqual(range.totalHours, 2.5, 'exportRangeStats sums hours correctly for the selected range');
  assert.strictEqual(range.bySubjectMinutes.Maths, 60, 'the Dec 10 Maths entry is correctly excluded from a Dec 1-6 range');
  assert.strictEqual(range.bySubjectMinutes.Science, 90, 'per-subject minutes are correct within range');
}

// --- weakestSubject recency fix ---
// Old bug: an all-time average meant one ancient bad entry could lock a
// subject in as "weakest" forever, even after real improvement. This
// checks the fix actually prefers recent data.
{
  const old = new Date('2026-01-01'); // far outside the 14-day window
  const recent = new Date('2026-12-14');
  const checkNow = new Date('2026-12-15');
  const mixed = [
    { subject: 'History', date: S.toDateString(old), minutes: 30, confidence: 1 }, // ancient, bad
    { subject: 'History', date: S.toDateString(recent), minutes: 30, confidence: 5 }, // recent, great
    { subject: 'Physics', date: S.toDateString(recent), minutes: 30, confidence: 3 },
  ];
  const weakest = S.weakestSubject(mixed, checkNow);
  assert.strictEqual(weakest.subject, 'Physics', 'weakestSubject prefers recent performance over a single old bad entry');
}

// --- catchUpPlan ---
{
  const now2 = new Date('2026-12-15');
  const entries2 = [{ subject: 'Maths', date: S.toDateString(now2), minutes: 60, confidence: 3 }];
  const plan = S.catchUpPlan(entries2, 10, now2); // 1h logged, 10h goal -> 9h short
  assert.ok(plan, 'catchUpPlan returns a plan when behind target');
  assert.strictEqual(plan.minutesPerDay, Math.ceil((9 * 60) / 3), 'catchUpPlan spreads the shortfall over the catch-up horizon');

  const metEntries = [{ subject: 'Maths', date: S.toDateString(now2), minutes: 700, confidence: 3 }];
  assert.strictEqual(S.catchUpPlan(metEntries, 10, now2), null, 'catchUpPlan returns null once goal is already met');
}

// --- burnoutSignal ---
{
  const d = (day) => `2026-12-${String(day).padStart(2, '0')}`;
  const burnoutNow = new Date('2026-12-15');
  const burnoutEntries = [
    { subject: 'Maths', date: d(9), minutes: 60, confidence: 5 },
    { subject: 'Maths', date: d(10), minutes: 70, confidence: 4 },
    { subject: 'Maths', date: d(13), minutes: 150, confidence: 2 },
    { subject: 'Maths', date: d(14), minutes: 160, confidence: 1 },
  ];
  const signal = S.burnoutSignal(burnoutEntries, burnoutNow);
  assert.ok(signal, 'burnoutSignal fires when hours rise and confidence drops over the week');

  const healthyEntries = [
    { subject: 'Maths', date: d(9), minutes: 60, confidence: 3 },
    { subject: 'Maths', date: d(10), minutes: 60, confidence: 4 },
    { subject: 'Maths', date: d(13), minutes: 60, confidence: 4 },
    { subject: 'Maths', date: d(14), minutes: 60, confidence: 5 },
  ];
  assert.strictEqual(S.burnoutSignal(healthyEntries, burnoutNow), null, 'burnoutSignal stays quiet when confidence is steady/improving');
}

// --- effortMismatch ---
{
  const mismatchNow = new Date('2026-12-15');
  const mismatchEntries = [
    { subject: 'Chemistry', date: '2026-12-01', minutes: 120, confidence: 2 },
    { subject: 'Chemistry', date: '2026-12-05', minutes: 120, confidence: 2 },
    { subject: 'Chemistry', date: '2026-12-10', minutes: 120, confidence: 2 },
    { subject: 'Biology', date: '2026-12-10', minutes: 20, confidence: 4 },
  ];
  const mismatch = S.effortMismatch(mismatchEntries);
  assert.ok(mismatch, 'effortMismatch fires for the most-studied subject whose confidence has not improved');
  assert.strictEqual(mismatch.subject, 'Chemistry', 'effortMismatch picks the subject with the most total time');

  // A single session, however low-confidence, should not trigger it —
  // needs at least 2 sessions to tell "no improvement" from "no data yet".
  const singleSession = [{ subject: 'Chemistry', date: '2026-12-10', minutes: 500, confidence: 1 }];
  assert.strictEqual(S.effortMismatch(singleSession), null, 'effortMismatch needs at least 2 sessions to fire');
}

// --- colorForSubject ---
{
  assert.strictEqual(S.colorForSubject('Maths'), S.colorForSubject('Maths'), 'the same subject always maps to the same color');
  assert.ok(/^#[0-9a-f]{6}$/i.test(S.colorForSubject('Chemistry')), 'colorForSubject returns a valid hex color');
  // Stability under reordering: color depends only on the subject's own
  // name, never on what else is in the list or what order it appears in.
  const subjects = ['Maths', 'Chemistry', 'English', 'Biology', 'History'];
  const before = subjects.map(S.colorForSubject);
  const reordered = ['History', 'English', 'Maths', 'Biology', 'Chemistry'].map(S.colorForSubject);
  assert.strictEqual(S.colorForSubject('Maths'), before[0], 'color does not depend on position in any list');
  assert.strictEqual(reordered[2], before[0], 'Maths keeps its color regardless of where it appears in a reordered list');
}

// --- last7DaysSeries ---
{
  const now = new Date(2026, 11, 15); // Dec 15, 2026 (a Tuesday)
  const entries = [
    { subject: 'Maths', date: '2026-12-09', minutes: 40, confidence: 3 }, // 6 days ago
    { subject: 'Chemistry', date: '2026-12-15', minutes: 25, confidence: 4 }, // today
    { subject: 'English', date: '2026-12-01', minutes: 999, confidence: 5 }, // way outside the window
  ];
  const series = S.last7DaysSeries(entries, now);
  assert.strictEqual(series.length, 7, 'last7DaysSeries always returns exactly 7 days');
  assert.strictEqual(series[0].date, '2026-12-09', 'oldest day first');
  assert.strictEqual(series[6].date, '2026-12-15', 'today last');
  assert.strictEqual(series[6].isToday, true, 'only the last entry is flagged as today');
  assert.strictEqual(series[0].minutes, 40, "a day's minutes sum entries logged on that exact date");
  assert.strictEqual(series[6].minutes, 25, "today's minutes reflect today's entry");
  assert.strictEqual(
    series.reduce((sum, d) => sum + d.minutes, 0),
    65,
    'an entry from 14 days ago must not leak into the 7-day series'
  );
  assert.ok(series[0].label.length > 0, 'each day carries a short weekday label for the chart axis');
}

// --- Exam Arc: readiness / urgency / priority formulas ---
{
  // prepScore / prepLabel: stable order, unknown/missing never favored.
  assert.strictEqual(S.prepScore('not_started'), 0);
  assert.strictEqual(S.prepScore('early_progress'), 1);
  assert.strictEqual(S.prepScore('midway'), 2);
  assert.strictEqual(S.prepScore('nearly_complete'), 3);
  assert.strictEqual(S.prepScore('nonsense_key'), 0, 'an unrecognized prep key is never treated as more prepared than "not started"');
  assert.strictEqual(S.prepScore(undefined), 0, 'a missing prep key is treated as "not started", not silently skipped');
  assert.strictEqual(S.prepLabel('midway'), 'Midway Through');
  assert.strictEqual(S.prepLabel('made_up'), 'Not Started', 'an unrecognized key falls back to the safest label');

  // examReadinessPercent: monotonic in both prep stage and confidence.
  assert.ok(
    S.examReadinessPercent('nearly_complete', 5) > S.examReadinessPercent('not_started', 1),
    'more prep + more confidence must always score higher readiness'
  );
  assert.ok(
    S.examReadinessPercent('midway', 5) > S.examReadinessPercent('midway', 1),
    'confidence alone moves the readiness score, holding prep stage fixed'
  );
  assert.ok(
    S.examReadinessPercent('nearly_complete', 1) > S.examReadinessPercent('not_started', 1),
    'prep stage alone moves the readiness score, holding confidence fixed'
  );
  assert.strictEqual(S.examReadinessPercent('nearly_complete', 5), 100, 'max prep + max confidence is exactly 100');
  assert.strictEqual(S.examReadinessPercent('not_started', 1), 0, 'min prep + min confidence is exactly 0');

  // examUrgencyPercent: overdue/today maxes out; further away cools
  // down but never below the floor.
  assert.strictEqual(S.examUrgencyPercent(0), 100, 'an exam today is maximally urgent');
  assert.strictEqual(S.examUrgencyPercent(-2), 100, 'an overdue exam date is treated as maximally urgent, not negative/broken');
  assert.ok(S.examUrgencyPercent(3) > S.examUrgencyPercent(10), 'a sooner exam is always more urgent than a later one');
  assert.ok(S.examUrgencyPercent(60) >= 5, 'urgency never drops below the floor, however distant the exam is');

  // examPriorityScore: both dimensions actually matter.
  const soonUnprepared = S.examPriorityScore(1, 'not_started', 1);
  const farPrepared = S.examPriorityScore(30, 'nearly_complete', 5);
  assert.ok(soonUnprepared > farPrepared, 'soon + unprepared must outrank far-off + well-prepared');
  const soonPrepared = S.examPriorityScore(1, 'nearly_complete', 5);
  assert.ok(soonUnprepared > soonPrepared, 'with the same exam date, less preparation scores more urgent to study');
}

// --- buildExamArcPlan ---
{
  const now = new Date(2026, 11, 15); // Dec 15, 2026
  const schedule = [
    { subject: 'Chemistry', examDate: '2026-12-17' }, // 2 days away, not started -> most urgent
    { subject: 'Maths', examDate: '2026-12-30' }, // far away, nearly complete -> least urgent
    { subject: 'History', examDate: '2026-12-10' }, // already passed -> excluded entirely
  ];
  const readiness = {
    Chemistry: { prep: 'not_started', confidence: 1 },
    Maths: { prep: 'nearly_complete', confidence: 5 },
    // History has no readiness entry at all — must not crash anything.
  };
  const plan = S.buildExamArcPlan(schedule, readiness, now, 10);

  assert.strictEqual(plan.length, 2, 'a past exam date is excluded from the active plan entirely');
  assert.strictEqual(plan[0].subject, 'Chemistry', 'the soonest + least-prepared subject is ordered first');
  assert.strictEqual(plan[1].subject, 'Maths', 'the far-off + best-prepared subject is ordered last');
  assert.strictEqual(plan[0].daysLeft, 2, 'daysLeft is computed correctly from the exam date');
  assert.ok(plan[0].suggestedMinutesToday > plan[1].suggestedMinutesToday, "the higher-priority subject gets the larger slice of today's goal time");

  const totalMinutes = plan.reduce((sum, it) => sum + it.suggestedMinutesToday, 0);
  assert.ok(Math.abs(totalMinutes - 600) <= 2, "the suggested minutes across subjects add back up to the student's full daily goal (10h = 600min), within rounding");

  // A subject on the schedule with literally no readiness entry yet
  // must be treated as "not started", not thrown away or crashed on.
  const planNoReadiness = S.buildExamArcPlan(
    [{ subject: 'Physics', examDate: '2026-12-20' }],
    {},
    now,
    5
  );
  assert.strictEqual(planNoReadiness.length, 1, 'a subject with no readiness entry is still included in the plan');
  assert.strictEqual(planNoReadiness[0].prep, 'not_started', 'a missing readiness entry defaults to "not started", not an error');

  // Empty schedule -> empty plan, no crash.
  assert.deepStrictEqual(S.buildExamArcPlan([], {}, now, 10), [], 'an empty schedule returns an empty plan');

  // All-past-exams schedule -> empty plan, not an error.
  const allPastPlan = S.buildExamArcPlan([{ subject: 'Old', examDate: '2026-01-01' }], {}, now, 10);
  assert.deepStrictEqual(allPastPlan, [], 'a schedule where every exam has already passed returns an empty plan');

  // Zero daily goal hours shouldn't divide by zero or crash — just no minutes to suggest.
  const zeroGoalPlan = S.buildExamArcPlan(schedule, readiness, now, 0);
  assert.ok(zeroGoalPlan.every((it) => it.suggestedMinutesToday === 0), 'a zero daily goal suggests zero minutes, without crashing');
}

// --- buildExamAlerts ---
{
  const now = new Date(2026, 11, 15);
  const urgentSchedule = [{ subject: 'Chemistry', examDate: '2026-12-16' }]; // tomorrow
  const urgentReadiness = { Chemistry: { prep: 'not_started', confidence: 1 } };
  const alerts = S.buildExamAlerts(urgentSchedule, urgentReadiness, now);
  assert.strictEqual(alerts.length, 1);
  assert.strictEqual(alerts[0].severity, 'warning', 'an imminent, unstarted subject is flagged as a warning, not a mild nudge');
  assert.ok(alerts[0].message.includes('Chemistry'), 'the alert message names the actual subject');
  assert.ok(alerts[0].message.toLowerCase().includes('tomorrow'), 'a 1-day-out exam reads as "tomorrow", not "in 1 days"');

  const calmSchedule = [{ subject: 'Art', examDate: '2027-02-01' }]; // far off
  const calmReadiness = { Art: { prep: 'nearly_complete', confidence: 5 } };
  const calmAlerts = S.buildExamAlerts(calmSchedule, calmReadiness, now);
  assert.strictEqual(calmAlerts[0].severity, 'info', 'a well-prepared, distant subject is calm, not a nagging warning');

  assert.deepStrictEqual(S.buildExamAlerts([], {}, now), [], 'no exam schedule means no exam alerts, not an error');
}

console.log('All stats.js v2 tests passed.');
