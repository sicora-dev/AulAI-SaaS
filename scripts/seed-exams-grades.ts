/**
 * Seed de exámenes y notas de examen (idempotente)
 * - Crea 3 exámenes por clase
 * - Crea calificaciones para alumnos de cada clase (con algunas ausencias sin nota)
 * - Coherente por asignatura y curso
 *
 * Uso:
 *   bun run seed:exams:tajamar
 */

import { config } from "dotenv";
config({ path: ".env.local" });

import { Pool } from "pg";
import { drizzle } from "drizzle-orm/node-postgres";
import { and, eq } from "drizzle-orm";
import * as schema from "../lib/db/schema";

type ExamTpl = { title: string; description: string; weightPercent: number };

const COURSE_START = new Date("2025-09-15T08:00:00Z");

const rawDbUrl = process.env.DATABASE_URL ?? "";
const dbUrl = (() => {
  if (!rawDbUrl) return "";
  const hasSslMode = /(?:\?|&)sslmode=/.test(rawDbUrl);
  const hasLibpqCompat = /(?:\?|&)uselibpqcompat=/.test(rawDbUrl);
  let out = rawDbUrl;
  if (!hasSslMode) out += `${out.includes("?") ? "&" : "?"}sslmode=require`;
  if (!hasLibpqCompat) out += `${out.includes("?") ? "&" : "?"}uselibpqcompat=true`;
  return out;
})();

if (!dbUrl) throw new Error("DATABASE_URL no definida en .env.local");

const pool = new Pool({ connectionString: dbUrl, ssl: { rejectUnauthorized: false } });
const db = drizzle(pool, { schema });

function randInt(min: number, max: number): number {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}

function addDays(base: Date, days: number, hour = 9): Date {
  const d = new Date(base);
  d.setUTCDate(d.getUTCDate() + days);
  d.setUTCHours(hour, randInt(0, 45), randInt(0, 59), 0);
  return d;
}

function templatesForSubject(subject: string): ExamTpl[] {
  const s = subject.toLowerCase();

  if (s.includes("física") && s.includes("química")) {
    return [
      { title: "Examen 1: magnitudes, unidades y materia", description: "Prueba de conceptos básicos, cambios físicos/químicos y formulación inicial.", weightPercent: 25 },
      { title: "Examen 2: dinámica y energía", description: "Problemas de fuerza, movimiento, trabajo y energía con desarrollo razonado.", weightPercent: 35 },
      { title: "Examen final: reacciones, disoluciones y repaso global", description: "Evaluación final del trimestre con parte teórica y práctica.", weightPercent: 40 },
    ];
  }

  if (s.includes("matem")) {
    return [
      { title: "Examen 1: cálculo y álgebra básica", description: "Operaciones, ecuaciones y resolución de problemas sencillos.", weightPercent: 30 },
      { title: "Examen 2: funciones y geometría", description: "Representación gráfica, análisis funcional y problemas geométricos.", weightPercent: 30 },
      { title: "Examen final: estadística, probabilidad y síntesis", description: "Prueba global con ejercicios de aplicación y razonamiento.", weightPercent: 40 },
    ];
  }

  if (s.includes("ingl")) {
    return [
      { title: "Exam 1: grammar and vocabulary", description: "Use of English, tiempos verbales y vocabulario del bloque.", weightPercent: 30 },
      { title: "Exam 2: reading and writing", description: "Comprensión lectora y redacción guiada con criterios de evaluación.", weightPercent: 30 },
      { title: "Final exam: integrated skills", description: "Grammar, reading, writing y mini listening de cierre.", weightPercent: 40 },
    ];
  }

  if (s.includes("historia")) {
    return [
      { title: "Examen 1: cronología y conceptos clave", description: "Fechas, procesos y vocabulario histórico esencial.", weightPercent: 30 },
      { title: "Examen 2: comentario de fuente histórica", description: "Análisis de texto/fuente con contextualización y valoración.", weightPercent: 30 },
      { title: "Examen final: desarrollo y síntesis histórica", description: "Pregunta larga y ejercicios de relación causa-consecuencia.", weightPercent: 40 },
    ];
  }

  if (s.includes("lengua")) {
    return [
      { title: "Examen 1: gramática y ortografía", description: "Morfología, sintaxis y normas ortográficas del bloque.", weightPercent: 30 },
      { title: "Examen 2: comentario de texto", description: "Tema, estructura, recursos lingüísticos y cohesión textual.", weightPercent: 30 },
      { title: "Examen final: literatura y producción escrita", description: "Contenido literario + redacción argumentativa.", weightPercent: 40 },
    ];
  }

  return [
    { title: `Examen 1 de ${subject}`, description: `Evaluación inicial de contenidos de ${subject}.`, weightPercent: 33.33 },
    { title: `Examen 2 de ${subject}`, description: `Evaluación intermedia con aplicación práctica.`, weightPercent: 33.33 },
    { title: `Examen final de ${subject}`, description: `Evaluación global y síntesis de la materia.`, weightPercent: 33.34 },
  ];
}

function studentProfile(id: string): "alto" | "medio" | "bajo" {
  const n = parseInt(id.replace(/-/g, "").slice(0, 2), 16) % 10;
  if (n <= 2) return "alto";
  if (n <= 7) return "medio";
  return "bajo";
}

function generateGrade(profile: ReturnType<typeof studentProfile>) {
  const base = profile === "alto" ? randInt(7, 10) : profile === "medio" ? randInt(5, 8) : randInt(2, 7);
  const decimal = [0, 0.25, 0.5, 0.75][randInt(0, 3)];
  return Math.min(10, Number((base + decimal).toFixed(2)));
}

async function main() {
  console.log("📝 Seed de exámenes y notas iniciado...");

  const org = await db.query.organizations.findFirst({ where: eq(schema.organizations.name, "Tajamar") });
  if (!org) throw new Error("No existe la organización 'Tajamar'");

  const classes = await db
    .select({
      classId: schema.classes.id,
      className: schema.classes.name,
      subjectName: schema.subjects.name,
    })
    .from(schema.classes)
    .innerJoin(schema.subjects, eq(schema.classes.subjectId, schema.subjects.id))
    .where(eq(schema.subjects.organizationId, org.id));

  if (!classes.length) throw new Error("No hay clases");

  const [adminFallback] = await db
    .select({ id: schema.profiles.id })
    .from(schema.profiles)
    .where(and(eq(schema.profiles.organizationId, org.id), eq(schema.profiles.role, "admin")))
    .limit(1);

  if (!adminFallback) throw new Error("No hay admin en la organización");

  let createdExams = 0;
  let createdGrades = 0;

  for (const cls of classes) {
    const members = await db
      .select({ userId: schema.classMembers.userId, role: schema.classMembers.role })
      .from(schema.classMembers)
      .where(eq(schema.classMembers.classId, cls.classId));

    const teacherId = members.find((m) => m.role === "teacher")?.userId ?? adminFallback.id;
    const students = members.filter((m) => m.role === "student").map((m) => m.userId);
    if (!students.length) continue;

    const examTemplates = templatesForSubject(cls.subjectName);

    for (let i = 0; i < examTemplates.length; i++) {
      const t = examTemplates[i];
      const examDate = addDays(COURSE_START, 45 + i * 70 + randInt(0, 14), 8);

      const existingExam = await db.query.exams.findFirst({
        where: and(eq(schema.exams.classId, cls.classId), eq(schema.exams.title, t.title)),
        columns: { id: true },
      });

      const examId = existingExam?.id ?? (
        await db
          .insert(schema.exams)
          .values({
            classId: cls.classId,
            createdBy: teacherId,
            title: t.title,
            description: t.description,
            weightPercent: String(t.weightPercent),
            createdAt: examDate,
          })
          .returning({ id: schema.exams.id })
      )[0].id;

      if (!existingExam) createdExams += 1;
      if (existingExam) {
        await db
          .update(schema.exams)
          .set({ weightPercent: String(t.weightPercent) })
          .where(eq(schema.exams.id, examId));
      }

      // Entre 0 y 4 alumnos sin nota por examen (ausencia/no presentado)
      const misses = randInt(0, Math.min(4, students.length));
      const missing = new Set(students.sort(() => Math.random() - 0.5).slice(0, misses));

      for (const studentId of students) {
        if (missing.has(studentId)) continue;

        const existingGrade = await db.query.examGrades.findFirst({
          where: and(eq(schema.examGrades.examId, examId), eq(schema.examGrades.studentId, studentId)),
          columns: { examId: true },
        });
        if (existingGrade) continue;

        const grade = generateGrade(studentProfile(studentId));
        await db.insert(schema.examGrades).values({
          examId,
          studentId,
          grade: String(grade),
          gradedBy: teacherId,
          gradedAt: addDays(examDate, randInt(1, 9), 13),
        });
        createdGrades += 1;
      }
    }
  }

  console.log("✅ Seed de exámenes y notas completado");
  console.log(`Exámenes creados: ${createdExams}`);
  console.log(`Notas creadas: ${createdGrades}`);
}

main()
  .catch((e) => {
    console.error("❌ Error en seed-exams-grades:", e);
    process.exit(1);
  })
  .finally(async () => {
    await pool.end();
  });
