"use client";

import { useEffect, useState } from "react";
import type { PsychAvailability, Psychologist } from "@/lib/types";
import { formatDateTimeRange } from "@/lib/utils";
import { todayYmd } from "@/lib/harian";
import PsychWindowPicker, {
  overlapsBusy,
  TIME_OPTIONS,
  toIsoLocal,
} from "@/components/PsychWindowPicker";
import {
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  EmptyState,
} from "@/components/ui";

interface PsychAvailabilityModalProps {
  open: boolean;
  psychologist: Psychologist | null;
  windows: PsychAvailability[];
  onClose: () => void;
  onAdd: (startAt: string, endAt: string) => void;
  onDelete: (id: string) => void;
  minDate?: string;
  maxDate?: string;
}

/**
 * Manage availability windows: month calendar + 24h start/end (no AM/PM).
 */
export default function PsychAvailabilityModal({
  open,
  psychologist,
  windows,
  onClose,
  onAdd,
  onDelete,
  minDate,
  maxDate,
}: PsychAvailabilityModalProps) {
  const [date, setDate] = useState(todayYmd());
  const [startTime, setStartTime] = useState("09:00");
  const [endTime, setEndTime] = useState("12:00");

  useEffect(() => {
    if (open) {
      const t = todayYmd();
      setDate(minDate && t < minDate ? minDate : t);
      setStartTime("09:00");
      setEndTime("12:00");
    }
  }, [open, minDate]);

  if (!open || !psychologist) return null;

  const canAdd =
    !!date &&
    !!startTime &&
    !!endTime &&
    endTime > startTime &&
    TIME_OPTIONS.includes(startTime) &&
    !overlapsBusy(date, startTime, endTime, windows);

  return (
    <Dialog
      open
      onOpenChange={(next) => {
        if (!next) onClose();
      }}
    >
      <DialogContent className="flex max-h-[85dvh] flex-col">
        <DialogHeader>
          <DialogTitle>Jadwal {psychologist.name}</DialogTitle>
          <DialogDescription>
            Pilih tanggal di kalender, lalu jam mulai–selesai. Slot orang tua
            mengikuti durasi asesmen.
          </DialogDescription>
        </DialogHeader>

        <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto">
          {windows.length === 0 ? (
            <EmptyState message="Belum ada jadwal" />
          ) : (
            <ul className="flex flex-col gap-2">
              {windows.map((w) => (
                <li
                  key={w.id}
                  className="flex min-w-0 flex-wrap items-start gap-x-2 gap-y-1 rounded-lg border border-border px-3 py-2"
                >
                  <p className="min-w-0 text-[13px]">
                    {formatDateTimeRange(w.startAt, w.endAt)}
                  </p>
                  <Button
                    size="sm"
                    variant="outline"
                    className="ml-auto shrink-0"
                    onClick={() => onDelete(w.id)}
                  >
                    Hapus
                  </Button>
                </li>
              ))}
            </ul>
          )}

          <div className="flex flex-col gap-3 border-t border-border pt-3">
            <p className="text-sm font-medium">Tambah jendela</p>
            <PsychWindowPicker
              date={date}
              startTime={startTime}
              endTime={endTime}
              onDateChange={setDate}
              onStartChange={setStartTime}
              onEndChange={setEndTime}
              minDate={minDate}
              maxDate={maxDate}
              busyRanges={windows}
            />
            <Button
              size="sm"
              disabled={!canAdd}
              onClick={() => {
                if (!canAdd) return;
                onAdd(toIsoLocal(date, startTime), toIsoLocal(date, endTime));
              }}
            >
              Tambah
            </Button>
          </div>
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            Tutup
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
