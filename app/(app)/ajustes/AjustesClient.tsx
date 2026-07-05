"use client";

import { useMemo, useState } from "react";
import { Input } from "@/components/ui/form-fields";

interface Props {
  initialEmail: string;
  initialRole: "admin" | "teacher" | "student";
  initialFirstName: string;
  initialLastName: string;
  initialAvatarUrl: string | null;
}

function initials(firstName: string, lastName: string, email: string) {
  const raw = `${firstName} ${lastName}`.trim();
  if (!raw) return email.slice(0, 2).toUpperCase();
  return raw.split(" ").filter(Boolean).slice(0, 2).map((p) => p[0]?.toUpperCase() ?? "").join("");
}

const roleLabel: Record<string, string> = { admin: "Organización", teacher: "Profesor", student: "Alumno" };

export function AjustesClient({ initialEmail, initialRole, initialFirstName, initialLastName, initialAvatarUrl }: Props) {
  const [firstName, setFirstName] = useState(initialFirstName);
  const [lastName, setLastName] = useState(initialLastName);
  const [avatarUrl, setAvatarUrl] = useState<string | null>(initialAvatarUrl);
  const [savingProfile, setSavingProfile] = useState(false);
  const [savingAvatar, setSavingAvatar] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const profileInitials = useMemo(() => initials(firstName, lastName, initialEmail), [firstName, lastName, initialEmail]);

  async function saveProfile(e: React.FormEvent) {
    e.preventDefault();
    setSavingProfile(true);
    setMessage(null);
    setError(null);
    try {
      const res = await fetch("/api/profile", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ firstName: firstName.trim(), lastName: lastName.trim() }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) { setError(data.error ?? "No se pudieron guardar los cambios"); return; }
      setMessage("Perfil actualizado");
    } finally {
      setSavingProfile(false);
    }
  }

  async function uploadAvatar(file: File) {
    setSavingAvatar(true);
    setMessage(null);
    setError(null);
    try {
      const form = new FormData();
      form.set("avatar", file);
      const res = await fetch("/api/profile", { method: "PUT", body: form });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) { setError(data.error ?? "No se pudo subir la foto"); return; }
      setAvatarUrl(data.avatarUrl ?? null);
      setMessage("Foto de perfil actualizada");
    } finally {
      setSavingAvatar(false);
    }
  }

  return (
    <div style={{ padding: "32px 40px", width: "100%", maxWidth: 920, boxSizing: "border-box" }}>
      <div style={{ marginBottom: 24 }}>
        <div className="eyebrow">Cuenta</div>
        <h1 className="h-page" style={{ marginTop: 4 }}>Ajustes de perfil</h1>
      </div>

      <div className="card" style={{ padding: 24 }}>
        {/* Avatar */}
        <div style={{ display: "flex", gap: 20, alignItems: "center", marginBottom: 24, paddingBottom: 24, borderBottom: "1px solid var(--line)", flexWrap: "wrap" }}>
          <div
            className="avatar avatar--lg"
            style={{ width: 64, height: 64, fontSize: 20, backgroundImage: avatarUrl ? `url(${avatarUrl})` : undefined, backgroundSize: "cover", backgroundPosition: "center", color: avatarUrl ? "transparent" : undefined }}
          >
            {!avatarUrl && profileInitials}
          </div>
          <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
            <p style={{ fontSize: 12.5, fontWeight: 600, color: "var(--ink-800)", margin: 0 }}>Foto de perfil</p>
            <label
              htmlFor="avatar-upload"
              style={{ display: "inline-flex", alignItems: "center", gap: 7, padding: "7px 14px", border: "1px solid var(--line-strong)", borderRadius: "var(--r-sm)", fontSize: 13, fontWeight: 600, color: "var(--ink-800)", cursor: savingAvatar ? "not-allowed" : "pointer", opacity: savingAvatar ? 0.5 : 1, background: "var(--bg-raised)", transition: "background 120ms" }}
            >
              {savingAvatar ? "Subiendo…" : "Cambiar foto"}
            </label>
            <input
              id="avatar-upload"
              type="file"
              accept="image/png,image/jpeg,image/webp"
              disabled={savingAvatar}
              onChange={(e) => { const file = e.target.files?.[0]; if (file) void uploadAvatar(file); e.currentTarget.value = ""; }}
              style={{ display: "none" }}
            />
            <p style={{ fontSize: 12, color: "var(--ink-500)", margin: 0 }}>PNG, JPG o WebP · Máx. 2 MB</p>
          </div>
        </div>

        {/* Profile form */}
        <form onSubmit={saveProfile} style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 16 }}>
          <Input
            id="firstName"
            label="Nombre"
            value={firstName}
            onChange={(e) => setFirstName(e.target.value)}
            minLength={2}
            maxLength={80}
            required
          />
          <Input
            id="lastName"
            label="Apellidos"
            value={lastName}
            onChange={(e) => setLastName(e.target.value)}
            minLength={2}
            maxLength={120}
            required
          />
          <Input
            label="Email"
            value={initialEmail}
            disabled
            hint="No es posible cambiar el email aquí."
            style={{ gridColumn: "1 / span 2" } as React.CSSProperties}
          />
          <Input
            label="Rol"
            value={roleLabel[initialRole] ?? initialRole}
            disabled
            style={{ gridColumn: "1 / span 2" } as React.CSSProperties}
          />

          <div style={{ gridColumn: "1 / span 2", display: "flex", alignItems: "center", gap: 12, marginTop: 4 }}>
            <button
              className="btn btn--primary"
              type="submit"
              disabled={savingProfile || savingAvatar || firstName.trim().length < 2 || lastName.trim().length < 2}
            >
              {savingProfile ? "Guardando…" : "Guardar cambios"}
            </button>
            {message && <span style={{ fontSize: 13, color: "var(--success-500)" }}>{message}</span>}
            {error && <span style={{ fontSize: 13, color: "var(--danger-500)" }}>{error}</span>}
          </div>
        </form>
      </div>
    </div>
  );
}
