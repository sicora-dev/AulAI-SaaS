import { Plus, Sparkles, Users, ChevronRight, MessageSquare } from "lucide-react";
import Link from "next/link";

interface Profile {
  id: string;
  fullName: string | null;
  role: string;
}

interface ClassItem {
  id: string;
  name: string;
  coverPattern: number | null;
  imageUrl: string | null;
  subjectName: string;
  subjectId: string;
  memberCount: number;
}

interface TeacherDashboardProps {
  profile: Profile;
  classes: ClassItem[];
  questionsThisWeek: number;
  newInsights: number;
  insights: {
    id: string;
    type: string;
    title: string;
    summary: string;
    evidence?: string;
    isNew?: boolean;
  }[];
}

const VALID_PATTERNS = new Set([1, 2, 3, 4]);
function safePattern(n: number | null): number {
  return VALID_PATTERNS.has(n ?? 0) ? (n as number) : 1;
}

export function TeacherDashboard({
  profile,
  classes,
  questionsThisWeek,
  newInsights,
  insights,
}: TeacherDashboardProps) {
  const firstName = profile.fullName?.split(" ")[0] ?? "Profesor";

  const today = new Date().toLocaleDateString("es-ES", {
    weekday: "long",
    day: "numeric",
    month: "long",
  });
  const todayFormatted = today.charAt(0).toUpperCase() + today.slice(1);

  const totalStudents = classes.reduce((acc, c) => acc + c.memberCount, 0);

  return (
    <div className="content">
      {/* Page header */}
      <div className="row" style={{ marginBottom: 28, alignItems: "flex-end" }}>
        <div>
          <span className="eyebrow">{todayFormatted}</span>
          <h1 className="h-page" style={{ marginTop: 6 }}>
            Buenos días, {firstName}.
          </h1>
        </div>
        <div className="spacer" />
        <Link href="/analytics" className="btn btn--secondary" style={{ marginRight: 8 }}>
          Ver analítica completa
        </Link>
        <Link href="/asignaturas" className="btn btn--primary">
          <Plus size={14} /> Nueva clase
        </Link>
      </div>

      {/* Stat strip */}
      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(4, 1fr)",
          gap: 12,
          marginBottom: 32,
        }}
      >
        {[
          { label: "Clases activas", value: String(classes.length), sub: "curso actual" },
          { label: "Miembros en total", value: String(totalStudents), sub: "en tus clases" },
          { label: "Preguntas esta semana", value: String(questionsThisWeek), sub: "via asistente IA" },
          { label: "Insights nuevos", value: String(newInsights), sub: "sin revisar", highlight: true },
        ].map((s, i) => (
          <div
            key={i}
            className="card"
            style={{
              padding: 16,
              background: s.highlight ? "var(--brand-50)" : "var(--bg-raised)",
              borderColor: s.highlight ? "var(--brand-200)" : "var(--line)",
            }}
          >
            <div
              style={{
                fontSize: 11.5,
                fontWeight: 600,
                letterSpacing: 0.4,
                textTransform: "uppercase",
                color: s.highlight ? "var(--brand-700)" : "var(--ink-500)",
              }}
            >
              {s.label}
            </div>
            <div
              className="h-page"
              style={{
                fontSize: 32,
                marginTop: 4,
                color: s.highlight ? "var(--brand-700)" : "var(--ink-900)",
              }}
            >
              {s.value}
            </div>
            <div style={{ fontSize: 12, color: "var(--ink-600)", marginTop: 2 }}>
              {s.sub}
            </div>
          </div>
        ))}
      </div>

      {/* Two columns: insights + classes */}
      <div
        style={{
          display: "grid",
          gridTemplateColumns: "1.2fr 1fr",
          gap: 28,
        }}
      >
        {/* Insights placeholder */}
        <div>
          <div className="row" style={{ marginBottom: 14 }}>
            <h2 className="h-section">Insights de tus clases</h2>
          </div>
          {insights.length === 0 ? (
            <div className="empty">
              <div className="empty__icon">
                <Sparkles size={20} />
              </div>
              <p style={{ fontSize: 14, fontWeight: 600, color: "var(--ink-700)", marginBottom: 6 }}>
                Los insights aparecerán aquí
              </p>
              <p style={{ fontSize: 13, color: "var(--ink-500)", maxWidth: 280, margin: "0 auto" }}>
                Cuando tus alumnos empiecen a hacer preguntas al asistente, verás aquí los patrones y tendencias.
              </p>
            </div>
          ) : (
            <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
              {insights.map((i) => (
                <article
                  key={i.id}
                  className={`insight-card ${i.isNew ? "insight-card--new" : ""}`}
                >
                  <div className="insight-card__type">{i.type}</div>
                  <h3 className="insight-card__title">{i.title}</h3>
                  <p className="insight-card__summary">{i.summary}</p>
                  {i.evidence && (
                    <div className="insight-card__evidence">
                      <strong>Evidencia:</strong> {i.evidence}
                    </div>
                  )}
                </article>
              ))}
            </div>
          )}
        </div>

        {/* Classes */}
        <div>
          <div className="row" style={{ marginBottom: 14 }}>
            <h2 className="h-section">Tus clases</h2>
            <div className="spacer" />
            <Link href="/asignaturas" className="btn btn--ghost btn--sm">
              Ver todas <ChevronRight size={12} />
            </Link>
          </div>

          {classes.length === 0 ? (
            <div className="empty" style={{ padding: "40px 20px" }}>
              <div className="empty__icon">
                <Users size={20} />
              </div>
              <p style={{ fontSize: 14, fontWeight: 600, color: "var(--ink-700)", marginBottom: 6 }}>
                Sin clases aún
              </p>
              <p style={{ fontSize: 13, color: "var(--ink-500)", marginBottom: 16 }}>
                Crea una asignatura y añade tu primera clase
              </p>
              <Link href="/asignaturas" className="btn btn--brand btn--sm">
                <Plus size={13} /> Ir a Asignaturas
              </Link>
            </div>
          ) : (
            <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
              {classes.map(cls => (
                <div key={cls.id} className="card" style={{ padding: "12px 14px" }}>
                  <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                    <div
                      className={cls.imageUrl ? undefined : `cover-pattern-${safePattern(cls.coverPattern)}`}
                      style={{
                        width: 36,
                        height: 36,
                        borderRadius: "var(--r-sm)",
                        flexShrink: 0,
                        backgroundImage: cls.imageUrl
                          ? `linear-gradient(rgba(0,0,0,0.12), rgba(0,0,0,0.2)), url(/api/classes/${cls.id}/cover?v=${encodeURIComponent(cls.imageUrl)})`
                          : undefined,
                        backgroundSize: "cover",
                        backgroundPosition: "center",
                      }}
                    />
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <Link href={`/clases/${cls.id}`} style={{ textDecoration: "none" }}>
                        <div style={{ fontSize: 13.5, fontWeight: 600, color: "var(--ink-900)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                          {cls.name}
                        </div>
                      </Link>
                      <div style={{ fontSize: 11.5, color: "var(--ink-500)", marginTop: 1 }}>
                        {cls.subjectName} · {cls.memberCount} {cls.memberCount === 1 ? "miembro" : "miembros"}
                      </div>
                    </div>
                    <Link
                      href={`/clases/${cls.id}`}
                      style={{
                        display: "inline-flex", alignItems: "center", gap: 3,
                        fontSize: 11, padding: "3px 8px", borderRadius: "var(--r-sm)",
                        background: "var(--brand-50)", color: "var(--brand-700)",
                        border: "1px solid var(--brand-200)", textDecoration: "none",
                        fontWeight: 600,
                      }}
                    >
                      Ver clase
                    </Link>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
