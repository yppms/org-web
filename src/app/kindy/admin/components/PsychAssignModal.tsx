"use client";

import { useEffect, useMemo, useState } from "react";
import { Loader2 } from "lucide-react";
import type { AdminStudent, Psychologist } from "@/lib/types";
import {
  Button,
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
} from "@/components/ui";

interface PsychAssignModalProps {
  open: boolean;
  psychologist: Psychologist | null;
  /** Names already assigned to this psychologist. */
  assignedNames: string[];
  /**
   * Student name → psychologist name for kids already assigned elsewhere.
   */
  takenByOthers: Map<string, string>;
  students: AdminStudent[];
  onClose: () => void;
  onSave: (studentNames: string[]) => void;
  /** Disable interactions while the parent is saving. */
  saving?: boolean;
  /** Error from the last save attempt (shown inside the dialog). */
  error?: string | null;
}

/**
 * Pick which children this psychologist will meet. One modal, one psychologist.
 */
export default function PsychAssignModal({
  open,
  psychologist,
  assignedNames,
  takenByOthers,
  students,
  onClose,
  onSave,
  saving = false,
  error = null,
}: PsychAssignModalProps) {
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [search, setSearch] = useState("");

  useEffect(() => {
    if (open) {
      setSelected(new Set(assignedNames));
      setSearch("");
    }
  }, [open, assignedNames]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = q
      ? students.filter((s) => s.name.toLowerCase().includes(q))
      : [...students];
    list.sort((a, b) =>
      a.name.localeCompare(b.name, "id", { sensitivity: "base" }),
    );
    return list;
  }, [students, search]);

  if (!open || !psychologist) return null;

  return (
    <Dialog
      open
      onOpenChange={(next) => {
        if (!next && !saving) onClose();
      }}
    >
      <DialogContent className="flex max-h-[85dvh] flex-col">
        <DialogHeader>
          <DialogTitle>Anak untuk {psychologist.name}</DialogTitle>
          <DialogDescription>
            Hanya orang tua anak ini yang bisa memilih jadwal dengan psikolog
            ini.
          </DialogDescription>
        </DialogHeader>

        <div className="flex min-h-0 flex-1 flex-col gap-3">
          {error && <ErrorAlert message={error} />}

          <div className="flex flex-col gap-1.5">
            <Label>Cari siswa</Label>
            <Input
              value={search}
              placeholder="Ketik nama…"
              disabled={saving}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>

          <p className="text-xs text-muted-foreground">
            Dipilih: {selected.size}
          </p>

          <div className="min-h-0 flex-1 overflow-y-auto rounded-lg border border-border">
            {filtered.length === 0 ? (
              <div className="p-4">
                <EmptyState message="Tidak ada siswa yang cocok" />
              </div>
            ) : (
              <ul className="divide-y divide-border">
                {filtered.map((s) => {
                  const takenBy = takenByOthers.get(s.name);
                  const taken = !!takenBy;
                  const checked = selected.has(s.name);
                  return (
                    <li key={s.id}>
                      <label
                        className={`flex items-start gap-2.5 px-3 py-2.5 text-sm ${
                          taken || saving
                            ? "cursor-not-allowed opacity-50"
                            : "cursor-pointer"
                        }`}
                      >
                        <input
                          type="checkbox"
                          className="mt-0.5 shrink-0"
                          disabled={taken || saving}
                          checked={checked}
                          onChange={() => {
                            if (taken || saving) return;
                            setSelected((prev) => {
                              const next = new Set(prev);
                              if (next.has(s.name)) next.delete(s.name);
                              else next.add(s.name);
                              return next;
                            });
                          }}
                        />
                        <span className="min-w-0">
                          {s.name}
                          {takenBy && (
                            <span className="mt-0.5 block text-xs text-muted-foreground">
                              {takenBy}
                            </span>
                          )}
                        </span>
                      </label>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </div>

        <DialogFooter>
          <Button variant="outline" disabled={saving} onClick={onClose}>
            Batal
          </Button>
          <Button disabled={saving} onClick={() => onSave([...selected])}>
            {saving ? (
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
  );
}
