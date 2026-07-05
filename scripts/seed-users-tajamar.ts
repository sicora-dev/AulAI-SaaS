/**
 * Pobla usuarios reales de demo para Tajamar.
 * - Formato email: nombre.apellido@tajamar.com
 * - Contraseña: 12345678
 * - Crea usuario en Supabase Auth + perfil en tabla profiles
 * - Asigna profesores y alumnos a las clases existentes
 *
 * Uso:
 *   npx tsx scripts/seed-users-tajamar.ts
 */

import { config } from "dotenv";
config({ path: ".env.local" });

import { Pool } from "pg";
import { drizzle } from "drizzle-orm/node-postgres";
import { and, eq } from "drizzle-orm";
import { createClient } from "@supabase/supabase-js";
import { randomUUID } from "crypto";
import * as schema from "../lib/db/schema";

type Role = "admin" | "teacher" | "student";
type ClassMemberRole = "teacher" | "student";

const PASSWORD = "12345678";
const DOMAIN = "tajamar.com";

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
if (!process.env.NEXT_PUBLIC_SUPABASE_URL) throw new Error("NEXT_PUBLIC_SUPABASE_URL no definida");
if (!process.env.SUPABASE_SERVICE_ROLE_KEY) throw new Error("SUPABASE_SERVICE_ROLE_KEY no definida");

const pool = new Pool({
  connectionString: dbUrl,
  ssl: { rejectUnauthorized: false },
});
const db = drizzle(pool, { schema });

const supabaseAdmin = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY,
  { auth: { autoRefreshToken: false, persistSession: false } }
);

function normalizePart(s: string): string {
  return s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z\s-]/g, "")
    .trim()
    .replace(/\s+/g, "-");
}

function emailFromName(fullName: string): string {
  const parts = fullName.trim().split(/\s+/);
  const first = normalizePart(parts[0] ?? "usuario").replace(/-/g, "");
  const last = normalizePart(parts.slice(1).join(" ") || "tajamar").replace(/-/g, "");
  return `${first}.${last}@${DOMAIN}`;
}

async function getOrCreateAuthUser(email: string, fullName: string): Promise<string> {
  const created = await supabaseAdmin.auth.admin.createUser({
    email,
    password: PASSWORD,
    email_confirm: true,
    user_metadata: { full_name: fullName },
  });

  if (!created.error && created.data.user) return created.data.user.id;

  const msg = created.error?.message?.toLowerCase() ?? "";
  if (!msg.includes("already") && !msg.includes("registered") && !msg.includes("exists")) {
    throw new Error(`No se pudo crear ${email}: ${created.error?.message}`);
  }

  let page = 1;
  while (page < 10) {
    const listed = await supabaseAdmin.auth.admin.listUsers({ page, perPage: 1000 });
    if (listed.error) throw new Error(`Error listando usuarios auth: ${listed.error.message}`);
    const found = listed.data.users.find((u) => u.email?.toLowerCase() === email.toLowerCase());
    if (found) return found.id;
    if (listed.data.users.length < 1000) break;
    page += 1;
  }

  throw new Error(`Usuario ya existente pero no localizable en auth: ${email}`);
}

async function ensureProfile(userId: string, email: string, fullName: string, role: Role, organizationId: string) {
  const existing = await db.query.profiles.findFirst({ where: eq(schema.profiles.id, userId) });
  if (existing) {
    await db
      .update(schema.profiles)
      .set({ email, fullName, role, organizationId })
      .where(eq(schema.profiles.id, userId));
    return;
  }

  await db.insert(schema.profiles).values({
    id: userId,
    email,
    fullName,
    role,
    organizationId,
  });
}

async function ensureClassMember(classId: string, userId: string, role: ClassMemberRole) {
  const existing = await db.query.classMembers.findFirst({
    where: and(eq(schema.classMembers.classId, classId), eq(schema.classMembers.userId, userId)),
  });

  if (existing) return;

  await db.insert(schema.classMembers).values({
    id: randomUUID(),
    classId,
    userId,
    role,
  });
}

const teacherNames = [
  "Carlos Martín",
  "Laura Gómez",
  "Javier Fernández",
  "Marta Ruiz",
  "David Sánchez",
  "Elena Ortega",
  "Pablo Navarro",
  "Ana Morales",
  "Diego Romero",
  "Lucía Prieto",
  "Sergio Álvarez",
  "Irene Castillo",
];

const groupTargets: Record<string, number> = {
  "1º ESO A": 29,
  "1º ESO B": 26,
  "1º ESO C": 24,
  "2º ESO A": 30,
  "2º ESO B": 27,
  "2º ESO C": 23,
  "3º ESO A": 28,
  "3º ESO B": 25,
  "3º ESO C": 21,
  "4º ESO A": 30,
  "4º ESO B": 26,
  "4º ESO C": 22,
  "1º Bachillerato A": 24,
  "1º Bachillerato B": 22,
  "1º Bachillerato C": 18,
  "2º Bachillerato A": 21,
  "2º Bachillerato B": 19,
  "2º Bachillerato C": 16,
};

const studentFirstNames = [
  "Álvaro", "Nuria", "Hugo", "Marina", "Iker", "Carmen", "Daniel", "Paula", "Adrián", "Aitana",
  "Joel", "Claudia", "Mario", "Emma", "Rubén", "Valeria", "Raúl", "Sara", "Iván", "Noa",
  "Gabriel", "Candela", "Óscar", "Alba", "Nicolás", "Julia", "Bruno", "Inés", "Gael", "Rocío",
  "Samuel", "Olivia", "Aarón", "Lola", "Eric", "Vera", "Gonzalo", "Carlota", "Martín", "Elsa",
  "Jaime", "Mía", "Unai", "Sofía", "Alejandro", "Nerea", "Leo", "Alicia", "Rodrigo", "Gabriela",
  "Héctor", "Leire", "Dylan", "Berta", "Víctor", "Daniela", "Mateo", "Abril", "Izan", "Carla",
  "Álex", "Ainhoa", "Enzo", "Jimena", "Saúl", "Nora", "Marcos", "Malena", "Thiago", "Lía",
  "Jorge", "Lucía", "Andrés", "Elena", "Sergio", "María", "Diego", "Clara", "Noelia", "Lara",
  "Celia", "Nadia", "Miriam", "Sonia", "Iria", "Violeta", "David", "Irene", "Pablo", "Adriana",
];

const studentLastNames = [
  "Pérez", "Delgado", "Campos", "Suárez", "Varela", "León", "Rivas", "Serrano", "Molina", "Fuentes",
  "Pastor", "Vega", "Cabrera", "Lozano", "Santos", "Cano", "Ibáñez", "Vidal", "Arias", "Soler",
  "Núñez", "Rey", "Calvo", "Merino", "Peña", "Pascual", "Herrero", "Beltrán", "Mena", "Pardo",
  "Crespo", "Moya", "Blanco", "Cifuentes", "Zamora", "Prieto", "Garrido", "Iglesias", "Robles", "Ferrer",
  "Luna", "Parra", "Corral", "Benítez", "Mora", "Plaza", "Miranda", "Rubio", "Acosta", "Torres",
  "Roldán", "Valle", "Jurado", "Bernal", "Gallardo", "Flores", "Salas", "Nieto", "Ramos", "Romero",
  "Sáez", "Mateo", "Vicente", "Soria", "Muñoz", "Ortega", "Ríos", "Solís", "Castillo", "Navarro",
];

function generateUniqueStudentNames(targetCount: number, used: Set<string>): string[] {
  const out: string[] = [];
  for (const first of studentFirstNames) {
    for (const last of studentLastNames) {
      const full = `${first} ${last}`;
      if (used.has(full)) continue;
      used.add(full);
      out.push(full);
      if (out.length >= targetCount) return out;
    }
  }
  throw new Error(`No hay combinaciones suficientes para generar ${targetCount} alumnos únicos`);
}

function teacherForSubject(subject: string, teachers: { name: string; id: string }[]): string {
  const s = subject.toLowerCase();
  if (s.includes("matem")) return teachers[0].id;
  if (s.includes("lengua")) return teachers[1].id;
  if (s.includes("ingl")) return teachers[2].id;
  if (s.includes("historia") || s.includes("filos") || s.includes("geograf")) return teachers[3].id;
  if (s.includes("física") || s.includes("química")) return teachers[4].id;
  if (s.includes("biolog")) return teachers[5].id;
  if (s.includes("tecnolog")) return teachers[6].id;
  if (s.includes("econom") || s.includes("empresa")) return teachers[7].id;
  if (s.includes("latín") || s.includes("griego")) return teachers[8].id;
  if (s.includes("dibujo") || s.includes("plástica")) return teachers[9].id;
  if (s.includes("música")) return teachers[10].id;
  if (s.includes("física")) return teachers[11].id;
  return teachers[0].id;
}

async function main() {
  console.log("👥 Seed de usuarios Tajamar iniciado...");

  const org = await db.query.organizations.findFirst({ where: eq(schema.organizations.name, "Tajamar") });
  if (!org) throw new Error("No existe la organización 'Tajamar'");

  const adminProfile = await db.query.profiles.findFirst({
    where: and(eq(schema.profiles.organizationId, org.id), eq(schema.profiles.role, "admin")),
  });
  if (!adminProfile) throw new Error("No se encontró admin en Tajamar");

  const teacherEntries: { name: string; email: string; id: string }[] = [];

  for (const name of teacherNames) {
    const email = emailFromName(name);
    const id = await getOrCreateAuthUser(email, name);
    await ensureProfile(id, email, name, "teacher", org.id);
    teacherEntries.push({ name, email, id });
  }

  console.log(`✓ Profesores preparados: ${teacherEntries.length}`);

  const studentByGroup = new Map<string, { name: string; email: string; id: string }[]>();
  const usedStudentNames = new Set<string>();

  for (const [groupName, targetCount] of Object.entries(groupTargets)) {
    if (targetCount > 30) throw new Error(`El grupo ${groupName} supera el máximo de 30 alumnos`);
    const names = generateUniqueStudentNames(targetCount, usedStudentNames);
    const users: { name: string; email: string; id: string }[] = [];
    for (const name of names) {
      const email = emailFromName(name);
      const id = await getOrCreateAuthUser(email, name);
      await ensureProfile(id, email, name, "student", org.id);
      users.push({ name, email, id });
    }
    studentByGroup.set(groupName, users);
  }

  const classes = await db
    .select({ classId: schema.classes.id, className: schema.classes.name, subjectName: schema.subjects.name })
    .from(schema.classes)
    .innerJoin(schema.subjects, eq(schema.classes.subjectId, schema.subjects.id))
    .where(eq(schema.subjects.organizationId, org.id));

  // Seguridad: topamos max_students a 30 en todas las clases del centro
  for (const cls of classes) {
    await db
      .update(schema.classes)
      .set({ maxStudents: 30 })
      .where(eq(schema.classes.id, cls.classId));
  }

  let teacherLinks = 0;
  let studentLinks = 0;

  for (const cls of classes) {
    const teacherId = teacherForSubject(cls.subjectName, teacherEntries);
    await ensureClassMember(cls.classId, teacherId, "teacher");
    teacherLinks += 1;

    const groupStudents = studentByGroup.get(cls.className) ?? [];
    for (const st of groupStudents) {
      await ensureClassMember(cls.classId, st.id, "student");
      studentLinks += 1;
    }
  }

  const totalStudents = Array.from(studentByGroup.values()).reduce((acc, g) => acc + g.length, 0);

  console.log("\n✅ Seed completado");
  console.log(`Organización: ${org.name}`);
  console.log(`Admin existente: ${adminProfile.email}`);
  console.log(`Profesores: ${teacherEntries.length}`);
  console.log(`Alumnos: ${totalStudents}`);
  console.log(`Asignaciones profesor->clase procesadas: ${teacherLinks}`);
  console.log(`Asignaciones alumno->clase procesadas: ${studentLinks}`);
  console.log(`\nContraseña para todos los usuarios creados: ${PASSWORD}`);
  console.log("Ejemplos de acceso:");
  console.log(`- ${teacherEntries[0].email} / ${PASSWORD}`);
  const firstGroup = studentByGroup.get("1º ESO A")?.[0];
  if (firstGroup) console.log(`- ${firstGroup.email} / ${PASSWORD}`);
}

main()
  .catch((e) => {
    console.error("❌ Error en seed-users-tajamar:", e);
    process.exit(1);
  })
  .finally(async () => {
    await pool.end();
  });
