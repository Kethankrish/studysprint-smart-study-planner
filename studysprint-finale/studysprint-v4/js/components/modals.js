/* modals.js — generic open/close + the Record Session / Edit Goal forms.
 * These are the only places that call store.addEntry/updateEntry/setGoalHours.
 */
(function () {
  'use strict';

  const S = window.StudySprintStats;

  function openModal(id) {
    document.getElementById(id).classList.remove('hidden');
  }
  function closeModal(id) {
    document.getElementById(id).classList.add('hidden');
  }

  window.Modals = {
    init(store) {
      const el = {
        openRecordBtn: document.getElementById('open-record-btn'),
        recordModal: document.getElementById('record-modal'),
        form: document.getElementById('entry-form'),
        formTitle: document.getElementById('form-title'),
        subjectInput: document.getElementById('subject-input'),
        minutesInput: document.getElementById('minutes-input'),
        dateInput: document.getElementById('date-input'),
        confidenceInput: document.getElementById('confidence-input'),
        confidenceValue: document.getElementById('confidence-value'),
        subjectChips: document.getElementById('subject-chips'),
        formError: document.getElementById('form-error'),
        cancelEditBtn: document.getElementById('cancel-edit-btn'),
        submitBtn: document.getElementById('submit-btn'),

        editGoalBtn: document.getElementById('edit-goal-btn'),
        goalModal: document.getElementById('goal-modal'),
        goalForm: document.getElementById('goal-form'),
        goalInput: document.getElementById('goal-input'),
        cancelGoalBtn: document.getElementById('cancel-goal-btn'),
      };

      let editingId = null;

      function applyDateFloor() {
        // A session can't predate the day this browser first opened the
        // app — lock the picker itself, not just the validation message.
        const firstUseDate = store.getView().firstUseDate;
        if (firstUseDate) el.dateInput.min = firstUseDate;
      }

      function resetForm() {
        editingId = null;
        el.form.reset();
        el.confidenceInput.value = 3;
        el.confidenceValue.textContent = '3';
        el.dateInput.value = S.toDateString(new Date());
        applyDateFloor();
        el.formTitle.textContent = 'Log a study session';
        el.submitBtn.textContent = 'Add entry';
        el.formError.textContent = '';
      }

      function openForAdd() {
        resetForm();
        renderChips();
        openModal('record-modal');
      }

      function openForEdit(entry) {
        editingId = entry.id;
        el.subjectInput.value = entry.subject;
        el.minutesInput.value = entry.minutes;
        el.dateInput.value = entry.date;
        applyDateFloor();
        el.confidenceInput.value = entry.confidence;
        el.confidenceValue.textContent = String(entry.confidence);
        el.formTitle.textContent = 'Edit study session';
        el.submitBtn.textContent = 'Save changes';
        el.formError.textContent = '';
        renderChips();
        openModal('record-modal');
      }

      function renderChips() {
        const subjects = S.distinctSubjects(store.getView().entries);
        el.subjectChips.innerHTML = '';
        for (const s of subjects) {
          const chip = document.createElement('button');
          chip.type = 'button';
          chip.className = 'chip';
          chip.style.borderLeft = `3px solid ${S.colorForSubject(s)}`;
          chip.textContent = s;
          chip.addEventListener('click', () => {
            el.subjectInput.value = s;
          });
          el.subjectChips.appendChild(chip);
        }
      }

      function validate(subject, minutesStr, dateStr, confidence) {
        if (!subject || !subject.trim()) return 'Subject is required.';
        const minutes = Number(minutesStr);
        if (minutesStr.trim() === '' || !Number.isFinite(minutes)) return 'Minutes is required.';
        if (!Number.isInteger(minutes) || minutes <= 0) return 'Minutes must be a positive whole number.';
        if (minutes > 1440) return "Minutes can't exceed a day (1440).";
        if (!dateStr) return 'Date is required.';
        const picked = S.dateOnly(dateStr);
        const today = S.dateOnly(new Date());
        if (picked > today) return 'Date cannot be in the future.';
        // Defense in depth: the date input's `min` attribute already
        // blocks this in the picker UI, but that's client-side-bypassable
        // (devtools, a crafted value), so re-check here too.
        const firstUseDate = store.getView().firstUseDate;
        if (firstUseDate && picked < S.dateOnly(firstUseDate)) {
          return "Date can't be before you started using StudySprint.";
        }
        if (!(confidence >= 1 && confidence <= 5)) return 'Confidence must be 1-5.';
        return null;
      }

      el.openRecordBtn.addEventListener('click', openForAdd);
      el.cancelEditBtn.addEventListener('click', () => closeModal('record-modal'));

      el.confidenceInput.addEventListener('input', () => {
        el.confidenceValue.textContent = el.confidenceInput.value;
      });

      el.form.addEventListener('submit', (ev) => {
        ev.preventDefault();
        const subject = el.subjectInput.value.trim();
        const minutesStr = el.minutesInput.value;
        const dateStr = el.dateInput.value;
        const confidence = Number(el.confidenceInput.value);

        const error = validate(subject, minutesStr, dateStr, confidence);
        if (error) {
          el.formError.textContent = error;
          return;
        }
        const data = { subject, minutes: Number(minutesStr), date: dateStr, confidence };
        if (editingId) {
          store.updateEntry(editingId, data);
        } else {
          store.addEntry(data);
        }
        closeModal('record-modal');
      });

      el.editGoalBtn.addEventListener('click', () => {
        el.goalInput.value = store.getView().goalHours;
        openModal('goal-modal');
      });
      el.cancelGoalBtn.addEventListener('click', () => closeModal('goal-modal'));
      el.goalForm.addEventListener('submit', (ev) => {
        ev.preventDefault();
        const val = parseFloat(el.goalInput.value);
        if (!Number.isFinite(val) || val <= 0 || val > 168) {
          alert('Enter a valid number of hours (1-168).');
          return;
        }
        store.setGoalHours(val);
        closeModal('goal-modal');
      });

      return { openForEdit };
    },
  };
})();
