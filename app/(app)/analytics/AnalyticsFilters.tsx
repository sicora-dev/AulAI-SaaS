"use client";

import { useTransition } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Select, SearchSelect } from "@/components/ui/form-fields";
import type { FetchOptionsResult } from "@/components/ui/form-fields";

type Opt = { id: string; label: string };
type Mode = "tutor" | "guided_study" | "practice" | "quiz" | "flashcards" | "summary";

export function AnalyticsFilters({
  classes,
  selectedMode,
}: {
  classes: Opt[];
  selectedMode?: Mode;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [isPending, startTransition] = useTransition();

  function setParam(name: string, value?: string) {
    const q = new URLSearchParams(searchParams.toString());
    if (!value) q.delete(name);
    else q.set(name, value);
    startTransition(() => router.push(`${pathname}?${q.toString()}`));
  }

  async function fetchStudents(q: string, offset: number): Promise<FetchOptionsResult> {
    const params = new URLSearchParams({ search: "true", q, role: "student", limit: "25", offset: String(offset) });
    const res = await fetch(`/api/organization/users?${params}`);
    if (!res.ok) return { options: [], hasMore: false, nextOffset: 0 };
    return res.json() as Promise<FetchOptionsResult>;
  }

  return (
    <div className="card" style={{ marginBottom: 20 }}>
      <div style={{ display: "grid", gridTemplateColumns: "110px 180px 220px 1fr", gap: 12, alignItems: "end" }}>
        <Select
          label="Días"
          value={searchParams.get("days") ?? "30"}
          onChange={(e) => setParam("days", e.target.value)}
        >
          <option value="7">7 días</option>
          <option value="30">30 días</option>
          <option value="90">90 días</option>
          <option value="180">180 días</option>
        </Select>

        <Select
          label="Clase"
          value={searchParams.get("classId") ?? ""}
          onChange={(e) => setParam("classId", e.target.value || undefined)}
        >
          <option value="">Todas las clases</option>
          {classes.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}
        </Select>

        <Select
          label="Modo"
          value={selectedMode ?? ""}
          onChange={(e) => setParam("mode", e.target.value || undefined)}
        >
          <option value="">Todos los modos</option>
          <option value="tutor">Chat</option>
          <option value="guided_study">Estudio guiado</option>
          <option value="practice">Ejercicios</option>
          <option value="quiz">Test</option>
          <option value="flashcards">Flashcards</option>
          <option value="summary">Resumen</option>
        </Select>

        <SearchSelect
          label="Alumno"
          fetchOptions={fetchStudents}
          value={searchParams.get("userId") ?? ""}
          onChange={(v) => setParam("userId", v || undefined)}
          placeholder="Todos los alumnos"
          searchPlaceholder="Buscar alumno por nombre…"
        />
      </div>

      {isPending && (
        <div style={{ marginTop: 12, display: "grid", gridTemplateColumns: "repeat(4,1fr)", gap: 8 }}>
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} style={{ height: 14, borderRadius: 7, background: "var(--line)" }} />
          ))}
        </div>
      )}
    </div>
  );
}
