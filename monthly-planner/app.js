/* ============================================================
   Monthly Planner — app.js
   Data is saved in the browser's localStorage under STORAGE_KEY, so it
   stays put between visits on the same browser/device. While someone is
   logged in, account.js saves it to their account instead.
   ============================================================ */

const STORAGE_KEY = "monthlyPlannerData_v1";
const MAX_RECENT_COLORS = 8;
const MAX_OCCURRENCES = 200; // safety cap for repeating tasks

const MONTH_NAMES = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December"
];

/* ---------------- Data layer ---------------- */

function defaultData() {
  return {
    // countsAs: "none" | "payment" | "expense" — when not "none", tasks of
    // this type can carry a $ value that rolls into that day's totals.
    taskTypes: [
      { id: uid(), name: "Work", color: "#de6d9c", countsAs: "none" },
      { id: uid(), name: "Personal", color: "#f5a623", countsAs: "none" },
      { id: uid(), name: "Bills", color: "#7b6fd1", countsAs: "none" }
    ],
    // days is keyed by "YYYY-MM-DD"
    // each entry: { tasks: [{id, typeId, text, done, value, repeatId, repeatFrequency}], payment: number, expense: number }
    // "payment"/"expense" here are the manually-typed base amount for the day;
    // valued tasks (see countsAs above) add on top of that — see getDayEffectiveTotals().
    days: {},
    recentColors: [],
    // monthlySavings is keyed by "YYYY-MM" -> a number the user typed in
    monthlySavings: {},
    // width in px of the Task Types/Summary sidebar, adjustable by dragging its edge
    sidebarWidth: 280,
    // seriesEndDates is keyed by repeatId -> the "YYYY-MM-DD" the series is
    // meant to run through. Kept separately from the actual occurrence rows
    // so that deleting a single occurrence (even the last one) doesn't lose
    // track of the series' real end — re-saving any occurrence regenerates
    // the full range and refills anything accidentally deleted.
    seriesEndDates: {},
    // the last task type chosen when adding a task, pre-selected next time
    lastUsedTypeId: null
  };
}

function loadData() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return defaultData();
    const parsed = JSON.parse(raw);
    return fillMissingFields(parsed);
  } catch (e) {
    console.warn("Could not read saved planner data, starting fresh.", e);
    return defaultData();
  }
}

// Fills in fields that planners saved by older versions don't have.
function fillMissingFields(parsed) {
  if (!parsed.taskTypes || !parsed.days) return defaultData();
  if (!parsed.recentColors) parsed.recentColors = [];
  if (!parsed.monthlySavings) parsed.monthlySavings = {};
  if (!parsed.sidebarWidth) parsed.sidebarWidth = 280;
  if (!parsed.seriesEndDates) parsed.seriesEndDates = {};
  if (parsed.lastUsedTypeId === undefined) parsed.lastUsedTypeId = null;
  parsed.taskTypes.forEach((t) => { if (!t.countsAs) t.countsAs = "none"; });
  return parsed;
}

// Set by account.js while someone is logged in.
let accountSave = null;

function saveData() {
  if (accountSave) accountSave();
  else localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
}

// Switches the page to another planner: on log in, on log out, or when a
// newer copy arrives from the account.
function showData(newData) {
  data = fillMissingFields(newData);
  backfillSeriesEndDates();
  closeTaskModal();
  cancelEditTaskType();
  applySidebarWidth(data.sidebarWidth);
  renderTaskTypes();
  renderRecentColors();
  renderCalendar();
}

function uid() {
  if (window.crypto && crypto.randomUUID) return crypto.randomUUID();
  return "id-" + Math.random().toString(36).slice(2) + Date.now();
}

function getDayEntry(dateKey, createIfMissing) {
  let entry = data.days[dateKey];
  if (!entry && createIfMissing) {
    entry = { tasks: [], payment: 0, expense: 0 };
    data.days[dateKey] = entry;
  }
  return entry;
}

/* ---------------- App state ---------------- */

let data = loadData();
backfillSeriesEndDates();
const today = new Date();
let viewYear = today.getFullYear();
let viewMonth = today.getMonth(); // 0-11
let activeModalDateKey = null;
let modalMode = "add"; // "add" | "edit"
let editingTaskId = null;
let editingTypeId = null; // set while the Task Type form is editing an existing type
let modalOpenedAt = 0; // guards against a double-click's 2nd click landing on the overlay and instantly closing it
let deleteOnlyMode = false; // true when the modal is showing only the delete-scope picker (opened via a task's × button), not the full edit form

/* ---------------- Date helpers ---------------- */

function pad2(n) {
  return String(n).padStart(2, "0");
}

function dateKey(year, month, day) {
  return `${year}-${pad2(month + 1)}-${pad2(day)}`;
}

function parseDateKey(key) {
  const [y, m, d] = key.split("-").map(Number);
  return new Date(y, m - 1, d);
}

function todayKey() {
  return dateKey(today.getFullYear(), today.getMonth(), today.getDate());
}

function monthKeyOf(year, month) {
  return `${year}-${pad2(month + 1)}`;
}

// Adds n months to startDate, always measuring from the ORIGINAL day-of-month
// (not the previous occurrence), so a monthly repeat on the 31st goes
// Jan 31 -> Feb 28 -> Mar 31 -> Apr 30 -> ... instead of drifting to the 28th
// forever once a short month clamps it.
function addMonthsFromOriginal(startDate, originalDay, n) {
  const d = new Date(startDate.getFullYear(), startDate.getMonth() + n, 1);
  const lastDayOfTargetMonth = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
  d.setDate(Math.min(originalDay, lastDayOfTargetMonth));
  return d;
}

function generateOccurrenceDates(startKey, frequency, endKey) {
  const start = parseDateKey(startKey);
  const end = parseDateKey(endKey);
  const originalDay = start.getDate();
  const dates = [];

  if (frequency === "monthly") {
    let n = 0;
    let current = start;
    while (current <= end && dates.length < MAX_OCCURRENCES) {
      dates.push(dateKey(current.getFullYear(), current.getMonth(), current.getDate()));
      n += 1;
      current = addMonthsFromOriginal(start, originalDay, n);
    }
    return dates;
  }

  const stepDays = frequency === "weekly" ? 7 : frequency === "biweekly" ? 14 : null;
  if (stepDays === null) return [startKey];

  let current = start;
  while (current <= end && dates.length < MAX_OCCURRENCES) {
    dates.push(dateKey(current.getFullYear(), current.getMonth(), current.getDate()));
    current = new Date(current.getFullYear(), current.getMonth(), current.getDate() + stepDays);
  }
  return dates;
}

// "December 31, 2026" — used by the custom "Ends on" date picker's trigger text.
function formatDateKeyLong(key) {
  if (!key) return "Select date";
  const [y, m, d] = key.split("-").map(Number);
  return `${MONTH_NAMES[m - 1]} ${d}, ${y}`;
}

// Adds n days (n can be negative) to a "YYYY-MM-DD" key.
function addDaysToKey(key, n) {
  const d = parseDateKey(key);
  d.setDate(d.getDate() + n);
  return dateKey(d.getFullYear(), d.getMonth(), d.getDate());
}

// The first occurrence date currently stored for a recurring series (tasks
// sharing repeatId), and the last one as a fallback for series saved before
// seriesEndDates existed. Prefer getSeriesEndDate() for "what's the end
// date" — this derived value is lost as soon as the last occurrence itself
// gets deleted, which is exactly what seriesEndDates avoids.
function getSeriesDateRange(repeatId) {
  const keys = Object.keys(data.days)
    .filter((k) => (data.days[k].tasks || []).some((t) => t.repeatId === repeatId))
    .sort();
  return { start: keys[0], end: keys[keys.length - 1] };
}

// The series' real end date: the one deliberately set (via add, convert-to-
// recurring, or editing the end date), independent of which occurrence rows
// currently exist. Falls back to the last remaining occurrence for legacy
// data that predates seriesEndDates.
function getSeriesEndDate(repeatId) {
  return data.seriesEndDates[repeatId] || getSeriesDateRange(repeatId).end;
}

// One-time migration: backfill seriesEndDates for any series saved before
// it existed, so old data keeps working the same way.
function backfillSeriesEndDates() {
  Object.keys(data.days).forEach((dayKeyStr) => {
    (data.days[dayKeyStr].tasks || []).forEach((t) => {
      if (t.repeatId && !data.seriesEndDates[t.repeatId]) {
        data.seriesEndDates[t.repeatId] = getSeriesDateRange(t.repeatId).end;
      }
    });
  });
}

// Extends or trims a recurring series to a new end date, regenerating
// occurrences from the series' original start date so the same
// weekly/biweekly/monthly pattern (and monthly's day-of-month drift
// handling) is preserved. Occurrences beyond the new end date are removed;
// new ones are added up to it, copying the type/text/value of the series'
// first occurrence. Also records the new end date in seriesEndDates so it
// survives even if its own occurrence row is later deleted.
function updateSeriesEndDate(repeatId, frequency, newEndKey) {
  const { start } = getSeriesDateRange(repeatId);
  if (!start) return;
  const startEntry = data.days[start];
  const refTask = startEntry ? startEntry.tasks.find((t) => t.repeatId === repeatId) : null;
  if (!refTask) return;

  const targetDates = generateOccurrenceDates(start, frequency, newEndKey);
  const targetSet = new Set(targetDates);

  Object.keys(data.days).forEach((dayKeyStr) => {
    const entry = data.days[dayKeyStr];
    if (!entry) return;
    entry.tasks = entry.tasks.filter((t) => t.repeatId !== repeatId || targetSet.has(dayKeyStr));
  });

  targetDates.forEach((key) => {
    const entry = getDayEntry(key, true);
    if (!entry.tasks.some((t) => t.repeatId === repeatId)) {
      entry.tasks.push({
        id: uid(),
        typeId: refTask.typeId,
        text: refTask.text,
        done: false,
        value: refTask.value,
        repeatId,
        repeatFrequency: frequency
      });
    }
  });

  data.seriesEndDates[repeatId] = newEndKey;
  saveData();
}

// Reflects taskRepeatEnd's current value on the visible picker button —
// call this after setting the hidden input's value directly from code.
function updateRepeatEndDisplay() {
  const textEl = document.getElementById("taskRepeatEndText");
  const hiddenInput = document.getElementById("taskRepeatEnd");
  if (textEl && hiddenInput) textEl.textContent = formatDateKeyLong(hiddenInput.value);
}

/* ---------------- Money helpers ---------------- */

function money(n) {
  const num = Number(n) || 0;
  const sign = num < 0 ? "-" : "";
  return `${sign}$${Math.abs(num).toFixed(2)}`;
}

function moneyParen(n) {
  const num = Number(n) || 0;
  return `($${Math.abs(num).toFixed(2)})`;
}

// A day's effective payment/expense = the manually-typed base amount PLUS
// the value of every task that day whose type is flagged to count toward
// Payments or Expenses. This is what feeds the running balance, weekly
// totals, and the monthly summary.
function getDayEffectiveTotals(dayKeyStr) {
  const entry = data.days[dayKeyStr];
  let payment = entry ? Number(entry.payment) || 0 : 0;
  let expense = entry ? Number(entry.expense) || 0 : 0;

  if (entry) {
    entry.tasks.forEach((task) => {
      if (task.value === null || task.value === undefined) return;
      const type = data.taskTypes.find((t) => t.id === task.typeId);
      if (!type) return;
      const val = Number(task.value) || 0;
      if (type.countsAs === "payment") payment += val;
      else if (type.countsAs === "expense") expense += val;
    });
  }

  return { payment, expense };
}

// Running balance = cumulative (payment - expense) across every recorded day,
// in chronological order, up to and including the given date. It carries
// forward day to day and month to month rather than resetting.
function getRunningBalanceUpTo(dayKeyTarget) {
  let sum = 0;
  Object.keys(data.days).sort().forEach((key) => {
    if (key <= dayKeyTarget) {
      const { payment, expense } = getDayEffectiveTotals(key);
      sum += payment - expense;
    }
  });
  return sum;
}

/* ---------------- Rendering: Calendar ---------------- */

function renderCalendar() {
  const grid = document.getElementById("calendarGrid");
  grid.innerHTML = "";

  document.getElementById("monthLabel").textContent =
    `${MONTH_NAMES[viewMonth]} ${viewYear}`;

  const firstWeekday = new Date(viewYear, viewMonth, 1).getDay();
  const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();

  // Build a flat list of slots (null = blank filler, number = day-of-month)
  const slots = [];
  for (let i = 0; i < firstWeekday; i++) slots.push(null);
  for (let d = 1; d <= daysInMonth; d++) slots.push(d);
  while (slots.length % 7 !== 0) slots.push(null);

  // Render week by week so we can append a weekly-total cell after each row
  for (let i = 0; i < slots.length; i += 7) {
    const week = slots.slice(i, i + 7);
    let weekPayment = 0;
    let weekExpense = 0;

    week.forEach((dayNum) => {
      if (dayNum === null) {
        const blank = document.createElement("div");
        blank.className = "day-cell blank";
        grid.appendChild(blank);
        return;
      }
      const key = dateKey(viewYear, viewMonth, dayNum);
      const entry = getDayEntry(key, false);
      const { payment, expense } = getDayEffectiveTotals(key);
      weekPayment += payment;
      weekExpense += expense;
      grid.appendChild(buildDayCell(dayNum, key, entry));
    });

    grid.appendChild(buildWeekTotalCell(weekPayment, weekExpense));
  }

  renderSummary();
  renderUnresolvedTasks();
}

function buildDayCell(day, key, entry) {
  const cell = document.createElement("div");
  cell.className = "day-cell";
  if (key === todayKey()) cell.classList.add("today");
  cell.dataset.date = key;

  // Right-click anywhere on the cell opens "add task"
  cell.addEventListener("contextmenu", (e) => {
    e.preventDefault();
    openTaskModal(key);
  });

  // Double-click also opens "add task" — but not when double-clicking an
  // existing task row or a money input, where it should just mean "two clicks".
  cell.addEventListener("dblclick", (e) => {
    if (e.target.closest(".task-row") || e.target.tagName === "INPUT") return;
    openTaskModal(key);
  });

  const numberRow = document.createElement("div");
  numberRow.className = "day-number-row";
  const numberEl = document.createElement("span");
  numberEl.className = "day-number";
  numberEl.textContent = day;
  numberRow.appendChild(numberEl);
  cell.appendChild(numberRow);

  // --- task list ---
  const taskList = document.createElement("div");
  taskList.className = "task-list";
  const tasks = entry ? entry.tasks : [];
  tasks.forEach((task) => taskList.appendChild(buildTaskRow(key, task)));
  cell.appendChild(taskList);

  // --- money block (payment / expense / balance) ---
  cell.appendChild(buildMoneyBlock(key));

  return cell;
}

// "Task title" normally, or "Task title - $20.00" when it carries a value.
function taskLabel(task) {
  if (task.value === null || task.value === undefined) return task.text;
  return `${task.text} - ${money(task.value)}`;
}

function buildTaskRow(dayKey, task) {
  const type = data.taskTypes.find((t) => t.id === task.typeId);
  const color = type ? type.color : "#999";

  const row = document.createElement("div");
  row.className = "task-row" + (task.done ? " done" : "");

  const dot = document.createElement("button");
  dot.className = "task-dot";
  dot.type = "button";
  dot.style.background = color;
  dot.title = task.done ? "Mark as not done" : "Mark as done";
  dot.addEventListener("click", () => toggleTaskDone(dayKey, task.id));

  const text = document.createElement("span");
  text.className = "task-text";
  text.textContent = taskLabel(task);
  text.title = "Click to view / edit";
  text.addEventListener("click", () => openEditTaskModal(dayKey, task.id));

  row.appendChild(dot);
  row.appendChild(text);

  const del = document.createElement("button");
  del.className = "task-delete";
  del.type = "button";
  del.textContent = "×"; // ×
  del.title = "Delete this task";
  del.addEventListener("click", (e) => {
    e.stopPropagation();
    handleDeleteClick(dayKey, task.id);
  });
  row.appendChild(del);

  return row;
}

// Payment/expense/balance are all read-only, computed straight from that
// day's task entries (see getDayEffectiveTotals / getRunningBalanceUpTo) —
// there's nothing here to type into.
function buildMoneyBlock(dayKey) {
  const block = document.createElement("div");
  block.className = "money-block";

  const { payment, expense } = getDayEffectiveTotals(dayKey);

  const paymentRow = document.createElement("div");
  paymentRow.className = "money-row payment";
  paymentRow.textContent = money(payment);

  const expenseRow = document.createElement("div");
  expenseRow.className = "money-row expense";
  expenseRow.textContent = moneyParen(expense);

  const balanceRow = document.createElement("div");
  balanceRow.className = "money-row balance";
  const balValue = document.createElement("span");
  balValue.className = "balance-value";
  balValue.textContent = money(getRunningBalanceUpTo(dayKey));
  balanceRow.appendChild(balValue);

  block.appendChild(paymentRow);
  block.appendChild(expenseRow);
  block.appendChild(balanceRow);
  return block;
}

// Plain text only (no card/box) — just the week's payment & expense totals,
// sitting in the column to the right of the calendar, one row per week.
function buildWeekTotalCell(weekPayment, weekExpense) {
  const cell = document.createElement("div");
  cell.className = "week-total-cell";

  const spacer = document.createElement("div");
  spacer.style.flex = "1";
  cell.appendChild(spacer);

  const paymentLine = document.createElement("div");
  paymentLine.className = "week-total-line payment";
  paymentLine.textContent = money(weekPayment);

  const expenseLine = document.createElement("div");
  expenseLine.className = "week-total-line expense";
  expenseLine.textContent = moneyParen(weekExpense);

  // Invisible spacer line so payment/expense line up with the day cells'
  // payment/expense rows (which sit above a 3rd balance row).
  const spacerLine = document.createElement("div");
  spacerLine.className = "week-total-line spacer";
  spacerLine.textContent = "0";

  cell.appendChild(paymentLine);
  cell.appendChild(expenseLine);
  cell.appendChild(spacerLine);

  return cell;
}

/* ---------------- Task actions ---------------- */

function toggleTaskDone(dayKey, taskId) {
  const entry = getDayEntry(dayKey, false);
  if (!entry) return;
  const task = entry.tasks.find((t) => t.id === taskId);
  if (!task) return;
  task.done = !task.done;
  saveData();
  renderCalendar();
}

function deleteTask(dayKey, taskId) {
  const entry = getDayEntry(dayKey, false);
  if (!entry) return;
  entry.tasks = entry.tasks.filter((t) => t.id !== taskId);
  saveData();
  renderCalendar();
}

// Called from the × button on a task row. One-off tasks delete immediately,
// same as before. Recurring tasks open the same "just this one / this &
// future / entire series" picker the modal's Delete button uses, without
// opening the full edit form first.
function handleDeleteClick(dayKey, taskId) {
  const entry = getDayEntry(dayKey, false);
  const task = entry ? entry.tasks.find((t) => t.id === taskId) : null;
  if (!task) return;

  if (!task.repeatId) {
    deleteTask(dayKey, taskId);
    return;
  }

  deleteOnlyMode = true;
  modalMode = "edit";
  editingTaskId = taskId;
  activeModalDateKey = dayKey;

  showDeleteScopePanel();

  document.getElementById("taskModal").classList.remove("hidden");
  modalOpenedAt = Date.now();
}

// Deletes every task sharing repeatId. fromDateKeyInclusive === null deletes
// the whole series (past & future); otherwise only occurrences on or after
// that date are removed, leaving earlier ones untouched.
function deleteTaskSeries(repeatId, fromDateKeyInclusive) {
  Object.keys(data.days).forEach((dayKeyStr) => {
    const entry = data.days[dayKeyStr];
    if (!entry) return;
    entry.tasks = entry.tasks.filter((t) => {
      if (t.repeatId !== repeatId) return true;
      if (fromDateKeyInclusive === null) return false;
      return dayKeyStr < fromDateKeyInclusive;
    });
  });
  saveData();
  renderCalendar();
}

/* ---------------- Modal: Add / View & Edit Task ---------------- */

function openTaskModal(dayKey) {
  if (data.taskTypes.length === 0) {
    alert("Add at least one task type on the left first, then you can add tasks.");
    return;
  }
  modalMode = "add";
  editingTaskId = null;
  activeModalDateKey = dayKey;
  deleteOnlyMode = false;
  const [y, m, d] = dayKey.split("-").map(Number);
  document.getElementById("modalDateLabel").textContent =
    `Add a task — ${MONTH_NAMES[m - 1]} ${d}, ${y}`;

  // Default to whichever type was used last time a task was added, if it
  // still exists — otherwise fall back to the first type in the list.
  const defaultTypeId = data.taskTypes.some((t) => t.id === data.lastUsedTypeId)
    ? data.lastUsedTypeId
    : null;
  populateTaskTypeSelect(defaultTypeId);
  document.getElementById("taskText").value = "";
  document.getElementById("taskValue").value = "";
  updateValueFieldVisibility();

  document.getElementById("repeatSection").classList.remove("hidden");
  const repeatSelect = document.getElementById("taskRepeat");
  repeatSelect.disabled = false;
  repeatSelect.value = "none";
  document.getElementById("repeatEndWrap").classList.add("hidden");
  const repeatEndInput = document.getElementById("taskRepeatEnd");
  repeatEndInput.value = "";
  repeatEndInput.min = dayKey;
  repeatEndInput.required = false;
  updateRepeatEndDisplay();

  document.getElementById("deleteTaskBtn").classList.add("hidden");
  document.getElementById("submitTaskBtn").textContent = "Add Task";
  showTaskModalMainActions();

  document.getElementById("taskModal").classList.remove("hidden");
  modalOpenedAt = Date.now();
  document.getElementById("taskText").focus();
}

function openEditTaskModal(dayKey, taskId) {
  const entry = getDayEntry(dayKey, false);
  const task = entry ? entry.tasks.find((t) => t.id === taskId) : null;
  if (!task) return;

  modalMode = "edit";
  editingTaskId = taskId;
  activeModalDateKey = dayKey;
  deleteOnlyMode = false;
  const [y, m, d] = dayKey.split("-").map(Number);
  document.getElementById("modalDateLabel").textContent =
    `Edit task — ${MONTH_NAMES[m - 1]} ${d}, ${y}`;

  populateTaskTypeSelect(task.typeId);
  document.getElementById("taskText").value = task.text;
  document.getElementById("taskValue").value =
    task.value === null || task.value === undefined ? "" : task.value;
  updateValueFieldVisibility();

  const repeatSelect = document.getElementById("taskRepeat");
  const repeatEndInput = document.getElementById("taskRepeatEnd");
  if (task.repeatId) {
    // Already part of a series — frequency is fixed here (use Delete's
    // "this & future" / "entire series" options to change that), but the
    // end date can still be moved earlier or later.
    document.getElementById("repeatSection").classList.remove("hidden");
    repeatSelect.value = task.repeatFrequency;
    repeatSelect.disabled = true;
    document.getElementById("repeatEndWrap").classList.remove("hidden");
    const { start } = getSeriesDateRange(task.repeatId);
    repeatEndInput.value = getSeriesEndDate(task.repeatId) || dayKey;
    repeatEndInput.min = start || dayKey;
    repeatEndInput.required = true;
    updateRepeatEndDisplay();
  } else {
    // Not recurring yet — offer to turn it into a repeating task.
    document.getElementById("repeatSection").classList.remove("hidden");
    repeatSelect.disabled = false;
    repeatSelect.value = "none";
    document.getElementById("repeatEndWrap").classList.add("hidden");
    repeatEndInput.value = "";
    repeatEndInput.min = dayKey;
    repeatEndInput.required = false;
    updateRepeatEndDisplay();
  }

  document.getElementById("deleteTaskBtn").classList.remove("hidden");
  document.getElementById("submitTaskBtn").textContent = "Save Changes";
  showTaskModalMainActions();

  document.getElementById("taskModal").classList.remove("hidden");
  modalOpenedAt = Date.now();
  document.getElementById("taskText").focus();
}

// Resets the modal back to showing the title, form fields, and
// Delete/Cancel/Save, hiding the delete-scope picker.
function showTaskModalMainActions() {
  document.getElementById("modalDateLabel").classList.remove("hidden");
  document.getElementById("modalFormFields").classList.remove("hidden");
  document.getElementById("taskModalMainActions").classList.remove("hidden");
  document.getElementById("deleteScopeActions").classList.add("hidden");
}

// Shows only the "This task repeats. Delete:" picker — hides the title and
// all form fields so nothing else is visible while choosing delete scope.
function showDeleteScopePanel() {
  document.getElementById("modalDateLabel").classList.add("hidden");
  document.getElementById("modalFormFields").classList.add("hidden");
  document.getElementById("taskModalMainActions").classList.add("hidden");
  document.getElementById("deleteScopeActions").classList.remove("hidden");
}

function closeTaskModal() {
  activeModalDateKey = null;
  editingTaskId = null;
  modalMode = "add";
  deleteOnlyMode = false;
  document.getElementById("taskModal").classList.add("hidden");
}

function populateTaskTypeSelect(selectedTypeId) {
  const select = document.getElementById("taskTypeSelect");
  select.innerHTML = "";

  // If we're editing a task whose type was since removed, keep it selectable
  // so saving doesn't silently reassign it to whatever type happens to be first.
  if (selectedTypeId && !data.taskTypes.some((t) => t.id === selectedTypeId)) {
    const orphanOpt = document.createElement("option");
    orphanOpt.value = selectedTypeId;
    orphanOpt.textContent = "Unknown type (removed)";
    select.appendChild(orphanOpt);
  }

  data.taskTypes.forEach((type) => {
    const opt = document.createElement("option");
    opt.value = type.id;
    opt.textContent = type.name;
    select.appendChild(opt);
  });

  if (selectedTypeId) select.value = selectedTypeId;
}

// Shows/hides the "Value ($)" field based on whether the currently selected
// task type is flagged to count toward Payments or Expenses. Clears the
// field whenever it hides, so a stale amount from a previous type can't
// sneak through on submit.
function updateValueFieldVisibility() {
  const typeId = document.getElementById("taskTypeSelect").value;
  const type = data.taskTypes.find((t) => t.id === typeId);
  const show = !!(type && type.countsAs && type.countsAs !== "none");
  document.getElementById("taskValueWrap").classList.toggle("hidden", !show);
  if (!show) document.getElementById("taskValue").value = "";
  return show;
}

/* ---------------- Task Types (sidebar) ---------------- */

function renderTaskTypes() {
  const list = document.getElementById("taskTypeList");
  list.innerHTML = "";

  if (data.taskTypes.length === 0) {
    const empty = document.createElement("li");
    empty.className = "empty-note";
    empty.textContent = "No task types yet — add one above.";
    list.appendChild(empty);
    return;
  }

  data.taskTypes.forEach((type) => {
    const li = document.createElement("li");

    const dot = document.createElement("span");
    dot.className = "type-dot";
    dot.style.background = type.color;

    const name = document.createElement("span");
    name.className = "type-name";
    name.textContent = type.name;
    name.title = "Click to edit this type";
    name.addEventListener("click", () => startEditTaskType(type.id));

    li.appendChild(dot);
    li.appendChild(name);

    if (type.countsAs === "payment" || type.countsAs === "expense") {
      const tag = document.createElement("span");
      tag.className = `type-tag ${type.countsAs}`;
      tag.textContent = type.countsAs === "payment" ? "Payments" : "Expenses";
      li.appendChild(tag);
    }

    const del = document.createElement("button");
    del.className = "type-delete";
    del.type = "button";
    del.textContent = "Remove";
    del.addEventListener("click", () => deleteTaskType(type.id));
    li.appendChild(del);

    list.appendChild(li);
  });
}

function addTaskType(name, color, countsAs) {
  data.taskTypes.push({ id: uid(), name, color, countsAs: countsAs || "none" });
  recordRecentColor(color);
  saveData();
  renderTaskTypes();
}

function startEditTaskType(typeId) {
  const type = data.taskTypes.find((t) => t.id === typeId);
  if (!type) return;

  editingTypeId = typeId;
  document.getElementById("taskTypeName").value = type.name;
  document.getElementById("taskTypeColor").value = type.color;
  document.getElementById("taskTypeColorHex").value = type.color;
  document.getElementById("taskTypeColorHex").classList.remove("invalid");
  document.getElementById("taskTypeCountsAs").value = type.countsAs || "none";

  document.getElementById("taskTypeSubmitBtn").textContent = "Save";
  document.getElementById("cancelTypeEditBtn").classList.remove("hidden");
  document.getElementById("taskTypeName").focus();
}

function cancelEditTaskType() {
  editingTypeId = null;
  document.getElementById("taskTypeForm").reset();
  document.getElementById("taskTypeCountsAs").value = "none";
  document.getElementById("taskTypeSubmitBtn").textContent = "Add";
  document.getElementById("cancelTypeEditBtn").classList.add("hidden");
}

function deleteTaskType(typeId) {
  const type = data.taskTypes.find((t) => t.id === typeId);
  if (!type) return;
  const confirmed = confirm(
    `Remove the "${type.name}" task type? Existing tasks using it will stay on the calendar (shown in gray).`
  );
  if (!confirmed) return;
  data.taskTypes = data.taskTypes.filter((t) => t.id !== typeId);
  saveData();
  renderTaskTypes();
  renderCalendar();
}

/* ---------------- Recently used colors + hex input ---------------- */

function normalizeHex(value) {
  if (!value) return null;
  let v = value.trim();
  if (!v.startsWith("#")) v = "#" + v;
  if (/^#[0-9A-Fa-f]{3}$/.test(v)) {
    v = "#" + v.slice(1).split("").map((c) => c + c).join("");
  }
  if (/^#[0-9A-Fa-f]{6}$/.test(v)) return v.toLowerCase();
  return null;
}

function recordRecentColor(color) {
  const normalized = normalizeHex(color) || color;
  data.recentColors = data.recentColors.filter(
    (c) => c.toLowerCase() !== normalized.toLowerCase()
  );
  data.recentColors.unshift(normalized);
  if (data.recentColors.length > MAX_RECENT_COLORS) {
    data.recentColors.length = MAX_RECENT_COLORS;
  }
  saveData();
}

function renderRecentColors() {
  const row = document.getElementById("recentColorsRow");
  row.innerHTML = "";
  if (!data.recentColors || data.recentColors.length === 0) {
    row.classList.add("hidden");
    return;
  }
  row.classList.remove("hidden");

  const label = document.createElement("span");
  label.className = "recent-label";
  label.textContent = "Recent:";
  row.appendChild(label);

  data.recentColors.forEach((color) => {
    const swatch = document.createElement("button");
    swatch.type = "button";
    swatch.className = "recent-swatch";
    swatch.style.background = color;
    swatch.title = color;
    swatch.addEventListener("click", () => {
      document.getElementById("taskTypeColor").value = color;
      document.getElementById("taskTypeColorHex").value = color;
      document.getElementById("taskTypeColorHex").classList.remove("invalid");
    });
    row.appendChild(swatch);
  });
}

/* ---------------- Monthly summary (sidebar) ---------------- */

// Sum of every month's Savings entry from the beginning up to and including
// (year, month) — the counterpart to getRunningBalanceUpTo() for savings.
function getCumulativeSavingsThroughMonth(year, month) {
  const targetKey = monthKeyOf(year, month);
  let sum = 0;
  Object.keys(data.monthlySavings).forEach((mk) => {
    if (mk <= targetKey) sum += Number(data.monthlySavings[mk]) || 0;
  });
  return sum;
}

function renderSummary() {
  const prefix = `${viewYear}-${pad2(viewMonth + 1)}-`;
  let totalPayment = 0;
  let totalExpense = 0;

  Object.keys(data.days).forEach((key) => {
    if (!key.startsWith(prefix)) return;
    const { payment, expense } = getDayEffectiveTotals(key);
    totalPayment += payment;
    totalExpense += expense;
  });

  const monthKey = monthKeyOf(viewYear, viewMonth);
  const savings = Number(data.monthlySavings[monthKey]) || 0;

  // Balance Forward carries on month to month: it's the running balance
  // through the last day of this month, minus every Savings entry up to
  // and including this month — so day 1 of next month picks up right where
  // this month left off, rather than starting back at zero.
  const lastDayOfMonth = new Date(viewYear, viewMonth + 1, 0).getDate();
  const throughKey = dateKey(viewYear, viewMonth, lastDayOfMonth);
  const balanceForward = getRunningBalanceUpTo(throughKey) - getCumulativeSavingsThroughMonth(viewYear, viewMonth);

  document.getElementById("summaryPayment").textContent = money(totalPayment);
  document.getElementById("summaryExpense").textContent = moneyParen(totalExpense);
  document.getElementById("summarySavingsInput").value = savings ? savings : "";
  document.getElementById("summaryBalance").textContent = money(balanceForward);
}

/* ---------------- Unresolved tasks (sidebar) ---------------- */

function renderUnresolvedTasks() {
  const list = document.getElementById("unresolvedTaskList");
  list.innerHTML = "";

  const prefix = `${viewYear}-${pad2(viewMonth + 1)}-`;
  const rows = [];

  Object.keys(data.days).sort().forEach((dayKeyStr) => {
    if (!dayKeyStr.startsWith(prefix)) return;
    const entry = data.days[dayKeyStr];
    entry.tasks.forEach((task) => {
      if (task.done) return;
      const type = data.taskTypes.find((t) => t.id === task.typeId);
      if (type && type.countsAs === "payment") return; // payment tasks aren't to-dos
      rows.push({ dayKeyStr, task });
    });
  });

  if (rows.length === 0) {
    const empty = document.createElement("li");
    empty.className = "empty-note";
    empty.textContent = "Nothing outstanding this month.";
    list.appendChild(empty);
    return;
  }

  rows.forEach(({ dayKeyStr, task }) => {
    list.appendChild(buildUnresolvedRow(dayKeyStr, task));
  });
}

function buildUnresolvedRow(dayKeyStr, task) {
  const type = data.taskTypes.find((t) => t.id === task.typeId);
  const color = type ? type.color : "#999";
  const day = Number(dayKeyStr.split("-")[2]);

  const row = document.createElement("li");
  row.className = "unresolved-row";

  const dot = document.createElement("button");
  dot.className = "task-dot";
  dot.type = "button";
  dot.style.background = color;
  dot.title = "Mark as done";
  dot.addEventListener("click", () => toggleTaskDone(dayKeyStr, task.id));

  const dateLabel = document.createElement("span");
  dateLabel.className = "unresolved-date";
  dateLabel.textContent = `${MONTH_NAMES[viewMonth].slice(0, 3)} ${day}`;

  const text = document.createElement("span");
  text.className = "unresolved-text";
  text.textContent = taskLabel(task);
  text.title = "Click to view / edit";
  text.addEventListener("click", () => openEditTaskModal(dayKeyStr, task.id));

  row.appendChild(dot);
  row.appendChild(dateLabel);
  row.appendChild(text);
  return row;
}

/* ---------------- Month navigation ---------------- */

function goToMonth(delta) {
  viewMonth += delta;
  if (viewMonth < 0) { viewMonth = 11; viewYear--; }
  if (viewMonth > 11) { viewMonth = 0; viewYear++; }
  renderCalendar();
}

function goToToday() {
  viewYear = today.getFullYear();
  viewMonth = today.getMonth();
  renderCalendar();
}

/* ---------------- Wire up events ---------------- */

document.getElementById("prevMonth").addEventListener("click", () => goToMonth(-1));
document.getElementById("nextMonth").addEventListener("click", () => goToMonth(1));
document.getElementById("todayBtn").addEventListener("click", goToToday);

document.getElementById("taskTypeForm").addEventListener("submit", (e) => {
  e.preventDefault();
  const nameInput = document.getElementById("taskTypeName");
  const colorInput = document.getElementById("taskTypeColor");
  const countsAs = document.getElementById("taskTypeCountsAs").value;
  const name = nameInput.value.trim();
  if (!name) return;

  if (editingTypeId) {
    const type = data.taskTypes.find((t) => t.id === editingTypeId);
    if (type) {
      type.name = name;
      type.color = colorInput.value;
      type.countsAs = countsAs;
      recordRecentColor(colorInput.value);
      saveData();
      renderTaskTypes();
      renderCalendar(); // task labels/totals may depend on the type that changed
    }
    cancelEditTaskType();
    renderRecentColors();
    return;
  }

  addTaskType(name, colorInput.value, countsAs);
  nameInput.value = "";
  document.getElementById("taskTypeCountsAs").value = "none";
  renderRecentColors();
});

document.getElementById("cancelTypeEditBtn").addEventListener("click", cancelEditTaskType);

// Keep the native color picker and the hex text field in sync
document.getElementById("taskTypeColor").addEventListener("input", (e) => {
  document.getElementById("taskTypeColorHex").value = e.target.value;
  document.getElementById("taskTypeColorHex").classList.remove("invalid");
});

document.getElementById("taskTypeColorHex").addEventListener("input", (e) => {
  const normalized = normalizeHex(e.target.value);
  if (normalized) {
    document.getElementById("taskTypeColor").value = normalized;
    e.target.classList.remove("invalid");
  } else if (e.target.value.trim() !== "") {
    e.target.classList.add("invalid");
  } else {
    e.target.classList.remove("invalid");
  }
});

document.getElementById("taskRepeat").addEventListener("change", (e) => {
  const show = e.target.value !== "none";
  document.getElementById("repeatEndWrap").classList.toggle("hidden", !show);
  const repeatEndInput = document.getElementById("taskRepeatEnd");
  repeatEndInput.required = show;

  // Default the end date to Dec 31 of the task's year, unless the user has
  // already typed one in. They can still change it to anything they like.
  if (show && !repeatEndInput.value && activeModalDateKey) {
    const taskYear = Number(activeModalDateKey.split("-")[0]);
    repeatEndInput.value = `${taskYear}-12-31`;
  }
  updateRepeatEndDisplay();
});

document.getElementById("taskTypeSelect").addEventListener("change", updateValueFieldVisibility);

document.getElementById("addTaskForm").addEventListener("submit", (e) => {
  e.preventDefault();
  if (!activeModalDateKey) return;

  const typeId = document.getElementById("taskTypeSelect").value;
  const text = document.getElementById("taskText").value.trim();
  if (!text) return;

  // Only a type flagged as Payments/Expenses can carry a value; an empty
  // box means "no amount for this task" even if the type counts toward totals.
  const selectedType = data.taskTypes.find((t) => t.id === typeId);
  const countsToward = selectedType && selectedType.countsAs !== "none";
  const rawValue = document.getElementById("taskValue").value.trim();
  const value = countsToward && rawValue !== "" ? (parseFloat(rawValue) || 0) : null;

  if (modalMode === "edit") {
    const entry = getDayEntry(activeModalDateKey, false);
    const task = entry ? entry.tasks.find((t) => t.id === editingTaskId) : null;
    if (!task) { closeTaskModal(); renderCalendar(); return; }

    if (task.repeatId) {
      // Type/text/value describe the recurring task as a whole, so a change
      // here applies to every occurrence in the series, not just this date.
      Object.keys(data.days).forEach((dayKeyStr) => {
        (data.days[dayKeyStr].tasks || []).forEach((t) => {
          if (t.repeatId === task.repeatId) {
            t.typeId = typeId;
            t.text = text;
            t.value = value;
          }
        });
      });

      // Frequency is locked, but the end date can be moved earlier (trims
      // future occurrences) or later (adds more, matching the series'
      // original pattern). Always reconcile the full range — this also
      // refills any occurrence accidentally removed with "Just this one",
      // as long as it wasn't past-the-end trimmed on purpose.
      const newEnd = document.getElementById("taskRepeatEnd").value;
      const { start: seriesStart } = getSeriesDateRange(task.repeatId);
      const validated = resolveOccurrenceDates(seriesStart, task.repeatFrequency, newEnd);
      if (validated === null) return; // validation failed, alert already shown
      updateSeriesEndDate(task.repeatId, task.repeatFrequency, newEnd);
    } else {
      task.typeId = typeId;
      task.text = text;
      task.value = value;

      // Not recurring yet — if the user picked a frequency, turn it into a
      // series starting from this task's own date (this occurrence stays as-is).
      const repeatSectionVisible = !document.getElementById("repeatSection").classList.contains("hidden");
      if (repeatSectionVisible) {
        const frequency = document.getElementById("taskRepeat").value;
        if (frequency !== "none") {
          const repeatEnd = document.getElementById("taskRepeatEnd").value;
          const occurrenceDates = resolveOccurrenceDates(activeModalDateKey, frequency, repeatEnd);
          if (occurrenceDates === null) return; // validation failed, alert already shown

          const repeatId = uid();
          task.repeatId = repeatId;
          task.repeatFrequency = frequency;
          data.seriesEndDates[repeatId] = repeatEnd;
          occurrenceDates.slice(1).forEach((key) => { // [0] is this task's own date
            const futureEntry = getDayEntry(key, true);
            futureEntry.tasks.push({
              id: uid(),
              typeId,
              text,
              done: false,
              value,
              repeatId,
              repeatFrequency: frequency
            });
          });
        }
      }
    }

    saveData();
    closeTaskModal();
    renderCalendar();
    return;
  }

  // modalMode === "add"
  const frequency = document.getElementById("taskRepeat").value;
  const repeatEnd = document.getElementById("taskRepeatEnd").value;
  const occurrenceDates = resolveOccurrenceDates(activeModalDateKey, frequency, repeatEnd);
  if (occurrenceDates === null) return; // validation failed, alert already shown

  const repeatId = occurrenceDates.length > 1 ? uid() : null;
  if (repeatId) data.seriesEndDates[repeatId] = repeatEnd;
  occurrenceDates.forEach((key) => {
    const entry = getDayEntry(key, true);
    entry.tasks.push({
      id: uid(),
      typeId,
      text,
      done: false,
      value, // copied to every occurrence when the task repeats
      repeatId,
      repeatFrequency: repeatId ? frequency : null
    });
  });

  data.lastUsedTypeId = typeId;
  saveData();
  closeTaskModal();
  renderCalendar();
});

// Shared by "add" and "edit -> make recurring": turns a frequency + end date
// into a list of occurrence date keys (starting with startKey itself), or
// returns null (after alerting) if the input isn't valid yet.
function resolveOccurrenceDates(startKey, frequency, repeatEnd) {
  if (frequency === "none") return [startKey];
  if (!repeatEnd) {
    alert("Please choose an end date for the repeating task.");
    return null;
  }
  if (repeatEnd < startKey) {
    alert("The end date must be on or after the task's start date.");
    return null;
  }
  return generateOccurrenceDates(startKey, frequency, repeatEnd);
}

document.getElementById("deleteTaskBtn").addEventListener("click", () => {
  if (modalMode !== "edit" || !activeModalDateKey || !editingTaskId) return;

  const entry = getDayEntry(activeModalDateKey, false);
  const task = entry ? entry.tasks.find((t) => t.id === editingTaskId) : null;
  if (!task) return;

  if (!task.repeatId) {
    // One-off task — nothing to choose, just delete it.
    deleteTask(activeModalDateKey, editingTaskId); // also calls renderCalendar()
    closeTaskModal();
    return;
  }

  // Recurring — ask which occurrences to remove.
  showDeleteScopePanel();
});

document.getElementById("deleteJustThisBtn").addEventListener("click", () => {
  if (!activeModalDateKey || !editingTaskId) return;
  deleteTask(activeModalDateKey, editingTaskId);
  closeTaskModal();
});

document.getElementById("deleteFutureBtn").addEventListener("click", () => {
  const entry = getDayEntry(activeModalDateKey, false);
  const task = entry ? entry.tasks.find((t) => t.id === editingTaskId) : null;
  if (!task || !task.repeatId) return;
  deleteTaskSeries(task.repeatId, activeModalDateKey);
  // This is a deliberate trim, not an accident — shrink the series' real
  // end date too, so re-saving an earlier occurrence later doesn't bring
  // the just-deleted future ones back.
  data.seriesEndDates[task.repeatId] = addDaysToKey(activeModalDateKey, -1);
  saveData();
  closeTaskModal();
});

document.getElementById("deleteAllSeriesBtn").addEventListener("click", () => {
  const entry = getDayEntry(activeModalDateKey, false);
  const task = entry ? entry.tasks.find((t) => t.id === editingTaskId) : null;
  if (!task || !task.repeatId) return;
  deleteTaskSeries(task.repeatId, null);
  delete data.seriesEndDates[task.repeatId];
  saveData();
  closeTaskModal();
});

document.getElementById("deleteScopeCancelBtn").addEventListener("click", () => {
  // Opened straight from a task's × button (no edit form was ever populated)
  // — going "back" would land on a blank/misleading form, so just close.
  if (deleteOnlyMode) {
    closeTaskModal();
  } else {
    showTaskModalMainActions();
  }
});

document.getElementById("summarySavingsInput").addEventListener("change", (e) => {
  const val = parseFloat(e.target.value);
  const monthKey = monthKeyOf(viewYear, viewMonth);
  if (isNaN(val) || val === 0) {
    delete data.monthlySavings[monthKey];
  } else {
    data.monthlySavings[monthKey] = val;
  }
  saveData();
  renderSummary();
});

document.getElementById("cancelTaskBtn").addEventListener("click", closeTaskModal);

document.getElementById("taskModal").addEventListener("click", (e) => {
  // Ignore backdrop clicks in the first moment after opening — otherwise the
  // 2nd click of a double-click (which opened this modal) lands on the
  // now-covering overlay and instantly closes what it just opened.
  if (e.target.id === "taskModal" && Date.now() - modalOpenedAt > 300) {
    closeTaskModal();
  }
});

document.addEventListener("keydown", (e) => {
  if (e.key === "Escape") closeTaskModal();
});

/* ---------------- Sidebar resizer ---------------- */

const SIDEBAR_MIN_WIDTH = 200;
const SIDEBAR_MAX_WIDTH = 520;

function applySidebarWidth(px) {
  document.querySelector(".sidebar").style.width = `${px}px`;
}

(function setUpSidebarResizer() {
  const resizer = document.getElementById("sidebarResizer");
  const sidebar = document.querySelector(".sidebar");
  let startX = 0;
  let startWidth = 0;
  let dragging = false;

  applySidebarWidth(data.sidebarWidth || 280);

  resizer.addEventListener("pointerdown", (e) => {
    dragging = true;
    startX = e.clientX;
    startWidth = sidebar.getBoundingClientRect().width;
    resizer.classList.add("resizing");
    resizer.setPointerCapture(e.pointerId);
    document.body.style.userSelect = "none";
  });

  resizer.addEventListener("pointermove", (e) => {
    if (!dragging) return;
    const proposed = startWidth + (e.clientX - startX);
    const clamped = Math.min(SIDEBAR_MAX_WIDTH, Math.max(SIDEBAR_MIN_WIDTH, proposed));
    applySidebarWidth(clamped);
  });

  function endDrag(e) {
    if (!dragging) return;
    dragging = false;
    resizer.classList.remove("resizing");
    document.body.style.userSelect = "";
    data.sidebarWidth = Math.round(sidebar.getBoundingClientRect().width);
    saveData();
  }

  resizer.addEventListener("pointerup", endDrag);
  resizer.addEventListener("pointercancel", endDrag);
})();

/* ---------------- "Ends on" date picker ----------------
   A small custom calendar dropdown standing in for a native <input
   type="date">, so it can open to the CURRENT month with today outlined
   but not selected — leaving whatever end date was already chosen (e.g.
   the end-of-year default) untouched until a day is actually clicked. */
(function setUpRepeatEndDatePicker() {
  const hiddenInput = document.getElementById("taskRepeatEnd");
  const trigger = document.getElementById("taskRepeatEndDisplay");
  const panel = document.getElementById("repeatEndCalendarPanel");
  const label = document.getElementById("repeatEndPanelLabel");
  const grid = document.getElementById("repeatEndCalendarGrid");
  const prevBtn = document.getElementById("repeatEndPrevMonth");
  const nextBtn = document.getElementById("repeatEndNextMonth");

  let panelYear = today.getFullYear();
  let panelMonth = today.getMonth();

  function renderPanel() {
    label.textContent = `${MONTH_NAMES[panelMonth]} ${panelYear}`;
    grid.innerHTML = "";

    const firstWeekday = new Date(panelYear, panelMonth, 1).getDay();
    const daysInMonth = new Date(panelYear, panelMonth + 1, 0).getDate();
    const minKey = hiddenInput.min || "";
    const todayKeyStr = todayKey();
    const selectedKey = hiddenInput.value;

    for (let i = 0; i < firstWeekday; i++) {
      const blank = document.createElement("span");
      blank.className = "date-picker-day blank";
      grid.appendChild(blank);
    }

    for (let d = 1; d <= daysInMonth; d++) {
      const key = dateKey(panelYear, panelMonth, d);
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "date-picker-day";
      btn.textContent = d;

      if (key === todayKeyStr) btn.classList.add("is-today");
      if (key === selectedKey) btn.classList.add("is-selected");

      if (minKey && key < minKey) {
        btn.classList.add("is-disabled");
        btn.disabled = true;
      } else {
        btn.addEventListener("click", () => {
          hiddenInput.value = key;
          updateRepeatEndDisplay();
          closePanel();
        });
      }

      grid.appendChild(btn);
    }
  }

  function openPanel() {
    // Always reset to today's month on open — the point is to show "now",
    // not wherever a previous browsing session left off.
    panelYear = today.getFullYear();
    panelMonth = today.getMonth();
    renderPanel();
    panel.classList.remove("hidden");
  }

  function closePanel() {
    panel.classList.add("hidden");
  }

  trigger.addEventListener("click", (e) => {
    e.stopPropagation();
    if (panel.classList.contains("hidden")) openPanel();
    else closePanel();
  });

  prevBtn.addEventListener("click", (e) => {
    e.stopPropagation();
    panelMonth -= 1;
    if (panelMonth < 0) { panelMonth = 11; panelYear -= 1; }
    renderPanel();
  });

  nextBtn.addEventListener("click", (e) => {
    e.stopPropagation();
    panelMonth += 1;
    if (panelMonth > 11) { panelMonth = 0; panelYear += 1; }
    renderPanel();
  });

  document.addEventListener("click", (e) => {
    if (!panel.classList.contains("hidden") && !panel.contains(e.target) && e.target !== trigger) {
      closePanel();
    }
  });

  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && !panel.classList.contains("hidden")) closePanel();
  });
})();

/* ---------------- Initial render ---------------- */

renderTaskTypes();
renderRecentColors();
renderCalendar();
