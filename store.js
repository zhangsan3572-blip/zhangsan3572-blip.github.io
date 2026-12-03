export const STORAGE_KEY = "rike.v1";
export const MAX_NAME = 24;
export const ACCENT_ORDER = ["pine", "sea", "clay"];

export const ACCENTS = {
  pine: { id: "pine", hex: "#245c40", soft: "#e3f0e8" },
  sea: { id: "sea", hex: "#2c5f78", soft: "#e2eef3" },
  clay: { id: "clay", hex: "#7a4c30", soft: "#f6ebe3" },
};

const ID_PATTERN = /^[A-Za-z0-9_-]{1,80}$/;

export function emptyState() {
  return { version: 1, habits: [], checks: {} };
}

export function localDateKey(date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export function parseDateKey(key) {
  const [year, month, day] = key.split("-").map(Number);
  return new Date(year, month - 1, day);
}

export function startOfDay(date) {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate());
}

export function addDays(date, amount) {
  const next = startOfDay(date);
  next.setDate(next.getDate() + amount);
  return next;
}

export function addMonths(date, amount) {
  return new Date(date.getFullYear(), date.getMonth() + amount, 1);
}

export function isValidDateKey(key) {
  if (typeof key !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(key)) return false;
  return localDateKey(parseDateKey(key)) === key;
}

function daysFromMonday(date) {
  const day = date.getDay();
  return day === 0 ? 6 : day - 1;
}

export function weekDates(today = new Date()) {
  const start = addDays(today, -daysFromMonday(startOfDay(today)));
  return Array.from({ length: 7 }, (_, index) => addDays(start, index));
}

export function monthGrid(year, monthIndex) {
  const first = new Date(year, monthIndex, 1);
  const start = addDays(first, -daysFromMonday(first));
  const cells = [];
  for (let index = 0; index < 42; index += 1) {
    const date = addDays(start, index);
    cells.push({
      date,
      key: localDateKey(date),
      inMonth: date.getFullYear() === year && date.getMonth() === monthIndex,
    });
  }
  while (cells.length > 28 && cells.slice(-7).every((cell) => !cell.inMonth)) {
    cells.splice(-7, 7);
  }
  return cells;
}

function usableKeys(dateKeys, today) {
  const todayKey = localDateKey(startOfDay(today));
  const list = Array.isArray(dateKeys) ? dateKeys : [];
  return list.filter((key) => isValidDateKey(key) && key <= todayKey);
}

export function currentStreak(dateKeys, today = new Date()) {
  const todayDate = startOfDay(today);
  const set = new Set(usableKeys(dateKeys, todayDate));
  let cursor = set.has(localDateKey(todayDate)) ? todayDate : addDays(todayDate, -1);
  let count = 0;
  while (set.has(localDateKey(cursor)) && count < 20000) {
    count += 1;
    cursor = addDays(cursor, -1);
  }
  return count;
}

export function bestStreak(dateKeys, today = new Date()) {
  const keys = [...new Set(usableKeys(dateKeys, today))].sort();
  let best = 0;
  let run = 0;
  let previous = null;
  for (const key of keys) {
    if (previous && localDateKey(addDays(parseDateKey(previous), 1)) === key) run += 1;
    else run = 1;
    if (run > best) best = run;
    previous = key;
  }
  return best;
}

export function isChecked(state, habitId, day) {
  const key = localDateKey(startOfDay(day));
  return (state.checks[habitId] || []).includes(key);
}

export function habitSummary(state, habitId, today = new Date()) {
  const keys = state.checks[habitId] || [];
  return {
    current: currentStreak(keys, today),
    best: bestStreak(keys, today),
    checkedToday: isChecked(state, habitId, today),
  };
}

export function todayProgress(state, today = new Date()) {
  const total = state.habits.length;
  const done = state.habits.filter((habit) => isChecked(state, habit.id, today)).length;
  return { done, total };
}

function browserStorage() {
  if (typeof localStorage === "undefined") {
    throw new Error("本地存储不可用");
  }
  return localStorage;
}

function cleanName(name) {
  return String(name ?? "")
    .replace(/[\u0000-\u001f\u007f]/g, "")
    .trim()
    .slice(0, MAX_NAME);
}

function nextAccent(habits) {
  const counts = Object.fromEntries(ACCENT_ORDER.map((id) => [id, 0]));
  for (const habit of habits) {
    if (counts[habit.accent] != null) counts[habit.accent] += 1;
  }
  return ACCENT_ORDER.slice().sort(
    (a, b) => counts[a] - counts[b] || ACCENT_ORDER.indexOf(a) - ACCENT_ORDER.indexOf(b),
  )[0];
}

function createId() {
  if (globalThis.crypto?.randomUUID) return crypto.randomUUID();
  return `h-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

function normalizeHabit(raw, accepted) {
  if (!raw || typeof raw !== "object") return null;
  if (typeof raw.id !== "string" || !ID_PATTERN.test(raw.id)) return null;
  if (accepted.some((habit) => habit.id === raw.id)) return null;
  const name = cleanName(raw.name);
  if (!name) return null;
  const accent = Object.prototype.hasOwnProperty.call(ACCENTS, raw.accent) ? raw.accent : "pine";
  return {
    id: raw.id,
    name,
    accent,
    createdAt: typeof raw.createdAt === "number" ? raw.createdAt : 0,
  };
}

function normalize(raw) {
  if (!raw || typeof raw !== "object") return emptyState();
  const habits = [];
  if (Array.isArray(raw.habits)) {
    for (const item of raw.habits) {
      const habit = normalizeHabit(item, habits);
      if (habit) habits.push(habit);
    }
  }
  const known = new Set(habits.map((habit) => habit.id));
  const checks = {};
  if (raw.checks && typeof raw.checks === "object") {
    for (const id of known) {
      const list = raw.checks[id];
      if (!Array.isArray(list)) continue;
      const keys = [...new Set(list.filter(isValidDateKey))].sort();
      if (keys.length) checks[id] = keys;
    }
  }
  return { version: 1, habits, checks };
}

export function loadState(storage) {
  try {
    const store = storage ?? browserStorage();
    const raw = store.getItem(STORAGE_KEY);
    if (!raw) return emptyState();
    return normalize(JSON.parse(raw));
  } catch {
    return emptyState();
  }
}

export function saveState(state, storage = browserStorage()) {
  storage.setItem(STORAGE_KEY, JSON.stringify(state));
}

export function addHabit(state, name) {
  const cleaned = cleanName(name);
  if (!cleaned) return { ok: false, error: "empty", state };
  const habit = {
    id: createId(),
    name: cleaned,
    accent: nextAccent(state.habits),
    createdAt: Date.now(),
  };
  return {
    ok: true,
    error: "",
    state: { ...state, habits: [...state.habits, habit] },
  };
}

export function renameHabit(state, habitId, name) {
  const cleaned = cleanName(name);
  if (!cleaned) return { ok: false, error: "empty", state };
  if (!state.habits.some((habit) => habit.id === habitId)) {
    return { ok: false, error: "missing", state };
  }
  return {
    ok: true,
    error: "",
    state: {
      ...state,
      habits: state.habits.map((habit) =>
        habit.id === habitId ? { ...habit, name: cleaned } : habit,
      ),
    },
  };
}

export function deleteHabit(state, habitId) {
  const checks = { ...state.checks };
  delete checks[habitId];
  return {
    ...state,
    habits: state.habits.filter((habit) => habit.id !== habitId),
    checks,
  };
}

export function toggleCheck(state, habitId, day) {
  if (!state.habits.some((habit) => habit.id === habitId)) return state;
  const key = localDateKey(startOfDay(day));
  const current = state.checks[habitId] || [];
  const nextKeys = current.includes(key)
    ? current.filter((item) => item !== key)
    : [...current, key].sort();
  const checks = { ...state.checks };
  if (nextKeys.length) checks[habitId] = nextKeys;
  else delete checks[habitId];
  return { ...state, checks };
}
