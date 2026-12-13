"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useParams } from "next/navigation";
import { Check, Loader2, Mail, Mic } from "lucide-react";
import { ApiError, psychPublicApi } from "@/lib/api";
import type {
  PsychAppointment,
  PsychAvailability,
  PsychPublicOverview,
  Psychologist,
} from "@/lib/types";
import {
  formatCalendarDateWeekday,
  formatDateTimeRange,
} from "@/lib/utils";
import { daysBetween, todayYmd } from "@/lib/harian";
import PsychWindowPicker, {
  overlapsBusy,
  TIME_OPTIONS,
  toIsoLocal,
} from "@/components/PsychWindowPicker";
import PsychAssignModal from "@/app/kindy/admin/components/PsychAssignModal";
import ThemeToggle from "@/components/ThemeToggle";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  Badge,
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  EmptyState,
  ErrorAlert,
  Input,
  Label,
  Spinner,
  StatCard,
} from "@/components/ui";

/**
 * Distinct card tones so each psychologist is glanceable (A→Z order).
 * Avoids page accents already in use: primary green, warning orange,
 * destructive red, and sky/info blue.
 */
// Gradients across distinct hues. Skip green/amber/red/sky — those are
// primary, warning, destructive, and info on the page.
const PSYCH_TONES = [
  { header: "bg-gradient-to-r from-cyan-600 to-blue-700 text-white" },
  { header: "bg-gradient-to-r from-amber-600 to-yellow-700 text-white" },
  { header: "bg-gradient-to-r from-red-600 to-rose-700 text-white" },
  { header: "bg-gradient-to-r from-rose-600 to-orange-700 text-white" },
  { header: "bg-gradient-to-r from-indigo-600 to-cyan-700 text-white" },
  { header: "bg-gradient-to-r from-slate-600 to-zinc-700 text-white" },
] as const;

const psychTone = (index: number) =>
  PSYCH_TONES[((index % PSYCH_TONES.length) + PSYCH_TONES.length) % PSYCH_TONES.length];

const clockOf = (iso: string) => {
  const d = new Date(iso);
  return `${d.getHours().toString().padStart(2, "0")}:${d
    .getMinutes()
    .toString()
    .padStart(2, "0")}`;
};

const clockRange = (startAt: string, endAt: string) =>
  `${clockOf(startAt)}–${clockOf(endAt)}`;

const dayKey = (iso: string) => {
  const d = new Date(iso);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
};

const windowMeetingCount = (
  w: PsychAvailability,
  appointments: PsychAppointment[],
) =>
  appointments.filter(
    (a) =>
      a.psychologistId === w.psychologistId &&
      a.startAt < w.endAt &&
      a.endAt > w.startAt,
  ).length;

type BusyKind = "email" | "avail" | "delete" | "assign";

type Flash = { title: string; detail?: string };

/**
 * Shared schedule for the whole psychologist team — everyone sees all
 * appointments and can edit any colleague's hours (group coordination).
 */
export default function PsikologPageContent() {
  const params = useParams();
  const token = typeof params.token === "string" ? params.token : "";

  const [data, setData] = useState<PsychPublicOverview | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [flash, setFlash] = useState<Flash | null>(null);
  const [busy, setBusy] = useState<{
    psychId: string;
    kind: BusyKind;
    windowId?: string;
  } | null>(null);

  const [assignPsych, setAssignPsych] = useState<Psychologist | null>(null);
  const [availPsych, setAvailPsych] = useState<Psychologist | null>(null);
  const [date, setDate] = useState(todayYmd());
  const [startTime, setStartTime] = useState("09:00");
  const [endTime, setEndTime] = useState("12:00");
  const [emailDrafts, setEmailDrafts] = useState<Record<string, string>>({});
  const [emailPsych, setEmailPsych] = useState<Psychologist | null>(null);
  const [pendingDelete, setPendingDelete] = useState<{
    psychId: string;
    window: PsychAvailability;
  } | null>(null);
  /** Explain why Hapus is blocked (window still has bookings). */
  const [blockedDelete, setBlockedDelete] = useState<PsychAvailability | null>(
    null,
  );

  const load = useCallback(
    async (opts?: { silent?: boolean }) => {
      if (!token) return;
      if (!opts?.silent) {
        setLoading(true);
        setError(null);
      }
      try {
        const res = await psychPublicApi.getOverview(token);
        const overview = res.data ?? null;
        setData(overview);
        if (overview) {
          setEmailDrafts((prev) => {
            const drafts: Record<string, string> = { ...prev };
            for (const p of overview.psychologists) {
              if (drafts[p.id] === undefined) drafts[p.id] = p.email ?? "";
            }
            return drafts;
          });
        }
      } catch (err) {
        if (!opts?.silent) {
          setError(
            err instanceof ApiError
              ? err.message
              : "Tautan tidak valid atau kedaluwarsa",
          );
          setData(null);
        }
      } finally {
        if (!opts?.silent) setLoading(false);
      }
    },
    [token],
  );

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    if (!flash) return;
    const timer = window.setTimeout(() => setFlash(null), 2800);
    return () => window.clearTimeout(timer);
  }, [flash]);

  const run = async (
    psychId: string,
    kind: BusyKind,
    action: () => Promise<unknown>,
    fallback: string,
    opts?: {
      windowId?: string;
      success?: Flash;
    },
  ) => {
    setActionError(null);
    setBusy({ psychId, kind, windowId: opts?.windowId });
    try {
      await action();
      await load({ silent: true });
      if (opts?.success) setFlash(opts.success);
      return true;
    } catch (err) {
      setActionError(err instanceof ApiError ? err.message : fallback);
      return false;
    } finally {
      setBusy(null);
    }
  };

  const windowsByPsych = useMemo(() => {
    const map = new Map<string, NonNullable<typeof data>["availabilities"]>();
    for (const w of data?.availabilities ?? []) {
      const list = map.get(w.psychologistId) ?? [];
      list.push(w);
      map.set(w.psychologistId, list);
    }
    return map;
  }, [data]);

  const namesFor = useCallback(
    (psychId: string) =>
      (data?.assignments ?? [])
        .filter((a) => a.psychologistId === psychId)
        .map((a) => a.kindyStudentName),
    [data],
  );

  const takenByOthersFor = useCallback(
    (psychId: string) => {
      const map = new Map<string, string>();
      for (const a of data?.assignments ?? []) {
        if (a.psychologistId === psychId) continue;
        const name =
          a.psychologist?.name ??
          data?.psychologists.find((p) => p.id === a.psychologistId)?.name ??
          "psikolog lain";
        map.set(a.kindyStudentName, name);
      }
      return map;
    },
    [data],
  );

  /** Psychologist → days → appointments (psychologists A→Z). */
  const apptsGrouped = useMemo(() => {
    if (!data) return [];
    const byPsych = new Map<string, PsychAppointment[]>();
    for (const a of data.appointments) {
      const list = byPsych.get(a.psychologistId) ?? [];
      list.push(a);
      byPsych.set(a.psychologistId, list);
    }
    const psychs = [...data.psychologists].sort((a, b) =>
      a.name.localeCompare(b.name, "id", { sensitivity: "base" }),
    );
    return psychs
      .map((p) => {
        const list = (byPsych.get(p.id) ?? [])
          .slice()
          .sort((a, b) => a.startAt.localeCompare(b.startAt));
        const days = new Map<string, PsychAppointment[]>();
        for (const a of list) {
          const k = dayKey(a.startAt);
          const row = days.get(k) ?? [];
          row.push(a);
          days.set(k, row);
        }
        return {
          psych: p,
          days: [...days.entries()].map(([ymd, appts]) => ({ ymd, appts })),
          count: list.length,
        };
      })
      .filter((g) => g.days.length > 0);
  }, [data]);

  if (loading) {
    return <Spinner variant="page" label="Memuat jadwal..." />;
  }

  if (error || !data) {
    return (
      <div className="flex min-h-[100dvh] items-center justify-center p-5">
        <ErrorAlert message={error ?? "Tidak dapat memuat jadwal"} />
      </div>
    );
  }

  const { assessment, appointments, students = [] } = data;
  const psychologists = [...data.psychologists].sort((a, b) =>
    a.name.localeCompare(b.name, "id", { sensitivity: "base" }),
  );
  const toneByPsychId = new Map(
    psychologists.map((p, i) => [p.id, psychTone(i)] as const),
  );
  const availWindows = availPsych
    ? (windowsByPsych.get(availPsych.id) ?? [])
    : [];
  const canAdd =
    !!availPsych &&
    !!date &&
    endTime > startTime &&
    TIME_OPTIONS.includes(startTime) &&
    !overlapsBusy(date, startTime, endTime, availWindows);

  const openAvailDialog = (p: Psychologist) => {
    const t = todayYmd();
    setActionError(null);
    setDate(t < assessment.startDate ? assessment.startDate : t);
    setStartTime("09:00");
    setEndTime("12:00");
    setAvailPsych(p);
  };

  const addAvailability = () => {
    if (!availPsych || !canAdd) return;
    const psychName = availPsych.name;
    const rangeLabel = `${formatCalendarDateWeekday(date)} · ${startTime}–${endTime}`;
    void run(
      availPsych.id,
      "avail",
      () =>
        psychPublicApi.addAvailability(token, {
          psychologistId: availPsych.id,
          startAt: toIsoLocal(date, startTime),
          endAt: toIsoLocal(date, endTime),
        }),
      "Gagal menambah ketersediaan",
      {
        success: {
          title: `Jam ditambahkan · ${psychName}`,
          detail: rangeLabel,
        },
      },
    );
  };

  const openEmailDialog = (p: Psychologist) => {
    setActionError(null);
    setEmailDrafts((prev) => ({
      ...prev,
      [p.id]: p.email ?? prev[p.id] ?? "",
    }));
    setEmailPsych(p);
  };

  const saveEmail = () => {
    if (!emailPsych) return;
    const p = emailPsych;
    const value = (emailDrafts[p.id] ?? "").trim() || null;
    void run(
      p.id,
      "email",
      async () => {
        await psychPublicApi.setEmail(token, {
          psychologistId: p.id,
          email: value,
        });
        setEmailDrafts((prev) => ({ ...prev, [p.id]: value ?? "" }));
        setEmailPsych(null);
      },
      "Gagal menyimpan email",
      {
        success: {
          title: value
            ? `Email disimpan · ${p.name}`
            : `Notifikasi dimatikan · ${p.name}`,
          detail: value ?? "Tidak ada email aktif",
        },
      },
    );
  };

  const confirmDelete = () => {
    if (!pendingDelete || busy) return;
    const { psychId, window: w } = pendingDelete;
    const psychName =
      psychologists.find((p) => p.id === psychId)?.name ?? "psikolog";
    void run(
      psychId,
      "delete",
      async () => {
        await psychPublicApi.deleteAvailability(token, w.id);
        setPendingDelete(null);
      },
      "Gagal menghapus jam",
      {
        windowId: w.id,
        success: {
          title: `Jam dihapus · ${psychName}`,
          detail: formatDateTimeRange(w.startAt, w.endAt),
        },
      },
    );
  };

  const pageError =
    !emailPsych && !availPsych && !assignPsych && !pendingDelete
      ? actionError
      : null;

  return (
    <div className="min-h-[100dvh]">
      <header className="sticky top-0 z-40 border-b border-border/60 bg-card/75 backdrop-blur-md">
        <div className="flex items-center justify-between gap-3 px-5 py-3.5">
          <div className="min-w-0">
            <h1 className="text-base font-semibold">Psikolog & Orang Tua</h1>
            <p className="truncate text-xs text-muted-foreground">
              {assessment.name}
              {assessment.location ? ` · ${assessment.location}` : ""}
            </p>
          </div>
          <ThemeToggle />
        </div>
      </header>

      {/* Above dialogs so success is visible after add-hours / email / assign. */}
      {flash && (
        <div
          role="status"
          className="fixed bottom-4 left-4 right-4 z-[100] mx-auto max-w-md"
        >
          <div className="flex items-start gap-3 rounded-lg border border-primary/20 bg-card px-3 py-3 shadow-lg">
            <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-primary text-primary-foreground">
              <Check className="h-4 w-4" strokeWidth={3} />
            </span>
            <div className="min-w-0">
              <p className="text-sm font-semibold">{flash.title}</p>
              {flash.detail && (
                <p className="text-xs text-muted-foreground">{flash.detail}</p>
              )}
            </div>
          </div>
        </div>
      )}

      <main className="flex flex-col gap-4 overflow-x-hidden p-5 pb-10">
        <div
          role="note"
          className="flex items-start gap-2 rounded-lg bg-warning-soft px-3 py-2.5 text-[13px] font-medium text-warning"
        >
          <Mic className="mt-0.5 h-4 w-4 shrink-0" />
          <span>Jangan lupa untuk merekam percakapan dengan orang tua.</span>
        </div>

        {pageError && <ErrorAlert message={pageError} />}

        <div className="rounded-xl border border-border bg-card px-4 py-3.5 shadow-card">
          <p className="text-xs text-muted-foreground">Periode</p>
          <p className="mt-1 text-sm font-semibold leading-snug">
            {formatCalendarDateWeekday(assessment.startDate)}
            <span className="font-normal text-muted-foreground"> s.d. </span>
            {formatCalendarDateWeekday(assessment.endDate)}
          </p>
          <p className="mt-1 text-xs text-muted-foreground">
            {daysBetween(assessment.startDate, assessment.endDate) + 1} hari ·
            slot {assessment.durationMinutes} menit
          </p>
        </div>

        <div className="grid grid-cols-3 gap-3">
          <StatCard
            label="Slot"
            value={`${assessment.durationMinutes}`}
            hint="menit"
          />
          <StatCard
            label="Psikolog"
            value={String(psychologists.length)}
          />
          <StatCard
            label="Meeting"
            value={String(appointments.length)}
          />
        </div>

        <Card>
          <CardHeader className="border-b border-border">
            <div className="flex min-w-0 items-center justify-between gap-2">
              <CardTitle>Semua meeting</CardTitle>
              {appointments.length > 0 && (
                <Badge variant="secondary">{appointments.length}</Badge>
              )}
            </div>
          </CardHeader>
          <CardContent className="flex flex-col gap-4 pt-3">
            {apptsGrouped.length === 0 ? (
              <EmptyState message="Belum ada meeting terjadwal" />
            ) : (
              apptsGrouped.map(({ psych, days, count }) => {
                const tone =
                  toneByPsychId.get(psych.id) ?? psychTone(0);
                return (
                <div
                  key={psych.id}
                  className="overflow-hidden rounded-lg border border-border"
                >
                  <div
                    className={`flex min-w-0 items-center gap-2 border-b border-border ${tone.header} px-3 py-2.5`}
                  >
                    <p className="min-w-0 flex-1 truncate text-sm font-semibold text-inherit">
                      {psych.name}
                    </p>
                    <Badge
                      className="shrink-0 border-0 bg-black/20 text-inherit"
                    >
                      {count} meeting
                    </Badge>
                  </div>
                  <div className="flex flex-col gap-3 p-3">
                    {days.map(({ ymd, appts }) => (
                      <div key={ymd} className="flex flex-col gap-1.5">
                        <p className="text-xs font-medium text-muted-foreground">
                          {formatCalendarDateWeekday(ymd)}
                        </p>
                        <ul className="flex flex-col gap-1.5">
                          {appts.map((a) => (
                            <li
                              key={a.id}
                              className="flex min-w-0 items-center gap-2.5 rounded-md bg-muted/50 px-2.5 py-2"
                            >
                              <span className="shrink-0 rounded-md bg-muted px-2 py-1 font-mono text-[12px] font-semibold tabular-nums text-foreground">
                                {clockRange(a.startAt, a.endAt)}
                              </span>
                              <span className="min-w-0 truncate text-sm">
                                {a.kindyStudentName}
                              </span>
                            </li>
                          ))}
                        </ul>
                      </div>
                    ))}
                  </div>
                </div>
                );
              })
            )}
          </CardContent>
        </Card>

        <div className="flex flex-col gap-2">
          <h2 className="text-sm font-semibold">Psikolog & ketersediaan</h2>
          {psychologists.length === 0 ? (
            <EmptyState message="Admin belum menambahkan psikolog" />
          ) : (
            psychologists.map((p, psychIndex) => {
              const wins = windowsByPsych.get(p.id) ?? [];
              const kids = namesFor(p.id);
              const deletingThis =
                busy?.psychId === p.id && busy?.kind === "delete";
              const hasEmail = !!(p.email && p.email.trim());
              const assigningThis =
                busy?.psychId === p.id && busy?.kind === "assign";
              const tone = psychTone(psychIndex);

              return (
                <Card
                  key={p.id}
                  className="overflow-hidden border border-border"
                >
                  <CardHeader
                    className={`border-b border-border ${tone.header}`}
                  >
                    <div className="flex min-w-0 flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
                      <div className="min-w-0">
                        <CardTitle className="min-w-0 text-inherit">
                          {p.name}
                        </CardTitle>
                        {hasEmail ? (
                          <p className="mt-1 flex min-w-0 items-center gap-1.5 text-xs opacity-90">
                            <Mail className="h-3 w-3 shrink-0" aria-hidden />
                            <span className="truncate">{p.email}</span>
                          </p>
                        ) : (
                          <p className="mt-1 text-xs opacity-90">
                            Notifikasi email apabila ada booking
                          </p>
                        )}
                      </div>
                      <Button
                        size="sm"
                        variant="outline"
                        className="shrink-0 self-start border-white/50 bg-white/20 text-inherit hover:bg-white/30 hover:text-inherit"
                        disabled={!!busy}
                        onClick={() => openEmailDialog(p)}
                      >
                        {hasEmail && (
                          <Check className="h-3.5 w-3.5" aria-hidden />
                        )}
                        {hasEmail ? "Ubah email" : "Atur email"}
                      </Button>
                    </div>
                  </CardHeader>
                  <CardContent className="flex flex-col gap-3 pt-3">
                    <div className="flex flex-col gap-2">
                      <div className="rounded-lg border border-border bg-muted/40 px-3 py-2.5">
                        <div className="flex min-w-0 items-center justify-between gap-2">
                          <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                            Anak
                          </p>
                          <Badge variant="secondary" className="shrink-0">
                            {kids.length}
                          </Badge>
                        </div>
                        {kids.length === 0 ? (
                          <p className="mt-1.5 text-sm text-muted-foreground">
                            Tambahkan anak yang diasesmen
                          </p>
                        ) : (
                          <p className="mt-1.5 text-sm leading-snug">
                            {kids.join(", ")}
                          </p>
                        )}
                      </div>
                      <Button
                        size="sm"
                        variant="outline"
                        className="w-full"
                        disabled={!!busy}
                        onClick={() => {
                          setActionError(null);
                          setAssignPsych(p);
                        }}
                      >
                        {assigningThis ? (
                          <span className="inline-flex items-center gap-1.5">
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                            Menyimpan…
                          </span>
                        ) : (
                          "Tambah anak"
                        )}
                      </Button>
                    </div>

                    <div className="flex flex-col gap-2">
                      <div className="rounded-lg border border-border bg-muted/40 px-3 py-2.5">
                        <p className="text-center text-xs font-medium uppercase tracking-wide text-muted-foreground">
                          Jadwal tersedia
                        </p>
                        {wins.length === 0 ? (
                          <p className="mt-1.5 text-center text-sm text-muted-foreground">
                            Belum ada jadwal. Tambah agar orang tua bisa memilih
                            slot.
                          </p>
                        ) : (
                          <ul className="mt-1.5 flex flex-col gap-1.5">
                            {wins.map((w) => {
                              const meetingCount = windowMeetingCount(
                                w,
                                appointments,
                              );
                              const hasBooking = meetingCount > 0;
                              const deletingRow =
                                deletingThis && busy.windowId === w.id;
                              return (
                                <li
                                  key={w.id}
                                  className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1 rounded-md bg-background px-2.5 py-2"
                                >
                                  <p className="min-w-0 flex-1 text-[13px]">
                                    {formatDateTimeRange(w.startAt, w.endAt)}
                                  </p>
                                  {hasBooking && (
                                    <Badge
                                      variant="secondary"
                                      className="shrink-0"
                                      title={`${meetingCount} meeting`}
                                      aria-label={`${meetingCount} meeting`}
                                    >
                                      {meetingCount}
                                    </Badge>
                                  )}
                                  <Button
                                    size="sm"
                                    variant="outline"
                                    className="shrink-0"
                                    aria-disabled={hasBooking || !!busy}
                                    disabled={
                                      (!!busy && !hasBooking) || deletingRow
                                    }
                                    onClick={() => {
                                      if (hasBooking) {
                                        setBlockedDelete(w);
                                        return;
                                      }
                                      if (busy) return;
                                      setActionError(null);
                                      setPendingDelete({
                                        psychId: p.id,
                                        window: w,
                                      });
                                    }}
                                  >
                                    {deletingRow ? (
                                      <span className="inline-flex items-center gap-1.5">
                                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                        Menghapus…
                                      </span>
                                    ) : (
                                      "Hapus"
                                    )}
                                  </Button>
                                </li>
                              );
                            })}
                          </ul>
                        )}
                      </div>
                      <Button
                        size="sm"
                        variant="outline"
                        className="w-full"
                        disabled={!!busy}
                        onClick={() => openAvailDialog(p)}
                      >
                        Tambah jadwal
                      </Button>
                    </div>
                  </CardContent>
                </Card>
              );
            })
          )}
        </div>
      </main>

      <AlertDialog
        open={!!pendingDelete}
        onOpenChange={(open) => {
          if (!open && busy?.kind !== "delete") {
            setPendingDelete(null);
            setActionError(null);
          }
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Hapus jam ini?</AlertDialogTitle>
            <AlertDialogDescription>
              {pendingDelete
                ? formatDateTimeRange(
                    pendingDelete.window.startAt,
                    pendingDelete.window.endAt,
                  )
                : null}
              . Slot kosong di rentang ini tidak lagi bisa dipesan.
            </AlertDialogDescription>
          </AlertDialogHeader>
          {actionError && pendingDelete && (
            <ErrorAlert message={actionError} />
          )}
          <AlertDialogFooter>
            <AlertDialogCancel disabled={busy?.kind === "delete"}>
              Batal
            </AlertDialogCancel>
            <AlertDialogAction
              disabled={busy?.kind === "delete"}
              onClick={(e) => {
                e.preventDefault();
                confirmDelete();
              }}
            >
              {busy?.kind === "delete" ? (
                <span className="inline-flex items-center gap-2">
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  Menghapus…
                </span>
              ) : (
                "Hapus"
              )}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog
        open={!!blockedDelete}
        onOpenChange={(open) => {
          if (!open) setBlockedDelete(null);
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Tidak bisa dihapus</AlertDialogTitle>
            <AlertDialogDescription>
              {blockedDelete
                ? formatDateTimeRange(
                    blockedDelete.startAt,
                    blockedDelete.endAt,
                  )
                : null}{" "}
              masih punya meeting aktif. Batalkan atau pindahkan meeting dulu
              sebelum menghapus jadwal ini.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogAction onClick={() => setBlockedDelete(null)}>
              Mengerti
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <Dialog
        open={!!availPsych}
        onOpenChange={(open) => {
          if (!open && busy?.kind !== "avail") {
            setAvailPsych(null);
            setActionError(null);
          }
        }}
      >
        <DialogContent className="flex max-h-[85dvh] flex-col">
          <DialogHeader>
            <DialogTitle>
              {availPsych
                ? `Tambah jadwal · ${availPsych.name}`
                : "Tambah jadwal"}
            </DialogTitle>
          </DialogHeader>
          {actionError && availPsych && (
            <ErrorAlert message={actionError} />
          )}
          <div className="min-h-0 flex-1 overflow-y-auto">
            <PsychWindowPicker
              date={date}
              startTime={startTime}
              endTime={endTime}
              onDateChange={setDate}
              onStartChange={setStartTime}
              onEndChange={setEndTime}
              minDate={assessment.startDate}
              maxDate={assessment.endDate}
              busyRanges={availWindows}
            />
          </div>
          <DialogFooter>
            <Button
              variant="outline"
              disabled={busy?.kind === "avail"}
              onClick={() => {
                setAvailPsych(null);
                setActionError(null);
              }}
            >
              Selesai
            </Button>
            <Button
              disabled={!!busy || !canAdd}
              onClick={() => addAvailability()}
            >
              {busy?.kind === "avail" ? (
                <span className="inline-flex items-center gap-2">
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  Menyimpan…
                </span>
              ) : (
                "Tambah"
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog
        open={!!emailPsych}
        onOpenChange={(open) => {
          if (!open && busy?.kind !== "email") {
            setEmailPsych(null);
            setActionError(null);
          }
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Notifikasi email</DialogTitle>
            <DialogDescription>
              {emailPsych
                ? `Email untuk ${emailPsych.name} — pemberitahuan saat ada meeting baru, diubah, atau dibatalkan. Kosongkan untuk mematikan.`
                : null}
            </DialogDescription>
          </DialogHeader>
          {actionError && emailPsych && (
            <ErrorAlert message={actionError} />
          )}
          {emailPsych && (
            <div className="flex flex-col gap-1.5">
              <Label>Email</Label>
              <Input
                type="email"
                placeholder="nama@contoh.com"
                disabled={busy?.kind === "email"}
                value={emailDrafts[emailPsych.id] ?? ""}
                onChange={(e) =>
                  setEmailDrafts((prev) => ({
                    ...prev,
                    [emailPsych.id]: e.target.value,
                  }))
                }
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    saveEmail();
                  }
                }}
              />
            </div>
          )}
          <DialogFooter>
            <Button
              variant="outline"
              disabled={busy?.kind === "email"}
              onClick={() => {
                setEmailPsych(null);
                setActionError(null);
              }}
            >
              Batal
            </Button>
            <Button
              disabled={busy?.kind === "email"}
              onClick={() => saveEmail()}
            >
              {busy?.kind === "email" ? (
                <span className="inline-flex items-center gap-2">
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  Menyimpan…
                </span>
              ) : (
                "Simpan"
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <PsychAssignModal
        open={!!assignPsych}
        psychologist={assignPsych}
        assignedNames={assignPsych ? namesFor(assignPsych.id) : []}
        takenByOthers={
          assignPsych ? takenByOthersFor(assignPsych.id) : new Map()
        }
        students={students}
        saving={busy?.kind === "assign"}
        error={assignPsych ? actionError : null}
        onClose={() => {
          if (busy?.kind === "assign") return;
          setAssignPsych(null);
          setActionError(null);
        }}
        onSave={(studentNames) => {
          if (!assignPsych) return;
          const psychName = assignPsych.name;
          const count = studentNames.length;
          void run(
            assignPsych.id,
            "assign",
            async () => {
              await psychPublicApi.setAssignments(token, {
                psychologistId: assignPsych.id,
                studentNames,
              });
              setAssignPsych(null);
            },
            "Gagal menyimpan penugasan",
            {
              success: {
                title: `Daftar anak disimpan · ${psychName}`,
                detail:
                  count === 0
                    ? "Tidak ada anak ditugaskan"
                    : `${count} anak`,
              },
            },
          );
        }}
      />
    </div>
  );
}
