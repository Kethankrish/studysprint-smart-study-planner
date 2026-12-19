/* storage.js — the ONLY file that talks to localStorage directly.
 * Everything else goes through this, so the storage format can change
 * later without touching logic/UI code.
 */
(function (root) {
  'use strict';

  const KEYS = {
    entries: 'studysprint_entries_v2',
    goal: 'studysprint_goal_hours_v2',
    streak: 'studysprint_streak_v2',
    xp: 'studysprint_xp_v2',
    alertLog: 'studysprint_alert_log_v2', // alert history for the Alerts tab
    toastLog: 'studysprint_toast_log_v2', // last date each alert-type toast fired
    reviewsLog: 'studysprint_reviews_v2', // saved Weekly Review reflections
    firstUseDate: 'studysprint_first_use_v2', // the day this browser first opened the app
    focusIntroSeen: 'studysprint_focus_intro_seen_v2', // has the Pomodoro intro been shown once?

    // Exam Arc: entirely separate storage from the normal entries/goal
    // data above, by design — switching modes is a pure view toggle and
    // must never put the student's regular study history at risk.
    examMode: 'studysprint_exam_mode_v2', // is Exam Arc the active view right now?
    examSchedule: 'studysprint_exam_schedule_v2', // [{ id, subject, examDate }]
    examReadiness: 'studysprint_exam_readiness_v2', // { [subject]: { prep, confidence } }
  };

  function safeGet(key, fallback) {
    try {
      const raw = localStorage.getItem(key);
      return raw ? JSON.parse(raw) : fallback;
    } catch (e) {
      console.error('Storage read failed for', key, e);
      return fallback;
    }
  }

  function safeSet(key, value) {
    try {
      localStorage.setItem(key, JSON.stringify(value));
    } catch (e) {
      console.error('Storage write failed for', key, e);
    }
  }

  const Storage = {
    loadEntries: () => safeGet(KEYS.entries, []),
    saveEntries: (entries) => safeSet(KEYS.entries, entries),

    loadGoalHours: () => safeGet(KEYS.goal, 10),
    saveGoalHours: (hours) => safeSet(KEYS.goal, hours),

    loadStreak: () =>
      safeGet(KEYS.streak, {
        lastVisitDate: null,
        currentStreak: 0,
        bestStreak: 0,
        freezesAvailable: 1, // Duolingo-style: one missed day doesn't zero the streak
        lastFreezeGrantDate: null,
      }),
    saveStreak: (streak) => safeSet(KEYS.streak, streak),

    loadXP: () => safeGet(KEYS.xp, { totalXP: 0, lastXPAwardDate: null }),
    saveXP: (xp) => safeSet(KEYS.xp, xp),

    // alertLog: array of { id, key, message, isWarning, date, read, cleared }
    loadAlertLog: () => safeGet(KEYS.alertLog, []),
    saveAlertLog: (log) => safeSet(KEYS.alertLog, log),

    // toastLog: { [alertKey]: 'YYYY-MM-DD' of last date a toast fired }
    loadToastLog: () => safeGet(KEYS.toastLog, {}),
    saveToastLog: (log) => safeSet(KEYS.toastLog, log),

    // reviewsLog: array of { id, date, windowStart, windowEnd, totalHours,
    //   topSubject, weakestSubject, reflection }
    loadReviewsLog: () => safeGet(KEYS.reviewsLog, []),
    saveReviewsLog: (log) => safeSet(KEYS.reviewsLog, log),

    // firstUseDate is set once, the very first time the app ever runs on
    // a browser, and never changes after that — it's the floor for every
    // date picker in the app, so a user can't backdate a session (or an
    // export/filter range) to before they actually started using it.
    loadFirstUseDate: () => safeGet(KEYS.firstUseDate, null),
    saveFirstUseDate: (dateStr) => safeSet(KEYS.firstUseDate, dateStr),

    loadFocusIntroSeen: () => safeGet(KEYS.focusIntroSeen, false),
    saveFocusIntroSeen: (seen) => safeSet(KEYS.focusIntroSeen, seen),

    loadExamMode: () => safeGet(KEYS.examMode, false),
    saveExamMode: (on) => safeSet(KEYS.examMode, on),

    loadExamSchedule: () => safeGet(KEYS.examSchedule, []),
    saveExamSchedule: (schedule) => safeSet(KEYS.examSchedule, schedule),

    loadExamReadiness: () => safeGet(KEYS.examReadiness, {}),
    saveExamReadiness: (readiness) => safeSet(KEYS.examReadiness, readiness),
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = Storage;
  } else {
    root.StudySprintStorage = Storage;
  }
})(typeof self !== 'undefined' ? self : this);
