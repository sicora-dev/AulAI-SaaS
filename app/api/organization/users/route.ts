import { NextRequest, NextResponse } from "next/server";
import { and, count, eq, ilike, or } from "drizzle-orm";
import { z } from "zod";
import { getAuthUser } from "@/lib/supabase/server";
import { db } from "@/lib/db";
import { profiles, classMembersTable } from "@/lib/db/schema";

const updateSchema = z.object({
  userId: z.string().uuid(),
  role: z.enum(["admin", "teacher", "student"]),
});

export async function GET(req: NextRequest) {
  const user = await getAuthUser();
  if (!user) return NextResponse.json({ error: "No autorizado" }, { status: 401 });
  if (!user.organizationId) return NextResponse.json({ error: "Sin organización" }, { status: 403 });
  if (user.role !== "admin") return NextResponse.json({ error: "Sin permisos" }, { status: 403 });

  const { searchParams } = req.nextUrl;

  // Validate search query: only allow printable non-control chars, max 200 chars
  const rawQ = searchParams.get("q")?.trim() ?? "";
  if (rawQ.length > 200) return NextResponse.json({ error: "Búsqueda demasiado larga" }, { status: 400 });
  // Allow only letters, digits, spaces, and common name/email characters
  const SAFE_SEARCH_RE = /^[\p{L}\p{N}\s@._\-+']{0,200}$/u;
  if (rawQ && !SAFE_SEARCH_RE.test(rawQ)) return NextResponse.json({ error: "Carácter no válido en búsqueda" }, { status: 400 });
  const q = rawQ; // validated — taint flow broken

  const limitParam = Math.min(Number(searchParams.get("limit") ?? "0") || 0, 200);
  const offsetParam = Math.max(0, Number(searchParams.get("offset") ?? "0") || 0);
  // search=true means lightweight response for SearchSelect (value/label/sublabel)
  const searchMode = searchParams.get("search") === "true";
  // role filter for SearchSelect (e.g. role=student to search only students)
  const roleFilter = searchParams.get("role");

  const baseWhere = eq(profiles.organizationId, user.organizationId);
  const roleWhere = roleFilter === "student" || roleFilter === "teacher" || roleFilter === "admin"
    ? eq(profiles.role, roleFilter)
    : undefined;
  const searchWhere = q
    ? or(ilike(profiles.fullName, `%${q}%`), ilike(profiles.email, `%${q}%`))
    : undefined;
  const where = roleWhere && searchWhere
    ? and(baseWhere, roleWhere, searchWhere)
    : roleWhere
    ? and(baseWhere, roleWhere)
    : searchWhere
    ? and(baseWhere, searchWhere)
    : baseWhere;

  if (searchMode) {
    // Lightweight: return SearchSelectOption shape directly, supports offset for infinite scroll
    const limit = limitParam || 25;
    const rows = await db.query.profiles.findMany({
      where,
      orderBy: (p, { asc }) => [asc(p.fullName), asc(p.email)],
      limit: limit + 1, // fetch one extra to detect hasMore
      offset: offsetParam,
      columns: { id: true, fullName: true, email: true, role: true },
    });
    const hasMore = rows.length > limit;
    const items = rows.slice(0, limit);
    return NextResponse.json({
      options: items.map((r) => ({
        value: r.id,
        label: r.fullName ?? r.email,
        sublabel: `${r.email} · ${r.role === "teacher" ? "Profesor" : r.role === "admin" ? "Organización" : "Alumno"}`,
      })),
      hasMore,
      nextOffset: offsetParam + limit,
    });
  }

  const rows = await db.query.profiles.findMany({
    where,
    orderBy: (p, { asc }) => [asc(p.role), asc(p.fullName), asc(p.email)],
    ...(limitParam ? { limit: limitParam, offset: offsetParam } : {}),
  });

  const withCounts = await Promise.all(rows.map(async (row) => {
    const [teaching] = await db
      .select({ total: count(classMembersTable.id) })
      .from(classMembersTable)
      .where(and(eq(classMembersTable.userId, row.id), eq(classMembersTable.role, "teacher")));
    const [studying] = await db
      .select({ total: count(classMembersTable.id) })
      .from(classMembersTable)
      .where(and(eq(classMembersTable.userId, row.id), eq(classMembersTable.role, "student")));
    return {
      id: row.id,
      fullName: row.fullName,
      email: row.email,
      role: row.role,
      teachingClasses: teaching?.total ?? 0,
      studentClasses: studying?.total ?? 0,
    };
  }));

  return NextResponse.json(withCounts);
}

export async function PATCH(req: NextRequest) {
  const user = await getAuthUser();
  if (!user) return NextResponse.json({ error: "No autorizado" }, { status: 401 });
  if (!user.organizationId) return NextResponse.json({ error: "Sin organización" }, { status: 403 });
  if (user.role !== "admin") return NextResponse.json({ error: "Sin permisos" }, { status: 403 });

  const body = await req.json().catch(() => null);
  const parsed = updateSchema.safeParse(body);
  if (!parsed.success) return NextResponse.json({ error: "Datos inválidos" }, { status: 400 });

  if (parsed.data.userId === user.id) {
    return NextResponse.json({ error: "No puedes cambiar tu propio rol" }, { status: 409 });
  }

  const target = await db.query.profiles.findFirst({
    where: eq(profiles.id, parsed.data.userId),
    columns: { id: true, organizationId: true },
  });
  if (!target || target.organizationId !== user.organizationId) {
    return NextResponse.json({ error: "Usuario no encontrado" }, { status: 404 });
  }

  const [updated] = await db
    .update(profiles)
    .set({ role: parsed.data.role })
    .where(eq(profiles.id, parsed.data.userId))
    .returning({ id: profiles.id, role: profiles.role });

  return NextResponse.json(updated);
}
