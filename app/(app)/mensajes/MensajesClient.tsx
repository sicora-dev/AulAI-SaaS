"use client";

import { useEffect, useMemo, useState } from "react";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";

type Peer = { id: string; fullName: string | null; email: string; role: "admin" | "teacher" | "student" };
type Conv = { id: string; userAId: string; userBId: string; updatedAt: string };
type ConvRow = { id: string; updatedAt: string; lastMessage: string | null; lastMessageAt: string | null; peer: Peer | null };
type Msg = { id: string; senderId: string; content: string; createdAt: string; senderName: string | null; senderEmail: string; senderRole: "admin" | "teacher" | "student" };

export function MensajesClient({
  currentUserId,
  currentOrgId,
}: {
  currentUserId: string;
  currentOrgId: string;
  initialPeers: Peer[];
  initialConversations: Conv[];
}) {
  const supabase = createSupabaseBrowserClient();
  const [query, setQuery] = useState("");
  const [searchRows, setSearchRows] = useState<Peer[]>([]);
  const [conversations, setConversations] = useState<ConvRow[]>([]);
  const [activeConvId, setActiveConvId] = useState<string | null>(null);
  const [messages, setMessages] = useState<Msg[]>([]);
  const [input, setInput] = useState("");
  const [loadingSend, setLoadingSend] = useState(false);

  async function loadConversations() {
    const res = await fetch("/api/organization/direct-chat/conversations");
    if (!res.ok) return;
    const data = await res.json();
    setConversations(data);
    if (!activeConvId && data.length > 0) setActiveConvId(data[0].id);
  }

  async function loadMessages(conversationId: string) {
    const res = await fetch(`/api/organization/direct-chat/conversations/${conversationId}/messages`);
    if (!res.ok) return;
    const data = await res.json();
    setMessages(data);
  }

  useEffect(() => {
    void loadConversations();
  }, []);

  useEffect(() => {
    if (!activeConvId) return;
    void loadMessages(activeConvId);
  }, [activeConvId]);

  useEffect(() => {
    const t = setTimeout(async () => {
      const q = query.trim();
      if (!q) {
        setSearchRows([]);
        return;
      }
      const res = await fetch(`/api/organization/direct-chat/users?q=${encodeURIComponent(q)}`);
      if (!res.ok) return;
      setSearchRows(await res.json());
    }, 220);
    return () => clearTimeout(t);
  }, [query]);

  useEffect(() => {
    const channel = supabase
      .channel("dm-messages")
      .on(
        "postgres_changes",
        {
          event: "INSERT",
          schema: "public",
          table: "direct_messages",
          filter: `organization_id=eq.${currentOrgId}`,
        },
        async () => {
          await loadConversations();
          if (activeConvId) await loadMessages(activeConvId);
        }
      )
      .subscribe();
    return () => {
      void supabase.removeChannel(channel);
    };
  }, [supabase, activeConvId, currentOrgId]);

  async function openConversation(targetUserId: string) {
    const res = await fetch("/api/organization/direct-chat/conversations", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ targetUserId }),
    });
    if (!res.ok) return;
    const data = await res.json();
    setActiveConvId(data.id);
    setQuery("");
    setSearchRows([]);
    await loadConversations();
    await loadMessages(data.id);
  }

  async function sendMessage() {
    const content = input.trim();
    if (!content || !activeConvId || loadingSend) return;
    setLoadingSend(true);
    try {
      const res = await fetch(`/api/organization/direct-chat/conversations/${activeConvId}/messages`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ content }),
      });
      if (!res.ok) return;
      setInput("");
      await loadMessages(activeConvId);
      await loadConversations();
    } finally {
      setLoadingSend(false);
    }
  }

  const activeConversation = useMemo(
    () => conversations.find((c) => c.id === activeConvId) ?? null,
    [conversations, activeConvId]
  );

  return (
    <div style={{ display: "grid", gridTemplateColumns: "320px 1fr", height: "calc(100vh - 56px)", borderTop: "1px solid var(--line)" }}>
      <aside style={{ borderRight: "1px solid var(--line)", background: "var(--surface-1)", overflow: "hidden", display: "flex", flexDirection: "column" }}>
        <div style={{ padding: 12, borderBottom: "1px solid var(--line)", position: "relative" }}>
          <label className="label">Buscar usuario de tu organización</label>
          <input
            className="input"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Nombre o email del alumno/profesor..."
          />
          {searchRows.length > 0 && (
            <div className="card" style={{ marginTop: 8, padding: 0, maxHeight: 260, overflowY: "auto" }}>
              {searchRows.map((u) => (
                <button key={u.id} type="button" onClick={() => void openConversation(u.id)} style={{ width: "100%", textAlign: "left", padding: "10px 12px", borderBottom: "1px solid var(--line)" }}>
                  <div style={{ fontSize: 13, fontWeight: 600 }}>{u.fullName ?? u.email}</div>
                  <div style={{ fontSize: 12, color: "var(--ink-500)" }}>{u.email} · {u.role}</div>
                </button>
              ))}
            </div>
          )}
        </div>

        <div style={{ overflowY: "auto", flex: 1 }}>
          {conversations.map((c) => (
            <button key={c.id} type="button" onClick={() => setActiveConvId(c.id)} style={{ width: "100%", textAlign: "left", padding: "10px 12px", borderBottom: "1px solid var(--line)", background: c.id === activeConvId ? "var(--brand-50)" : "transparent" }}>
              <div style={{ fontWeight: 700, fontSize: 13 }}>{c.peer?.fullName ?? c.peer?.email ?? "Usuario"}</div>
              <div style={{ fontSize: 12, color: "var(--ink-500)", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{c.lastMessage ?? "Sin mensajes"}</div>
            </button>
          ))}
          {conversations.length === 0 && <p style={{ padding: 12, color: "var(--ink-500)", fontSize: 12 }}>No hay conversaciones aún.</p>}
        </div>
      </aside>

      <main style={{ display: "flex", flexDirection: "column", background: "var(--bg)" }}>
        <div style={{ padding: "12px 16px", borderBottom: "1px solid var(--line)", fontWeight: 700 }}>
          {activeConversation?.peer?.fullName ?? activeConversation?.peer?.email ?? "Selecciona una conversación"}
        </div>

        <div style={{ flex: 1, overflowY: "auto", padding: 16 }}>
          {messages.map((m) => {
            const mine = m.senderId === currentUserId;
            return (
              <div key={m.id} style={{ display: "flex", justifyContent: mine ? "flex-end" : "flex-start", marginBottom: 10 }}>
                <div style={{ maxWidth: "70%", background: mine ? "var(--brand-600)" : "var(--bg-raised)", color: mine ? "white" : "var(--ink-900)", border: mine ? "none" : "1px solid var(--line)", borderRadius: 12, padding: "8px 10px" }}>
                  {!mine && <div style={{ fontSize: 11, fontWeight: 700, marginBottom: 2 }}>{m.senderName ?? m.senderEmail}</div>}
                  <div style={{ whiteSpace: "pre-wrap", fontSize: 14 }}>{m.content}</div>
                </div>
              </div>
            );
          })}
        </div>

        <div style={{ borderTop: "1px solid var(--line)", padding: 12, display: "flex", gap: 8 }}>
          <textarea
            className="input"
            rows={1}
            value={input}
            disabled={!activeConvId || loadingSend}
            placeholder={activeConvId ? "Escribe un mensaje..." : "Busca un usuario para comenzar"}
            aria-label="Mensaje"
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                void sendMessage();
              }
            }}
          />
          <button className="btn btn--primary" onClick={() => void sendMessage()} disabled={!activeConvId || loadingSend || !input.trim()}>
            Enviar
          </button>
        </div>
      </main>
    </div>
  );
}
