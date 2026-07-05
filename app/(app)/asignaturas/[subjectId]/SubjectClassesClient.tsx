"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { Input } from "@/components/ui/form-fields";
import { School } from "lucide-react";

interface ClassRow {
  id: string;
  name: string;
  coverPattern: number;
  imageUrl?: string | null;
  createdAt: Date | string;
  memberCount: number;
}

interface Props {
  subjectId: string;
  classes: ClassRow[];
  canCreate: boolean;
}

const PATTERN_LABELS: Record<number, string> = { 1: "Ola", 2: "Red", 3: "Degradado", 4: "Bruma" };

export function SubjectClassesClient({ subjectId, classes, canCreate }: Props) {
  const router = useRouter();
  const [showForm, setShowForm] = useState(false);
  const [name, setName] = useState("");
  const [coverPattern, setCoverPattern] = useState<1 | 2 | 3 | 4>(1);
  const [loading, setLoading] = useState(false);
  const [generatingBanner, setGeneratingBanner] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await fetch("/api/classes", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ subjectId, name, coverPattern }),
      });
      const data = await res.json();
      if (!res.ok) { setError(data.error ?? "Error al crear"); return; }
      router.push(`/clases/${data.id}`);
    } catch {
      setError("Error de conexión");
    } finally {
      setLoading(false);
    }
  }

  async function handleGenerateBanner() {
    if (name.trim().length < 2 || generatingBanner) return;
    setGeneratingBanner(true);
    setError(null);
    try {
      const res = await fetch("/api/classes/banner-suggestion", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ className: name.trim() }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error ?? "No se pudo generar el banner");
        return;
      }
      setCoverPattern(data.coverPattern);
    } catch {
      setError("No se pudo generar el banner");
    } finally {
      setGeneratingBanner(false);
    }
  }

  return (
    <div>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 24 }}>
        <h2 className="h-section">
          Clases <span className="badge badge--neutral" style={{ marginLeft: 8 }}>{classes.length}</span>
        </h2>
        {canCreate && !showForm && (
          <button className="btn btn--primary" onClick={() => setShowForm(true)}>
            + Nueva clase
          </button>
        )}
      </div>

      {showForm && (
        <div className="card" style={{ marginBottom: 24, padding: 20 }}>
          <form onSubmit={handleCreate} style={{ display: "flex", flexDirection: "column", gap: 14 }}>
            <Input
              id="class-name"
              label="Nombre de la clase"
              required
              type="text"
              placeholder="Ej. 2º Bachillerato A"
              value={name}
              onChange={e => setName(e.target.value)}
              minLength={2}
              autoFocus
            />
            <div className="form-group">
              <div style={{ display: "flex", gap: 10 }}>
                {([1, 2, 3, 4] as const).map(p => (
                  <button
                    key={p} type="button"
                    onClick={() => setCoverPattern(p)}
                    style={{
                      display: "flex", flexDirection: "column", alignItems: "center", gap: 4,
                      padding: 4, borderRadius: 8, border: coverPattern === p ? "2px solid var(--brand-500)" : "2px solid var(--line)",
                      background: "transparent", cursor: "pointer",
                    }}
                  >
                    <div
                      className={`cover-pattern-${p}`}
                      style={{ width: 60, height: 36, borderRadius: 4 }}
                    />
                    <span style={{ fontSize: 11, color: "var(--ink-600)" }}>
                      {PATTERN_LABELS[p]}
                    </span>
                  </button>
                ))}
              </div>
            </div>
            {error && <p style={{ color: "var(--danger-500)", fontSize: 13 }}>{error}</p>}
            <div style={{ display: "flex", gap: 10 }}>
              <button type="submit" className="btn btn--primary" disabled={loading || name.trim().length < 2}>
                {loading ? "Creando…" : "Crear clase"}
              </button>
              <button type="button" className="btn btn--ghost" onClick={() => { setShowForm(false); setError(null); }}>
                Cancelar
              </button>
            </div>
          </form>
        </div>
      )}

      {classes.length === 0 ? (
        <div style={{ textAlign: "center", padding: "60px 0" }}>
          <div style={{ display: "flex", justifyContent: "center", marginBottom: 12 }}>
            <School size={40} style={{ color: "var(--ink-300)" }} />
          </div>
          <p className="text-muted">No hay clases en esta asignatura.</p>
          {canCreate && !showForm && (
            <button className="btn btn--primary" style={{ marginTop: 16 }} onClick={() => setShowForm(true)}>
              + Crear primera clase
            </button>
          )}
        </div>
      ) : (
        <div style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fill, minmax(260px, 1fr))",
          gap: 16,
        }}>
          {classes.map(cls => (
            <Link
              key={cls.id}
              href={`/clases/${cls.id}`}
              style={{ textDecoration: "none" }}
            >
              <div className="card card--hover" style={{ overflow: "hidden" }}>
                <div
                  className={cls.imageUrl ? undefined : `cover-pattern-${cls.coverPattern ?? "1"}`}
                  style={{
                    height: 72,
                    margin: "-24px -24px 16px",
                    borderRadius: "var(--r-lg) var(--r-lg) 0 0",
                    backgroundImage: cls.imageUrl
                      ? `linear-gradient(rgba(0,0,0,0.12), rgba(0,0,0,0.2)), url(/api/classes/${cls.id}/cover?v=${encodeURIComponent(cls.imageUrl)})`
                      : undefined,
                    backgroundSize: "cover",
                    backgroundPosition: "center",
                  }}
                />
                <h3 style={{
                  fontFamily: "var(--font-fraunces, serif)",
                  fontSize: 16, fontWeight: 600,
                  color: "var(--ink-900)", marginBottom: 6,
                }}>
                  {cls.name}
                </h3>
                <span className="badge badge--neutral" style={{ fontSize: 11 }}>
                  {cls.memberCount} {cls.memberCount === 1 ? "miembro" : "miembros"}
                </span>
              </div>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
