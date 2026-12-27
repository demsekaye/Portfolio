/* ============================================================
   Monthly Planner — account.js
   Log in, and saving the planner to the account while logged in.
   The account is the same one the Nursing page uses, so logging in or out
   on one page does the same on the other.

   The publishable key is meant to be public. Each account can reach only its
   own planner because of the Row Level Security rules in Supabase.
   ============================================================ */
(function () {
  const SUPABASE_URL = "https://bxarmlehblucugrzjyah.supabase.co";
  const SUPABASE_KEY = "sb_publishable_bYVMvk8O8IHufpcv5rMWFA_dHITpmpQ";
  const SAVE_DELAY = 500;
  const RETRY_DELAY = 10000;

  // This browser's copy of the account's planner. It lets the planner open
  // right away, and keeps changes that have not reached the account yet.
  // It is removed on log out.
  const COPY_KEY = "monthlyPlannerAccount_v1";
  const NOT_NOW_KEY = "monthlyPlannerNotNow";

  const $ = (id) => document.getElementById(id);
  const client = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY);

  // The logged-in planner, or null while logged out:
  //   userId      whose planner it is
  //   version     id of the last save this page knows about (null: never saved)
  //   dirty       has changes that are not in the account yet
  //   attempt     id of the last save that was sent, answered or not
  //   takesLocal  includes the tasks made while logged out, so that copy is
  //               removed once this one is safely in the account
  let account = null;
  let saveTimer = null;
  let saving = null;

  /* ---------------- This browser's copy ---------------- */

  function readCopy() {
    try {
      return JSON.parse(localStorage.getItem(COPY_KEY));
    } catch (e) {
      return null;
    }
  }

  function writeCopy() {
    localStorage.setItem(COPY_KEY, JSON.stringify({ ...account, data }));
  }

  /* ---------------- Messages ---------------- */

  function status(text) {
    $("saveStatus").textContent = text;
  }

  function notice(text, canAdd) {
    $("accountNoticeText").textContent = text;
    $("noticeAddBtn").classList.toggle("hidden", !canAdd);
    $("noticeCloseBtn").textContent = canAdd ? "Not now" : "Close";
    $("accountNotice").classList.remove("hidden");
  }

  function hideNotice() {
    $("accountNotice").classList.add("hidden");
  }

  /* ---------------- Saving ---------------- */

  function markChanged() {
    account.dirty = true;
    writeCopy();
    status("Saving...");
    scheduleSave(SAVE_DELAY);
  }

  function scheduleSave(delay) {
    clearTimeout(saveTimer);
    saveTimer = setTimeout(save, delay);
  }

  // Sends changes to the account, one save at a time.
  // Resolves to true when everything is saved.
  function save() {
    clearTimeout(saveTimer);
    if (!saving) saving = sendChanges().finally(() => { saving = null; });
    return saving;
  }

  async function sendChanges() {
    const current = account;
    while (current && current === account && current.dirty) {
      const version = crypto.randomUUID();
      const lastAttempt = current.attempt;
      const snapshot = JSON.stringify(data);
      current.attempt = version;
      writeCopy();
      try {
        const saved = await writeRow(current, version, JSON.parse(snapshot));
        if (current !== account) return false;
        if (!saved) {
          const row = await readRow(current.userId);
          if (current !== account) return false;
          if (row && row.version === lastAttempt) {
            // That save did arrive; only its answer was lost. Save on top of it.
            current.version = row.version;
            continue;
          } else if (row) {
            useRow(row);
            notice("This planner was changed on another device, so the latest version is showing. Your last change here was not saved.");
            offerLocalTasks();
            return true;
          } else {
            current.version = null;
            continue;
          }
        }
      } catch (error) {
        if (current !== account) return false;
        console.warn("Could not save the planner to the account.", error);
        status("Not saved yet. Trying again soon.");
        scheduleSave(RETRY_DELAY);
        return false;
      }
      current.version = version;
      if (current.takesLocal) {
        localStorage.removeItem(STORAGE_KEY);
        current.takesLocal = false;
      }
      current.dirty = JSON.stringify(data) !== snapshot;
      writeCopy();
    }
    if (current && current === account) status("Saved to your account");
    return true;
  }

  // Resolves to false when the account holds a version this page hasn't seen.
  async function writeRow(current, version, planner) {
    const table = client.from("planner_data");
    if (current.version === null) {
      const { error } = await table.insert({ user_id: current.userId, data: planner, version });
      if (error && error.code === "23505") return false; // already has a planner
      if (error) throw error;
      return true;
    }
    const { data: rows, error } = await table
      .update({ data: planner, version, updated_at: new Date().toISOString() })
      .eq("user_id", current.userId)
      .eq("version", current.version)
      .select("version");
    if (error) throw error;
    return rows.length === 1;
  }

  async function readRow(userId) {
    const { data: row, error } = await client
      .from("planner_data")
      .select("data, version")
      .eq("user_id", userId)
      .maybeSingle();
    if (error) throw error;
    return row;
  }

  function useRow(row) {
    account.version = row.version;
    account.dirty = false;
    account.takesLocal = false;
    showData(row.data);
    writeCopy();
    status("Saved to your account");
  }

  /* ---------------- Tasks made while logged out ---------------- */

  function countTasks(planner) {
    return Object.values(planner.days).reduce((sum, day) => sum + (day.tasks || []).length, 0);
  }

  function offerLocalTasks() {
    if (sessionStorage.getItem(NOT_NOW_KEY)) return;
    const count = countTasks(loadData());
    if (count === 0) return;
    notice(`${count === 1 ? "1 task" : `${count} tasks`} added on this browser while logged out ${count === 1 ? "is" : "are"} not in your account.`, true);
  }

  function addLocalTasks() {
    const local = loadData();
    const typeIds = {};
    local.taskTypes.forEach((type) => {
      const same = data.taskTypes.find((t) =>
        t.name.toLowerCase() === type.name.toLowerCase() && t.countsAs === type.countsAs);
      if (!same) data.taskTypes.push(type);
      typeIds[type.id] = (same || type).id;
    });
    Object.entries(local.days).forEach(([key, day]) => {
      const entry = getDayEntry(key, true);
      (day.tasks || []).forEach((task) => {
        entry.tasks.push({ ...task, typeId: typeIds[task.typeId] || task.typeId });
      });
      entry.payment = (Number(entry.payment) || 0) + (Number(day.payment) || 0);
      entry.expense = (Number(entry.expense) || 0) + (Number(day.expense) || 0);
    });
    data.monthlySavings = { ...local.monthlySavings, ...data.monthlySavings };
    Object.assign(data.seriesEndDates, local.seriesEndDates);
    account.takesLocal = true;
    showData(data);
    markChanged();
  }

  /* ---------------- Logging in and out ---------------- */

  function showAccountButtons(loggedIn) {
    $("logInBtn").classList.toggle("hidden", loggedIn);
    $("logOutBtn").classList.toggle("hidden", !loggedIn);
  }

  // Shows this browser's copy of the account's planner, if it has one.
  function openCopy(userId) {
    const copy = readCopy();
    if (!copy || !copy.data || (userId && copy.userId !== userId)) return false;
    account = {
      userId: copy.userId,
      version: copy.version,
      dirty: copy.dirty,
      attempt: copy.attempt,
      takesLocal: copy.takesLocal
    };
    accountSave = markChanged;
    showAccountButtons(true);
    showData(copy.data);
    return true;
  }

  async function start(userId) {
    if (account && account.userId === userId) {
      refresh();
      return;
    }
    closeLogIn();
    showAccountButtons(true);
    if (openCopy(userId)) {
      refresh();
      return;
    }

    // First time on this browser: get the planner before allowing changes.
    account = null;
    status("Loading your planner...");
    document.querySelector(".main-layout").inert = true;
    const loading = {};
    start.current = loading;
    try {
      const row = await readRow(userId);
      if (start.current !== loading) return;
      closeTaskModal();
      account = { userId, version: null, dirty: false, attempt: null, takesLocal: false };
      accountSave = markChanged;
      if (row) {
        useRow(row);
        offerLocalTasks();
      } else {
        // A new account planner starts with what is already on the page.
        account.takesLocal = true;
        markChanged();
      }
      document.querySelector(".main-layout").inert = false;
    } catch (error) {
      if (start.current !== loading) return;
      console.warn("Could not load the planner from the account.", error);
      status("Could not load your planner. Trying again soon.");
      setTimeout(() => { if (start.current === loading) start(userId); }, RETRY_DELAY);
    }
  }

  function stop() {
    start.current = null;
    clearTimeout(saveTimer);
    document.querySelector(".main-layout").inert = false;
    showAccountButtons(false);
    status("");
    if (!account) return;
    // Changes that never reached the account stay here for the next log in.
    if (!account.dirty) localStorage.removeItem(COPY_KEY);
    account = null;
    accountSave = null;
    hideNotice();
    showData(loadData());
  }

  // Gets changes made on other devices, unless something is being edited here.
  async function refresh() {
    const current = account;
    if (!current) return;
    if (current.dirty) {
      save();
      return;
    }
    try {
      const row = await readRow(current.userId);
      const editing = !$("taskModal").classList.contains("hidden") || editingTypeId !== null;
      if (current !== account || current.dirty || editing) return;
      if (row && row.version !== current.version) useRow(row);
      else status("Saved to your account");
      if ($("accountNotice").classList.contains("hidden")) offerLocalTasks();
    } catch (error) {
      console.warn("Could not check the account for changes.", error);
      if (current === account && !current.dirty) status("Offline. Changes will be saved later.");
    }
  }

  // Opens the copy straight away if this browser is logged in. Supabase then
  // checks the log in, and stop() runs if it has ended.
  if (localStorage.getItem(client.auth.storageKey)) openCopy();

  client.auth.onAuthStateChange((event, session) => {
    // Wait for this callback to finish before asking Supabase for data.
    setTimeout(() => {
      if (session) start(session.user.id);
      else stop();
    }, 0);
  });

  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible") refresh();
    else if (account && account.dirty) save();
  });
  window.addEventListener("online", refresh);

  $("logOutBtn").addEventListener("click", async () => {
    if (account && account.dirty && !(await save())) {
      notice("Your last changes are not saved to your account yet. Check your connection, then log out.");
      return;
    }
    await client.auth.signOut({ scope: "local" }); // this device only
  });

  $("noticeAddBtn").addEventListener("click", () => {
    hideNotice();
    if (account) addLocalTasks();
  });

  $("noticeCloseBtn").addEventListener("click", () => {
    if (!$("noticeAddBtn").classList.contains("hidden")) sessionStorage.setItem(NOT_NOW_KEY, "yes");
    hideNotice();
  });

  /* ---------------- Log in window ---------------- */

  function logInMessage(text, isError) {
    $("logInMessage").textContent = text;
    $("logInMessage").classList.toggle("error", Boolean(isError));
  }

  function friendly(error) {
    if (error.code === "invalid_credentials") return "That email or password is not right.";
    if (error.status === 429) return "Too many tries. Wait a few minutes, then try again.";
    if (error.name === "AuthRetryableFetchError") return "Could not reach the server. Check your connection and try again.";
    return error.message;
  }

  function closeLogIn() {
    $("logInModal").classList.add("hidden");
    $("logInForm").reset();
    logInMessage("");
  }

  $("logInBtn").addEventListener("click", () => {
    $("logInModal").classList.remove("hidden");
    $("logInEmail").focus();
  });

  $("cancelLogInBtn").addEventListener("click", closeLogIn);

  $("logInModal").addEventListener("click", (e) => {
    if (e.target.id === "logInModal") closeLogIn();
  });

  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") closeLogIn();
  });

  $("logInForm").addEventListener("submit", async (e) => {
    e.preventDefault();
    $("submitLogInBtn").disabled = true;
    logInMessage("");
    const { error } = await client.auth.signInWithPassword({
      email: $("logInEmail").value.trim(),
      password: $("logInPassword").value
    });
    $("submitLogInBtn").disabled = false;
    if (error) logInMessage(friendly(error), true);
  });

  $("forgotPasswordBtn").addEventListener("click", async () => {
    if (!$("logInEmail").reportValidity()) return;
    $("forgotPasswordBtn").disabled = true;
    // The Nursing page has the form for choosing a new password.
    const { error } = await client.auth.resetPasswordForEmail($("logInEmail").value.trim(), {
      redirectTo: new URL("../pages/nclex.html", location.href).href
    });
    $("forgotPasswordBtn").disabled = false;
    if (error) logInMessage(friendly(error), true);
    else logInMessage("If that email has an account, a reset link is on its way.");
  });
})();
