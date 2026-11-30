"use client";

import { Suspense } from "react";
import { Spinner } from "@/components/ui";
import PsikologPageContent from "./PsikologPageContent";

export default function PsikologPublicPage() {
  return (
    <Suspense fallback={<Spinner variant="page" label="Memuat..." />}>
      <PsikologPageContent />
    </Suspense>
  );
}
