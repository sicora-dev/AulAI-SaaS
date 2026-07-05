"use client";

import { useEffect, useState } from "react";
import { Select, Input } from "@/components/ui/form-fields";
import { safeUuid } from "@/lib/utils/uuid";

interface UserRow {
  id: string;
  fullName: string | null;
  email: string;
  role: "admin" | "teacher" | "student";
  teachingClasses: number;
  studentClasses: number;
}

interface ClassRow {
  id: string;
  name: string;
  subjectName: string;
  maxStudents: number;
  studentCount: number;
}

export function OrganizationClient({
  initialUsers,
  initialInvites,
  classes,
}: {
  initialUsers: UserRow[];
  initialInvites: {
    id: string;
    code: string;
    role: "teacher" | "student";
    maxUses: number;
    useCount: number;
    expiresAt: string;
  }[];
  classes: ClassRow[];
}) {
  const [users, setUsers] = useState(initialUsers);
  const [invites, setInvites] = useState(initialInvites);
  const [savingRoleUserId, setSavingRoleUserId] = useState<string | null>(null);
  const [savingCapClassId, setSavingCapClassId] = useState<string | null>(null);
  const [creatingInvite, setCreatingInvite] = useState(false);
  const [newInviteRole, setNewInviteRole] = useState<"teacher" | "student">("teacher");
  const [inviteUses, setInviteUses] = useState(50);
  const [inviteDays, setInviteDays] = useState(30);
  const [origin, setOrigin] = useState("");
  const [capacityDrafts, setCapacityDrafts] = useState<Record<string, number>>(
    Object.fromEntries(classes.map((c) => [c.id, c.maxStudents]))
  );

  useEffect(() => { setOrigin(window.location.origin); }, []);

  async function changeRole(userId: string, role: UserRow["role"]) {
    setSavingRoleUserId(userId);
    try {
      const res = await fetch("/api/organization/users", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ userId, role }),
      });
      if (!res.ok) return;
      setUsers((prev) => prev.map((u) => (u.id === userId ? { ...u, role } : u)));
    } finally {
      setSavingRoleUserId(null);
    }
  }

  async function saveCapacity(classId: string) {
    const safeId = safeUuid(classId);
    setSavingCapClassId(classId);
    try {
      const res = await fetch(`/api/classes/${safeId}/capacity`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ maxStudents: capacityDrafts[classId] }),
      });
      if (!res.ok) return;
    } finally {
      setSavingCapClassId(null);
    }
  }

  async function createOrgInvite(e: React.FormEvent) {
    e.preventDefault();
    setCreatingInvite(true);
    try {
      const res = await fetch("/api/organization/invitations", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ role: newInviteRole, maxUses: inviteUses, expiresInDays: inviteDays }),
      });
      if (!res.ok) return;
      const data = await res.json();
      setInvites((prev) => [{ ...data, expiresAt: data.expiresAt }, ...prev]);
    } finally {
      setCreatingInvite(false);
    }
  }

  function inviteLink(code: string) {
    return `${origin}/invite/${code}`;
  }

  return (
    <div className="content">
      <div style={{ marginBottom: 22 }}>
        <span className="eyebrow">Panel de centro</span>
        <h1 className="h-page" style={{ marginTop: 6 }}>Gestión de organización</h1>
      </div>

      {/* ── Invitaciones ── */}
      <div className="card" style={{ marginBottom: 20 }}>
        <h2 className="h-section" style={{ marginBottom: 16 }}>Invitaciones de organización</h2>
        <form onSubmit={createOrgInvite} style={{ display: "grid", gridTemplateColumns: "1.2fr 1fr 1fr auto", gap: 12, alignItems: "end", marginBottom: 16 }}>
          <Select
            label="Rol de la invitación"
            value={newInviteRole}
            onChange={(e) => setNewInviteRole(e.target.value as "teacher" | "student")}
          >
            <option value="teacher">Profesor</option>
            <option value="student">Alumno</option>
          </Select>
          <Input
            label="Máximo de usos"
            type="number"
            min={1}
            max={500}
            value={inviteUses}
            onChange={(e) => setInviteUses(Number(e.target.value) || 1)}
          />
          <Input
            label="Días de validez"
            type="number"
            min={1}
            max={90}
            value={inviteDays}
            onChange={(e) => setInviteDays(Number(e.target.value) || 1)}
          />
          <button className="btn btn--primary btn--sm" disabled={creatingInvite} style={{ marginBottom: 1 }}>
            {creatingInvite ? "Creando…" : "Generar enlace"}
          </button>
        </form>

        <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
          {invites.map((inv) => (
            <div key={inv.id} className="card" style={{ padding: "10px 14px" }}>
              <div style={{ display: "grid", gridTemplateColumns: "110px 1fr 200px auto", gap: 12, alignItems: "center" }}>
                <span className={`badge badge--${inv.role === "teacher" ? "brand" : "neutral"}`}>{inv.role === "teacher" ? "Profesor" : "Alumno"}</span>
                <Input readOnly value={inviteLink(inv.code)} style={{ fontSize: 12.5 }} />
                <div style={{ fontSize: 12, color: "var(--ink-500)" }}>
                  {inv.useCount}/{inv.maxUses} usos · expira {new Date(inv.expiresAt).toLocaleDateString("es-ES")}
                </div>
                <button className="btn btn--ghost btn--sm" type="button" onClick={() => navigator.clipboard.writeText(inviteLink(inv.code))}>
                  Copiar
                </button>
              </div>
            </div>
          ))}
          {invites.length === 0 && (
            <p className="text-muted" style={{ fontSize: 13 }}>No hay invitaciones activas.</p>
          )}
        </div>
      </div>

      {/* ── Usuarios ── */}
      <div className="card" style={{ marginBottom: 20 }}>
        <h2 className="h-section" style={{ marginBottom: 16 }}>Usuarios del centro</h2>
        <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
          {users.map((u) => (
            <div key={u.id} className="card" style={{ padding: "12px 14px" }}>
              <div style={{ display: "grid", gridTemplateColumns: "1.5fr auto", gap: 12, alignItems: "center" }}>
                <div>
                  <div style={{ fontSize: 14, fontWeight: 600, marginBottom: 2 }}>{u.fullName ?? "Sin nombre"}</div>
                  <div style={{ fontSize: 12, color: "var(--ink-500)" }}>
                    {u.email} · {u.teachingClasses} clases como profesor · {u.studentClasses} como alumno
                  </div>
                </div>
                <Select
                  value={u.role}
                  disabled={savingRoleUserId === u.id}
                  onChange={(e) => void changeRole(u.id, e.target.value as UserRow["role"])}
                  aria-label={`Rol de ${u.fullName ?? u.email}`}
                  style={{ width: 160 }}
                >
                  <option value="admin">Organización</option>
                  <option value="teacher">Profesor</option>
                  <option value="student">Alumno</option>
                </Select>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* ── Aforo ── */}
      <div className="card">
        <h2 className="h-section" style={{ marginBottom: 16 }}>Aforo de alumnos por clase</h2>
        <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
          {classes.map((c) => (
            <div key={c.id} className="card" style={{ padding: "12px 14px" }}>
              <div style={{ display: "grid", gridTemplateColumns: "1.5fr auto auto", gap: 12, alignItems: "center" }}>
                <div>
                  <div style={{ fontSize: 14, fontWeight: 600, marginBottom: 2 }}>{c.name}</div>
                  <div style={{ fontSize: 12, color: "var(--ink-500)" }}>
                    {c.subjectName} · {c.studentCount} / {capacityDrafts[c.id] ?? c.maxStudents} alumnos
                  </div>
                </div>
                <Input
                  type="number"
                  min={1}
                  max={200}
                  value={capacityDrafts[c.id] ?? c.maxStudents}
                  onChange={(e) => setCapacityDrafts((prev) => ({ ...prev, [c.id]: Number(e.target.value) || 1 }))}
                  style={{ width: 90 }}
                  aria-label={`Máximo de alumnos de ${c.name}`}
                />
                <button
                  className="btn btn--primary btn--sm"
                  onClick={() => void saveCapacity(c.id)}
                  disabled={savingCapClassId === c.id}
                >
                  {savingCapClassId === c.id ? "Guardando…" : "Guardar"}
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
