import type { Metadata } from "next";
import Link from "next/link";
import { BrandLockup } from "@/components/branding/BrandMark";
import { SignupForm } from "./SignupForm";

export const metadata: Metadata = { title: "Crear cuenta" };

export default function SignupPage() {
  return (
    <div style={{ width: "100%", maxWidth: 440 }}>
      <div style={{ display: "flex", justifyContent: "center", marginBottom: 32 }}>
        <BrandLockup size={36} />
      </div>
      <div className="card card--shadow">
        <div style={{ marginBottom: 24 }}>
          <h1 className="h-section" style={{ textAlign: "center", marginBottom: 6 }}>
            Crear cuenta
          </h1>
          <p className="text-muted" style={{ fontSize: 13.5, textAlign: "center" }}>
            Acceso solo por invitación o creando un nuevo centro
          </p>
        </div>
        <SignupForm />
      </div>
      <p style={{ textAlign: "center", marginTop: 20, fontSize: 13, color: "var(--ink-600)" }}>
        ¿Ya tienes cuenta?{" "}
        <Link href="/login" style={{ color: "var(--brand-600)", fontWeight: 600 }}>
          Iniciar sesión
        </Link>
      </p>
      <p style={{ textAlign: "center", marginTop: 16, fontSize: 12, color: "var(--ink-500)" }}>
        ¿Tienes un código de invitación?{" "}
        <Link href="/invite" style={{ color: "var(--brand-600)" }}>
          Úsalo aquí
        </Link>
      </p>
    </div>
  );
}
