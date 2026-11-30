"use client";

import { useEffect, useMemo, useState } from "react";
import { addMonths, monthGrid, monthOf, WEEKDAY_HEADERS } from "@/lib/calendar";
import { todayYmd } from "@/lib/harian";
import { cn, formatDateWeekday, formatMonthYear } from "@/lib/utils";
import { Label, StepButton } from "@/components/ui";

/** Half-hour steps, 24 jam (tanpa AM/PM). */
export const TIME_OPTIONS: string[] = (() => {
  const out: string[] = [];
  for (let h = 6; h <= 21; h += 1) {
    for (const m of [0, 30]) {
      if (h === 21 && m === 30) break;
      out.push(`${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`);
    }
  }
  return out;
})();

export const toIsoLocal = (date: string, time: string) =>
  new Date(`${date}T${time}:00`).toISOString();

const pad2 = (n: number) => String(n).padStart(2, "0");

const localYmd = (iso: string) => {
  const d = new Date(iso);
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
};

const hmToMin = (hm: string) => {
  const [h, m] = hm.split(":").map(Number);
  return h * 60 + m;
};

const isoToMin = (iso: string) => {
  const d = new Date(iso);
  return d.getHours() * 60 + d.getMinutes();
};

export type BusyRange = { startAt: string; endAt: string };

/** True when [date+start, date+end) overlaps any busy window on that local day. */
export const overlapsBusy = (
  date: string,
  startTime: string,
  endTime: string,
  busy: BusyRange[],
) => {
  if (!date || !startTime || !endTime || endTime <= startTime) return false;
  const a0 = hmToMin(startTime);
  const a1 = hmToMin(endTime);
  return busy.some((w) => {
    if (localYmd(w.startAt) !== date) return false;
    return a0 < isoToMin(w.endAt) && isoToMin(w.startAt) < a1;
  });
};

interface PsychWindowPickerProps {
  date: string;
  startTime: string;
  endTime: string;
  onDateChange: (ymd: string) => void;
  onStartChange: (hhmm: string) => void;
  onEndChange: (hhmm: string) => void;
  /** Optional lower bound (assessment start). */
  minDate?: string;
  /** Optional upper bound (assessment end). */
  maxDate?: string;
  /** Existing windows — overlapping times are disabled. */
  busyRanges?: BusyRange[];
}

/**
 * Calendly-like day + 24h time range for Indonesia: month grid + selects
 * labelled "07:00", never native time inputs (those show AM/PM).
 */
export default function PsychWindowPicker({
  date,
  startTime,
  endTime,
  onDateChange,
  onStartChange,
  onEndChange,
  minDate,
  maxDate,
  busyRanges = [],
}: PsychWindowPickerProps) {
  const today = useMemo(() => todayYmd(), []);
  const [month, setMonth] = useState(() => monthOf(date || today));

  const grid = useMemo(() => monthGrid(month), [month]);

  const busyOnDate = useMemo(() => {
    if (!date) return [] as { start: number; end: number }[];
    return busyRanges
      .filter((w) => localYmd(w.startAt) === date)
      .map((w) => ({ start: isoToMin(w.startAt), end: isoToMin(w.endAt) }));
  }, [busyRanges, date]);

  const daysWithBusy = useMemo(() => {
    const set = new Set<string>();
    for (const w of busyRanges) set.add(localYmd(w.startAt));
    return set;
  }, [busyRanges]);

  const rangeFree = (start: string, end: string) => {
    if (end <= start) return false;
    const a0 = hmToMin(start);
    const a1 = hmToMin(end);
    return !busyOnDate.some((b) => a0 < b.end && b.start < a1);
  };

  const startOptions = TIME_OPTIONS.filter((t) =>
    TIME_OPTIONS.some((e) => e > t && rangeFree(t, e)),
  );

  const endOptions = TIME_OPTIONS.filter(
    (t) => t > startTime && rangeFree(startTime, t),
  );

  const selectionBusy =
    !!date &&
    !!startTime &&
    !!endTime &&
    endTime > startTime &&
    !rangeFree(startTime, endTime);

  // Snap selects onto free values when the day or busy windows change.
  const startKey = startOptions.join(",");
  const endKey = endOptions.join(",");
  useEffect(() => {
    if (startOptions.length === 0) return;
    if (!startOptions.includes(startTime)) {
      const nextStart = startOptions[0]!;
      onStartChange(nextStart);
      const ends = TIME_OPTIONS.filter(
        (t) => t > nextStart && rangeFree(nextStart, t),
      );
      if (ends[0]) onEndChange(ends[0]);
      return;
    }
    if (endOptions.length > 0 && !endOptions.includes(endTime)) {
      onEndChange(endOptions[0]!);
    }
    // Intentionally keyed on serialized free options, not callbacks.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [date, startKey, endKey]);

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-col gap-2">
        <Label>Tanggal</Label>
        <div className="flex items-center justify-between gap-2">
          <StepButton
            direction="prev"
            label="Bulan sebelumnya"
            onClick={() => setMonth(addMonths(month, -1))}
          />
          <p className="min-w-0 text-center text-sm font-semibold">
            {formatMonthYear(month)}
          </p>
          <StepButton
            direction="next"
            label="Bulan berikutnya"
            onClick={() => setMonth(addMonths(month, 1))}
          />
        </div>
        <div className="grid grid-cols-7 gap-0.5 text-center">
          {WEEKDAY_HEADERS.map((d) => (
            <span
              key={d}
              className="py-1 text-[11px] font-semibold text-muted-foreground"
            >
              {d}
            </span>
          ))}
          {grid.flatMap((row, ri) =>
            row.map((cell, ci) => {
              if (!cell) {
                return <span key={`${ri}-${ci}`} className="aspect-square" />;
              }
              const disabled =
                (minDate != null && cell < minDate) ||
                (maxDate != null && cell > maxDate);
              const selected = cell === date;
              const isToday = cell === today;
              const hasBusy = daysWithBusy.has(cell);
              return (
                <button
                  key={cell}
                  type="button"
                  disabled={disabled}
                  onClick={() => {
                    onDateChange(cell);
                    setMonth(monthOf(cell));
                  }}
                  className={cn(
                    "relative aspect-square rounded-lg text-[13px] font-medium transition-colors",
                    disabled && "cursor-not-allowed text-muted-foreground/40",
                    !disabled && !selected && "hover:bg-muted",
                    selected && "bg-primary text-primary-foreground",
                    !selected && isToday && "ring-1 ring-primary",
                  )}
                >
                  {Number(cell.slice(8, 10))}
                  {hasBusy && !disabled && (
                    <span
                      className={cn(
                        "absolute bottom-1 left-1/2 h-1 w-1 -translate-x-1/2 rounded-full",
                        selected ? "bg-primary-foreground" : "bg-primary",
                      )}
                    />
                  )}
                </button>
              );
            }),
          )}
        </div>
        {date && (
          <p className="text-xs text-muted-foreground">
            Dipilih: {formatDateWeekday(date)}
            {busyOnDate.length > 0
              ? ` · ${busyOnDate.length} jadwal sudah ada`
              : ""}
          </p>
        )}
      </div>

      <div className="grid grid-cols-2 gap-3">
        <div className="flex flex-col gap-1.5">
          <Label>Mulai</Label>
          <select
            aria-label="Jam mulai"
            value={startOptions.includes(startTime) ? startTime : startOptions[0] ?? ""}
            disabled={startOptions.length === 0}
            onChange={(e) => {
              const next = e.target.value;
              onStartChange(next);
              const ends = TIME_OPTIONS.filter(
                (t) => t > next && rangeFree(next, t),
              );
              if (!ends.includes(endTime)) {
                onEndChange(ends[0] ?? next);
              }
            }}
            className="h-10 w-full rounded-lg border border-input bg-card px-3 font-mono text-sm text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-50"
          >
            {startOptions.length === 0 ? (
              <option value="">Tidak ada slot bebas</option>
            ) : (
              startOptions.map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))
            )}
          </select>
        </div>
        <div className="flex flex-col gap-1.5">
          <Label>Selesai</Label>
          <select
            aria-label="Jam selesai"
            value={endOptions.includes(endTime) ? endTime : endOptions[0] ?? ""}
            disabled={endOptions.length === 0}
            onChange={(e) => onEndChange(e.target.value)}
            className="h-10 w-full rounded-lg border border-input bg-card px-3 font-mono text-sm text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-50"
          >
            {endOptions.length === 0 ? (
              <option value="">Tidak ada</option>
            ) : (
              endOptions.map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))
            )}
          </select>
        </div>
      </div>
      {(selectionBusy || startOptions.length === 0) && (
        <p className="text-xs text-muted-foreground">
          {selectionBusy
            ? "Rentang ini bentrok dengan jadwal yang sudah ada."
            : "Semua jam di tanggal ini sudah terisi."}
        </p>
      )}
    </div>
  );
}
