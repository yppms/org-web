"use client";

import { useEffect, useState } from "react";
import { Button, Card, CardContent, CardHeader, CardTitle } from "@/components/ui";
import { todayYmd } from "@/lib/harian";
import {
  getHalaqahStatus,
  halaqahLink,
  isHalaqahDay,
  isHalaqahRehearsal,
  type HalaqahStatus,
} from "@/lib/halaqah";

interface HalaqahCardProps {
  studentId: string;
  /** What the family is called at the event: the child's nickname, else the name. */
  callName: string;
}

/**
 * The way into the Halaqah Keluarga phone page (quiz and vote) for this child.
 *
 * On the event day the card is always there, so it never depends on reaching the
 * event app from this page. On the rehearsal day it appears only while a session
 * is open. On any other day it renders nothing and makes no request.
 */
export default function HalaqahCard({ studentId, callName }: HalaqahCardProps) {
  const [today] = useState(todayYmd);
  const [status, setStatus] = useState<HalaqahStatus | null>(null);
  const eventDay = isHalaqahDay(today);
  const watching = eventDay || isHalaqahRehearsal(today);

  useEffect(() => {
    if (!watching) return;
    let stopped = false;
    const check = () => {
      if (document.visibilityState !== "visible") return;
      getHalaqahStatus()
        .then((next) => {
          if (!stopped) setStatus(next);
        })
        .catch(() => {
          // Unreachable from this network: keep whatever was shown last.
        });
    };
    check();
    const timer = window.setInterval(check, 10000);
    document.addEventListener("visibilitychange", check);
    return () => {
      stopped = true;
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", check);
    };
  }, [watching]);

  const open = !!status && (status.kuis || status.fgd);
  if (!watching || (!eventDay && !open)) return null;

  return (
    <Card style={{ order: -3 }}>
      <CardHeader className="border-b border-border">
        <CardTitle>Halaqah Keluarga</CardTitle>
      </CardHeader>
      <CardContent className="flex flex-col gap-3.5 pt-4">
        <div className="flex flex-col gap-1">
          <p className="text-sm font-semibold">
            {status?.fgd
              ? "Voting sedang dibuka"
              : status?.kuis
                ? "Kenali Anakku sedang dibuka"
                : "Kuis dan voting dari HP ini"}
          </p>
          <p className="text-[13px] leading-relaxed text-muted-foreground">
            Ikuti sebagai Ayah Bunda {callName}. Biarkan halamannya tetap
            terbuka selama acara.
          </p>
        </div>
        <Button asChild size="sm" className="self-start">
          <a
            href={halaqahLink(studentId)}
            onClick={(e) => {
              // The theme can change after render (ThemeToggle flips the class
              // on <html>), so read it at the moment of the tap.
              e.currentTarget.href = halaqahLink(
                studentId,
                document.documentElement.classList.contains("dark"),
              );
            }}
          >
            Buka
          </a>
        </Button>
      </CardContent>
    </Card>
  );
}
