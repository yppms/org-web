"use client";

import {
  Brain,
  FileText,
  GraduationCap,
  HeartPulse,
  type LucideIcon,
} from "lucide-react";
import type { StudentDocument, StudentDocumentKind } from "@/lib/types";
import kindyStudentApi from "@/lib/api";
import { useApi } from "@/hooks/useApi";
import { formatCalendarDate } from "@/lib/utils";
import {
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  ErrorAlert,
  Spinner,
} from "@/components/ui";

const KIND_META: Record<
  StudentDocumentKind,
  { label: string; icon: LucideIcon }
> = {
  PSYCH_RESULT: { label: "Psikologi", icon: Brain },
  HEALTH_CHECK: { label: "Kesehatan", icon: HeartPulse },
  REPORT_CARD: { label: "Rapor", icon: GraduationCap },
  OTHER: { label: "Dokumen", icon: FileText },
};

/**
 * Every file the school has handed the parent for this child — the
 * psychologist's report, the health check, later the report card — newest
 * first. Each opens in a new tab: the API checks the parent's cookie, then
 * redirects to a short-lived link, so a copied link soon stops working.
 */
export default function DocumentsCard() {
  const { data, isLoading, error } = useApi<StudentDocument[]>(() =>
    kindyStudentApi.getDocuments(),
  );
  const docs = data ?? [];

  return (
    <Card>
      <CardHeader className="border-b border-border">
        <CardTitle>Dokumen</CardTitle>
      </CardHeader>
      <CardContent className="pt-3">
        {isLoading ? (
          <Spinner />
        ) : error ? (
          <ErrorAlert message={error} />
        ) : docs.length === 0 ? (
          <p className="py-2 text-sm text-muted-foreground">
            Belum ada dokumen.
          </p>
        ) : (
          docs.map((doc) => {
            const meta = KIND_META[doc.kind] ?? KIND_META.OTHER;
            return (
              <div
                key={`${doc.kind}-${doc.id}`}
                className="flex items-start gap-3 border-b border-border py-3 last:border-b-0"
              >
                <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-primary-soft text-primary">
                  <meta.icon className="h-4 w-4" aria-hidden />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-medium">{doc.title}</p>
                  <p className="mt-0.5 text-xs text-muted-foreground">
                    {meta.label} · {formatCalendarDate(doc.date)}
                  </p>
                </div>
                <Button
                  asChild
                  size="sm"
                  variant="outline"
                  className="shrink-0"
                >
                  <a
                    href={kindyStudentApi.documentFileUrl(doc)}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    Buka
                  </a>
                </Button>
              </div>
            );
          })
        )}
      </CardContent>
    </Card>
  );
}
