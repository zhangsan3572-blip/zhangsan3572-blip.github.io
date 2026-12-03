import {
  ACCENTS,
  MAX_NAME,
  addHabit,
  addMonths,
  deleteHabit,
  habitSummary,
  loadState,
  localDateKey,
  monthGrid,
  renameHabit,
  saveState,
  todayProgress,
  toggleCheck,
  weekDates,
} from "./store.js";

const HINT_KEY = "rike.installHint";
const WEEK = ["日", "一", "二", "三", "四", "五", "六"];
const WEEK_MON = ["一", "二", "三", "四", "五", "六", "日"];

const app = document.querySelector("#app");

const ui = {
  screen: currentScreen(),
  sheet: null,
  draft: "",
  formError: "",
  saveError: "",
  selectedId: null,
  monthOffset: 0,
  popId: null,
  todayKey: "",
  canInstall: false,
  hintOff: readHint(),
  pendingAdd: false,
};

let deferredPrompt = null;

function readHint() {
  try {
    return localStorage.getItem(HINT_KEY) === "hide";
  } catch {
    return false;
  }
}

function currentScreen() {
  return location.hash === "#stats" ? "stats" : "today";
}

function isStandalone() {
  return (
    window.matchMedia("(display-mode: standalone)").matches ||
    window.navigator.standalone === true
  );
}

const WIDE_QUERY = "(min-width: 768px)";

function isWideLayout() {
  return window.matchMedia(WIDE_QUERY).matches;
}

function esc(value) {
  return String(value).replace(/[&<>"']/g, (ch) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;",
  })[ch]);
}

function formatDateLine(date) {
  return `${date.getMonth() + 1}月${date.getDate()}日 · 周${WEEK[date.getDay()]}`;
}

function formatMonthLabel(date) {
  return `${date.getFullYear()}年${date.getMonth() + 1}月`;
}

function dayLabel(date, flags) {
  const parts = [`${date.getMonth() + 1}月${date.getDate()}日`];
  if (flags.isToday) parts.push("今天");
  if (flags.checked) parts.push("已打卡");
  else if (!flags.isFuture) parts.push("未打卡");
  return parts.join("，");
}

function accentOf(habit) {
  return ACCENTS[habit.accent] || ACCENTS.pine;
}

function iconPlus() {
  return `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M5 12h14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>`;
}

function iconCheck() {
  return `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5 9.2 17 19 7" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
}

function iconDots() {
  return `<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="6" r="1.4" fill="currentColor"/><circle cx="12" cy="12" r="1.4" fill="currentColor"/><circle cx="12" cy="18" r="1.4" fill="currentColor"/></svg>`;
}

function iconChevron(direction) {
  const path = direction === "left" ? "M14 6 8 12l6 6" : "M10 6l6 6-6 6";
  return `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${path}" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
}

function iconToday() {
  return `<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="8" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="M8 12.2 10.6 15 16 9.5" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
}

function iconStats() {
  return `<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="4" y="5" width="16" height="15" rx="2" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="M4 9.5h16M8 4.5v3M16 4.5v3" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>`;
}

function captureFocus() {
  const el = document.activeElement;
  if (!el || !el.matches || !el.matches(":focus-visible")) return null;
  if (!el.dataset || !el.dataset.action) return null;
  const action = CSS.escape(el.dataset.action);
  const id = el.dataset.id ? `[data-id="${CSS.escape(el.dataset.id)}"]` : "";
  return `[data-action="${action}"]${id}`;
}

function render(options = {}) {
  const today = new Date();
  const state = loadState();
  const focusSelector = options.keepScroll ? captureFocus() : null;
  const savedScroll = options.keepScroll
    ? [...app.querySelectorAll(".scroller")].map((el) => ({
        pane: el.dataset.pane || "",
        top: el.scrollTop,
      }))
    : [];
  const popId = ui.popId;
  ui.popId = null;
  ui.todayKey = localDateKey(today);
  ui.screen = currentScreen();

  const selected =
    state.habits.find((habit) => habit.id === ui.selectedId) || state.habits[0] || null;
  ui.selectedId = selected ? selected.id : null;

  app.innerHTML = shell(state, today, selected, popId);

  if (savedScroll.length) restoreScroll(savedScroll);

  const input = app.querySelector("[data-autofocus]");
  if (input) {
    input.focus();
    if (input.dataset.select === "all") input.select();
  } else if (focusSelector) {
    const el = app.querySelector(focusSelector);
    if (el) el.focus();
  }
}

function restoreScroll(saved) {
  const scrollers = [...app.querySelectorAll(".scroller")];
  for (const item of saved) {
    const match = item.pane
      ? scrollers.find((el) => el.dataset.pane === item.pane)
      : scrollers.find((el) => (el.dataset.pane || "") === (ui.screen === "stats" ? "stats" : "today"))
        || scrollers[0];
    if (match) match.scrollTop = item.top;
  }
}

function shell(state, today, selected, popId) {
  const screen = ui.screen;
  const sheetOpen = Boolean(ui.sheet);
  const inert = sheetOpen ? "inert" : "";
  const saveError = ui.saveError
    ? `<p class="save-error" role="alert">${esc(ui.saveError)}</p>`
    : "";

  if (isWideLayout()) {
    return `
    <div class="shell" data-layout="split" data-screen="${screen}" data-today="${esc(ui.todayKey)}" data-empty="${state.habits.length === 0}">
      <header class="top" ${inert}>
        <div class="title-row">
          <div class="brand">
            <h1>日课</h1>
          </div>
          <button type="button" class="add-btn" data-action="open-add">${iconPlus()}<span>添加</span></button>
        </div>
        <p class="date-line">${esc(formatDateLine(today))}</p>
        ${progressBlock(state, today)}
        ${saveError}
      </header>
      <div class="panes">
        <section class="pane pane-today" aria-labelledby="pane-today-title">
          <h2 id="pane-today-title" class="pane-title">今日</h2>
          <div class="scroller" data-pane="today" ${inert}>
            ${todayView(state, today, popId)}
          </div>
        </section>
        <section class="pane pane-stats" aria-labelledby="pane-stats-title">
          <h2 id="pane-stats-title" class="pane-title">统计</h2>
          <div class="scroller" data-pane="stats" ${inert}>
            ${statsView(state, today, selected)}
          </div>
        </section>
      </div>
      ${sheetMarkup(state)}
    </div>
  `;
  }

  return `
    <div class="shell" data-screen="${screen}" data-today="${esc(ui.todayKey)}" data-empty="${state.habits.length === 0}">
      <header class="top" ${inert}>
        <div class="title-row">
          <div class="brand">
            <h1>日课</h1>
          </div>
          ${screen === "today" ? `<button type="button" class="add-btn" data-action="open-add">${iconPlus()}<span>添加</span></button>` : ""}
        </div>
        <p class="date-line">${esc(formatDateLine(today))}</p>
        ${screen === "today" ? progressBlock(state, today) : ""}
      </header>
      <main class="scroller" ${inert}>
        <h2 class="sr-only">${screen === "today" ? "今日" : "统计"}</h2>
        ${saveError}
        ${screen === "today" ? todayView(state, today, popId) : statsView(state, today, selected)}
      </main>
      <nav class="nav" aria-label="主要" ${inert}>
        <button type="button" data-action="nav-today" ${screen === "today" ? 'aria-current="page"' : ""}>
          ${iconToday()}<span>今日</span>
        </button>
        <button type="button" data-action="nav-stats" ${screen === "stats" ? 'aria-current="page"' : ""}>
          ${iconStats()}<span>统计</span>
        </button>
      </nav>
      ${sheetMarkup(state)}
    </div>
  `;
}

function progressBlock(state, today) {
  const { done, total } = todayProgress(state, today);
  if (!total) return "";
  const pct = Math.round((done / total) * 100);
  return `
    <div class="progress-block">
      <p class="progress-label">已完成 <span class="num" data-done="${done}" data-total="${total}">${done} / ${total}</span></p>
      <div class="track" role="progressbar" aria-valuemin="0" aria-valuemax="${total}" aria-valuenow="${done}" aria-label="今天的完成进度">
        <span style="width:${pct}%"></span>
      </div>
    </div>
  `;
}

function todayView(state, today, popId) {
  if (!state.habits.length) {
    return `
      ${emptyArt("今天还是空白的", "添上一门日课，从今天开始打卡。记录只存在这台设备上。", "添加日课", "open-add")}
      ${hintBlock()}
    `;
  }
  const { done, total } = todayProgress(state, today);
  const items = state.habits.map((habit) => habitRow(state, habit, today, popId)).join("");
  return `
    <ul class="habits">${items}</ul>
    ${done === total ? `<p class="done-line">今天都打卡了。</p>` : ""}
    <p class="footnote">记录只留在这台设备上，不会上传。</p>
    ${hintBlock()}
  `;
}

function habitRow(state, habit, today, popId) {
  const accent = accentOf(habit);
  const summary = habitSummary(state, habit.id, today);
  const pop = popId === habit.id && summary.checkedToday ? " pop" : "";
  return `
    <li class="habit${summary.checkedToday ? " is-on" : ""}" data-accent="${esc(habit.accent)}" style="--accent:${accent.hex};--accent-soft:${accent.soft}">
      <button
        type="button"
        class="habit-check"
        data-action="toggle"
        data-id="${esc(habit.id)}"
        aria-pressed="${summary.checkedToday}"
        aria-label="${esc(habit.name)}，今天${summary.checkedToday ? "已打卡" : "还没打卡"}"
      >
        <span class="mark${pop}">${iconCheck()}</span>
        <span class="habit-name">${esc(habit.name)}</span>
      </button>
      <button type="button" class="more" data-action="open-actions" data-id="${esc(habit.id)}" aria-label="编辑「${esc(habit.name)}」">
        ${iconDots()}
      </button>
    </li>
  `;
}

function emptyArt(title, body, button, action) {
  const cells = Array.from({ length: 12 }, (_, index) => `<i class="${index === 5 ? "seal" : ""}"></i>`).join("");
  return `
    <div class="empty">
      <div class="empty-art" aria-hidden="true">${cells}</div>
      <p class="empty-title">${esc(title)}</p>
      <p>${esc(body)}</p>
      <button type="button" class="btn primary" data-action="${action}">${esc(button)}</button>
    </div>
  `;
}

function hintBlock() {
  if (ui.hintOff || isStandalone()) return "";
  return `
    <aside class="hint">
      <p>加到主屏幕后，会单独打开，没有地址栏。</p>
      <div class="hint-actions">
        ${ui.canInstall ? `<button type="button" class="btn small primary" data-action="install">安装</button>` : ""}
        <button type="button" class="btn small ghost" data-action="dismiss-hint">知道了</button>
      </div>
    </aside>
  `;
}

function statsView(state, today, selected) {
  if (!state.habits.length) {
    return emptyArt("还没有日课", "先在「今日」添上一门，这里才会出现连续天数和日历。", "去添加", "go-add");
  }
  const cards = state.habits.map((habit) => statCard(state, habit, today, habit.id === selected.id)).join("");
  return `
    <div class="stats">${cards}</div>
    <p class="caption">当前连续算到今天；今天还没打卡时，从昨天往前数。最佳连续是曾经最长的一段。</p>
    ${weekBlock(state, selected, today)}
    ${monthBlock(state, selected, today)}
  `;
}

function statCard(state, habit, today, selected) {
  const accent = accentOf(habit);
  const summary = habitSummary(state, habit.id, today);
  return `
    <button
      type="button"
      class="stat${selected ? " is-selected" : ""}"
      data-action="select-habit"
      data-id="${esc(habit.id)}"
      data-current="${summary.current}"
      data-best="${summary.best}"
      aria-pressed="${selected}"
      style="--accent:${accent.hex};--accent-soft:${accent.soft}"
    >
      <span class="stat-name">${esc(habit.name)}</span>
      <span class="stat-metrics">
        <span class="metric">
          <small>当前连续</small>
          <span class="value"><strong class="num">${summary.current}</strong><small>天</small></span>
        </span>
        <span class="metric best">
          <small>最佳连续</small>
          <span class="value"><strong class="num">${summary.best}</strong><small>天</small></span>
        </span>
      </span>
    </button>
  `;
}

function weekBlock(state, habit, today) {
  const accent = accentOf(habit);
  const checks = new Set(state.checks[habit.id] || []);
  const todayKey = localDateKey(today);
  const days = weekDates(today).map((date) => {
    const key = localDateKey(date);
    const flags = {
      checked: checks.has(key),
      isToday: key === todayKey,
      isFuture: key > todayKey,
    };
    const className = [
      "week-day",
      flags.checked ? "is-on" : "",
      flags.isToday ? "is-today" : "",
      flags.isFuture ? "is-future" : "",
    ].filter(Boolean).join(" ");
    return `
      <div class="${className}" data-week-day data-date="${key}" data-checked="${flags.checked}" role="img" aria-label="${esc(dayLabel(date, flags))}">
        <span>${WEEK_MON[daysFromMondayIndex(date)]}</span>
        <span class="seal"></span>
        <span class="dom">${date.getDate()}</span>
      </div>
    `;
  }).join("");
  return `
    <section style="--accent:${accent.hex}">
      <h2 class="section-title">本周 · <span>${esc(habit.name)}</span></h2>
      <div class="week">${days}</div>
    </section>
  `;
}

function daysFromMondayIndex(date) {
  const day = date.getDay();
  return day === 0 ? 6 : day - 1;
}

function monthBlock(state, habit, today) {
  const accent = accentOf(habit);
  const checks = new Set(state.checks[habit.id] || []);
  const cursor = addMonths(today, ui.monthOffset);
  const todayKey = localDateKey(today);
  const cells = monthGrid(cursor.getFullYear(), cursor.getMonth()).map((cell) => {
    if (!cell.inMonth) {
      return `<div class="day is-out" data-month-day data-date="${cell.key}" data-in-month="false" aria-hidden="true"></div>`;
    }
    const flags = {
      checked: checks.has(cell.key),
      isToday: cell.key === todayKey,
      isFuture: cell.key > todayKey,
    };
    const className = [
      "day",
      flags.checked ? "is-on" : "",
      flags.isToday ? "is-today" : "",
      flags.isFuture ? "is-future" : "",
    ].filter(Boolean).join(" ");
    return `
      <div class="${className}" data-month-day data-date="${cell.key}" data-in-month="true" data-checked="${flags.checked}" role="img" aria-label="${esc(dayLabel(cell.date, flags))}">
        ${cell.date.getDate()}
      </div>
    `;
  }).join("");
  const atCurrent = ui.monthOffset >= 0;
  const heads = WEEK_MON.map((label) => `<span>${label}</span>`).join("");
  return `
    <section style="--accent:${accent.hex}">
      <h2 class="section-title">月历 · <span>${esc(habit.name)}</span></h2>
      <div class="month-bar">
        <button type="button" class="icon-btn" data-action="month-prev" aria-label="上个月">${iconChevron("left")}</button>
        <p>${esc(formatMonthLabel(cursor))}</p>
        <button type="button" class="icon-btn" data-action="month-next" aria-label="下个月" ${atCurrent ? "disabled" : ""}>${iconChevron("right")}</button>
      </div>
      <div class="month-head" aria-hidden="true">${heads}</div>
      <div class="month-grid">${cells}</div>
    </section>
  `;
}

function sheetMarkup(state) {
  if (!ui.sheet) return "";
  const habit = state.habits.find((item) => item.id === ui.sheet.id);
  let body = "";
  if (ui.sheet.type === "add") body = nameForm("add", "", "添加日课", "给这门日课起个名字。", "添加");
  else if (ui.sheet.type === "rename" && habit) {
    body = nameForm("rename", habit.id, "改名", "只改显示的名字，打卡记录还在。", "保存");
  } else if (ui.sheet.type === "actions" && habit) {
    body = `
      <h2 id="sheet-title">${esc(habit.name)}</h2>
      <button type="button" class="btn primary" data-action="open-rename" data-id="${esc(habit.id)}">改名</button>
      <button type="button" class="btn danger" data-action="open-delete" data-id="${esc(habit.id)}">删除</button>
      <button type="button" class="btn ghost" data-action="close-sheet">取消</button>
    `;
  } else if (ui.sheet.type === "delete" && habit) {
    body = `
      <h2 id="sheet-title">删除这门日课？</h2>
      <p class="lead">「${esc(habit.name)}」和它的全部打卡记录会从这台设备上清除。</p>
      <button type="button" class="btn danger" data-action="confirm-delete" data-id="${esc(habit.id)}">删除</button>
      <button type="button" class="btn ghost" data-action="close-sheet">取消</button>
    `;
  } else {
    return "";
  }
  return `
    <div class="sheet-root">
      <button type="button" class="backdrop" data-action="close-sheet" aria-label="关闭"></button>
      <div class="sheet" role="dialog" aria-modal="true" aria-labelledby="sheet-title">
        <div class="sheet-handle" aria-hidden="true"></div>
        ${body}
      </div>
    </div>
  `;
}

function nameForm(type, id, title, lead, submit) {
  const select = type === "rename" ? 'data-select="all"' : "";
  return `
    <h2 id="sheet-title">${title}</h2>
    <p class="lead">${lead}</p>
    <form data-form="${type}" data-id="${esc(id)}">
      <label class="field" for="habit-name">名称</label>
      <input id="habit-name" name="name" maxlength="${MAX_NAME}" required data-autofocus ${select} placeholder="例如：晨读、喝水、早睡" autocomplete="off" enterkeyhint="done" spellcheck="false" value="${esc(ui.draft)}">
      ${ui.formError ? `<p class="form-error" role="alert">${esc(ui.formError)}</p>` : ""}
      <button type="submit" class="btn primary">${submit}</button>
      <button type="button" class="btn ghost" data-action="close-sheet">取消</button>
    </form>
  `;
}

function persist(state) {
  try {
    saveState(state);
    ui.saveError = "";
    return true;
  } catch {
    ui.saveError = "没能保存。这台设备的本地存储可能已经满了。";
    return false;
  }
}

function hideHint() {
  ui.hintOff = true;
  try {
    localStorage.setItem(HINT_KEY, "hide");
  } catch {
    /* the hint stays hidden for this visit */
  }
}

function onClick(event) {
  const target = event.target.closest("[data-action]");
  if (!target || !app.contains(target)) return;
  const action = target.dataset.action;
  const id = target.dataset.id || "";

  if (action === "nav-today") {
    if (location.hash !== "#stats" && currentScreen() === "today") return;
    location.hash = "#today";
    return;
  }
  if (action === "nav-stats") {
    if (location.hash === "#stats") return;
    location.hash = "#stats";
    return;
  }
  if (action === "open-add") {
    ui.draft = "";
    ui.formError = "";
    ui.sheet = { type: "add" };
    render({ keepScroll: true });
    return;
  }
  if (action === "go-add") {
    ui.draft = "";
    ui.formError = "";
    if (location.hash === "#stats") {
      ui.pendingAdd = true;
      location.hash = "#today";
      return;
    }
    ui.sheet = { type: "add" };
    render({ keepScroll: true });
    return;
  }
  if (action === "close-sheet") {
    ui.sheet = null;
    ui.formError = "";
    render({ keepScroll: true });
    return;
  }
  if (action === "open-actions" || action === "open-rename" || action === "open-delete") {
    const habit = loadState().habits.find((item) => item.id === id);
    if (!habit) return;
    ui.formError = "";
    ui.draft = action === "open-rename" ? habit.name : "";
    ui.sheet = {
      type: action === "open-actions" ? "actions" : action === "open-rename" ? "rename" : "delete",
      id,
    };
    render({ keepScroll: true });
    return;
  }
  if (action === "confirm-delete") {
    const next = deleteHabit(loadState(), id);
    if (ui.selectedId === id) ui.selectedId = null;
    persist(next);
    ui.sheet = null;
    render({ keepScroll: true });
    return;
  }
  if (action === "toggle") {
    const now = new Date();
    const before = habitSummary(loadState(), id, now).checkedToday;
    const next = toggleCheck(loadState(), id, now);
    if (!persist(next)) {
      ui.popId = null;
      render({ keepScroll: true });
      return;
    }
    ui.popId = before ? null : id;
    render({ keepScroll: true });
    return;
  }
  if (action === "select-habit") {
    ui.selectedId = id;
    render({ keepScroll: true });
    return;
  }
  if (action === "month-prev") {
    ui.monthOffset = Math.max(-240, ui.monthOffset - 1);
    render({ keepScroll: true });
    return;
  }
  if (action === "month-next") {
    if (ui.monthOffset >= 0) return;
    ui.monthOffset += 1;
    render({ keepScroll: true });
    return;
  }
  if (action === "dismiss-hint") {
    hideHint();
    render({ keepScroll: true });
    return;
  }
  if (action === "install") {
    if (!deferredPrompt) return;
    const prompt = deferredPrompt;
    deferredPrompt = null;
    prompt.prompt();
    prompt.userChoice.finally(() => {
      ui.canInstall = false;
      hideHint();
      render({ keepScroll: true });
    });
  }
}

function onSubmit(event) {
  const form = event.target;
  if (!(form instanceof HTMLFormElement)) return;
  event.preventDefault();
  const raw = String(new FormData(form).get("name") ?? "");
  ui.draft = raw;
  const result = form.dataset.form === "rename"
    ? renameHabit(loadState(), form.dataset.id, raw)
    : addHabit(loadState(), raw);
  if (!result.ok) {
    ui.formError = "先写个名字";
    render({ keepScroll: true });
    return;
  }
  if (!persist(result.state)) {
    render({ keepScroll: true });
    return;
  }
  ui.sheet = null;
  ui.formError = "";
  ui.draft = "";
  if (form.dataset.form === "add") {
    const created = result.state.habits[result.state.habits.length - 1];
    if (created) ui.selectedId = created.id;
  }
  render({ keepScroll: true });
}

app.addEventListener("click", onClick);
app.addEventListener("submit", onSubmit);

document.addEventListener("keydown", (event) => {
  if (event.key === "Escape" && ui.sheet) {
    ui.sheet = null;
    ui.formError = "";
    render({ keepScroll: true });
  }
});

window.addEventListener("hashchange", () => {
  ui.screen = currentScreen();
  ui.sheet = null;
  ui.formError = "";
  if (ui.pendingAdd && ui.screen === "today") {
    ui.pendingAdd = false;
    ui.draft = "";
    ui.sheet = { type: "add" };
  }
  render();
});

window.addEventListener("beforeinstallprompt", (event) => {
  if (ui.hintOff || isStandalone()) return;
  event.preventDefault();
  deferredPrompt = event;
  ui.canInstall = true;
  if (!ui.sheet) render({ keepScroll: true });
});

document.addEventListener("visibilitychange", () => {
  if (document.visibilityState !== "visible" || ui.sheet) return;
  if (localDateKey(new Date()) !== ui.todayKey) render({ keepScroll: true });
});

setInterval(() => {
  if (ui.sheet) return;
  if (localDateKey(new Date()) !== ui.todayKey) render({ keepScroll: true });
}, 30000);

const standaloneQuery = window.matchMedia("(display-mode: standalone)");
standaloneQuery.addEventListener?.("change", () => {
  if (!ui.sheet) render({ keepScroll: true });
});

const wideQuery = window.matchMedia(WIDE_QUERY);
wideQuery.addEventListener?.("change", () => {
  render({ keepScroll: true });
});

if ("serviceWorker" in navigator) {
  navigator.serviceWorker.register("./sw.js").catch(() => {});
}

if (navigator.storage?.persist) {
  navigator.storage.persist().catch(() => {});
}

render();
