/* main.js — boots the app: creates the store, wires every component to
 * it, plays the splash, then does the first render.
 */
(function () {
  'use strict';

  const store = window.StudySprintStore.createStore();
  const modals = window.Modals.init(store);
  const history = window.History.init(store, modals);
  const alerts = window.Alerts.init(store);
  const xpCelebration = window.XpCelebration.init(store);
  const streakFreeze = window.StreakFreeze.init(store);
  const examArc = window.ExamArc.init(store);
  window.FocusTimer.init(store);
  window.WeeklyReview.init(store);
  window.ExportReport.init(store);
  window.DailyTip.init();

  function renderAll(view) {
    window.Dashboard.render(view);
    window.SubjectChart.render(view);
    history.render(view);
    alerts.render(view);
    xpCelebration.render(view);
    streakFreeze.render(view);
    examArc.render(view);
  }

  store.subscribe(renderAll);
  store.init();
  renderAll(store.getView());

  window.Splash.play();
  if (window.BgFx) window.BgFx.start();
})();
