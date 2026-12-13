/**
 * Halaqah Keluarga, the family gathering on 2026-12-12.
 *
 * The event runs in its own app (halaqah.miftahussalam.or.id), not in org-server:
 * the big screen and the operator live there, and so does the phone page parents
 * use for the Kenali Anakku quiz and the FGD vote. The parent home links to that
 * phone page for the signed-in child (see HalaqahCard).
 *
 * The link carries the child's portal id. The event app maps it to the child, so a
 * parent who is signed in here goes straight in, with no PIN and no list to pick
 * from. While the operator keeps the event app in rehearsal mode, parents are held
 * at a "not open yet" page and only the committee gets in, with a PIN.
 *
 * Switched off on 2026-12-13: HomeSection no longer renders HalaqahCard. To bring
 * it back, render the card there again and update the dates below.
 */
const BASE = "https://halaqah.miftahussalam.or.id";

/** The event day, in the browser's calendar: the card is always shown then. */
const EVENT_DAY = "2026-12-12";
/** Rehearsal days: the card is shown only while a session is open. */
const REHEARSAL_DAYS = ["2026-12-11"];

/** Whether a live session is open in the event app right now. */
export interface HalaqahStatus {
  kuis: boolean;
  fgd: boolean;
}

export const isHalaqahDay = (today: string): boolean => today === EVENT_DAY;

export const isHalaqahRehearsal = (today: string): boolean =>
  REHEARSAL_DAYS.includes(today);

/** Public and cross-origin by design: it says only whether a session is open. */
export async function getHalaqahStatus(): Promise<HalaqahStatus> {
  const res = await fetch(`${BASE}/api/terbuka`, { cache: "no-store" });
  if (!res.ok) throw new Error(`halaqah status ${res.status}`);
  return res.json();
}

/**
 * The event app knows each child by `KindyStudent.id`. `dark` carries the theme
 * this portal is showing, so the event page opens in the same one.
 */
export const halaqahLink = (studentId: string, dark?: boolean): string =>
  `${BASE}/hp?siswa=${encodeURIComponent(studentId)}` +
  (dark === undefined ? "" : `&tema=${dark ? "gelap" : "terang"}`);
