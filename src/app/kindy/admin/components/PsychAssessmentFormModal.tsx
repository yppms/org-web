"use client";

import { useEffect, useState } from "react";
import type { PsychAssessmentInput } from "@/lib/types";
import { todayYmd } from "@/lib/harian";
import DateRangePicker from "@/components/DateRangePicker";
import {
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  Input,
  Label,
} from "@/components/ui";

interface PsychAssessmentFormModalProps {
  open: boolean;
  onClose: () => void;
  onSubmit: (data: PsychAssessmentInput) => void;
}

interface FormState {
  name: string;
  location: string;
  startDate: string;
  endDate: string;
  durationMinutes: string;
}

const blank = (): FormState => {
  const today = todayYmd();
  return {
    name: "",
    location: "",
    startDate: today,
    endDate: today,
    durationMinutes: "30",
  };
};

export default function PsychAssessmentFormModal({
  open,
  onClose,
  onSubmit,
}: PsychAssessmentFormModalProps) {
  const [form, setForm] = useState<FormState>(blank);

  useEffect(() => {
    if (open) setForm(blank());
  }, [open]);

  if (!open) return null;

  const duration = Number(form.durationMinutes);
  const invalid =
    !form.name.trim() ||
    !form.startDate ||
    !form.endDate ||
    form.endDate < form.startDate ||
    !Number.isInteger(duration) ||
    duration < 5 ||
    duration > 240;

  return (
    <Dialog
      open
      onOpenChange={(next) => {
        if (!next) onClose();
      }}
    >
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Asesmen baru</DialogTitle>
          <DialogDescription>
            Periode orang tua bisa memilih jadwal konsultasi dengan psikolog.
          </DialogDescription>
        </DialogHeader>

        <div className="flex flex-col gap-3">
          <div className="flex flex-col gap-1.5">
            <Label>Nama asesmen</Label>
            <Input
              value={form.name}
              placeholder="mis. Asesmen Psikologi 2026/27"
              onChange={(e) => setForm({ ...form, name: e.target.value })}
            />
          </div>

          <div className="flex flex-col gap-1.5">
            <Label>Lokasi</Label>
            <Input
              value={form.location}
              placeholder="mis. Ruang BK TKIT / Google Meet"
              onChange={(e) => setForm({ ...form, location: e.target.value })}
            />
          </div>

          <DateRangePicker
            startDate={form.startDate}
            endDate={form.endDate}
            onChange={({ startDate, endDate }) =>
              setForm((prev) => ({ ...prev, startDate, endDate }))
            }
          />

          <div className="flex flex-col gap-1.5">
            <Label>Durasi tiap pertemuan (menit)</Label>
            <Input
              type="number"
              min={5}
              max={240}
              value={form.durationMinutes}
              onChange={(e) =>
                setForm({ ...form, durationMinutes: e.target.value })
              }
            />
            <p className="text-xs text-muted-foreground">
              Slot jadwal dibuat otomatis dari jendela jam psikolog, mis. 30
              menit.
            </p>
          </div>
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            Batal
          </Button>
          <Button
            disabled={invalid}
            onClick={() =>
              onSubmit({
                name: form.name.trim(),
                location: form.location.trim() || null,
                startDate: form.startDate,
                endDate: form.endDate,
                durationMinutes: duration,
              })
            }
          >
            Buat
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
