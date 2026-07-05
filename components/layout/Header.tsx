"use client";

import { useEffect, useState } from "react";
import { useTheme } from "@/components/providers/ThemeProvider";
import { Sun, Moon, Bell } from "lucide-react";
import Link from "next/link";

interface HeaderProps {
  crumbs?: string[];
  actions?: React.ReactNode;
}

export function Header({ crumbs = [], actions }: HeaderProps) {
  const { theme, toggle } = useTheme();
  const [open, setOpen] = useState(false);
  const [unread, setUnread] = useState(0);
  const [rows, setRows] = useState<Array<{ id: string; title: string; body: string | null; link: string | null; readAt: string | null; createdAt: string }>>([]);

  async function loadNotifications() {
    const res = await fetch("/api/notifications");
    if (!res.ok) return;
    const data = await res.json();
    setUnread(data.unread ?? 0);
    setRows(data.notifications ?? []);
  }

  useEffect(() => {
    void loadNotifications();
  }, []);

  async function markAllRead() {
    await fetch("/api/notifications", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ markAll: true }),
    });
    await loadNotifications();
  }

  return (
    <header className="header">
      <nav className="header__breadcrumb" aria-label="Ruta de navegación">
        {crumbs.map((c, i) => (
          <span key={i} style={{ display: "flex", alignItems: "center", gap: 8 }}>
            {i > 0 && <span className="sep">/</span>}
            {i === crumbs.length - 1 ? <b>{c}</b> : <span>{c}</span>}
          </span>
        ))}
      </nav>
      <div className="header__spacer" />
      <button
        className="header__action"
        onClick={toggle}
        title={theme === "dark" ? "Modo claro" : "Modo oscuro"}
        aria-label="Alternar tema"
      >
        {theme === "dark" ? <Sun size={16} /> : <Moon size={16} />}
      </button>
      <div style={{ position: "relative" }}>
        <button className="header__action" title="Notificaciones" onClick={() => setOpen((v) => !v)}>
          <Bell size={16} />
          {unread > 0 && (
            <span style={{
              position: "absolute",
              top: -2,
              right: -2,
              minWidth: 16,
              height: 16,
              borderRadius: 999,
              background: "var(--danger-500)",
              color: "white",
              fontSize: 10,
              display: "inline-flex",
              alignItems: "center",
              justifyContent: "center",
              padding: "0 4px",
            }}>
              {unread > 9 ? "9+" : unread}
            </span>
          )}
        </button>
        {open && (
          <div className="card" style={{ position: "absolute", right: 0, top: 34, width: 340, zIndex: 40, padding: 0, maxHeight: 380, overflow: "hidden" }}>
            <div style={{ padding: "10px 12px", borderBottom: "1px solid var(--line)", display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <strong style={{ fontSize: 13 }}>Notificaciones</strong>
              <button className="btn btn--ghost btn--sm" onClick={() => void markAllRead()} type="button">Marcar leídas</button>
            </div>
            <div style={{ maxHeight: 320, overflowY: "auto" }}>
              {rows.length === 0 ? (
                <p style={{ padding: 12, fontSize: 12.5, color: "var(--ink-500)" }}>Sin notificaciones.</p>
              ) : rows.map((n) => (
                <Link key={n.id} href={n.link ?? "/dashboard"} onClick={() => setOpen(false)} style={{ display: "block", textDecoration: "none", color: "inherit", padding: "10px 12px", borderBottom: "1px solid var(--line)", background: n.readAt ? "transparent" : "var(--brand-50)" }}>
                  <div style={{ fontSize: 13, fontWeight: 600 }}>{n.title}</div>
                  {n.body && <div style={{ fontSize: 12, color: "var(--ink-600)", marginTop: 2 }}>{n.body}</div>}
                  <div style={{ fontSize: 11, color: "var(--ink-500)", marginTop: 3 }}>
                    {new Date(n.createdAt).toLocaleString("es-ES")}
                  </div>
                </Link>
              ))}
            </div>
          </div>
        )}
      </div>
      {actions}
    </header>
  );
}
