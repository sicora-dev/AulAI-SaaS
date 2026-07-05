"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { ChevronRight } from "lucide-react";
import { Input, Textarea, Checkbox } from "@/components/ui/form-fields";
import { safeUuid } from "@/lib/utils/uuid";

interface Props {
  classId: string;
  className: string;
  subjectId: string;
  subjectName: string;
}

export function NuevaPublicacionForm({ classId, className, subjectId, subjectName }: Props) {
  const router = useRouter();
  const safeClassId = safeUuid(classId);
  const safeSubjectId = safeUuid(subjectId);

  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [pinned, setPinned] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSaving(true);
    try {
      const res = await fetch(`/api/classes/${safeClassId}/publications`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title, body, pinned }),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        setError(data.error ?? "Error al crear la publicación");
        return;
      }
      router.push(`/clases/${safeClassId}`);
    } finally {
      setSaving(false);
    }
  }

  return (
    <div style={{ padding: "32px 40px", maxWidth: 740 }}>
      {/* Breadcrumb */}
      <div style={{ marginBottom: 24, fontSize: 13, color: "var(--ink-500)", display: "flex", gap: 6, alignItems: "center", flexWrap: "wrap" }}>
        <Link href="/asignaturas">Asignaturas</Link>
        <ChevronRight size={14} />
        <Link href={`/asignaturas/${safeSubjectId}`}>{subjectName}</Link>
        <ChevronRight size={14} />
        <Link href={`/clases/${safeClassId}`}>{className}</Link>
        <ChevronRight size={14} />
        <span style={{ color: "var(--ink-900)" }}>Nueva publicación</span>
      </div>

      <h1 style={{ fontFamily: "var(--font-fraunces, serif)", fontSize: 26, fontWeight: 600, marginBottom: 28, letterSpacing: "-0.4px" }}>
        Nueva publicación
      </h1>

      <form className="card" style={{ display: "flex", flexDirection: "column", gap: 20 }} onSubmit={handleSubmit}>
        <Input
          label="Título"
          required
          placeholder="Ej: Recordatorio examen del viernes"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          minLength={3}
          maxLength={180}
        />

        <Textarea
          label="Mensaje"
          required
          placeholder="Escribe el mensaje para tus alumnos…"
          value={body}
          onChange={(e) => setBody(e.target.value)}
          minLength={3}
          maxLength={8000}
          rows={8}
        />

        <Checkbox
          label="Fijar arriba"
          hint="Aparece destacado en la parte superior del feed de la clase."
          checked={pinned}
          onChange={setPinned}
        />

        {error && (
          <p style={{ fontSize: 13, color: "var(--danger-500)", background: "var(--danger-50)", padding: "8px 12px", borderRadius: "var(--r-sm)", margin: 0 }}>
            {error}
          </p>
        )}

        <div style={{ display: "flex", gap: 10, marginTop: 4 }}>
          <button className="btn btn--primary" type="submit" disabled={saving} style={{ flex: 1 }}>
            {saving ? "Publicando…" : "Publicar"}
          </button>
          <Link href={`/clases/${safeClassId}`} className="btn btn--ghost" style={{ flex: 1, textAlign: "center" }}>
            Cancelar
          </Link>
        </div>
      </form>
    </div>
  );
}
