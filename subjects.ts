import type { SubjectKey, SubjectTotals } from "./types";

export type SubjectIconName =
  | "atom"
  | "flask"
  | "sigma"
  | "dna"
  | "code"
  | "sparkles";

export interface SubjectDef {
  key: SubjectKey;
  label: string;
  icon: SubjectIconName;
  color: string;
  blurb: string;
}

export const SUBJECTS: SubjectDef[] = [
  { key: "physics", label: "Physics", icon: "atom", color: "#7CC4FF", blurb: "Forces, motion and energy" },
  { key: "chemistry", label: "Chemistry", icon: "flask", color: "#C9A2FF", blurb: "Reactions, elements and bonds" },
  { key: "mathematics", label: "Mathematics", icon: "sigma", color: "#FFC46B", blurb: "Numbers, proofs and problems" },
  { key: "biology", label: "Biology", icon: "dna", color: "#8EE3A8", blurb: "Cells, systems and life" },
  { key: "coding", label: "Coding", icon: "code", color: "#65DBA0", blurb: "Build, debug and ship" },
  { key: "other", label: "Other", icon: "sparkles", color: "#F3F3F7", blurb: "Anything else you are learning" },
];

export const DEFAULT_SUBJECT: SubjectKey = "mathematics";

export function isSubject(value: unknown): value is SubjectKey {
  return (
    typeof value === "string" &&
    SUBJECTS.some((s) => s.key === value)
  );
}

export function subjectDef(key: SubjectKey): SubjectDef {
  return SUBJECTS.find((s) => s.key === key) ?? SUBJECTS[2];
}

export function emptySubjectTotals(): Record<SubjectKey, SubjectTotals> {
  const out = {} as Record<SubjectKey, SubjectTotals>;
  for (const s of SUBJECTS) out[s.key] = { minutes: 0, sessions: 0 };
  return out;
}
