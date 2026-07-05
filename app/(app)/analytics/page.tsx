import type { Metadata } from "next";
import type { ReactNode } from "react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { and, desc, eq, gte, inArray, sql } from "drizzle-orm";
import { db } from "@/lib/db";
import { getAuthUser } from "@/lib/supabase/server";
import {
  analyticsEvents,
  classMembersTable,
  classes as classesTable,
  conversations,
  examGrades,
  exams,
  messages,
  profiles,
  subjects,
  taskClassAssignments,
  taskSubmissions,
  tasks,
} from "@/lib/db/schema";
import { AnalyticsFilters } from "./AnalyticsFilters";

export const metadata: Metadata = { title: "Analítica" };

type Mode = "tutor" | "guided_study" | "practice" | "quiz" | "flashcards" | "summary";
const ALL_MODES: Mode[] = ["tutor", "guided_study", "practice", "quiz", "flashcards", "summary"];
const MODE_LABEL: Record<Mode, string> = {
  tutor: "Chat",
  guided_study: "Estudio guiado",
  practice: "Ejercicios",
  quiz: "Test",
  flashcards: "Flashcards",
  summary: "Resumen",
};

function toInt(v: string | undefined, fallback: number) {
  const n = Number(v);
  return Number.isFinite(n) && n > 0 ? n : fallback;
}

function buildUrl(filters: Record<string, string | undefined>) {
  const q = new URLSearchParams();
  Object.entries(filters).forEach(([k, v]) => {
    if (v) q.set(k, v);
  });
  const s = q.toString();
  return s ? `/analytics?${s}` : "/analytics";
}

export default async function AnalyticsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | undefined>>;
}) {
  const user = await getAuthUser();
  if (!user) redirect("/login");
  if (!user.organizationId) redirect("/onboarding");
  if (user.role === "student") redirect("/dashboard");

  const params = await searchParams;
  const days = Math.min(365, Math.max(1, toInt(params.days, 30)));
  const selectedClassId = params.classId;
  const selectedUserId = params.userId;
  const selectedMode = params.mode as Mode | undefined;
  const since = new Date(Date.now() - days * 24 * 60 * 60 * 1000);

  const visibleClassRows = user.role === "admin"
    ? await db
        .select({ classId: classesTable.id, className: classesTable.name, subjectName: subjects.name })
        .from(classesTable)
        .innerJoin(subjects, eq(classesTable.subjectId, subjects.id))
        .where(eq(subjects.organizationId, user.organizationId))
    : await db
        .select({ classId: classesTable.id, className: classesTable.name, subjectName: subjects.name })
        .from(classMembersTable)
        .innerJoin(classesTable, eq(classMembersTable.classId, classesTable.id))
        .innerJoin(subjects, eq(classesTable.subjectId, subjects.id))
        .where(eq(classMembersTable.userId, user.id));

  const classIds = visibleClassRows.map((r) => r.classId);
  if (classIds.length === 0) {
    return (
      <div style={{ padding: "32px 40px" }}>
        <h1 className="h-page">Analítica</h1>
        <p className="text-muted" style={{ marginTop: 12 }}>No hay clases con datos visibles para este usuario.</p>
      </div>
    );
  }

  const effectiveClassIds = selectedClassId && classIds.includes(selectedClassId) ? [selectedClassId] : classIds;

  const eventRows = await db
    .select({
      id: analyticsEvents.id,
      classId: analyticsEvents.classId,
      userId: analyticsEvents.userId,
      mode: analyticsEvents.mode,
      eventType: analyticsEvents.eventType,
      promptChars: analyticsEvents.promptChars,
      outputItems: analyticsEvents.outputItems,
      createdAt: analyticsEvents.createdAt,
      className: classesTable.name,
      subjectName: subjects.name,
      studentName: profiles.fullName,
      studentEmail: profiles.email,
    })
    .from(analyticsEvents)
    .innerJoin(classesTable, eq(analyticsEvents.classId, classesTable.id))
    .innerJoin(subjects, eq(classesTable.subjectId, subjects.id))
    .innerJoin(profiles, eq(analyticsEvents.userId, profiles.id))
    .where(and(
      inArray(analyticsEvents.classId, effectiveClassIds),
      gte(analyticsEvents.createdAt, since)
    ))
    .orderBy(desc(analyticsEvents.createdAt))
    .limit(5000); // cap to avoid unbounded fetches

  const messageRows = await db
    .select({
      id: messages.id,
      conversationId: conversations.id,
      classId: conversations.classId,
      studentId: conversations.studentId,
      className: classesTable.name,
      subjectName: subjects.name,
      studentName: profiles.fullName,
      studentEmail: profiles.email,
      content: messages.content,
      createdAt: messages.createdAt,
    })
    .from(messages)
    .innerJoin(conversations, eq(messages.conversationId, conversations.id))
    .innerJoin(classesTable, eq(conversations.classId, classesTable.id))
    .innerJoin(subjects, eq(classesTable.subjectId, subjects.id))
    .innerJoin(profiles, eq(conversations.studentId, profiles.id))
    .where(and(
      eq(messages.role, "user"),
      inArray(conversations.classId, effectiveClassIds),
      gte(messages.createdAt, since)
    ))
    .orderBy(desc(messages.createdAt))
    .limit(3000);

  const submissionRows = await db
    .select({
      id: taskSubmissions.id,
      taskId: taskSubmissions.taskId,
      classId: taskClassAssignments.classId,
      className: classesTable.name,
      subjectName: subjects.name,
      taskTitle: tasks.title,
      studentId: taskSubmissions.studentId,
      studentName: profiles.fullName,
      studentEmail: profiles.email,
      grade: taskSubmissions.grade,
      submittedAt: taskSubmissions.submittedAt,
    })
    .from(taskSubmissions)
    .innerJoin(tasks, eq(taskSubmissions.taskId, tasks.id))
    .innerJoin(taskClassAssignments, eq(taskClassAssignments.taskId, tasks.id))
    .innerJoin(classesTable, eq(taskClassAssignments.classId, classesTable.id))
    .innerJoin(subjects, eq(classesTable.subjectId, subjects.id))
    .innerJoin(profiles, eq(taskSubmissions.studentId, profiles.id))
    .where(and(inArray(taskClassAssignments.classId, effectiveClassIds), gte(taskSubmissions.submittedAt, since)))
    .orderBy(desc(taskSubmissions.submittedAt))
    .limit(2000);

  const examGradeRows = await db
    .select({
      examId: examGrades.examId,
      classId: exams.classId,
      className: classesTable.name,
      subjectName: subjects.name,
      examTitle: exams.title,
      examWeightPercent: exams.weightPercent,
      studentId: examGrades.studentId,
      studentName: profiles.fullName,
      studentEmail: profiles.email,
      grade: examGrades.grade,
      gradedAt: examGrades.gradedAt,
    })
    .from(examGrades)
    .innerJoin(exams, eq(examGrades.examId, exams.id))
    .innerJoin(classesTable, eq(exams.classId, classesTable.id))
    .innerJoin(subjects, eq(classesTable.subjectId, subjects.id))
    .innerJoin(profiles, eq(examGrades.studentId, profiles.id))
    .where(and(
      inArray(exams.classId, effectiveClassIds),
      gte(examGrades.gradedAt, since)
    ))
    .orderBy(desc(examGrades.gradedAt));

  const filteredEvents = eventRows.filter((e) => {
    if (selectedMode && e.mode !== selectedMode) return false;
    if (selectedUserId && e.userId !== selectedUserId) return false;
    return true;
  });
  const filteredMessages = messageRows.filter((m) => {
    if (selectedUserId && m.studentId !== selectedUserId) return false;
    return true;
  });
  const filteredSubmissions = submissionRows.filter((s) => {
    if (selectedUserId && s.studentId !== selectedUserId) return false;
    return true;
  });
  const filteredExamGrades = examGradeRows.filter((g) => {
    if (selectedUserId && g.studentId !== selectedUserId) return false;
    return true;
  });

  const uniqueStudents = new Set(filteredEvents.map((e) => e.userId));
  const totalEvents = filteredEvents.length;
  const totalTutorQuestions = filteredEvents.filter((e) => e.mode === "tutor").length;
  const totalModeGenerations = filteredEvents.filter((e) => e.eventType === "study_mode_generation").length;
  const avgPromptChars = totalEvents > 0
    ? Math.round(filteredEvents.reduce((acc, e) => acc + (e.promptChars ?? 0), 0) / totalEvents)
    : 0;
  const avgOutputItems = totalModeGenerations > 0
    ? (filteredEvents.filter((e) => e.eventType === "study_mode_generation").reduce((acc, e) => acc + (e.outputItems ?? 0), 0) / totalModeGenerations).toFixed(1)
    : "0.0";
  const gradedRows = filteredSubmissions.filter((s) => s.grade != null);
  const avgGrade = gradedRows.length
    ? (
        gradedRows.reduce((acc, s) => acc + Number(s.grade ?? 0), 0) /
        gradedRows.length
      ).toFixed(1)
    : "0.0";
  const classExamCount = new Map<string, number>();
  for (const g of filteredExamGrades) {
    classExamCount.set(g.classId, (classExamCount.get(g.classId) ?? 0) + 1);
  }
  function normalizeGrade10(raw: string | null) {
    const n = Number(raw ?? 0);
    if (!Number.isFinite(n)) return 0;
    return n > 10 ? n / 10 : n;
  }
  function examWeight(g: { classId: string; examWeightPercent: string | null }) {
    const explicit = Number(g.examWeightPercent ?? NaN);
    if (Number.isFinite(explicit) && explicit > 0) return explicit;
    const count = classExamCount.get(g.classId) ?? 1;
    return 100 / count;
  }
  const weighted = filteredExamGrades.reduce(
    (acc, g) => {
      const w = examWeight(g);
      acc.num += normalizeGrade10(g.grade) * w;
      acc.den += w;
      return acc;
    },
    { num: 0, den: 0 }
  );
  const avgExamGrade = weighted.den > 0 ? (weighted.num / weighted.den).toFixed(1) : "0.0";

  const byMode = ALL_MODES.map((mode) => {
    const rows = filteredEvents.filter((e) => e.mode === mode);
    const students = new Set(rows.map((r) => r.userId));
    const output = rows.reduce((acc, r) => acc + (r.outputItems ?? 0), 0);
    return {
      mode,
      uses: rows.length,
      uniqueStudents: students.size,
      avgOutput: rows.length ? (output / rows.length).toFixed(1) : "0.0",
    };
  }).sort((a, b) => b.uses - a.uses);

  const byClass = new Map<string, {
    classId: string;
    className: string;
    subjectName: string;
    events: number;
    tutorQuestions: number;
    advancedModes: number;
    uniqueStudents: Set<string>;
  }>();

  for (const e of filteredEvents) {
    const key = e.classId;
    const current = byClass.get(key) ?? {
      classId: e.classId,
      className: e.className,
      subjectName: e.subjectName,
      events: 0,
      tutorQuestions: 0,
      advancedModes: 0,
      uniqueStudents: new Set<string>(),
    };
    current.events += 1;
    if (e.mode === "tutor") current.tutorQuestions += 1;
    if (e.mode !== "tutor") current.advancedModes += 1;
    current.uniqueStudents.add(e.userId);
    byClass.set(key, current);
  }

  const classLeaderboard = [...byClass.values()]
    .map((r) => ({
      ...r,
      uniqueStudentsCount: r.uniqueStudents.size,
      advancedRatio: r.events ? Math.round((r.advancedModes * 100) / r.events) : 0,
    }))
    .sort((a, b) => b.events - a.events)
    .slice(0, 12);

  const byStudent = new Map<string, {
    userId: string;
    name: string;
    events: number;
    tutor: number;
    advanced: number;
    quiz: number;
    flashcards: number;
    outputItems: number;
    classes: Set<string>;
  }>();

  for (const e of filteredEvents) {
    const name = e.studentName?.trim() || e.studentEmail;
    const current = byStudent.get(e.userId) ?? {
      userId: e.userId,
      name,
      events: 0,
      tutor: 0,
      advanced: 0,
      quiz: 0,
      flashcards: 0,
      outputItems: 0,
      classes: new Set<string>(),
    };
    current.events += 1;
    if (e.mode === "tutor") current.tutor += 1;
    else current.advanced += 1;
    if (e.mode === "quiz") current.quiz += 1;
    if (e.mode === "flashcards") current.flashcards += 1;
    current.outputItems += e.outputItems ?? 0;
    current.classes.add(e.classId);
    byStudent.set(e.userId, current);
  }

  const studentLeaderboard = [...byStudent.values()]
    .map((s) => ({
      ...s,
      classesCount: s.classes.size,
      advancedRatio: s.events ? Math.round((s.advanced * 100) / s.events) : 0,
      avgOutput: s.events ? (s.outputItems / s.events).toFixed(1) : "0.0",
    }))
    .sort((a, b) => b.events - a.events)
    .slice(0, 20);

  const longestQuestions = [...filteredMessages]
    .sort((a, b) => b.content.length - a.content.length)
    .slice(0, 12)
    .map((m) => ({
      ...m,
      student: m.studentName?.trim() || m.studentEmail,
      chars: m.content.length,
    }));

  const recentEvents = filteredEvents.slice(0, 20);
  const recentChatRows = [...filteredMessages]
    .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())
    .slice(0, 30);

  const taskByStudent = new Map<string, {
    name: string;
    submissions: number;
    graded: number;
    avgGrade: number;
  }>();
  for (const s of filteredSubmissions) {
    const key = s.studentId;
    const curr = taskByStudent.get(key) ?? {
      name: s.studentName?.trim() || s.studentEmail,
      submissions: 0,
      graded: 0,
      avgGrade: 0,
    };
    curr.submissions += 1;
    if (s.grade != null) {
      curr.graded += 1;
      curr.avgGrade += Number(s.grade);
    }
    taskByStudent.set(key, curr);
  }
  const taskStudentRows = [...taskByStudent.entries()]
    .map(([studentId, r]) => ({
      studentId,
      name: r.name,
      submissions: r.submissions,
      graded: r.graded,
      avg: r.graded ? (r.avgGrade / r.graded).toFixed(1) : "-",
    }))
    .sort((a, b) => b.submissions - a.submissions);

  return (
    <div style={{ padding: "32px 40px", width: "100%", boxSizing: "border-box" }}>
      <div style={{ marginBottom: 20 }}>
        <div className="eyebrow eyebrow--brand">Analítica vendible</div>
        <h1 className="h-page" style={{ marginTop: 4 }}>Global + atomizada ({days} días)</h1>
      </div>

      <AnalyticsFilters
        classes={visibleClassRows.map((c) => ({ id: c.classId, label: `${c.subjectName} · ${c.className}` }))}
        selectedMode={selectedMode}
      />

      <div style={{ display: "grid", gridTemplateColumns: "repeat(5, 1fr)", gap: 12, marginBottom: 20 }}>
        <Metric label="Eventos IA" value={String(totalEvents)} sub="interacciones registradas" />
        <Metric label="Chat (tutor)" value={String(totalTutorQuestions)} sub="preguntas tutor" />
        <Metric label="Modos activos" value={String(totalModeGenerations)} sub="test/flashcards/etc" />
        <Metric label="Alumnos activos" value={String(uniqueStudents.size)} sub="usuarios únicos" />
        <Metric label="Profundidad media" value={avgOutputItems} sub={`output medio · prompt ${avgPromptChars} chars`} />
        <Metric label="Nota media" value={avgGrade} sub={`${gradedRows.length} entregas calificadas`} />
        <Metric label="Nota media exámenes" value={avgExamGrade} sub={`${filteredExamGrades.length} calificaciones de examen`} />
      </div>

      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 20, marginBottom: 20 }}>
        <Card title="Adopción por modo de asistente">
          <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 13 }}>
            <thead>
              <tr style={{ textAlign: "left", color: "var(--ink-500)" }}>
                <th style={{ paddingBottom: 8 }}>Modo</th>
                <th>Usos</th>
                <th>Alumnos</th>
                <th>Output medio</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {byMode.map((r) => (
                <tr key={r.mode} style={{ borderTop: "1px solid var(--line)" }}>
                  <td style={{ padding: "8px 0" }}>{MODE_LABEL[r.mode]}</td>
                  <td>{r.uses}</td>
                  <td>{r.uniqueStudents}</td>
                  <td>{r.avgOutput}</td>
                  <td>
                    <Link href={buildUrl({ ...params, mode: r.mode })} style={{ fontSize: 12 }}>Filtrar</Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>

        <Card title="Casos concretos (señales no obvias)">
          <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
            {longestQuestions.slice(0, 8).map((q) => (
              <div key={q.id} style={{ border: "1px solid var(--line)", borderRadius: 8, padding: "8px 10px" }}>
                <div style={{ fontSize: 12, color: "var(--ink-500)", marginBottom: 4 }}>
                  {q.student} · {q.className} · {q.chars} chars
                </div>
                <div style={{ fontSize: 13 }}>{q.content.slice(0, 180)}{q.content.length > 180 ? "…" : ""}</div>
                <div style={{ marginTop: 6 }}>
                  <Link href={`/analytics/conversaciones/${q.conversationId}`} style={{ fontSize: 12 }}>
                    Ver conversación completa
                  </Link>
                </div>
              </div>
            ))}
          </div>
        </Card>
      </div>

      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 20, marginBottom: 20 }}>
        <Card title="Rendimiento por clase">
          <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
            {classLeaderboard.map((c) => (
              <div key={c.classId} style={{ border: "1px solid var(--line)", borderRadius: 8, padding: "9px 10px" }}>
                <div style={{ display: "flex", justifyContent: "space-between", gap: 10 }}>
                  <div>
                    <div style={{ fontSize: 14, fontWeight: 600 }}>{c.className}</div>
                    <div style={{ fontSize: 12, color: "var(--ink-500)" }}>{c.subjectName}</div>
                  </div>
                  <Link href={buildUrl({ ...params, classId: c.classId })} style={{ fontSize: 12 }}>Zoom clase</Link>
                </div>
                <div style={{ marginTop: 6, fontSize: 12.5, color: "var(--ink-700)" }}>
                  {c.events} eventos · {c.uniqueStudentsCount} alumnos · {c.advancedRatio}% modos avanzados
                </div>
              </div>
            ))}
          </div>
        </Card>

        <Card title="Rendimiento por alumno">
          <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
            {studentLeaderboard.slice(0, 12).map((s) => (
              <div key={s.userId} style={{ border: "1px solid var(--line)", borderRadius: 8, padding: "9px 10px" }}>
                <div style={{ display: "flex", justifyContent: "space-between", gap: 10 }}>
                  <div style={{ fontSize: 14, fontWeight: 600 }}>{s.name}</div>
                  <Link href={buildUrl({ ...params, userId: s.userId })} style={{ fontSize: 12 }}>Zoom alumno</Link>
                </div>
                <div style={{ marginTop: 5, fontSize: 12.5, color: "var(--ink-700)" }}>
                  {s.events} eventos · {s.advancedRatio}% avanzados · test {s.quiz} · flashcards {s.flashcards} · output medio {s.avgOutput}
                </div>
              </div>
            ))}
          </div>
        </Card>
      </div>

      <Card title="Actividad reciente">
        <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
          {recentEvents.map((e) => (
            <div key={e.id} style={{ borderBottom: "1px solid var(--line)", paddingBottom: 8, fontSize: 13 }}>
              <strong>{MODE_LABEL[(e.mode as Mode) ?? "tutor"] ?? e.mode}</strong> · {e.className} · {e.studentName?.trim() || e.studentEmail}
              <div style={{ fontSize: 12, color: "var(--ink-500)" }}>
                {new Date(e.createdAt).toLocaleString("es-ES")} · {e.eventType} · output {e.outputItems}
              </div>
            </div>
          ))}
        </div>
      </Card>

      <div style={{ height: 20 }} />
      <Card title="Chats de alumnos (últimos mensajes)">
        <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
          {recentChatRows.length === 0 ? (
            <p className="text-muted" style={{ fontSize: 13 }}>Sin mensajes en el periodo seleccionado.</p>
          ) : recentChatRows.map((m) => (
            <div key={m.id} style={{ border: "1px solid var(--line)", borderRadius: 8, padding: "9px 10px" }}>
              <div style={{ fontSize: 12, color: "var(--ink-500)", marginBottom: 4 }}>
                {m.studentName?.trim() || m.studentEmail} · {m.className} · {new Date(m.createdAt).toLocaleString("es-ES")}
              </div>
              <div style={{ fontSize: 13, lineHeight: 1.5 }}>{m.content.slice(0, 260)}{m.content.length > 260 ? "…" : ""}</div>
              <div style={{ marginTop: 6 }}>
                <Link href={`/analytics/conversaciones/${m.conversationId}`} style={{ fontSize: 12 }}>
                  Ver conversación completa
                </Link>
              </div>
            </div>
          ))}
        </div>
      </Card>

      <div style={{ height: 20 }} />
      <Card title="Tareas y puntuación por alumno">
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 16 }}>
          <div>
            <h3 style={{ marginTop: 0, fontSize: 15 }}>Resumen por alumno</h3>
            <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
              {taskStudentRows.length === 0 ? (
                <p className="text-muted" style={{ fontSize: 13 }}>Sin entregas en el periodo.</p>
              ) : taskStudentRows.map((r) => (
                <div key={r.studentId} style={{ border: "1px solid var(--line)", borderRadius: 8, padding: "8px 10px" }}>
                  <div style={{ fontSize: 14, fontWeight: 600 }}>{r.name}</div>
                  <div style={{ fontSize: 12.5, color: "var(--ink-600)" }}>
                    {r.submissions} entregas · {r.graded} calificadas · media {r.avg}
                  </div>
                </div>
              ))}
            </div>
          </div>
          <div>
            <h3 style={{ marginTop: 0, fontSize: 15 }}>Entregas recientes</h3>
            <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
              {filteredSubmissions.slice(0, 20).map((s) => (
                <div key={s.id} style={{ border: "1px solid var(--line)", borderRadius: 8, padding: "8px 10px" }}>
                  <div style={{ fontSize: 13.5, fontWeight: 600 }}>{s.taskTitle}</div>
                  <div style={{ fontSize: 12, color: "var(--ink-500)" }}>
                    {s.studentName?.trim() || s.studentEmail} · {s.className}
                  </div>
                  <div style={{ fontSize: 12.5, color: "var(--ink-700)", marginTop: 3 }}>
                    Nota: {s.grade ?? "sin calificar"} · {new Date(s.submittedAt).toLocaleString("es-ES")}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </Card>

      <div style={{ height: 20 }} />
      <Card title="Notas de exámenes">
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 16 }}>
          <div>
            <h3 style={{ marginTop: 0, fontSize: 15 }}>Calificaciones recientes</h3>
            <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
              {filteredExamGrades.length === 0 ? (
                <p className="text-muted" style={{ fontSize: 13 }}>Sin calificaciones de exámenes en el periodo.</p>
              ) : filteredExamGrades.slice(0, 25).map((g) => (
                <div key={`${g.examId}-${g.studentId}`} style={{ border: "1px solid var(--line)", borderRadius: 8, padding: "8px 10px" }}>
                  <div style={{ fontSize: 13.5, fontWeight: 600 }}>{g.examTitle}</div>
                  <div style={{ fontSize: 12, color: "var(--ink-500)" }}>
                    {g.studentName?.trim() || g.studentEmail} · {g.className}
                  </div>
                  <div style={{ fontSize: 12.5, color: "var(--ink-700)", marginTop: 3 }}>
                    Nota: {g.grade ?? "sin calificar"} · {g.gradedAt ? new Date(g.gradedAt).toLocaleString("es-ES") : "-"}
                  </div>
                </div>
              ))}
            </div>
          </div>
          <div>
            <h3 style={{ marginTop: 0, fontSize: 15 }}>Resumen por alumno</h3>
            <ExamStudentSummary rows={filteredExamGrades} />
          </div>
        </div>
      </Card>
    </div>
  );
}

function ExamStudentSummary({
  rows,
}: {
  rows: Array<{
    examId: string;
    classId: string;
    studentId: string;
    studentName: string | null;
    studentEmail: string;
    grade: string | null;
    examWeightPercent: string | null;
  }>;
}) {
  const classExamCount = new Map<string, number>();
  for (const r of rows) classExamCount.set(r.classId, (classExamCount.get(r.classId) ?? 0) + 1);
  const normalizeGrade10 = (raw: string | null) => {
    const n = Number(raw ?? 0);
    if (!Number.isFinite(n)) return 0;
    return n > 10 ? n / 10 : n;
  };
  const rowWeight = (r: { classId: string; examWeightPercent: string | null }) => {
    const explicit = Number(r.examWeightPercent ?? NaN);
    if (Number.isFinite(explicit) && explicit > 0) return explicit;
    return 100 / (classExamCount.get(r.classId) ?? 1);
  };

  const byStudent = new Map<string, { name: string; count: number; num: number; den: number }>();
  for (const r of rows) {
    const curr = byStudent.get(r.studentId) ?? {
      name: r.studentName?.trim() || r.studentEmail,
      count: 0,
      num: 0,
      den: 0,
    };
    const w = rowWeight(r);
    curr.count += 1;
    curr.num += normalizeGrade10(r.grade) * w;
    curr.den += w;
    byStudent.set(r.studentId, curr);
  }
  const data = [...byStudent.values()]
    .map((x) => ({ ...x, avg: x.den ? (x.num / x.den).toFixed(1) : "0.0" }))
    .sort((a, b) => b.count - a.count || b.num - a.num)
    .slice(0, 25);

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
      {data.length === 0 ? (
        <p className="text-muted" style={{ fontSize: 13 }}>Sin datos de examen.</p>
      ) : data.map((r) => (
        <div key={r.name} style={{ border: "1px solid var(--line)", borderRadius: 8, padding: "8px 10px" }}>
          <div style={{ fontSize: 14, fontWeight: 600 }}>{r.name}</div>
          <div style={{ fontSize: 12.5, color: "var(--ink-600)" }}>
            {r.count} exámenes · media {r.avg}
          </div>
        </div>
      ))}
    </div>
  );
}

function Metric({ label, value, sub }: { label: string; value: string; sub: string }) {
  return (
    <div className="card" style={{ padding: 16 }}>
      <div style={{ fontSize: 11.5, fontWeight: 600, letterSpacing: 0.4, textTransform: "uppercase", color: "var(--ink-500)" }}>
        {label}
      </div>
      <div className="h-page" style={{ fontSize: 26, marginTop: 4 }}>{value}</div>
      <div style={{ fontSize: 12, color: "var(--ink-600)", marginTop: 2 }}>{sub}</div>
    </div>
  );
}

function Card({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="card">
      <h2 className="h-section" style={{ fontSize: 20, marginBottom: 12 }}>{title}</h2>
      {children}
    </div>
  );
}
