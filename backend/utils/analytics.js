const AppError = require("./AppError");

const PRESETS = new Map([
  ["today", 0],
  ["7d", 6],
  ["30d", 29],
  ["90d", 89],
]);

const DAY_MS = 24 * 60 * 60 * 1000;
const TIMEZONE = process.env.ANALYTICS_TIMEZONE || "Asia/Kolkata";

const formatter = new Intl.DateTimeFormat("en-US", {
  timeZone: TIMEZONE,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit",
  hourCycle: "h23",
});

const round2 = (value) => Math.round((Number(value) + Number.EPSILON) * 100) / 100;

function partsInTimezone(date) {
  const parts = {};
  for (const part of formatter.formatToParts(date)) {
    if (part.type !== "literal") parts[part.type] = part.value;
  }
  return parts;
}

function dayKey(date) {
  const parts = partsInTimezone(date);
  return `${parts.year}-${parts.month}-${parts.day}`;
}

function keyToUtcDate(key) {
  const [year, month, day] = key.split("-").map(Number);
  return new Date(Date.UTC(year, month - 1, day));
}

function shiftKey(key, days) {
  return new Date(keyToUtcDate(key).getTime() + days * DAY_MS).toISOString().slice(0, 10);
}

function dayStart(dateOrKey) {
  const key = typeof dateOrKey === "string" ? dateOrKey : dayKey(dateOrKey);
  const parts = partsInTimezone(keyToUtcDate(key));
  const guess = keyToUtcDate(key).getTime();
  const offset =
    Date.UTC(
      Number(parts.year),
      Number(parts.month) - 1,
      Number(parts.day),
      Number(parts.hour),
      Number(parts.minute),
      Number(parts.second)
    ) - guess;
  return new Date(guess - offset);
}

function dayEnd(dateOrKey) {
  return new Date(dayStart(dateOrKey).getTime() + DAY_MS - 1);
}

function parseDayInput(value, fieldName) {
  const raw = String(value ?? "").trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(raw)) {
    throw new AppError(`${fieldName} must be a date in YYYY-MM-DD format`, 400);
  }
  const date = new Date(`${raw}T00:00:00.000Z`);
  if (Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== raw) {
    throw new AppError(`${fieldName} is not a valid date`, 400);
  }
  return raw;
}

function resolveRange(query = {}, { allowCustom = true } = {}) {
  const preset = String(query?.preset || "7d").trim();
  const group = String(query?.group || "day").trim();

  if (!["day", "week", "month"].includes(group)) {
    throw new AppError("group must be one of: day, week, month", 400);
  }

  const todayKey = dayKey(new Date());
  let fromKey;
  let to;

  if (preset === "custom") {
    if (!allowCustom) {
      throw new AppError("Custom date range is not supported here", 400);
    }
    fromKey = parseDayInput(query?.from, "from");
    const toKey = parseDayInput(query?.to, "to");
    if (fromKey > toKey) {
      throw new AppError("from date must be on or before to date", 400);
    }
    to = dayEnd(toKey);
  } else if (PRESETS.has(preset)) {
    fromKey = shiftKey(todayKey, -PRESETS.get(preset));
    to = dayEnd(todayKey);
  } else {
    throw new AppError("preset must be one of: today, 7d, 30d, 90d, custom", 400);
  }

  return { preset, group, from: dayStart(fromKey), to };
}

function buildSeries(dailyRows, group, from, to) {
  const totalsByDay = new Map(
    (dailyRows || []).map((row) => [row._id, { sales: row.sales || 0, orders: row.orders || 0 }])
  );
  const buckets = new Map();
  let cursor = dayStart(from).getTime();
  const end = dayStart(to).getTime();

  while (cursor <= end) {
    const currentKey = dayKey(new Date(cursor));
    const current = keyToUtcDate(currentKey);
    let key;
    let label;

    if (group === "week") {
      const weekday = (current.getUTCDay() + 6) % 7;
      const monday = new Date(current.getTime() - weekday * DAY_MS);
      key = monday.toISOString().slice(0, 10);
      label = `Week of ${monday.toLocaleDateString("en-IN", {
        day: "numeric",
        month: "short",
        timeZone: "UTC",
      })}`;
    } else if (group === "month") {
      const month = Date.UTC(current.getUTCFullYear(), current.getUTCMonth(), 1);
      key = new Date(month).toISOString().slice(0, 7);
      label = new Date(month).toLocaleDateString("en-IN", {
        month: "short",
        year: "numeric",
        timeZone: "UTC",
      });
    } else {
      key = currentKey;
      label = current.toLocaleDateString("en-IN", {
        day: "numeric",
        month: "short",
        timeZone: "UTC",
      });
    }

    const bucket = buckets.get(key) || { key, label, sales: 0, orders: 0 };
    const daily = totalsByDay.get(currentKey);
    if (daily) {
      bucket.sales += daily.sales;
      bucket.orders += daily.orders;
    }
    bucket.sales = round2(bucket.sales);
    buckets.set(key, bucket);

    cursor += DAY_MS;
  }

  return Array.from(buckets.values());
}

module.exports = {
  TIMEZONE,
  buildSeries,
  dayEnd,
  dayKey,
  dayStart,
  parseDayInput,
  resolveRange,
  round2,
  shiftKey,
};
