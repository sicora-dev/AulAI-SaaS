"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { ChevronRight } from "lucide-react";
import { Input, Textarea, DateTimeInput, FileUpload } from "@/components/ui/form-fields";
import { safeUuid } from "@/lib/utils/uuid";

interface Props {
  classId: string;
  className: string;
  subjectId: string;
  subjectName: string;
}

export function NuevaTareaForm({ classId, className, subjectId, subjectName }: Props) {
  const router = useRouter();
  const safeClassId = safeUuid(classId);
  const safeSubjectId = safeUuid(subjectId);

  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [dueDate, setDueDate] = useState("");
  const [points, setPoints] = useState(100);
  const [file, setFile] = useState<File | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSaving(true);
    try {
      const fd = new FormData();
      fd.append("title", title);
      fd.append("description", description);
      if (dueDate) fd.append("dueDate", new Date(dueDate).toISOString());
      fd.append("points", String(points));
      if (file) fd.append("attachment", file);

      const res = await fetch(`/api/classes/${safeClassId}/tasks`, { method: "POST", body: fd });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        setError(data.error ?? "Error al crear la tarea");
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
        <span style={{ color: "var(--ink-900)" }}>Nueva tarea</span>
      </div>

      <h1 style={{ fontFamily: "var(--font-fraunces, serif)", fontSize: 26, fontWeight: 600, marginBottom: 28, letterSpacing: "-0.4px" }}>
        Nueva tarea
      </h1>

      <form className="card" style={{ display: "flex", flexDirection: "column", gap: 20 }} onSubmit={handleSubmit}>
        <Input
          label="Título"
          required
          placeholder="Ej: Trabajo práctico sobre la Revolución Industrial"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          minLength={3}
          maxLength={180}
        />

        <Textarea
          label="Descripción / Enunciado"
          required
          placeholder="Describe los requisitos, instrucciones y criterios de evaluación…"
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          minLength={3}
          maxLength={5000}
          rows={6}
        />

        <div style={{ display: "grid", gridTemplateColumns: "1fr 160px", gap: 12 }}>
          <DateTimeInput
            label="Fecha límite de entrega"
            value={dueDate}
            onChange={(e) => setDueDate(e.target.value)}
          />
          <Input
            label="Puntuación"
            type="number"
            min={1}
            max={1000}
            value={points}
            onChange={(e) => setPoints(Math.max(1, Math.min(1000, Number(e.target.value) || 1)))}
          />
        </div>

        <FileUpload
          label="Adjunto (opcional)"
          hint="PDF, imagen u otro documento. Máx. 20 MB."
          file={file}
          onChange={(f) => {
            if (f && f.size > 20 * 1024 * 1024) { setError("El archivo no puede superar 20 MB"); return; }
            setError(null);
            setFile(f);
          }}
          accept=".pdf,.doc,.docx,.ppt,.pptx,.xls,.xlsx,.jpg,.jpeg,.png,.zip"
          maxMb={20}
        />

        {error && (
          <p style={{ fontSize: 13, color: "var(--danger-500)", background: "var(--danger-50)", padding: "8px 12px", borderRadius: "var(--r-sm)", margin: 0 }}>
            {error}
          </p>
        )}

        <div style={{ display: "flex", gap: 10, marginTop: 4 }}>
          <button className="btn btn--primary" type="submit" disabled={saving} style={{ flex: 1 }}>
            {saving ? "Publicando…" : "Publicar tarea"}
          </button>
          <Link href={`/clases/${safeClassId}`} className="btn btn--ghost" style={{ flex: 1, textAlign: "center" }}>
            Cancelar
          </Link>
        </div>
      </form>
    </div>
  );
}
