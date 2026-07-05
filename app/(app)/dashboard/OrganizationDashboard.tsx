import Link from "next/link";
import { Building2, GraduationCap, School, Users } from "lucide-react";
import type { ReactNode } from "react";

interface DashboardStats {
  totalSubjects: number;
  totalClasses: number;
  totalTeachers: number;
  totalStudents: number;
}

interface TopClass {
  id: string;
  name: string;
  subjectName: string;
  studentCount: number;
}

interface Props {
  centerName: string;
  stats: DashboardStats;
  topClasses: TopClass[];
}

export function OrganizationDashboard({ centerName, stats, topClasses }: Props) {
  return (
    <div className="content">
      <div className="row" style={{ marginBottom: 24, alignItems: "flex-end" }}>
        <div>
          <span className="eyebrow">Visión global</span>
          <h1 className="h-page" style={{ marginTop: 6 }}>Centro: {centerName}</h1>
        </div>
        <div className="spacer" />
        <Link href="/organizacion" className="btn btn--primary">Gestionar organización</Link>
      </div>

      <div style={{ display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: 12, marginBottom: 28 }}>
        <Stat label="Asignaturas" value={stats.totalSubjects} icon={<School size={14} />} />
        <Stat label="Clases" value={stats.totalClasses} icon={<Building2 size={14} />} />
        <Stat label="Profesores" value={stats.totalTeachers} icon={<Users size={14} />} />
        <Stat label="Alumnos" value={stats.totalStudents} icon={<GraduationCap size={14} />} />
      </div>

      <div className="card">
        <div className="row" style={{ marginBottom: 12 }}>
          <h2 className="h-section">Clases con más alumnos</h2>
        </div>
        {topClasses.length === 0 ? (
          <p className="text-muted" style={{ fontSize: 13 }}>Aún no hay clases en la organización.</p>
        ) : (
          <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
            {topClasses.map((c) => (
              <Link key={c.id} href={`/clases/${c.id}`} className="card" style={{ padding: "10px 12px", textDecoration: "none" }}>
                <div style={{ fontSize: 14, fontWeight: 600, color: "var(--ink-900)" }}>{c.name}</div>
                <div style={{ fontSize: 12, color: "var(--ink-500)" }}>{c.subjectName} · {c.studentCount} alumnos</div>
              </Link>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

function Stat({ label, value, icon }: { label: string; value: number; icon: ReactNode }) {
  return (
    <div className="card" style={{ padding: 16 }}>
      <div className="row" style={{ marginBottom: 8, color: "var(--ink-500)", fontSize: 12, textTransform: "uppercase" }}>
        {icon}
        <span>{label}</span>
      </div>
      <div style={{ fontSize: 30, fontWeight: 700 }}>{value}</div>
    </div>
  );
}
