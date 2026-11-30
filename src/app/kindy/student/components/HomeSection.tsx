"use client";

import { useEffect, useMemo, useState } from "react";
import { Check } from "lucide-react";
import kindyStudentApi, { ApiError } from "@/lib/api";
import { useApi } from "@/hooks/useApi";
import {
  CalendarEvent,
  HarianDay,
  HarianIndexEntry,
  HarianMedia,
  Infaq,
  Invoice,
  KindyStudent,
  Payment,
  PsychStatus,
  Saving,
  StudentStats,
} from "@/lib/types";
import {
  addressOf,
  formatCurrency,
  formatDate,
  formatDateTimeWeekday,
} from "@/lib/utils";
import {
  daysBetween,
  relativeDayLabel,
  todayYmd,
  weekdayName,
} from "@/lib/harian";
import { countdownLabel, upcoming } from "@/lib/calendar";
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
  EmptyState,
  ErrorAlert,
  Spinner,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui";
import type { BadgeProps } from "@/components/ui/badge";
import ActivityRow from "./ActivityRow";
import { DayGroups } from "./harian/DayCard";
import { awayLine, isAway } from "@/lib/attendance";
import UpcomingEventRow, { isNow } from "./calendar/UpcomingEventRow";
import type { StudentSection } from "./Navigation";
import PsychBookingModal from "./modals/PsychBookingModal";

interface HomeSectionProps {
  profile: KindyStudent;
  stats: StudentStats;
  onNavigate: (section: StudentSection) => void;
  onOpenMedia: (items: HarianMedia[], index: number) => void;
}

/**
 * One activity row's worth of data, whatever type it came from.
 *
 * The row is titled by its `type` — this card shows the newest of each kind,
 * so "Tagihan" / "Pembayaran" is what distinguishes one row from the next.
 * The individual record's `name` belongs in the subline beside its date.
 */
interface LatestActivity {
  key: string;
  /** Section this came from: "Tagihan", "Pembayaran", "Tabungan", "Infaq". */
  type: string;
  /** The specific record, e.g. an invoice name. Null when it has no name. */
  name: string | null;
  date: string;
  /** Epoch ms of `date` — what the rows are ordered by; `date` is display-only. */
  at: number;
  amount: string;
  badge: string;
  badgeVariant: BadgeProps["variant"];
}

/** "regular-jul-26-prorate · 13-Jul-26", or just the date when unnamed. */
const detailOf = (row: LatestActivity): string =>
  row.name && row.name !== row.type ? `${row.name} · ${row.date}` : row.date;

/**
 * What a payment paid off. One payment can be split across several invoices
 * (and partly from savings), so the extra ones are counted rather than listed
 * — the full breakdown lives in the Keuangan tab.
 */
const invoicesPaidBy = (payment: Payment): string | null => {
  const names = payment.appliedInvoices?.length
    ? payment.appliedInvoices.map((applied) => applied.invoiceName)
    : payment.invoiceName
      ? [payment.invoiceName]
      : [];
  if (names.length === 0) return null;
  return names.length === 1
    ? names[0]
    : `${names[0]} +${names.length - 1} lagi`;
};

/**
 * The newest day in the harian index, plus its content. `day` is null when the
 * index lists the date with nothing behind it — no report and no meal — which
 * is how an absence arrives, since the class report is withheld on a day the
 * child missed.
 */
interface LatestHarian {
  entry: HarianIndexEntry;
  day: HarianDay | null;
}

/**
 * Same line as the feed's no-report row: "Mas Barra sakit: demam", "Mas Barra
 * izin: acara keluarga", with "belum ada info" when the teacher left the note
 * blank.
 */
const awayLabel = (entry: HarianIndexEntry, who: string) =>
  isAway(entry.attendance)
    ? awayLine(who, entry.attendance, entry.attendanceNote)
    : "Belum ada catatan.";

const INVOICE_STATUS: Record<
  string,
  { text: string; variant: BadgeProps["variant"] }
> = {
  issued: { text: "Terbit", variant: "warning" },
  paid: { text: "Lunas", variant: "default" },
  partial: { text: "Sebagian", variant: "warning" },
  overdue: { text: "Terlambat", variant: "destructive" },
};

const SAVING_STATUS: Record<
  string,
  { text: string; variant: BadgeProps["variant"] }
> = {
  SUCCESS: { text: "Sukses", variant: "default" },
  REQUEST: { text: "Diproses", variant: "warning" },
  FAIL: { text: "Gagal", variant: "destructive" },
};

/**
 * An event this close jumps to the top of Beranda: a holiday or a first day
 * a week out is something to plan around, further off it is just news.
 */
const SOON_DAYS = 7;

/** Newest first by the backend's running number. */
const newest = <T extends { no: number }>(rows: T[]): T | undefined =>
  [...rows].sort((a, b) => b.no - a.no)[0];

/**
 * Beranda — the landing tab. Composes a summary of every other tab: what is
 * owed, the latest daily report, and recent money movement.
 *
 * Card order is driven by urgency rather than a fixed layout: an overdue bill
 * jumps to the top, and when nothing is overdue the bill sinks below the
 * report, because on a normal day the thing a parent opens this for is what
 * their child did today. The next calendar event sits under the report, and
 * jumps above everything once it is a week away or already under way.
 */
export default function HomeSection({
  profile,
  stats,
  onNavigate,
  onOpenMedia,
}: HomeSectionProps) {
  const [activity, setActivity] = useState<LatestActivity[] | null>(null);
  const [latest, setLatest] = useState<LatestHarian | null>(null);
  const [harianLoading, setHarianLoading] = useState(true);
  const [psych, setPsych] = useState<PsychStatus | null>(null);
  const [psychLoading, setPsychLoading] = useState(true);
  const [psychBookMode, setPsychBookMode] = useState<"book" | "reschedule" | null>(
    null,
  );
  const [psychCancelOpen, setPsychCancelOpen] = useState(false);
  const [psychCancelBusy, setPsychCancelBusy] = useState(false);
  const [psychCancelError, setPsychCancelError] = useState<string | null>(null);
  const [psychSuccess, setPsychSuccess] = useState<null | {
    title: string;
    detail: string;
  }>(null);

  // The single next event on the school calendar.
  const today = useMemo(() => todayYmd(), []);
  const calendar = useApi<CalendarEvent[]>(() => kindyStudentApi.getCalendar());
  const nextEvent = useMemo(
    () => upcoming(calendar.data ?? [], today)[0] ?? null,
    [calendar.data, today],
  );
  const eventSoon =
    !!nextEvent &&
    (isNow(countdownLabel(nextEvent, today)) ||
      daysBetween(today, nextEvent.startDate) <= SOON_DAYS);

  const refreshPsych = () => {
    setPsychLoading(true);
    kindyStudentApi
      .getPsychStatus()
      .then((res) => setPsych(res.data ?? null))
      .catch(() => setPsych(null))
      .finally(() => setPsychLoading(false));
  };

  useEffect(() => {
    refreshPsych();
  }, []);

  useEffect(() => {
    let cancelled = false;

    // Each card degrades on its own — one failing endpoint shouldn't blank the
    // whole landing screen.
    Promise.all([
      kindyStudentApi.getInvoices().catch(() => null),
      kindyStudentApi.getPayments().catch(() => null),
      kindyStudentApi.getSavings().catch(() => null),
      kindyStudentApi.getInfaq().catch(() => null),
    ]).then(([invoices, payments, savings, infaq]) => {
      if (cancelled) return;

      const rows: LatestActivity[] = [];

      const invoice = newest<Invoice>(invoices?.data ?? []);
      if (invoice) {
        const status = INVOICE_STATUS[invoice.status] ?? {
          text: invoice.status,
          variant: "secondary" as const,
        };
        rows.push({
          key: `invoice-${invoice.id}`,
          type: "Tagihan",
          name: invoice.name,
          date: formatDate(invoice.startDate),
          at: new Date(invoice.startDate).getTime(),
          amount: formatCurrency(invoice.amount),
          badge: status.text,
          badgeVariant: status.variant,
        });
      }

      const payment = newest<Payment>(payments?.data ?? []);
      if (payment) {
        rows.push({
          key: `payment-${payment.id}`,
          // Negative = the school paying a refund back to the parent.
          type: payment.amount < 0 ? "Refund" : "Pembayaran",
          // Both the bank reference and what it settled — they answer
          // different questions ("which transfer was this?" vs "what did it
          // pay?"). detailOf appends the date after them.
          name:
            [payment.reference, invoicesPaidBy(payment)]
              .filter(Boolean)
              .join(" · ") || null,
          date: formatDate(payment.date),
          at: new Date(payment.date).getTime(),
          amount: formatCurrency(payment.amount),
          badge: "Sukses",
          badgeVariant: "default",
        });
      }

      const saving = newest<Saving>(savings?.data ?? []);
      if (saving) {
        const status = SAVING_STATUS[saving.status] ?? {
          text: saving.status,
          variant: "secondary" as const,
        };
        const isWithdraw = saving.type === "WITHDRAW";
        const isFee = saving.type === "WITHDRAW_FEE";
        rows.push({
          key: `saving-${saving.id}`,
          type: "Tabungan",
          // The withdrawal's bank reference, same as the payment row above.
          // A SAVE never has one, and a withdrawal only gets one once an admin
          // settles it, so the row has to read without it too.
          name: isWithdraw
            ? ["Narik", saving.reference].filter(Boolean).join(" · ")
            : isFee
              ? "Biaya admin"
              : "Nabung",
          date: formatDate(saving.date),
          at: new Date(saving.date).getTime(),
          amount: `${isWithdraw || isFee ? "−" : ""}${formatCurrency(saving.amount)}`,
          badge: status.text,
          badgeVariant: status.variant,
        });
      }

      const donation = newest<Infaq>(infaq?.data ?? []);
      if (donation) {
        rows.push({
          key: `infaq-${donation.id}`,
          type: "Infaq",
          name: donation.reference || null,
          date: formatDate(donation.date),
          at: new Date(donation.date).getTime(),
          amount: formatCurrency(donation.amount),
          badge: "Sukses",
          badgeVariant: "default",
        });
      }

      // Newest first across all four kinds. Built in a fixed type order above,
      // which would otherwise show a July invoice above a payment made weeks
      // later purely because invoices are fetched first.
      rows.sort((a, b) => b.at - a.at);
      setActivity(rows);
    });

    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    kindyStudentApi
      .getHarianIndex()
      .then((response) => {
        const entry = response.data?.[0];
        if (!entry) return null;
        // A day the child missed is listed with no report — the class report is
        // withheld on those days — so there is nothing to fetch for it. A meal
        // record alone is worth a fetch: the card shows it under "Nutrisi".
        if (!entry.hasClassReport && !entry.hasIndividual && !entry.hasMeal) {
          return { entry, day: null };
        }
        return kindyStudentApi
          .getHarianDay(entry.date)
          .then((day) => ({ entry, day: day.data ?? null }));
      })
      .catch(() => null)
      .then((result) => {
        if (cancelled) return;
        setLatest(result ?? null);
        setHarianLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const outstandingRows = stats.outstandingInvoice ?? [];
  const isLunas = stats.outstanding <= 0;
  const hasOverdue = outstandingRows.some((row) => row.daysLate > 0);
  // Cancel/ubah OK while ≥1 hour remains (client check — don't rely only on API flag).
  const psychCanChange = !!(
    psych?.appointment &&
    new Date(psych.appointment.startAt).getTime() - Date.now() >= 60 * 60 * 1000
  );

  useEffect(() => {
    if (!psychSuccess) return;
    const timer = window.setTimeout(() => setPsychSuccess(null), 2500);
    return () => window.clearTimeout(timer);
  }, [psychSuccess]);

  return (
    <div className="flex flex-col gap-4">
      {!psychLoading && psych && (
        <Card style={{ order: -2 }}>
          <CardHeader className="border-b border-border">
            <CardTitle>Konsultasi Psikolog</CardTitle>
          </CardHeader>
          <CardContent className="flex flex-col gap-3 pt-3">
            {psychSuccess && (
              <div className="flex items-start gap-3 rounded-lg border border-primary/20 bg-primary-soft px-3 py-3">
                <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-primary text-primary-foreground">
                  <Check className="h-4 w-4" strokeWidth={3} />
                </span>
                <div className="min-w-0">
                  <p className="text-sm font-semibold">{psychSuccess.title}</p>
                  <p className="text-xs text-muted-foreground">
                    {psychSuccess.detail}
                  </p>
                </div>
              </div>
            )}
            <div className="rounded-lg border border-border bg-muted/40 px-3 py-3">
              <p className="text-sm font-semibold">{psych.assessment.name}</p>
              <div className="mt-2 flex flex-col gap-1.5 text-sm text-muted-foreground">
                {psych.psychologist ? (
                  <p>
                    Psikolog:{" "}
                    <span className="font-medium text-foreground">
                      {psych.psychologist.name}
                    </span>
                  </p>
                ) : null}
                {psych.assessment.location && (
                  <p>
                    Lokasi:{" "}
                    <span className="text-foreground">
                      {psych.assessment.location}
                    </span>
                  </p>
                )}
              </div>
            </div>
            {!psych.psychologist || psych.assigned === false ? (
              <div className="rounded-lg border border-border bg-muted/40 px-3 py-2.5">
                <Badge variant="warning" className="mb-2">
                  Belum asesmen
                </Badge>
                <p className="text-sm text-muted-foreground">
                  Anak belum masuk daftar asesmen psikolog. Silakan hubungi
                  sekolah jika menurut Anda seharusnya ikut.
                </p>
              </div>
            ) : psych.appointment ? (
              <>
                <div className="rounded-lg border border-primary/20 bg-primary-soft/40 px-3 py-3">
                  <div className="flex min-w-0 flex-wrap items-start gap-x-2 gap-y-1">
                    <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                      Jadwal meeting
                    </p>
                    <Badge className="ml-auto shrink-0" variant="default">
                      Terjadwal
                    </Badge>
                  </div>
                  <p className="mt-1 text-sm font-medium">
                    {formatDateTimeWeekday(psych.appointment.startAt)}
                  </p>
                </div>
                {psychCanChange ? (
                  <div className="flex flex-wrap gap-2 pt-1">
                    <Button
                      size="sm"
                      onClick={() => setPsychBookMode("reschedule")}
                    >
                      Ubah jadwal
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => {
                        setPsychCancelError(null);
                        setPsychCancelOpen(true);
                      }}
                    >
                      Batalkan
                    </Button>
                  </div>
                ) : (
                  <p className="rounded-lg border border-border bg-muted/40 px-3 py-2 text-xs text-muted-foreground">
                    Kurang dari 1 jam sebelum meeting — tidak bisa diubah atau
                    dibatalkan.
                  </p>
                )}
              </>
            ) : (
              <>
                <p className="rounded-lg border border-border bg-muted/40 px-3 py-2.5 text-sm text-muted-foreground">
                  {psych.slots.length === 0
                    ? "Belum ada jadwal tersedia. Cek berkala."
                    : `${psych.slots.length} waktu tersedia.`}
                </p>
                <Button
                  size="sm"
                  className="self-start"
                  disabled={psych.slots.length === 0}
                  onClick={() => setPsychBookMode("book")}
                >
                  Pilih jadwal
                </Button>
              </>
            )}
          </CardContent>
        </Card>
      )}

      {psych?.psychologist && psychBookMode && (
        <PsychBookingModal
          open
          mode={psychBookMode}
          onClose={() => setPsychBookMode(null)}
          status={{ ...psych, psychologist: psych.psychologist }}
          onChanged={refreshPsych}
          onSuccess={({ kind, startAt }) =>
            setPsychSuccess({
              title:
                kind === "reschedule"
                  ? "Jadwal berhasil diubah"
                  : "Meeting sudah terjadwal",
              detail: formatDateTimeWeekday(startAt),
            })
          }
        />
      )}

      <AlertDialog
        open={psychCancelOpen}
        onOpenChange={(open) => {
          if (!open && !psychCancelBusy) {
            setPsychCancelOpen(false);
            setPsychCancelError(null);
          }
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Batalkan meeting?</AlertDialogTitle>
            <AlertDialogDescription>
              {psych?.appointment
                ? `Meeting pada ${formatDateTimeWeekday(psych.appointment.startAt)} akan dibatalkan. Pembatalan paling lambat 1 jam sebelum meeting.`
                : "Pembatalan paling lambat 1 jam sebelum meeting."}
            </AlertDialogDescription>
          </AlertDialogHeader>
          {psychCancelError && <ErrorAlert message={psychCancelError} />}
          <AlertDialogFooter>
            <AlertDialogCancel disabled={psychCancelBusy}>Batal</AlertDialogCancel>
            <AlertDialogAction
              disabled={psychCancelBusy}
              onClick={(e) => {
                e.preventDefault();
                setPsychCancelBusy(true);
                setPsychCancelError(null);
                kindyStudentApi
                  .cancelPsych()
                  .then(() => {
                    setPsychCancelOpen(false);
                    setPsychSuccess({
                      title: "Meeting berhasil dibatalkan",
                      detail: psych?.appointment
                        ? formatDateTimeWeekday(psych.appointment.startAt)
                        : "Jadwal dibuka kembali",
                    });
                    refreshPsych();
                  })
                  .catch((err) => {
                    setPsychCancelError(
                      err instanceof ApiError
                        ? err.message
                        : "Gagal membatalkan. Coba lagi.",
                    );
                  })
                  .finally(() => setPsychCancelBusy(false));
              }}
            >
              Batalkan meeting
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {!isLunas && (
        <Card style={{ order: hasOverdue ? 0 : 10 }}>
          <CardHeader className="flex-row items-center justify-between gap-3 border-b border-border">
            <CardTitle>Tagihan</CardTitle>
            <CardLink
              label="Lihat & bayar"
              onClick={() => onNavigate("keuangan")}
            />
          </CardHeader>
          <CardContent className="flex flex-col gap-3 pt-3">
            <div className="flex flex-wrap items-baseline gap-2.5">
              <span
                className="font-mono text-2xl font-bold tracking-[-0.02em]"
                suppressHydrationWarning
              >
                {formatCurrency(Math.max(0, stats.outstanding))}
              </span>
              <Badge variant={hasOverdue ? "destructive" : "warning"}>
                {hasOverdue
                  ? "Terlambat"
                  : `${outstandingRows.length || stats.countInvoice} tagihan`}
              </Badge>
            </div>

            {/* Same three columns as the Keuangan tab's table, so the summary
                and the full list read identically. */}
            {outstandingRows.length > 0 && (
              <Table>
                <TableHeader>
                  <TableRow className="border-t-0">
                    <TableHead>Tagihan</TableHead>
                    <TableHead className="text-right">Jumlah</TableHead>
                    <TableHead className="text-right">Terakhir</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {outstandingRows.map((invoice, index) => (
                    <TableRow key={index}>
                      <TableCell className="font-medium">
                        {invoice.name}
                      </TableCell>
                      <TableCell className="text-right font-mono">
                        {formatCurrency(invoice.outstanding)}
                      </TableCell>
                      {invoice.daysLate > 0 ? (
                        <TableCell className="text-right font-semibold text-destructive">
                          Terlambat {invoice.daysLate} hari
                        </TableCell>
                      ) : (
                        <TableCell className="text-right font-mono text-muted-foreground">
                          {formatDate(invoice.dueDate)}
                        </TableCell>
                      )}
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </CardContent>
        </Card>
      )}

      <Card style={{ order: 1 }}>
        <CardHeader className="flex-row items-baseline justify-between gap-3 border-b border-border">
          <CardTitle>Harian</CardTitle>
          <CardLink label="Lihat semua" onClick={() => onNavigate("harian")} />
        </CardHeader>
        <CardContent className="flex flex-col gap-3.5 pt-4">
          {harianLoading ? (
            <Spinner />
          ) : latest ? (
            <>
              <span className="text-xs text-muted-foreground">
                <span className="font-medium text-foreground">
                  {relativeDayLabel(latest.entry.date)}
                </span>{" "}
                · {weekdayName(latest.entry.date)}{" "}
                <span className="font-mono">
                  {formatDate(latest.entry.date)}
                </span>
              </span>
              {latest.day ? (
                <DayGroups day={latest.day} onOpenMedia={onOpenMedia} />
              ) : (
                // Same wording and warning tone as the Harian tab: without it
                // the empty card reads as a report that failed to load.
                <p
                  className={`text-[13px] leading-relaxed ${
                    isAway(latest.entry.attendance)
                      ? "font-medium text-warning"
                      : "text-muted-foreground"
                  }`}
                >
                  {awayLabel(latest.entry, addressOf(profile))}
                </p>
              )}
            </>
          ) : (
            <EmptyState message="Belum ada catatan harian." />
          )}
        </CardContent>
      </Card>

      <Card style={{ order: eventSoon ? -1 : 2 }}>
        <CardHeader className="flex-row items-center justify-between gap-3 border-b border-border">
          <CardTitle>Agenda</CardTitle>
          <CardLink
            label="Lihat kalender"
            onClick={() => onNavigate("kalender")}
          />
        </CardHeader>
        <CardContent className="flex flex-col pt-1">
          {calendar.isLoading ? (
            <div className="py-2">
              <Spinner />
            </div>
          ) : nextEvent ? (
            <UpcomingEventRow event={nextEvent} today={today} />
          ) : (
            <EmptyState message="Belum ada agenda mendatang." />
          )}
        </CardContent>
      </Card>

      <Card style={{ order: 3 }}>
        <CardHeader className="flex-row items-center justify-between gap-3 border-b border-border">
          <CardTitle>Keuangan</CardTitle>
          <CardLink
            label="Lihat semua"
            onClick={() => onNavigate("keuangan")}
          />
        </CardHeader>
        <CardContent className="px-5 pb-2 pt-0">
          {activity === null ? (
            <Spinner />
          ) : activity.length === 0 ? (
            <EmptyState message="Belum ada aktivitas." />
          ) : (
            activity.map((row) => (
              <ActivityRow
                key={row.key}
                title={row.type}
                sub={detailOf(row)}
                amount={row.amount}
                badge={row.badge}
                badgeVariant={row.badgeVariant}
              />
            ))
          )}
        </CardContent>
      </Card>
    </div>
  );
}

/** The muted "Lihat semua ›" affordance every Beranda card header carries. */
function CardLink({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="shrink-0 text-xs font-medium text-muted-foreground transition-colors hover:text-foreground"
    >
      {label} ›
    </button>
  );
}
