import type { Metadata } from "next";
import { getAuthUser } from "@/lib/supabase/server";
import { redirect } from "next/navigation";
import { BrandLockup } from "@/components/branding/BrandMark";
import { OnboardingForm } from "./OnboardingForm";

export const metadata: Metadata = { title: "Configuración inicial" };

export default async function OnboardingPage() {
  const user = await getAuthUser();
  if (!user) redirect("/login");
  if (user.organizationId) redirect("/dashboard");

  return (
    <div
      style={{
        minHeight: "100vh",
        background: "var(--bg)",
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        justifyContent: "center",
        padding: 40,
      }}
    >
      <div style={{ width: "100%", maxWidth: 480 }}>
        <div style={{ display: "flex", justifyContent: "center", marginBottom: 32 }}>
          <BrandLockup size={36} />
        </div>
        <div className="card card--shadow">
          <div style={{ marginBottom: 24 }}>
            <div className="eyebrow eyebrow--brand" style={{ textAlign: "center", marginBottom: 8 }}>
              Bienvenido a AulAI
            </div>
            <h1 className="h-section" style={{ textAlign: "center", marginBottom: 6 }}>
              Configura tu centro
            </h1>
            <p className="text-muted" style={{ fontSize: 13.5, textAlign: "center" }}>
              Antes de empezar, ponle nombre a tu centro educativo.
              Podrás invitar profesores y alumnos después.
            </p>
          </div>
          <OnboardingForm userId={user.id} />
        </div>
      </div>
    </div>
  );
}
