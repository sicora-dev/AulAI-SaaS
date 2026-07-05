/**
 * AulAI — Seed para demo con Supabase Auth
 * Crea: 1 centro, 2 asignaturas, 3 clases, 1 admin, 2 profesores, 4 alumnos, invitaciones.
 *
 * Uso: npm run seed
 */

import { config } from "dotenv";
config({ path: ".env.local" });

import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import * as schema from "../lib/db/schema";
import { randomBytes } from "crypto";
import { createClient } from "@supabase/supabase-js";

const pool = new Pool({ connectionString: process.env.DATABASE_URL! });
const db = drizzle(pool, { schema });

// Admin client to create auth users
const supabaseAdmin = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!,
  { auth: { autoRefreshToken: false, persistSession: false } }
);

function randomCode(): string {
  return randomBytes(4).toString("hex").toUpperCase();
}

async function createAuthUser(email: string, fullName: string): Promise<string> {
  const { data, error } = await supabaseAdmin.auth.admin.createUser({
    email,
    password: "demo1234",
    email_confirm: true,
    user_metadata: { full_name: fullName },
  });
  if (error || !data.user) {
    // If user already exists, fetch their ID
    if (error?.message?.includes("already been registered")) {
      const { data: list } = await supabaseAdmin.auth.admin.listUsers();
      const existing = list?.users.find(u => u.email === email);
      if (existing) return existing.id;
    }
    throw new Error(`Error creando usuario ${email}: ${error?.message}`);
  }
  return data.user.id;
}

async function main() {
  console.log("🌱 Iniciando seed de AulAI...\n");

  // ── Organización ──────────────────────────────────────────────
  const [org] = await db
    .insert(schema.organizations)
    .values({ name: "IES Demo AulAI" })
    .returning();
  console.log(`✓ Organización: ${org.name} (${org.id})`);

  // ── Crear usuarios en Supabase Auth y perfiles ─────────────────
  const adminId = await createAuthUser("admin@demo.aulai.es", "Ana García");
  const teacher1Id = await createAuthUser("elena@demo.aulai.es", "Elena Marín");
  const teacher2Id = await createAuthUser("carlos@demo.aulai.es", "Carlos Ruiz");
  const studentIds = await Promise.all([
    createAuthUser("mateo@demo.aulai.es", "Mateo López"),
    createAuthUser("lucia@demo.aulai.es", "Lucía Torres"),
    createAuthUser("pablo@demo.aulai.es", "Pablo Díaz"),
    createAuthUser("sofia@demo.aulai.es", "Sofía Méndez"),
  ]);

  const [admin] = await db.insert(schema.profiles).values({
    id: adminId,
    email: "admin@demo.aulai.es",
    fullName: "Ana García",
    role: "admin",
    organizationId: org.id,
  }).returning();

  const [teacher1] = await db.insert(schema.profiles).values({
    id: teacher1Id,
    email: "elena@demo.aulai.es",
    fullName: "Elena Marín",
    role: "teacher",
    organizationId: org.id,
  }).returning();

  const [teacher2] = await db.insert(schema.profiles).values({
    id: teacher2Id,
    email: "carlos@demo.aulai.es",
    fullName: "Carlos Ruiz",
    role: "teacher",
    organizationId: org.id,
  }).returning();

  const students = await db.insert(schema.profiles).values([
    { id: studentIds[0], email: "mateo@demo.aulai.es", fullName: "Mateo López", role: "student", organizationId: org.id },
    { id: studentIds[1], email: "lucia@demo.aulai.es", fullName: "Lucía Torres", role: "student", organizationId: org.id },
    { id: studentIds[2], email: "pablo@demo.aulai.es", fullName: "Pablo Díaz", role: "student", organizationId: org.id },
    { id: studentIds[3], email: "sofia@demo.aulai.es", fullName: "Sofía Méndez", role: "student", organizationId: org.id },
  ]).returning();

  console.log(`✓ Perfiles creados: 1 admin, 2 profesores, ${students.length} alumnos`);

  // ── Asignaturas ───────────────────────────────────────────────
  const [hist, lit] = await db
    .insert(schema.subjects)
    .values([
      { organizationId: org.id, name: "Historia de España", createdBy: teacher1.id },
      { organizationId: org.id, name: "Lengua y Literatura", createdBy: teacher2.id },
    ])
    .returning();
  console.log(`✓ Asignaturas: ${hist.name}, ${lit.name}`);

  // ── Clases ────────────────────────────────────────────────────
  const year = "2025-26";
  const [cls1, cls2, cls3] = await db
    .insert(schema.classes)
    .values([
      { subjectId: hist.id, name: "2º Bachillerato B", academicYear: year, coverPattern: 1 },
      { subjectId: hist.id, name: "1º Bachillerato A", academicYear: year, coverPattern: 2 },
      { subjectId: lit.id,  name: "2º Bachillerato C", academicYear: year, coverPattern: 3 },
    ])
    .returning();
  console.log(`✓ Clases: ${cls1.name}, ${cls2.name}, ${cls3.name}`);

  // ── Miembros ──────────────────────────────────────────────────
  await db.insert(schema.classMembers).values([
    // Profesores
    { classId: cls1.id, userId: teacher1.id, role: "teacher" },
    { classId: cls2.id, userId: teacher1.id, role: "teacher" },
    { classId: cls3.id, userId: teacher2.id, role: "teacher" },
    // Alumnos → cls1
    { classId: cls1.id, userId: students[0].id, role: "student" },
    { classId: cls1.id, userId: students[1].id, role: "student" },
    { classId: cls1.id, userId: students[2].id, role: "student" },
    // Alumnos → cls2
    { classId: cls2.id, userId: students[1].id, role: "student" },
    { classId: cls2.id, userId: students[3].id, role: "student" },
    // Alumnos → cls3
    { classId: cls3.id, userId: students[2].id, role: "student" },
    { classId: cls3.id, userId: students[3].id, role: "student" },
  ]);
  console.log("✓ Miembros asignados a clases");

  // ── Invitaciones ──────────────────────────────────────────────
  const expiry = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000); // 30 días
  const codes = [randomCode(), randomCode(), randomCode()];
  await db.insert(schema.invitations).values([
    { code: codes[0], organizationId: org.id, role: "student", classId: cls1.id, createdBy: teacher1.id, expiresAt: expiry, maxUses: 30 },
    { code: codes[1], organizationId: org.id, role: "student", classId: cls3.id, createdBy: teacher2.id, expiresAt: expiry, maxUses: 30 },
    { code: codes[2], organizationId: org.id, role: "teacher", createdBy: admin.id, expiresAt: expiry, maxUses: 5 },
  ]);
  console.log(`✓ Códigos de invitación: ${codes.join(", ")}`);

  console.log(`
╔══════════════════════════════════════════════════════╗
║              AulAI — Seed completado                ║
╠══════════════════════════════════════════════════════╣
║  Admin:      admin@demo.aulai.es   / demo1234       ║
║  Profesora:  elena@demo.aulai.es   / demo1234       ║
║  Profesor:   carlos@demo.aulai.es  / demo1234       ║
║  Alumno:     mateo@demo.aulai.es   / demo1234       ║
╚══════════════════════════════════════════════════════╝
`);
}

main()
  .catch((e) => { console.error("❌ Seed fallido:", e); process.exit(1); })
  .finally(() => pool.end());
