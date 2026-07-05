"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { Input } from "@/components/ui/form-fields";

interface InviteFormProps {
  code: string;
}

export function InviteForm({ code }: InviteFormProps) {
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [form, setForm] = useState({ fullName: "", email: "", password: "" });
  const [joiningExisting, setJoiningExisting] = useState(false);

  const handle = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);

    const res = await fetch("/api/invitations/redeem", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ code, ...form }),
    });

    setLoading(false);
    if (!res.ok) {
      const data = await res.json().catch(() => ({}));
      setError(data.error ?? "Código inválido o expirado");
    } else {
      router.push("/login?joined=1");
    }
  };

  const joinWithExisting = async () => {
    setError(null);
    setJoiningExisting(true);
    const res = await fetch("/api/invitations/redeem-existing", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ code }),
    });
    setJoiningExisting(false);
    if (!res.ok) {
      const data = await res.json().catch(() => ({}));
      if (res.status === 401) {
        router.push(`/login?next=${encodeURIComponent(`/invite/${code}`)}`);
        return;
      }
      setError(data.error ?? "No se pudo unir la cuenta existente");
      return;
    }
    router.push("/dashboard?joined=1");
  };

  return (
    <form onSubmit={handle} style={{ display: "flex", flexDirection: "column", gap: 16 }}>
      <Input
        label="Nombre completo"
        type="text"
        placeholder="Nombre Apellido"
        value={form.fullName}
        onChange={(e) => setForm((p) => ({ ...p, fullName: e.target.value }))}
        required
      />
      <Input
        label="Correo electrónico"
        type="email"
        placeholder="correo@ejemplo.com"
        value={form.email}
        onChange={(e) => setForm((p) => ({ ...p, email: e.target.value }))}
        required
      />
      <Input
        label="Contraseña"
        type="password"
        placeholder="Mínimo 8 caracteres"
        hint="Al menos 8 caracteres."
        value={form.password}
        onChange={(e) => setForm((p) => ({ ...p, password: e.target.value }))}
        required
        minLength={8}
      />

      {error && (
        <p style={{ fontSize: 12.5, color: "var(--danger-500)", background: "var(--danger-50)", padding: "8px 12px", borderRadius: "var(--r-sm)", margin: 0 }}>
          {error}
        </p>
      )}

      <button type="submit" className="btn btn--brand" style={{ width: "100%" }} disabled={loading}>
        {loading ? "Uniéndome…" : "Unirme al centro"}
      </button>
      <button type="button" className="btn btn--ghost" style={{ width: "100%" }} disabled={joiningExisting} onClick={joinWithExisting}>
        {joiningExisting ? "Procesando…" : "Ya tengo cuenta · unirme con mi usuario"}
      </button>
      <p style={{ fontSize: 12, color: "var(--ink-500)", textAlign: "center" }}>
        Si ya tienes usuario, inicia sesión y vuelve a este enlace.{" "}
        <Link href={`/login?next=${encodeURIComponent(`/invite/${code}`)}`} style={{ color: "var(--brand-600)", fontWeight: 600 }}>
          Ir a login
        </Link>
      </p>
    </form>
  );
}
