"use client";

import { useEffect, useMemo, useState } from "react";
import { ApiError, kindyAdminApi } from "@/lib/api";
import { useApi } from "@/hooks/useApi";
import type {
  AdminStudent,
  PsychAssessment,
  PsychAssessmentDetail,
  PsychAssessmentInput,
  Psychologist,
} from "@/lib/types";
import {
  formatDateTimeWeekday,
  formatDateWeekday,
} from "@/lib/utils";
import { todayYmd } from "@/lib/harian";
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
  SectionHeader,
  Spinner,
} from "@/components/ui";
import PsychAssessmentFormModal from "./PsychAssessmentFormModal";
import PsychAssignModal from "./PsychAssignModal";
import PsychAvailabilityModal from "./PsychAvailabilityModal";

const publicUrl = (token: string) => {
  if (typeof window === "undefined") return `/kindy/psi/${token}`;
  return `${window.location.origin}/kindy/psi/${token}`;
};

type PeriodBadge = { text: string; variant: "default" | "secondary" | "warning" };

const periodOf = (a: PsychAssessment, today: string): PeriodBadge => {
  if (today < a.startDate) return { text: "Belum mulai", variant: "secondary" };
  if (today > a.endDate) return { text: "Selesai", variant: "secondary" };
  return { text: "Berjalan", variant: "default" };
};

/**
 * Admin psychology assessments: list → detail. Setup is guided by a checklist;
 * each psychologist is one card with Anak / Jadwal actions in modals.
 */
export default function PsychSection() {
  const today = useMemo(() => todayYmd(), []);
  const { data, isLoading, error, refetch } = useApi<PsychAssessment[]>(
    () => kindyAdminApi.getPsychAssessments(),
    { fallbackMessage: "Gagal memuat asesmen psikologi" },
  );
  const assessments = useMemo(() => data ?? [], [data]);

  const { data: studentsData } = useApi<AdminStudent[]>(() =>
    kindyAdminApi.getAllStudents(),
  );
  const students = useMemo(() => studentsData ?? [], [studentsData]);

  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [detail, setDetail] = useState<PsychAssessmentDetail | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const [showAddAssessment, setShowAddAssessment] = useState(false);
  const [showAddPsych, setShowAddPsych] = useState(false);
  const [psychName, setPsychName] = useState("");

  const [assignPsych, setAssignPsych] = useState<Psychologist | null>(null);
  const [availPsych, setAvailPsych] = useState<Psychologist | null>(null);

  const [deletingAssessment, setDeletingAssessment] =
    useState<PsychAssessmentDetail | null>(null);
  const [deletingPsych, setDeletingPsych] = useState<Psychologist | null>(null);
  const [regenConfirm, setRegenConfirm] = useState(false);

  const loadDetail = async (id: string) => {
    setDetailLoading(true);
    setActionError(null);
    try {
      const res = await kindyAdminApi.getPsychAssessment(id);
      setDetail(res.data ?? null);
    } catch (err) {
      setActionError(
        err instanceof ApiError ? err.message : "Gagal memuat detail asesmen",
      );
      setDetail(null);
    } finally {
      setDetailLoading(false);
    }
  };

  useEffect(() => {
    if (selectedId) void loadDetail(selectedId);
    else setDetail(null);
  }, [selectedId]);

  const run = async (action: () => Promise<unknown>, fallback: string) => {
    setActionError(null);
    try {
      await action();
      await refetch();
      if (selectedId) await loadDetail(selectedId);
      return true;
    } catch (err) {
      setActionError(err instanceof ApiError ? err.message : fallback);
      return false;
    }
  };

  const handleCreateAssessment = async (input: PsychAssessmentInput) => {
    const ok = await run(
      async () => {
        const res = await kindyAdminApi.addPsychAssessment(input);
        if (res.data?.id) setSelectedId(res.data.id);
      },
      "Gagal membuat asesmen",
    );
    if (ok) setShowAddAssessment(false);
  };

  const handleAddPsychologist = async () => {
    if (!detail || !psychName.trim()) return;
    const ok = await run(
      () =>
        kindyAdminApi.addPsychologist({
          assessmentId: detail.id,
          name: psychName.trim(),
        }),
      "Gagal menambah psikolog",
    );
    if (ok) {
      setPsychName("");
      setShowAddPsych(false);
    }
  };

  if (isLoading) return <Spinner label="Memuat..." />;
  if (error) return <ErrorAlert message={error} />;

  // ── List view ──
  if (!selectedId) {
    return (
      <div className="flex flex-col gap-4">
        <SectionHeader
          title="Asesmen Psikologi"
          subtitle="Jadwal konsultasi orang tua dengan psikolog"
          actions={
            <Button size="sm" onClick={() => setShowAddAssessment(true)}>
              Asesmen baru
            </Button>
          }
        />

        {actionError && <ErrorAlert message={actionError} />}

        {assessments.length === 0 ? (
          <EmptyState message="Belum ada asesmen. Buat yang pertama untuk mulai." />
        ) : (
          <ul className="flex flex-col gap-2">
            {assessments.map((a) => {
              const period = periodOf(a, today);
              return (
                <li key={a.id}>
                  <button
                    type="button"
                    onClick={() => setSelectedId(a.id)}
                    className="flex w-full flex-col gap-1.5 rounded-xl border border-border bg-card px-4 py-3 text-left shadow-card transition-colors hover:bg-muted/50"
                  >
                    <div className="flex min-w-0 flex-wrap items-start gap-x-2 gap-y-1">
                      <span className="min-w-0 text-sm font-medium">
                        {a.name}
                      </span>
                      <Badge className="ml-auto shrink-0" variant={period.variant}>
                        {period.text}
                      </Badge>
                    </div>
                    <p className="text-xs text-muted-foreground">
                      {formatDateWeekday(a.startDate)} –{" "}
                      {formatDateWeekday(a.endDate)} · {a.durationMinutes} mnt
                    </p>
                  </button>
                </li>
              );
            })}
          </ul>
        )}

        <PsychAssessmentFormModal
          open={showAddAssessment}
          onClose={() => setShowAddAssessment(false)}
          onSubmit={(input) => void handleCreateAssessment(input)}
        />
      </div>
    );
  }

  // ── Detail view ──
  if (detailLoading || !detail) {
    return (
      <div className="flex flex-col gap-4">
        <Button
          variant="outline"
          size="sm"
          className="self-start"
          onClick={() => setSelectedId(null)}
        >
          ← Daftar asesmen
        </Button>
        {detailLoading ? (
          <Spinner label="Memuat detail..." />
        ) : (
          <ErrorAlert message={actionError ?? "Asesmen tidak ditemukan"} />
        )}
      </div>
    );
  }

  const hasPsych = detail.psychologists.length > 0;
  const hasAssignments = detail.assignments.length > 0;
  const hasAvailability = detail.availabilities.length > 0;
  const checklist = [
    {
      key: "psych",
      label: "Psikolog ditambahkan",
      done: hasPsych,
      hint: "Tambah psikolog di bawah",
    },
    {
      key: "assign",
      label: "Anak ditugaskan",
      done: hasAssignments,
      hint: "Buka kartu psikolog → Anak",
    },
    {
      key: "avail",
      label: "Jadwal tersedia",
      done: hasAvailability,
      hint: "Buka kartu psikolog → Jadwal",
    },
    {
      key: "link",
      label: "Tautan siap dibagikan",
      done: hasPsych,
      hint: "Salin tautan setelah psikolog ada",
    },
  ];
  const nextStep = checklist.find((c) => !c.done);

  /** Student name → psychologist name, for kids assigned to someone else. */
  const takenByOthersFor = (psychId: string) => {
    const map = new Map<string, string>();
    for (const a of detail.assignments) {
      if (a.psychologistId === psychId) continue;
      const name =
        a.psychologist?.name ??
        detail.psychologists.find((p) => p.id === a.psychologistId)?.name ??
        "psikolog lain";
      map.set(a.kindyStudentName, name);
    }
    return map;
  };

  const namesFor = (psychId: string) =>
    detail.assignments
      .filter((a) => a.psychologistId === psychId)
      .map((a) => a.kindyStudentName);

  const windowsFor = (psychId: string) =>
    detail.availabilities.filter((w) => w.psychologistId === psychId);

  const period = periodOf(detail, today);

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-2">
        <Button
          variant="outline"
          size="sm"
          className="self-start"
          onClick={() => setSelectedId(null)}
        >
          ← Daftar asesmen
        </Button>
        <SectionHeader
          title={detail.name}
          subtitle={`${formatDateWeekday(detail.startDate)} – ${formatDateWeekday(detail.endDate)} · ${detail.durationMinutes} menit${
            detail.location ? ` · ${detail.location}` : ""
          }`}
          actions={
            <Badge variant={period.variant}>{period.text}</Badge>
          }
        />
      </div>

      {actionError && <ErrorAlert message={actionError} />}

      <Card>
        <CardHeader className="border-b border-border">
          <CardTitle>Langkah setup</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col gap-2.5 pt-3">
          {checklist.map((c) => (
            <div
              key={c.key}
              className="flex min-w-0 flex-wrap items-start gap-x-2 gap-y-1"
            >
              <span
                className={`min-w-0 text-sm ${c.done ? "text-foreground" : "text-muted-foreground"}`}
              >
                {c.label}
              </span>
              <Badge
                className="ml-auto shrink-0"
                variant={c.done ? "default" : "warning"}
              >
                {c.done ? "Siap" : "Belum"}
              </Badge>
            </div>
          ))}
          {nextStep && (
            <p className="text-xs text-muted-foreground">
              Berikutnya: {nextStep.hint}
            </p>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="border-b border-border">
          <CardTitle>Bagikan ke psikolog</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col gap-3 pt-3">
          <p className="text-sm text-muted-foreground">
            Satu tautan untuk semua psikolog: cek meeting dan atur jam mereka.
          </p>
          <p className="break-all font-mono text-xs">
            {publicUrl(detail.publicToken)}
          </p>
          <div className="flex flex-wrap gap-2">
            <Button
              size="sm"
              onClick={() => {
                void navigator.clipboard
                  .writeText(publicUrl(detail.publicToken))
                  .then(() => {
                    setCopied(true);
                    setTimeout(() => setCopied(false), 2000);
                  });
              }}
            >
              {copied ? "Tersalin" : "Salin tautan"}
            </Button>
            <Button
              size="sm"
              variant="outline"
              onClick={() => setRegenConfirm(true)}
            >
              Buat tautan baru
            </Button>
          </div>
        </CardContent>
      </Card>

      <div className="flex flex-col gap-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-sm font-semibold">Psikolog</h3>
          <Button size="sm" onClick={() => setShowAddPsych(true)}>
            Tambah psikolog
          </Button>
        </div>

        {detail.psychologists.length === 0 ? (
          <EmptyState message="Belum ada psikolog. Tambah minimal satu." />
        ) : (
          detail.psychologists.map((p) => {
            const kids = namesFor(p.id);
            const wins = windowsFor(p.id);
            const hasLinks =
              kids.length > 0 ||
              wins.length > 0 ||
              detail.appointments.some((a) => a.psychologistId === p.id);
            return (
              <Card key={p.id}>
                <CardHeader className="border-b border-border">
                  <CardTitle>{p.name}</CardTitle>
                </CardHeader>
                <CardContent className="flex flex-col gap-3 pt-3">
                  <div className="flex min-w-0 flex-wrap items-start gap-x-2 gap-y-1 text-sm">
                    <span className="text-muted-foreground">Anak</span>
                    <span className="ml-auto">
                      {kids.length === 0
                        ? "Belum ditugaskan"
                        : `${kids.length} anak`}
                    </span>
                  </div>
                  <div className="flex min-w-0 flex-wrap items-start gap-x-2 gap-y-1 text-sm">
                    <span className="text-muted-foreground">Jadwal</span>
                    <span className="ml-auto">
                      {wins.length === 0
                        ? "Belum diisi"
                        : `${wins.length} jendela`}
                    </span>
                  </div>
                  <div className="flex min-w-0 flex-wrap items-start gap-x-2 gap-y-1 text-sm">
                    <span className="text-muted-foreground">Email notifikasi</span>
                    <span className="ml-auto text-right">
                      {p.email ? (
                        <span className="break-all font-mono text-xs">
                          {p.email}
                        </span>
                      ) : (
                        "Diisi psikolog di tautan publik"
                      )}
                    </span>
                  </div>
                  {kids.length > 0 && (
                    <p className="text-xs text-muted-foreground">
                      {kids.slice(0, 3).join(", ")}
                      {kids.length > 3 ? ` +${kids.length - 3} lagi` : ""}
                    </p>
                  )}
                  <div className="flex flex-wrap gap-2">
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => setAssignPsych(p)}
                    >
                      Anak
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => setAvailPsych(p)}
                    >
                      Jadwal
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      className="ml-auto"
                      disabled={hasLinks}
                      title={
                        hasLinks
                          ? "Hapus dulu penugasan, jadwal, atau meeting yang terhubung"
                          : undefined
                      }
                      onClick={() => setDeletingPsych(p)}
                    >
                      Hapus
                    </Button>
                  </div>
                </CardContent>
              </Card>
            );
          })
        )}
      </div>

      <Card>
        <CardHeader className="border-b border-border">
          <CardTitle>Meeting aktif</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col gap-3 pt-3">
          {detail.appointments.length === 0 ? (
            <EmptyState message="Belum ada orang tua yang memesan" />
          ) : (
            detail.appointments.map((a) => (
              <div
                key={a.id}
                className="flex min-w-0 flex-wrap items-start gap-x-2 gap-y-1"
              >
                <div className="min-w-0">
                  <p className="text-sm font-medium">{a.kindyStudentName}</p>
                  <p className="text-xs text-muted-foreground">
                    {a.psychologist?.name ?? "—"} ·{" "}
                    {formatDateTimeWeekday(a.startAt)}
                  </p>
                </div>
              </div>
            ))
          )}
        </CardContent>
      </Card>

      <Button
        variant="destructive"
        size="sm"
        className="self-start"
        onClick={() => setDeletingAssessment(detail)}
      >
        Hapus asesmen
      </Button>

      <PsychAssessmentFormModal
        open={showAddAssessment}
        onClose={() => setShowAddAssessment(false)}
        onSubmit={(input) => void handleCreateAssessment(input)}
      />

      <Dialog
        open={showAddPsych}
        onOpenChange={(open) => {
          if (!open) {
            setShowAddPsych(false);
            setPsychName("");
          }
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Tambah psikolog</DialogTitle>
            <DialogDescription>
              Email notifikasi diisi sendiri oleh psikolog di tautan publik.
            </DialogDescription>
          </DialogHeader>
          <div className="flex flex-col gap-1.5">
            <Label>Nama</Label>
            <Input
              value={psychName}
              placeholder="mis. Bu Sari"
              onChange={(e) => setPsychName(e.target.value)}
            />
          </div>
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => {
                setShowAddPsych(false);
                setPsychName("");
              }}
            >
              Batal
            </Button>
            <Button
              disabled={!psychName.trim()}
              onClick={() => void handleAddPsychologist()}
            >
              Tambah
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
        onClose={() => setAssignPsych(null)}
        onSave={(studentNames) => {
          if (!assignPsych) return;
          void run(
            () =>
              kindyAdminApi.setPsychAssignments({
                assessmentId: detail.id,
                psychologistId: assignPsych.id,
                studentNames,
              }),
            "Gagal menyimpan penugasan",
          ).then((ok) => {
            if (ok) setAssignPsych(null);
          });
        }}
      />

      <PsychAvailabilityModal
        open={!!availPsych}
        psychologist={availPsych}
        windows={availPsych ? windowsFor(availPsych.id) : []}
        minDate={detail.startDate}
        maxDate={detail.endDate}
        onClose={() => setAvailPsych(null)}
        onAdd={(startAt, endAt) => {
          if (!availPsych) return;
          void run(
            () =>
              kindyAdminApi.addPsychAvailability({
                assessmentId: detail.id,
                psychologistId: availPsych.id,
                startAt,
                endAt,
              }),
            "Gagal menambah jam",
          );
        }}
        onDelete={(id) => {
          void run(
            () => kindyAdminApi.deletePsychAvailability(id),
            "Gagal menghapus jam",
          );
        }}
      />

      <AlertDialog open={regenConfirm} onOpenChange={setRegenConfirm}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Buat tautan baru?</AlertDialogTitle>
            <AlertDialogDescription>
              Tautan lama langsung tidak berlaku. Psikolog harus memakai tautan
              yang baru.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Batal</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                void run(
                  () => kindyAdminApi.regeneratePsychToken(detail.id),
                  "Gagal membuat tautan baru",
                );
                setRegenConfirm(false);
              }}
            >
              Buat baru
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog
        open={!!deletingPsych}
        onOpenChange={(open) => {
          if (!open) setDeletingPsych(null);
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Hapus {deletingPsych?.name}?</AlertDialogTitle>
            <AlertDialogDescription>
              Hanya bisa jika belum ada penugasan anak, jadwal, atau meeting
              aktif.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Batal</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                if (!deletingPsych) return;
                void run(
                  () => kindyAdminApi.deletePsychologist(deletingPsych.id),
                  "Gagal menghapus psikolog",
                );
                setDeletingPsych(null);
              }}
            >
              Hapus
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog
        open={!!deletingAssessment}
        onOpenChange={(open) => {
          if (!open) setDeletingAssessment(null);
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Hapus asesmen?</AlertDialogTitle>
            <AlertDialogDescription>
              Semua psikolog, penugasan, jam, dan meeting pada asesmen ini ikut
              terhapus.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Batal</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                if (!deletingAssessment) return;
                void run(async () => {
                  await kindyAdminApi.deletePsychAssessment(
                    deletingAssessment.id,
                  );
                  setSelectedId(null);
                  setDetail(null);
                }, "Gagal menghapus asesmen");
                setDeletingAssessment(null);
              }}
            >
              Hapus
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
