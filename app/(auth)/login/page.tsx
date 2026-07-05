import type { Metadata } from "next";
import Link from "next/link";
import { LoginForm } from "./LoginForm";
import { BrandLockup } from "@/components/branding/BrandMark";

export const metadata: Metadata = { title: "Iniciar sesión" };

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string }>;
}) {
  const params = await searchParams;
  const nextPath = params?.next && params.next.startsWith("/") ? params.next : undefined;

  return (
    <div style={{ width: "100%", maxWidth: 420 }}>
      {/* Logo */}
      <div style={{ display: "flex", justifyContent: "center", marginBottom: 32 }}>
        <BrandLockup size={36} />
      </div>

      <div className="card card--shadow">
        <div style={{ marginBottom: 24 }}>
          <h1
            className="h-section"
            style={{ marginBottom: 6, textAlign: "center" }}
          >
            Bienvenido de nuevo
          </h1>
          <p
            className="text-muted"
            style={{ fontSize: 13.5, textAlign: "center" }}
          >
            Accede a tu plataforma educativa
          </p>
        </div>

        <LoginForm nextPath={nextPath} />
      </div>

      <p
        style={{
          textAlign: "center",
          marginTop: 20,
          fontSize: 13,
          color: "var(--ink-600)",
        }}
      >
        ¿Primera vez?{" "}
        <Link
          href="/signup"
          style={{ color: "var(--brand-600)", fontWeight: 600 }}
        >
          Crear cuenta
        </Link>
      </p>

      {/* Footer */}
      <p
        style={{
          textAlign: "center",
          marginTop: 40,
          fontSize: 11.5,
          color: "var(--ink-500)",
        }}
      >
        © {new Date().getFullYear()} AulAI ·{" "}
        <Link href="/privacidad" style={{ color: "inherit" }}>
          Privacidad
        </Link>{" "}
        ·{" "}
        <Link href="/terminos" style={{ color: "inherit" }}>
          Términos
        </Link>
      </p>
    </div>
  );
}
