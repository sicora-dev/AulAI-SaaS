"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { Input, Textarea } from "@/components/ui/form-fields";
import { BookOpen } from "lucide-react";

interface Subject {
  id: string;
  name: string;
  description: string | null;
  color: string | null;
  createdAt: Date | string;
  classCount: number;
}

interface Props {
  subjects: Subject[];
  canCreate: boolean;
  userRole: string;
}

const HEX_RE = /^#[0-9A-Fa-f]{6}$/;
const safeColor = (c: string | null, fallback = "#4F46E5") =>
  c && HEX_RE.test(c) ? c : fallback;

const SUBJECT_COLORS = [
  "#4F46E5", // indigo
  "#0891B2", // cyan
  "#059669", // emerald
  "#D97706", // amber
  "#DC2626", // red
  "#7C3AED", // violet
  "#0284C7", // sky
  "#16A34A", // green
];

export function SubjectsClient({ subjects, canCreate, userRole }: Props) {
  const router = useRouter();
  const [showForm, setShowForm] = useState(false);
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [color, setColor] = useState(SUBJECT_COLORS[0]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await fetch("/api/subjects", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, description: description || undefined, color }),
      });
      const data = await res.json();
      if (!res.ok) { setError(data.error ?? "Error al crear"); return; }
      router.refresh();
      setShowForm(false);
      setName(""); setDescription("");
    } catch {
      setError("Error de conexión");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div style={{ padding: "32px 40px", width: "100%", maxWidth: "none", boxSizing: "border-box" }}>
      {/* Header */}
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 32 }}>
        <div>
          <div className="eyebrow eyebrow--brand">Centro educativo</div>
          <h1 className="h-page" style={{ marginTop: 4 }}>Asignaturas</h1>
        </div>
        {canCreate && !showForm && (
          <button className="btn btn--primary" onClick={() => setShowForm(true)}>
            + Nueva asignatura
          </button>
        )}
      </div>

      {/* Create form */}
      {showForm && (
        <div className="card card--shadow" style={{ marginBottom: 32, padding: 24 }}>
          <h2 className="h-section" style={{ marginBottom: 20 }}>Nueva asignatura</h2>
          <form onSubmit={handleCreate} style={{ display: "flex", flexDirection: "column", gap: 16 }}>
            <Input
              id="subj-name"
              label="Nombre"
              required
              type="text"
              placeholder="Ej. Historia de España"
              value={name}
              onChange={e => setName(e.target.value)}
              minLength={2}
              autoFocus
            />
            <Textarea
              id="subj-desc"
              label="Descripción (opcional)"
              rows={2}
              placeholder="Breve descripción de la asignatura"
              value={description}
              onChange={e => setDescription(e.target.value)}
            />
            <div className="form-group">
              <label className="label">Color</label>
              <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                {SUBJECT_COLORS.map(c => (
                  <button
                    key={c} type="button"
                    onClick={() => setColor(c)}
                    style={{
                      width: 28, height: 28, borderRadius: "50%",
                      background: c, border: color === c ? "3px solid var(--ink-900)" : "3px solid transparent",
                      cursor: "pointer",
                    }}
                    aria-label={`Color ${c}`}
                  />
                ))}
              </div>
            </div>
            {error && (
              <p style={{ color: "var(--danger-500)", fontSize: 13 }}>{error}</p>
            )}
            <div style={{ display: "flex", gap: 10 }}>
              <button type="submit" className="btn btn--primary" disabled={loading || name.trim().length < 2}>
                {loading ? "Creando…" : "Crear asignatura"}
              </button>
              <button type="button" className="btn btn--ghost" onClick={() => { setShowForm(false); setError(null); }}>
                Cancelar
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Subject grid */}
      {subjects.length === 0 ? (
        <div style={{ textAlign: "center", padding: "80px 0" }}>
          <div style={{ display: "flex", justifyContent: "center", marginBottom: 16 }}>
            <BookOpen size={48} style={{ color: "var(--ink-300)" }} />
          </div>
          <h2 className="h-section" style={{ marginBottom: 8 }}>Sin asignaturas todavía</h2>
          <p className="text-muted">
            {canCreate
              ? "Crea la primera asignatura para empezar a organizar tus clases."
              : "El administrador aún no ha creado asignaturas."}
          </p>
          {canCreate && !showForm && (
            <button className="btn btn--primary" style={{ marginTop: 20 }} onClick={() => setShowForm(true)}>
              + Nueva asignatura
            </button>
          )}
        </div>
      ) : (
        <div style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit, minmax(320px, 1fr))",
          gap: 20,
          alignItems: "stretch",
        }}>
          {subjects.map(subject => (
            <SubjectCard key={subject.id} subject={subject} canCreate={canCreate} />
          ))}
        </div>
      )}
    </div>
  );
}

function SubjectCard({ subject, canCreate }: { subject: Subject; canCreate: boolean }) {
  const [showClassForm, setShowClassForm] = useState(false);
  const [className, setClassName] = useState("");
  const [coverPattern, setCoverPattern] = useState<1 | 2 | 3 | 4>(1);
  const [loading, setLoading] = useState(false);
  const [generatingBanner, setGeneratingBanner] = useState(false);
  const router = useRouter();

  async function handleCreateClass(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    try {
      const res = await fetch("/api/classes", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ subjectId: subject.id, name: className, coverPattern }),
      });
      const data = await res.json();
      if (res.ok) {
        router.push(`/clases/${data.id}`);
      }
    } finally {
      setLoading(false);
    }
  }

  async function handleGenerateBanner() {
    if (className.trim().length < 2 || generatingBanner) return;
    setGeneratingBanner(true);
    try {
      const res = await fetch("/api/classes/banner-suggestion", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ className: className.trim() }),
      });
      const data = await res.json();
      if (res.ok) setCoverPattern(data.coverPattern);
    } finally {
      setGeneratingBanner(false);
    }
  }

  const accentColor = safeColor(subject.color);

  return (
    <div className="card card--shadow" style={{ overflow: "hidden" }}>
      {/* Color strip */}
      <div style={{ height: 6, background: accentColor, margin: "-24px -24px 20px" }} />

      <div style={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between", gap: 12 }}>
        <div style={{ flex: 1, minWidth: 0 }}>
          <h3 style={{
            fontFamily: "var(--font-fraunces, serif)",
            fontSize: 17,
            fontWeight: 600,
            color: "var(--ink-900)",
            marginBottom: 4,
            whiteSpace: "nowrap",
            overflow: "hidden",
            textOverflow: "ellipsis",
          }}>
            {subject.name}
          </h3>
          {subject.description && (
            <p className="text-muted" style={{ fontSize: 12.5, marginBottom: 8, display: "-webkit-box", WebkitLineClamp: 2, WebkitBoxOrient: "vertical", overflow: "hidden" }}>
              {subject.description}
            </p>
          )}
          <span className="badge badge--neutral" style={{ fontSize: 11 }}>
            {subject.classCount} {subject.classCount === 1 ? "clase" : "clases"}
          </span>
        </div>
      </div>

      {!showClassForm ? (
        <div style={{ display: "flex", gap: 8, marginTop: 16 }}>
          <Link
            href={`/asignaturas/${subject.id}`}
            className="btn btn--secondary"
            style={{ flex: 1, textAlign: "center", fontSize: 13 }}
          >
            Ver clases
          </Link>
          {canCreate && (
            <button
              className="btn btn--primary"
              style={{ flex: 1, fontSize: 13 }}
              onClick={() => setShowClassForm(true)}
            >
              + Clase
            </button>
          )}
        </div>
      ) : (
        <form onSubmit={handleCreateClass} style={{ marginTop: 16, display: "flex", flexDirection: "column", gap: 10 }}>
          <Input
            type="text"
            placeholder="Nombre de la clase (ej. 2º Bachillerato A)"
            value={className}
            onChange={e => setClassName(e.target.value)}
            required
            minLength={2}
            autoFocus
          />
          <div style={{ display: "flex", gap: 6, alignItems: "center" }}>
            <span style={{ fontSize: 12, color: "var(--ink-600)" }}>Portada:</span>
            <button
              type="button"
              className="btn btn--secondary"
              onClick={handleGenerateBanner}
              disabled={generatingBanner || className.trim().length < 2}
              style={{ fontSize: 11.5, padding: "4px 8px" }}
            >
              {generatingBanner ? "Generando…" : "Generar con IA"}
            </button>
            {([1, 2, 3, 4] as const).map(p => (
              <button
                key={p} type="button"
                className={`cover-pattern-${p}`}
                onClick={() => setCoverPattern(p)}
                style={{
                  width: 32, height: 20, borderRadius: 4,
                  border: coverPattern === p ? "2px solid var(--ink-900)" : "2px solid transparent",
                  cursor: "pointer",
                }}
                aria-label={`Portada ${p}`}
              />
            ))}
          </div>
          <div style={{ display: "flex", gap: 8 }}>
            <button type="submit" className="btn btn--primary" disabled={loading || className.trim().length < 2} style={{ flex: 1, fontSize: 13 }}>
              {loading ? "…" : "Crear"}
            </button>
            <button type="button" className="btn btn--ghost" onClick={() => { setShowClassForm(false); setClassName(""); }} style={{ fontSize: 13 }}>
              Cancelar
            </button>
          </div>
        </form>
      )}
    </div>
  );
}
