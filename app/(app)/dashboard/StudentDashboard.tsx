import { BookOpen, MessageSquare } from "lucide-react";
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
}

interface StudentDashboardProps {
  profile: Profile;
  classes: ClassItem[];
}

export function StudentDashboard({ profile, classes }: StudentDashboardProps) {
  const firstName = profile.fullName?.split(" ")[0] ?? "Alumno";

  return (
    <div className="content">
      <div style={{ marginBottom: 28 }}>
        <span className="eyebrow">
          {new Date().toLocaleDateString("es-ES", {
            weekday: "long",
            day: "numeric",
            month: "long",
          }).replace(/^\w/, (c) => c.toUpperCase())}
        </span>
        <h1 className="h-page" style={{ marginTop: 6 }}>
          Hola, {firstName}.
        </h1>
      </div>

      <div className="row" style={{ marginBottom: 14 }}>
        <h2 className="h-section">
          Tus clases
          {classes.length > 0 && (
            <span className="badge badge--neutral" style={{ marginLeft: 8 }}>{classes.length}</span>
          )}
        </h2>
      </div>

      {classes.length === 0 ? (
        <div className="empty">
          <div className="empty__icon">
            <BookOpen size={20} />
          </div>
          <p style={{ fontSize: 14, fontWeight: 600, color: "var(--ink-700)", marginBottom: 6 }}>
            Sin clases asignadas
          </p>
          <p style={{ fontSize: 13, color: "var(--ink-500)", maxWidth: 280, margin: "0 auto" }}>
            Tu profesor te enviará un código de invitación para unirte a la clase.
          </p>
        </div>
      ) : (
        <div style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fill, minmax(260px, 1fr))",
          gap: 16,
        }}>
          {classes.map(cls => (
            <div key={cls.id} className="card" style={{ overflow: "hidden", padding: 0 }}>
              <div
                className={cls.imageUrl ? undefined : `cover-pattern-${cls.coverPattern ?? 1}`}
                style={{
                  height: 80,
                  backgroundImage: cls.imageUrl
                    ? `linear-gradient(rgba(0,0,0,0.12), rgba(0,0,0,0.2)), url(/api/classes/${cls.id}/cover?v=${encodeURIComponent(cls.imageUrl)})`
                    : undefined,
                  backgroundSize: "cover",
                  backgroundPosition: "center",
                }}
              />
              <div style={{ padding: "16px 20px 20px" }}>
                <p style={{ fontSize: 11.5, color: "var(--ink-500)", marginBottom: 4 }}>
                  {cls.subjectName}
                </p>
                <h3 style={{
                  fontFamily: "var(--font-heading, serif)",
                  fontSize: 16, fontWeight: 600, color: "var(--ink-900)", marginBottom: 14,
                }}>
                  {cls.name}
                </h3>
                <div style={{ display: "flex", gap: 8 }}>
                  <Link href={`/clases/${cls.id}`} className="btn btn--ghost" style={{ fontSize: 13 }}>
                    Ver clase
                  </Link>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
