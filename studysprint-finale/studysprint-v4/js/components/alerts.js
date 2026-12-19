/* alerts.js — toast popup (auto-dismiss) + Alerts tab panel (dot, list,
 * clear/clear-all). This is the UI side of the store's alertLog.
 */
(function () {
  'use strict';

  window.Alerts = {
    init(store) {
      const el = {
        toast: document.getElementById('toast'),
        tabBtn: document.getElementById('alerts-tab-btn'),
        dot: document.getElementById('alerts-dot'),
        overlay: document.getElementById('alerts-panel-overlay'),
        list: document.getElementById('alerts-panel-list'),
        closeBtn: document.getElementById('close-alerts-btn'),
        clearAllBtn: document.getElementById('clear-all-alerts-btn'),
        generalTabBtn: document.getElementById('alerts-tab-general-btn'),
        examTabBtn: document.getElementById('alerts-tab-exam-btn'),
        examList: document.getElementById('exam-alerts-panel-list'),
      };

      // Which tab is showing — purely a view state, reset to General
      // every time the panel is opened, and never persisted: it's just
      // "what you're looking at right now," not data of its own.
      let activeTab = 'general';

      function showTab(tab) {
        activeTab = tab;
        el.generalTabBtn.classList.toggle('active', tab === 'general');
        el.examTabBtn.classList.toggle('active', tab === 'exam');
        el.list.classList.toggle('hidden', tab !== 'general');
        el.examList.classList.toggle('hidden', tab !== 'exam');
        // Clear-all only makes sense for the persisted general alert
        // log — Exam Mode alerts are a live snapshot of current
        // readiness, nothing there to individually clear or dismiss.
        el.clearAllBtn.classList.toggle('hidden', tab !== 'general');
      }
      el.generalTabBtn.addEventListener('click', () => showTab('general'));
      el.examTabBtn.addEventListener('click', () => showTab('exam'));

      function renderExamAlerts(view) {
        el.examList.innerHTML = '';
        if (view.examSchedule.length === 0) {
          el.examList.innerHTML =
            '<p class="muted">Switch to Exam Mode and add your exam schedule to see exam-specific alerts here.</p>';
          return;
        }
        if (view.examAlerts.length === 0) {
          el.examList.innerHTML = '<p class="muted">No upcoming exams on your schedule right now.</p>';
          return;
        }
        for (const a of view.examAlerts) {
          const item = document.createElement('div');
          item.className = 'alert-log-item sev-' + a.severity;
          const msg = document.createElement('div');
          msg.className = 'alert-log-message';
          msg.textContent = a.message;
          item.appendChild(msg);
          el.examList.appendChild(item);
        }
      }

      let toastTimer = null;

      function showToast(alert) {
        el.toast.textContent = alert.message;
        const toastKind = alert.isWarning ? (alert.severity === 'warning' ? 'warning' : 'mild') : 'success';
        el.toast.className = 'toast toast-' + toastKind;
        el.toast.classList.remove('hidden');
        // Force reflow so the enter transition replays if a toast is
        // already mid-animation when a new one arrives.
        void el.toast.offsetWidth;
        el.toast.classList.add('toast-visible');

        clearTimeout(toastTimer);
        toastTimer = setTimeout(() => {
          el.toast.classList.remove('toast-visible');
          setTimeout(() => el.toast.classList.add('hidden'), 300);
          store.dismissToast();
        }, 4000);
      }

      el.tabBtn.addEventListener('click', () => {
        el.overlay.classList.remove('hidden');
        showTab('general');
        store.markAlertsRead();
      });
      el.closeBtn.addEventListener('click', () => el.overlay.classList.add('hidden'));
      el.clearAllBtn.addEventListener('click', () => store.clearAllAlerts());

      let lastShownToastId = null;

      return {
        render(view) {
          el.dot.classList.toggle('hidden', view.unreadAlertCount === 0);

          if (view.pendingToast && view.pendingToast !== lastShownToastId) {
            showToast(view.pendingToast);
            lastShownToastId = view.pendingToast;
          }
          if (!view.pendingToast) {
            lastShownToastId = null;
          }

          renderExamAlerts(view);

          el.list.innerHTML = '';
          if (view.alertLog.length === 0) {
            el.list.innerHTML = '<p class="muted">No alerts yet.</p>';
            return;
          }
          for (const a of view.alertLog) {
            const item = document.createElement('div');
            const sevClass = a.severity ? ' sev-' + a.severity : '';
            item.className = 'alert-log-item' + (a.read ? '' : ' unread') + sevClass;
            const msg = document.createElement('div');
            msg.className = 'alert-log-message';
            msg.textContent = a.message;
            const meta = document.createElement('div');
            meta.className = 'alert-log-meta';
            meta.textContent = a.date;
            const clearBtn = document.createElement('button');
            clearBtn.type = 'button';
            clearBtn.className = 'icon-btn';
            clearBtn.title = 'Clear';
            clearBtn.textContent = '✕';
            clearBtn.addEventListener('click', () => store.clearAlert(a.id));

            const left = document.createElement('div');
            left.appendChild(msg);
            left.appendChild(meta);
            item.appendChild(left);
            item.appendChild(clearBtn);
            el.list.appendChild(item);
          }
        },
      };
    },
  };
})();
