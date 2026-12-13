"use client";

import { useEffect, useMemo, useState } from "react";
import { Check } from "lucide-react";
import { ApiError, kindyStudentApi } from "@/lib/api";
import type { Psychologist, PsychSlot, PsychStatus } from "@/lib/types";
import {
  formatCalendarDateWeekday,
  formatDateTimeWeekday,
} from "@/lib/utils";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  Button,
  ErrorAlert,
} from "@/components/ui";
import Modal from "@/components/ui/Modal";

interface PsychBookingModalProps {
  open: boolean;
  mode: "book" | "reschedule";
  onClose: () => void;
  /** Only opened when the child is assigned to a psychologist. */
  status: PsychStatus & { psychologist: Psychologist };
  onChanged: () => void;
  onSuccess?: (args: { kind: "book" | "reschedule"; startAt: string }) => void;
}

const pad = (n: number) => n.toString().padStart(2, "0");

const clockOf = (iso: string) => {
  const d = new Date(iso);
  return `${pad(d.getHours())}:${pad(d.getMinutes())}`;
};

const localDayKey = (iso: string) => {
  const d = new Date(iso);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
};

const addMinutesIso = (iso: string, minutes: number) => {
  const d = new Date(iso);
  d.setMinutes(d.getMinutes() + minutes);
  return d.toISOString();
};

/** Group slots by local calendar day, times sorted. */
const groupByDay = (slots: PsychSlot[]) => {
  const map = new Map<string, PsychSlot[]>();
  const sorted = [...slots].sort((a, b) => a.startAt.localeCompare(b.startAt));
  for (const slot of sorted) {
    const key = localDayKey(slot.startAt);
    const list = map.get(key) ?? [];
    list.push(slot);
    map.set(key, list);
  }
  return [...map.entries()];
};

/**
 * Pick or change a consultation slot. Cancel lives in a separate AlertDialog
 * on the home card — this modal only books / reschedules.
 */
export default function PsychBookingModal({
  open,
  mode,
  onClose,
  status,
  onChanged,
  onSuccess,
}: PsychBookingModalProps) {
  const [selected, setSelected] = useState<string | null>(null);
  const [showAll, setShowAll] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successAt, setSuccessAt] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setSelected(null);
      setShowAll(false);
      setConfirmOpen(false);
      setError(null);
      setSubmitting(false);
      setSuccessAt(null);
    }
  }, [open, mode]);

  useEffect(() => {
    if (!successAt) return;
    const timer = window.setTimeout(() => {
      onClose();
    }, 1400);
    return () => window.clearTimeout(timer);
  }, [successAt, onClose]);

  // Recommended times first; the rest stay one tap away. With nothing
  // recommended, show everything.
  const recommended = useMemo(
    () => status.slots.filter((s) => s.recommended),
    [status.slots],
  );
  const collapsed =
    !showAll &&
    recommended.length > 0 &&
    recommended.length < status.slots.length;
  const byDay = useMemo(
    () => groupByDay(collapsed ? recommended : status.slots),
    [collapsed, recommended, status.slots],
  );
  const duration = status.assessment.durationMinutes;

  const askConfirm = () => {
    if (!selected) {
      setError("Pilih salah satu waktu");
      return;
    }
    setError(null);
    setConfirmOpen(true);
  };

  const submit = async () => {
    if (!selected) return;
    setConfirmOpen(false);
    setError(null);
    setSubmitting(true);
    try {
      if (mode === "reschedule") {
        await kindyStudentApi.reschedulePsych({ startAt: selected });
      } else {
        await kindyStudentApi.bookPsych({ startAt: selected });
      }
      onChanged();
      onSuccess?.({ kind: mode, startAt: selected });
      setSuccessAt(selected);
    } catch (err) {
      setError(
        err instanceof ApiError ? err.message : "Gagal menyimpan. Coba lagi.",
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <>
      <Modal
        open={open}
        onClose={onClose}
        title={mode === "reschedule" ? "Ubah jadwal" : "Pilih jadwal"}
        dismissable={!submitting && !confirmOpen}
        placement="center"
        className="sm:max-w-[440px]"
        actions={
          successAt ? null : (
          <>
            <Button
              variant="outline"
              size="sm"
              disabled={submitting}
              onClick={onClose}
            >
              Batal
            </Button>
            <Button
              size="sm"
              disabled={submitting || !selected}
              onClick={askConfirm}
            >
              {submitting ? "Menyimpan…" : "Lanjut"}
            </Button>
          </>
          )
        }
      >
        <div className="flex flex-col gap-3">
          {successAt ? (
            <div className="flex flex-col items-center gap-3 py-6 text-center">
              <span className="flex h-14 w-14 items-center justify-center rounded-full bg-primary text-primary-foreground shadow-card">
                <Check className="h-7 w-7" strokeWidth={3} />
              </span>
              <div className="flex flex-col gap-1">
                <p className="text-base font-semibold">
                  {mode === "reschedule"
                    ? "Jadwal berhasil diubah"
                    : "Meeting sudah terjadwal"}
                </p>
                <p className="text-sm text-muted-foreground">
                  {formatDateTimeWeekday(successAt)} s.d.{" "}
                  {clockOf(addMinutesIso(successAt, duration))}
                </p>
              </div>
            </div>
          ) : (
            <>
          {error && <ErrorAlert message={error} />}

          <p className="text-sm text-muted-foreground">
            {status.psychologist.name}
            {" · "}
            {duration} menit / meeting
          </p>

          {mode === "reschedule" && status.appointment && (
            <p className="text-xs text-muted-foreground">
              Sekarang: {formatDateTimeWeekday(status.appointment.startAt)}.
              Ubah paling lambat 1 jam sebelum meeting.
            </p>
          )}

          {status.slots.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              Belum ada jadwal tersedia. Cek berkala.
            </p>
          ) : (
            <div className="flex max-h-[min(22rem,50vh)] flex-col gap-4 overflow-y-auto pr-0.5">
              {byDay.map(([day, slots]) => (
                <div key={day} className="flex flex-col gap-2">
                  <p className="sticky top-0 z-10 bg-card py-0.5 text-sm font-semibold">
                    {formatCalendarDateWeekday(day)}
                  </p>
                  <div className="grid grid-cols-3 gap-1.5">
                    {slots.map((slot) => {
                      const active = selected === slot.startAt;
                      const end = addMinutesIso(slot.startAt, duration);
                      return (
                        <button
                          key={slot.startAt}
                          type="button"
                          aria-pressed={active}
                          onClick={() => {
                            setSelected(slot.startAt);
                            setError(null);
                          }}
                          className={`rounded-lg border px-2 py-2.5 text-center font-mono text-sm tabular-nums transition-colors ${
                            active
                              ? "border-primary bg-primary text-primary-foreground"
                              : "border-border hover:bg-muted"
                          }`}
                        >
                          {clockOf(slot.startAt)}
                          <span className="mt-0.5 block text-[11px] font-sans font-normal opacity-80">
                            s.d. {clockOf(end)}
                          </span>
                          {showAll && slot.recommended && (
                            <span
                              className={`mt-0.5 block text-[11px] font-sans font-medium ${
                                active ? "" : "text-primary"
                              }`}
                            >
                              Disarankan
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                </div>
              ))}
              {collapsed && (
                <Button
                  variant="ghost"
                  size="sm"
                  className="h-auto whitespace-normal py-2"
                  onClick={() => setShowAll(true)}
                >
                  Tidak ada yang cocok? Lihat jam lain
                </Button>
              )}
            </div>
          )}

          {selected && (
            <p className="text-sm">
              <span className="text-muted-foreground">Dipilih: </span>
              {formatDateTimeWeekday(selected)} –{" "}
              {clockOf(addMinutesIso(selected, duration))}
            </p>
          )}
            </>
          )}
        </div>
      </Modal>

      <AlertDialog open={confirmOpen} onOpenChange={setConfirmOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {mode === "reschedule"
                ? "Ubah ke jadwal ini?"
                : "Konfirmasi jadwal?"}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {selected ? (
                <>
                  {formatDateTimeWeekday(selected)} s.d.{" "}
                  {clockOf(addMinutesIso(selected, duration))} dengan{" "}
                  {status.psychologist.name} ({duration} menit).
                </>
              ) : null}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={submitting}>Batal</AlertDialogCancel>
            <AlertDialogAction
              disabled={submitting}
              onClick={() => void submit()}
            >
              Ya, simpan
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
