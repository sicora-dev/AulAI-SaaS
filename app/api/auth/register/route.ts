import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

const schema = z.object({
  fullName: z.string().min(2),
  email: z.string().email(),
  password: z.string().min(8),
  orgName: z.string().min(2),
  role: z.literal("admin"),
});

export async function POST(req: NextRequest) {
  try {
    const body = await req.json().catch(() => null);
    const parsed = schema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Datos inválidos" }, { status: 400 });
    }

    const { fullName, email, password, orgName } = parsed.data;

    const adminClient = createSupabaseAdminClient();

    // Verificar que el email no existe en perfiles (vía Supabase PostgREST)
    const { data: existingProfile, error: existingProfileError } = await adminClient
      .from("profiles")
      .select("id")
      .eq("email", email)
      .maybeSingle();

    if (existingProfileError) {
      throw existingProfileError;
    }

    if (existingProfile) {
      return NextResponse.json({ error: "El correo ya está registrado" }, { status: 409 });
    }

    // Crear usuario en Supabase Auth
    const { data: authData, error: authError } = await adminClient.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
      user_metadata: { full_name: fullName },
    });

    if (authError || !authData.user) {
      // Do not expose internal Supabase error details to the client (CWE-209)
      return NextResponse.json(
        { error: "Error al crear la cuenta. Inténtalo de nuevo." },
        { status: 500 }
      );
    }

    const supabaseUserId = authData.user.id;

    // Crear organización y perfil admin sin depender de DATABASE_URL
    const { data: org, error: orgError } = await adminClient
      .from("organizations")
      .insert({ name: orgName })
      .select("id")
      .single();

    if (orgError || !org) {
      await adminClient.auth.admin.deleteUser(supabaseUserId);
      throw orgError ?? new Error("No se pudo crear la organización");
    }

    const { error: profileError } = await adminClient.from("profiles").insert({
      id: supabaseUserId,
      email,
      full_name: fullName,
      organization_id: org.id,
      role: "admin",
    });

    if (profileError) {
      await adminClient.auth.admin.deleteUser(supabaseUserId);
      throw profileError;
    }

    return NextResponse.json({ ok: true }, { status: 201 });
  } catch (error) {
    console.error("register_error", error);
    return NextResponse.json(
      {
        error:
          "Error de configuración de base de datos. Revisa DATABASE_URL en .env.local (formato URI de Supabase).",
      },
      { status: 500 }
    );
  }
}
