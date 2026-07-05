"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Input } from "@/components/ui/form-fields";

type SignupMode = "admin" | "invite";

export function SignupForm() {
  const router = useRouter();
  const [mode, setMode] = useState<SignupMode>("admin");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [adminForm, setAdminForm] = useState({
    fullName: "",
    email: "",
    password: "",
    orgName: "",
  });
  const [inviteCode, setInviteCode] = useState("");

  const handleAdmin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);
    const res = await fetch("/api/auth/register", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...adminForm, role: "admin" }),
    });
    setLoading(false);
    if (!res.ok) {
      const data = await res.json().catch(() => ({}));
      setError(data.error ?? "Error al registrarse");
    } else {
      router.push("/login?registered=1");
    }
  };

  const handleInvite = async (e: React.FormEvent) => {
    e.preventDefault();
    router.push(`/invite/${inviteCode.trim()}`);
  };

  return (
    <div>
      {/* Mode switcher */}
      <div className="sidebar__role-switcher" style={{ marginBottom: 24 }}>
        <button type="button" className={mode === "admin" ? "is-active" : ""} onClick={() => setMode("admin")}>
          Nuevo centro
        </button>
        <button type="button" className={mode === "invite" ? "is-active" : ""} onClick={() => setMode("invite")}>
          Tengo invitación
        </button>
      </div>

      {mode === "admin" ? (
        <form onSubmit={handleAdmin} style={{ display: "flex", flexDirection: "column", gap: 16 }}>
          <Input
            label="Nombre completo"
            type="text"
            placeholder="Nombre Apellido"
            value={adminForm.fullName}
            onChange={(e) => setAdminForm((p) => ({ ...p, fullName: e.target.value }))}
            required
          />
          <Input
            label="Correo electrónico"
            type="email"
            placeholder="correo@centro.edu"
            value={adminForm.email}
            onChange={(e) => setAdminForm((p) => ({ ...p, email: e.target.value }))}
            required
          />
          <Input
            label="Contraseña"
            type="password"
            placeholder="Mínimo 8 caracteres"
            value={adminForm.password}
            onChange={(e) => setAdminForm((p) => ({ ...p, password: e.target.value }))}
            required
            minLength={8}
          />
          <Input
            label="Nombre del centro educativo"
            type="text"
            placeholder="IES o Colegio ..."
            hint="Podrás añadir profesores y alumnos después."
            value={adminForm.orgName}
            onChange={(e) => setAdminForm((p) => ({ ...p, orgName: e.target.value }))}
            required
          />

          {error && (
            <p style={{ fontSize: 12.5, color: "var(--danger-500)", background: "var(--danger-50)", padding: "8px 12px", borderRadius: "var(--r-sm)", margin: 0 }}>
              {error}
            </p>
          )}
          <button type="submit" className="btn btn--primary" style={{ width: "100%" }} disabled={loading}>
            {loading ? "Creando cuenta…" : "Crear centro y cuenta"}
          </button>
        </form>
      ) : (
        <form onSubmit={handleInvite} style={{ display: "flex", flexDirection: "column", gap: 16 }}>
          <Input
            label="Código de invitación"
            type="text"
            placeholder="ej: HIST-2025-A1B2"
            hint="Tu profesor o administrador te ha enviado este código."
            value={inviteCode}
            onChange={(e) => setInviteCode(e.target.value)}
            required
            style={{ textTransform: "uppercase", letterSpacing: 1 }}
          />
          <button type="submit" className="btn btn--brand" style={{ width: "100%" }}>
            Continuar con código
          </button>
        </form>
      )}
    </div>
  );
}
