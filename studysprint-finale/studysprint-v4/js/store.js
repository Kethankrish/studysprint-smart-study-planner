/* store.js — single source of truth + pub/sub.
 *
 * Every piece of UI subscribes here instead of reading localStorage or
 * computing stats itself. Any state-changing action (add/edit/delete
 * entry, set goal, clear an alert) goes through one of this store's
 * methods, which: (1) updates in-memory state, (2) persists via
 * storage.js, (3) recomputes all derived values, (4) notifies every
 * subscriber to re-render. This is what guarantees F3's requirement —
 * "dashboard totals, charts, progress and alerts must update
 * immediately" — holds everywhere, automatically, instead of being
 * hand-wired per screen.
 */
(function (root) {
  'use strict';

  const S = typeof module !== 'undefined' ? require('./stats.js') : root.StudySprintStats;
  const Storage = typeof module !== 'undefined' ? require('./storage.js') : root.StudySprintStorage;

  function uid() {
    return 'e_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 8);
  }

  function createStore(now) {
    const nowFn = now || (() => new Date());
    let listeners = [];

    let state = {
      entries: Storage.loadEntries(),
      goalHours: Storage.loadGoalHours(),
      streak: Storage.loadStreak(),
      xp: Storage.loadXP(),
      alertLog: Storage.loadAlertLog(),
      toastLog: Storage.loadToastLog(),
      reviewsLog: Storage.loadReviewsLog(),
      firstUseDate: Storage.loadFirstUseDate(), // set for real in init(), see below
      focusIntroSeen: Storage.loadFocusIntroSeen(),

      // Exam Arc — entirely separate from the data above. Switching
      // modes never touches entries/goal/streak/xp, by design.
      examMode: Storage.loadExamMode(),
      examSchedule: Storage.loadExamSchedule(),
      examReadiness: Storage.loadExamReadiness(),

      pendingToast: null, // one alert to show as a toast right now, or null
      pendingXpCelebration: null, // truthy right after XP is newly awarded
      pendingFreezeNotice: null, // truthy right after a streak freeze is consumed
    };

    function notify() {
      for (const fn of listeners) fn(getView());
    }

    // Derived, read-only view handed to every subscriber/component.
    function getView() {
      const n = nowFn();
      const alerts = S.buildAlerts(state.entries, state.goalHours, n);
      return {
        entries: state.entries,
        goalHours: state.goalHours,
        streak: state.streak,
        xp: state.xp,
        alertLog: state.alertLog,
        pendingToast: state.pendingToast,
        xpJustAwarded: state.pendingXpCelebration,
        freezeJustUsed: state.pendingFreezeNotice,
        reviewsLog: state.reviewsLog,
        firstUseDate: state.firstUseDate,
        focusIntroSeen: state.focusIntroSeen,
        weeklyReview: S.weeklyReviewStats(state.entries, n),
        weekCycle: S.weekCycleInfo(state.firstUseDate, n),
        last7Days: S.last7DaysSeries(state.entries, n),
        examMode: state.examMode,
        examSchedule: state.examSchedule,
        examReadiness: state.examReadiness,
        examSetupComplete:
          state.examSchedule.length > 0 &&
          state.examSchedule.every((row) => state.examReadiness[row.subject]),
        examArcPlan: S.buildExamArcPlan(state.examSchedule, state.examReadiness, n, state.goalHours),
        examAlerts: S.buildExamAlerts(state.examSchedule, state.examReadiness, n),
        hoursThisWeek: S.hoursThisWeek(state.entries, n),
        hoursToday: S.hoursToday(state.entries, n),
        dailyGoalHours: S.dailyGoalHours(state.goalHours),
        minutesBySubject: S.minutesBySubjectAllTime(state.entries),
        weakestSubject: S.weakestSubject(state.entries, n),
        weeklyProgressRatio: S.weeklyProgressRatio(state.entries, state.goalHours, n),
        alerts,
        unreadAlertCount: state.alertLog.filter((a) => !a.read && !a.cleared).length,
      };
    }

    // Recomputes streak, XP, and (warning) alert logging/toasting.
    // Called once on load and after every data-changing action.
    function recomputeDailyState() {
      const n = nowFn();

      const streakResult = S.updateStreak(state.streak, n);
      state.streak = streakResult;
      Storage.saveStreak(state.streak);
      // Same non-clobbering rule as pendingToast/pendingXpCelebration:
      // only ever SET this, never reset it to null here.
      if (streakResult.freezeUsed && !state.pendingFreezeNotice) {
        state.pendingFreezeNotice = { at: Date.now() };
      }

      const xpResult = S.maybeAwardDailyXP(state.entries, state.goalHours, state.xp, n);
      state.xp = { totalXP: xpResult.totalXP, lastXPAwardDate: xpResult.lastXPAwardDate };
      Storage.saveXP(state.xp);
      // Same "don't clobber an unseen celebration" rule as pendingToast:
      // only set it, never reset it to null here.
      if (xpResult.awarded && !state.pendingXpCelebration) {
        state.pendingXpCelebration = { at: Date.now() };
      }

      const alerts = S.buildAlerts(state.entries, state.goalHours, n);
      const today = S.toDateString(n);
      let logChanged = false;
      // Note: pendingToast is intentionally NOT reset to null here. If an
      // earlier toast hasn't been dismissed yet (UI hasn't shown/cleared
      // it), a later recompute (e.g. another entry added moments later)
      // must not silently discard it — only dismissToast() may clear it.

      for (const alert of alerts) {
        if (!alert.isWarning) continue; // only warnings toast/log
        const lastToastDate = state.toastLog[alert.key];
        if (lastToastDate !== today) {
          state.toastLog[alert.key] = today;
          state.alertLog = [
            {
              id: uid(),
              key: alert.key,
              message: alert.message,
              isWarning: true,
              severity: alert.severity || 'warning',
              date: today,
              read: false,
              cleared: false,
            },
            ...state.alertLog,
          ];
          logChanged = true;
          if (!state.pendingToast) state.pendingToast = alert; // don't overwrite an undismissed one
        }
      }
      if (logChanged) {
        Storage.saveAlertLog(state.alertLog);
        Storage.saveToastLog(state.toastLog);
      }
    }

    function persistEntriesAndRecompute() {
      Storage.saveEntries(state.entries);
      recomputeDailyState();
      notify();
    }

    return {
      subscribe(fn) {
        listeners.push(fn);
        return () => {
          listeners = listeners.filter((l) => l !== fn);
        };
      },

      getView,

      init() {
        if (!state.firstUseDate) {
          state.firstUseDate = S.toDateString(nowFn());
          Storage.saveFirstUseDate(state.firstUseDate);
        }
        recomputeDailyState();
        notify();
      },

      addEntry(data) {
        state.entries = [...state.entries, { id: uid(), ...data }].sort((a, b) =>
          a.date < b.date ? 1 : -1
        );
        persistEntriesAndRecompute();
      },

      updateEntry(id, data) {
        state.entries = state.entries
          .map((e) => (e.id === id ? { ...e, ...data } : e))
          .sort((a, b) => (a.date < b.date ? 1 : -1));
        persistEntriesAndRecompute();
      },

      deleteEntry(id) {
        state.entries = state.entries.filter((e) => e.id !== id);
        persistEntriesAndRecompute();
      },

      setGoalHours(hours) {
        state.goalHours = hours;
        Storage.saveGoalHours(hours);
        recomputeDailyState();
        notify();
      },

      dismissToast() {
        state.pendingToast = null;
        notify();
      },

      dismissXpCelebration() {
        state.pendingXpCelebration = null;
        notify();
      },

      dismissFreezeNotice() {
        state.pendingFreezeNotice = null;
        notify();
      },

      markFocusIntroSeen() {
        state.focusIntroSeen = true;
        Storage.saveFocusIntroSeen(true);
        notify();
      },

      // Saves a reflection against the current Weekly Review snapshot.
      // One entry per call — the UI decides when it's appropriate to
      // offer this (see focusTimer-style always-accessible pattern).
      saveWeeklyReview(reflectionText) {
        const n = nowFn();
        const review = S.weeklyReviewStats(state.entries, n);
        const entry = {
          id: uid(),
          date: S.toDateString(n),
          windowStart: review.windowStart,
          windowEnd: review.windowEnd,
          totalHours: review.totalHours,
          topSubject: review.topSubject,
          weakestSubject: review.weakestSubject ? review.weakestSubject.subject : null,
          reflection: (reflectionText || '').trim(),
        };
        state.reviewsLog = [entry, ...state.reviewsLog];
        Storage.saveReviewsLog(state.reviewsLog);
        notify();
      },

      markAlertsRead() {
        state.alertLog = state.alertLog.map((a) => ({ ...a, read: true }));
        Storage.saveAlertLog(state.alertLog);
        notify();
      },

      clearAlert(id) {
        state.alertLog = state.alertLog.filter((a) => a.id !== id);
        Storage.saveAlertLog(state.alertLog);
        notify();
      },

      clearAllAlerts() {
        state.alertLog = [];
        Storage.saveAlertLog(state.alertLog);
        notify();
      },

      // --- Exam Arc ---

      // Pure view toggle — never touches exam schedule/readiness data,
      // so switching back and forth can never lose anything.
      setExamMode(on) {
        state.examMode = !!on;
        Storage.saveExamMode(state.examMode);
        notify();
      },

      // Replaces the whole schedule (the setup screen's "Done" commits
      // its locally-edited table in one shot). Defensively drops any
      // row missing a subject or a date — a half-filled row should
      // never silently corrupt the plan.
      setExamSchedule(rows) {
        state.examSchedule = (rows || []).filter(
          (r) => r && r.subject && r.subject.trim() && r.examDate
        );
        Storage.saveExamSchedule(state.examSchedule);
        notify();
      },

      // Saves one subject's readiness at a time, as the student steps
      // through the assessment — so navigating away mid-stepper never
      // loses progress on subjects already answered.
      setExamReadiness(subject, { prep, confidence }) {
        state.examReadiness = {
          ...state.examReadiness,
          [subject]: { prep, confidence: Math.max(1, Math.min(5, Number(confidence) || 1)) },
        };
        Storage.saveExamReadiness(state.examReadiness);
        notify();
      },

      // Clears schedule + readiness only — stays in Exam Mode (if the
      // student was in it), just returns to a blank setup screen.
      // Regular study data is never touched by this.
      resetExamArc() {
        state.examSchedule = [];
        state.examReadiness = {};
        Storage.saveExamSchedule(state.examSchedule);
        Storage.saveExamReadiness(state.examReadiness);
        notify();
      },
    };
  }

  const api = { createStore };
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  } else {
    root.StudySprintStore = api;
  }
})(typeof self !== 'undefined' ? self : this);
