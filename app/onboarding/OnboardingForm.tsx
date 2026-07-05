"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Input } from "@/components/ui/form-fields";

export function OnboardingForm({ userId }: { userId: string }) {
  const router = useRouter();
  const [orgName, setOrgName] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await fetch("/api/onboarding", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ orgName }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error ?? "Error al crear el centro");
        return;
      }
      router.refresh();
      router.push("/dashboard");
    } catch {
      setError("Error de conexión. Inténtalo de nuevo.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} style={{ display: "flex", flexDirection: "column", gap: 16 }}>
      <Input
        id="orgName"
        label="Nombre del centro educativo"
        type="text"
        placeholder="Ej. IES Miguel de Cervantes"
        value={orgName}
        onChange={(e) => setOrgName(e.target.value)}
        required
        minLength={2}
        maxLength={100}
        autoFocus
      />

      {error && (
        <p style={{ fontSize: 13, color: "var(--danger-500)", background: "var(--danger-50)", border: "1px solid color-mix(in srgb, var(--danger-500) 25%, transparent)", borderRadius: "var(--r-sm)", padding: "10px 14px", margin: 0 }}>
          {error}
        </p>
      )}

      <button
        type="submit"
        className="btn btn--primary"
        disabled={loading || orgName.trim().length < 2}
        style={{ width: "100%", marginTop: 4 }}
      >
        {loading ? "Creando centro…" : "Crear centro y continuar"}
      </button>
    </form>
  );
}
