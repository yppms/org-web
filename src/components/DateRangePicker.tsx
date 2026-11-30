"use client";

import { useEffect, useMemo, useState } from "react";
import { addMonths, monthGrid, monthOf, WEEKDAY_HEADERS } from "@/lib/calendar";
import { daysBetween, todayYmd } from "@/lib/harian";
import { cn, formatDateWeekday, formatMonthYear } from "@/lib/utils";
import { Label, StepButton } from "@/components/ui";

interface DateRangePickerProps {
  startDate: string;
  endDate: string;
  onChange: (next: { startDate: string; endDate: string }) => void;
  /** Optional lower bound (inclusive). */
  minDate?: string;
  /** Optional upper bound (inclusive). */
  maxDate?: string;
}

/**
 * Month-grid range picker (same visual language as PsychWindowPicker).
 * First tap sets mulai; second tap sets selesai. A third tap starts over.
 */
export default function DateRangePicker({
  startDate,
  endDate,
  onChange,
  minDate,
  maxDate,
}: DateRangePickerProps) {
  const today = useMemo(() => todayYmd(), []);
  const [month, setMonth] = useState(() =>
    monthOf(startDate || endDate || today),
  );
  /** After picking mulai, wait for selesai before resetting. */
  const [pickingEnd, setPickingEnd] = useState(false);

  useEffect(() => {
    if (startDate) setMonth(monthOf(startDate));
  }, [startDate]);

  const grid = useMemo(() => monthGrid(month), [month]);

  const dayCount =
    startDate && endDate && endDate >= startDate
      ? daysBetween(startDate, endDate) + 1
      : 0;

  const pick = (cell: string) => {
    if (!pickingEnd || !startDate) {
      onChange({ startDate: cell, endDate: cell });
      setPickingEnd(true);
      return;
    }
    if (cell < startDate) {
      onChange({ startDate: cell, endDate: startDate });
    } else {
      onChange({ startDate, endDate: cell });
    }
    setPickingEnd(false);
  };

  return (
    <div className="flex flex-col gap-2">
      <Label>Periode</Label>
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
            const inRange =
              !!startDate &&
              !!endDate &&
              cell >= startDate &&
              cell <= endDate;
            const isStart = cell === startDate;
            const isEnd = cell === endDate;
            const isEdge = isStart || isEnd;
            const singleDay = !!startDate && startDate === endDate;
            const isToday = cell === today;

            return (
              <button
                key={cell}
                type="button"
                disabled={disabled}
                onClick={() => pick(cell)}
                className={cn(
                  "aspect-square text-[13px] font-medium transition-colors",
                  disabled && "cursor-not-allowed text-muted-foreground/40",
                  !disabled && !inRange && "rounded-lg hover:bg-muted",
                  inRange && !isEdge && "bg-primary/15 text-foreground",
                  isEdge && "bg-primary text-primary-foreground",
                  isEdge && singleDay && "rounded-lg",
                  isStart && !singleDay && "rounded-l-lg",
                  isEnd && !singleDay && "rounded-r-lg",
                  !inRange && isToday && "ring-1 ring-primary",
                )}
              >
                {Number(cell.slice(8, 10))}
              </button>
            );
          }),
        )}
      </div>

      <div className="flex flex-col gap-0.5 text-xs text-muted-foreground">
        {startDate && endDate ? (
          <>
            <p>
              {formatDateWeekday(startDate)}
              {endDate !== startDate ? ` – ${formatDateWeekday(endDate)}` : ""}
            </p>
            <p>
              {dayCount} hari
              {pickingEnd
                ? " · pilih tanggal selesai"
                : " · ketuk lagi untuk memilih ulang"}
            </p>
          </>
        ) : (
          <p>Pilih tanggal mulai, lalu tanggal selesai.</p>
        )}
      </div>
    </div>
  );
}
