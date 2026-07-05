"use client";

import { useState, useRef, useEffect, useCallback } from "react";
import Link from "next/link";
import { ArrowLeft, Lock, GraduationCap, ChevronUp, ChevronDown } from "lucide-react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";

interface ConvSummary {
  id: string;
  title: string;
  createdAt: string;
}

interface Source {
  index: number;
  chunkId: string | undefined;
  documentId: string | undefined;
  content: string;
  page?: number;
  sectionTitle?: string;
}

interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  sources?: Source[];
  streaming?: boolean;
}

interface LiveChatMessage {
  id: string;
  organizationId: string;
  senderId: string;
  senderName: string | null;
  senderEmail: string;
  senderRole: "admin" | "teacher" | "student";
  content: string;
  createdAt: string;
}

type StudyMode =
  | "tutor"
  | "guided_study"
  | "practice"
  | "quiz"
  | "flashcards"
  | "summary";

const MODE_LABELS: Record<StudyMode, string> = {
  tutor: "Chat",
  guided_study: "Estudio guiado",
  practice: "Ejercicios",
  quiz: "Test",
  flashcards: "Flashcards",
  summary: "Resumen",
};
type ViewMode = "ai_tutor" | "class_live";

interface StudyResponse {
  mode: StudyMode;
  data: any;
}

interface Props {
  classId: string;
  className: string;
  subjectName: string;
  userRole: "admin" | "teacher" | "student";
  initialConversations: ConvSummary[];
}

export function ChatClient({ classId, className, subjectName, userRole, initialConversations }: Props) {
  const supabase = createSupabaseBrowserClient();
  const [viewMode, setViewMode] = useState<ViewMode>("ai_tutor");
  const [conversations, setConversations] = useState<ConvSummary[]>(initialConversations);
  const [activeConvId, setActiveConvId] = useState<string | null>(null);
  const [msgs, setMsgs] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [loadingConv, setLoadingConv] = useState(false);
  const [mode, setMode] = useState<StudyMode>("tutor");
  const [studyPrompt, setStudyPrompt] = useState("");
  const [studyLoading, setStudyLoading] = useState(false);
  const [studyData, setStudyData] = useState<StudyResponse | null>(null);
  const [liveMessages, setLiveMessages] = useState<LiveChatMessage[]>([]);
  const [liveInput, setLiveInput] = useState("");
  const [liveLoading, setLiveLoading] = useState(false);
  const [loadingLiveMessages, setLoadingLiveMessages] = useState(true);
  const bottomRef = useRef<HTMLDivElement>(null);
  const liveBottomRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const liveTextareaRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [msgs]);

  useEffect(() => {
    liveBottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [liveMessages]);

  useEffect(() => {
    let mounted = true;
    async function loadLiveMessages() {
      try {
        const res = await fetch("/api/organization/live-chat");
        if (!res.ok) return;
        const data = await res.json();
        if (mounted) setLiveMessages(data);
      } finally {
        if (mounted) setLoadingLiveMessages(false);
      }
    }
    void loadLiveMessages();
    return () => {
      mounted = false;
    };
  }, [classId]);

  async function refreshLiveMessages() {
    const res = await fetch("/api/organization/live-chat");
    if (!res.ok) return;
    const data = await res.json();
    setLiveMessages(data);
  }

  useEffect(() => {
    const channel = supabase
      .channel("organization-live-chat")
      .on(
        "postgres_changes",
        {
          event: "INSERT",
          schema: "public",
          table: "organization_chat_messages",
        },
        async () => {
          await refreshLiveMessages();
        }
      )
      .subscribe();

    return () => {
      void supabase.removeChannel(channel);
    };
  }, [supabase]);

  // Fallback: poll every 2s while "chat en vivo" is active, so updates are shown
  // even if realtime subscription drops.
  useEffect(() => {
    if (viewMode !== "class_live") return;
    const id = setInterval(() => {
      void refreshLiveMessages();
    }, 2000);
    return () => clearInterval(id);
  }, [viewMode]);

  const loadConversation = useCallback(async (convId: string) => {
    setLoadingConv(true);
    setActiveConvId(convId);
    try {
      const res = await fetch(`/api/classes/${classId}/conversations/${convId}`);
      if (!res.ok) return;
      const data = await res.json();
      setMsgs(
        data.messages.map((m: any) => ({
          id: m.id,
          role: m.role,
          content: m.content,
        }))
      );
    } finally {
      setLoadingConv(false);
    }
  }, [classId]);

  async function handleSend() {
    const question = input.trim();
    if (!question || loading) return;

    setInput("");
    setLoading(true);

    const tempUserId = `tmp-${Date.now()}`;
    setMsgs((prev) => [...prev, { id: tempUserId, role: "user", content: question }]);

    const tempAssistantId = `tmp-ass-${Date.now()}`;
    setMsgs((prev) => [...prev, { id: tempAssistantId, role: "assistant", content: "", streaming: true }]);

    try {
      const res = await fetch(`/api/classes/${classId}/chat`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ conversationId: activeConvId, question, mode }),
      });

      if (!res.ok || !res.body) {
        setMsgs((prev) => prev.filter((m) => m.id !== tempAssistantId));
        return;
      }

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";
      let pendingSources: Source[] = [];
      let newConvId: string | null = null;

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });

        const events = buffer.split("\n\n");
        buffer = events.pop() ?? "";

        for (const raw of events) {
          const lines = raw.split("\n");
          let event = "";
          let dataStr = "";
          for (const line of lines) {
            if (line.startsWith("event: ")) event = line.slice(7).trim();
            if (line.startsWith("data: ")) dataStr = line.slice(6).trim();
          }
          if (!dataStr) continue;
          let payload: any;
          try { payload = JSON.parse(dataStr); } catch { continue; }

          if (event === "sources") {
            newConvId = payload.conversationId;
            pendingSources = payload.sources ?? [];
            if (!activeConvId && newConvId) {
              setActiveConvId(newConvId);
              setConversations((prev) => [
                { id: newConvId!, title: question.slice(0, 60), createdAt: new Date().toISOString() },
                ...prev.filter((c) => c.id !== newConvId),
              ]);
            }
          } else if (event === "delta") {
            setMsgs((prev) =>
              prev.map((m) =>
                m.id === tempAssistantId ? { ...m, content: m.content + payload.text } : m
              )
            );
          } else if (event === "done") {
            setMsgs((prev) =>
              prev.map((m) =>
                m.id === tempAssistantId
                  ? { ...m, id: payload.messageId, streaming: false, sources: pendingSources }
                  : m.id === tempUserId
                  ? { ...m, id: payload.userMessageId }
                  : m
              )
            );
          } else if (event === "error") {
            setMsgs((prev) =>
              prev.map((m) =>
                m.id === tempAssistantId
                  ? { ...m, content: `Error: ${payload.message}`, streaming: false }
                  : m
              )
            );
          }
        }
      }
    } finally {
      setLoading(false);
      textareaRef.current?.focus();
    }
  }

  async function generateStudyMode() {
    const prompt = studyPrompt.trim();
    if (!prompt || studyLoading) return;
    setStudyLoading(true);
    try {
      const res = await fetch(`/api/classes/${classId}/study`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ mode, prompt }),
      });
      const data = await res.json();
      if (!res.ok) {
        setStudyData({ mode, data: { error: data.error ?? "Error generando contenido" } });
      } else {
        setStudyData(data);
      }
    } catch {
      setStudyData({ mode, data: { error: "Error de conexión" } });
    } finally {
      setStudyLoading(false);
    }
  }

  function handleKeyDown(e: React.KeyboardEvent<HTMLTextAreaElement>) {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  }

  function startNewConversation() {
    setActiveConvId(null);
    setMsgs([]);
    textareaRef.current?.focus();
  }

  async function sendLiveMessage() {
    const content = liveInput.trim();
    if (!content || liveLoading) return;
    setLiveLoading(true);

    try {
      const res = await fetch("/api/organization/live-chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ content }),
      });

      if (!res.ok) return;
      const created = await res.json();
      setLiveInput("");
      setLiveMessages((prev) =>
        prev.some((m) => m.id === created.id) ? prev : [...prev, created]
      );
    } finally {
      setLiveLoading(false);
      liveTextareaRef.current?.focus();
    }
  }

  function handleLiveKeyDown(e: React.KeyboardEvent<HTMLTextAreaElement>) {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      void sendLiveMessage();
    }
  }

  return (
    <div style={{ display: "flex", height: "calc(100vh - 56px)", overflow: "hidden" }}>
      <aside style={{ width: 272, flexShrink: 0, borderRight: "1px solid var(--line)", display: "flex", flexDirection: "column", background: "var(--surface-1)", overflow: "hidden" }}>
        <div style={{ padding: "16px 16px 12px", borderBottom: "1px solid var(--line)" }}>
          <Link href={`/clases/${classId}`} style={{ fontSize: 12, color: "var(--ink-500)", display: "flex", alignItems: "center", gap: 4, marginBottom: 12, textDecoration: "none" }}>
            <ArrowLeft size={12} /> {className}
          </Link>
          <button className="btn btn--primary" style={{ width: "100%", fontSize: 13 }} onClick={startNewConversation}>
            + Nueva conversación
          </button>
        </div>

        <div style={{ padding: "8px 12px", borderBottom: "1px solid var(--line)" }}>
          <span style={{ display: "inline-flex", alignItems: "center", gap: 5, fontSize: 11, color: "var(--brand-700)", background: "var(--brand-50)", borderRadius: 999, padding: "3px 8px", fontWeight: 600 }}>
            <Lock size={11} /> Aislado a {className}
          </span>
        </div>

        <div style={{ flex: 1, overflowY: "auto", padding: "8px 0" }}>
          {conversations.length === 0 ? (
            <p style={{ padding: "16px", fontSize: 12, color: "var(--ink-400)", textAlign: "center" }}>Sin conversaciones aún</p>
          ) : (
            conversations.map((conv) => (
              <button
                key={conv.id}
                onClick={() => loadConversation(conv.id)}
                style={{
                  width: "100%", textAlign: "left", padding: "10px 16px",
                  background: activeConvId === conv.id ? "var(--brand-50)" : "transparent",
                  border: "none", cursor: "pointer",
                  borderLeft: activeConvId === conv.id ? "2px solid var(--brand-500)" : "2px solid transparent",
                  transition: "background 100ms",
                }}
              >
                <div style={{ fontSize: 13, fontWeight: 500, color: "var(--ink-900)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                  {conv.title}
                </div>
                <div style={{ fontSize: 11, color: "var(--ink-400)", marginTop: 2 }}>
                  {new Date(conv.createdAt).toLocaleDateString("es-ES", { day: "2-digit", month: "short" })}
                </div>
              </button>
            ))
          )}
        </div>
      </aside>

      <main style={{ flex: 1, display: "flex", flexDirection: "column", overflow: "hidden", background: "var(--bg-canvas)" }}>
        <div style={{ borderTop: "1px solid var(--line)", padding: "16px 32px", background: "var(--surface-1)" }}>
          <div style={{ maxWidth: 980, margin: "0 auto" }}>
            <div className="tabs" style={{ marginBottom: 10 }}>
              <button className={`tab${viewMode === "ai_tutor" ? " is-active" : ""}`} onClick={() => setViewMode("ai_tutor")} type="button">
                Tutor IA
              </button>
              <button className={`tab${viewMode === "class_live" ? " is-active" : ""}`} onClick={() => setViewMode("class_live")} type="button">
                Chat de aula en vivo
              </button>
            </div>
            {viewMode === "ai_tutor" && (
              <div className="tabs" style={{ marginBottom: 8, overflowX: "auto" }}>
                {(Object.keys(MODE_LABELS) as StudyMode[]).map((m) => (
                  <button key={m} className={`tab${mode === m ? " is-active" : ""}`} onClick={() => setMode(m)} style={{ whiteSpace: "nowrap" }} type="button">
                    {MODE_LABELS[m]}
                  </button>
                ))}
              </div>
            )}
            {userRole !== "student" && (
              <span style={{ fontSize: 11.5, color: "var(--ink-500)" }}>
                Configuración de carácter/estilo definida en pestaña “Asistente” de la clase.
              </span>
            )}
          </div>
        </div>

        {viewMode === "class_live" ? (
          <>
            <div style={{ flex: 1, overflowY: "auto", padding: "24px 32px", maxWidth: 860, width: "100%", margin: "0 auto", boxSizing: "border-box" }}>
              {loadingLiveMessages ? (
                <div style={{ textAlign: "center", paddingTop: 80, color: "var(--ink-400)", fontSize: 13 }}>
                  Cargando chat de aula…
                </div>
              ) : liveMessages.length === 0 ? (
                <div style={{ textAlign: "center", paddingTop: 80, color: "var(--ink-500)", fontSize: 14 }}>
                  No hay mensajes todavía. Inicia la conversación.
                </div>
              ) : (
                liveMessages.map((msg) => <LiveMessageBubble key={msg.id} msg={msg} />)
              )}
              <div ref={liveBottomRef} />
            </div>
            <div style={{ borderTop: "1px solid var(--line)", padding: "16px 32px", background: "var(--surface-1)" }}>
              <div style={{ display: "flex", gap: 10, maxWidth: 860, margin: "0 auto", background: "var(--bg-raised)", border: "1px solid var(--line-strong)", borderRadius: "var(--r-lg)", padding: "12px 16px" }}>
                <textarea
                  ref={liveTextareaRef}
                  value={liveInput}
                  onChange={(e) => setLiveInput(e.target.value)}
                  onKeyDown={handleLiveKeyDown}
                  placeholder="Escribe un mensaje para alumnos y profesores…"
                  rows={1}
                  disabled={liveLoading}
                  style={{ flex: 1, border: "none", background: "transparent", resize: "none", fontSize: 14, color: "var(--ink-900)", outline: "none", fontFamily: "var(--font-sans)", lineHeight: 1.5 }}
                />
                <button onClick={() => void sendLiveMessage()} disabled={liveLoading || !liveInput.trim()} className="btn btn--primary" style={{ alignSelf: "flex-end", padding: "8px 16px", fontSize: 13 }}>
                  {liveLoading ? "…" : "Enviar"}
                </button>
              </div>
              <p style={{ textAlign: "center", fontSize: 11, color: "var(--ink-400)", marginTop: 8 }}>
                Enter para enviar · Shift+Enter para nueva línea
              </p>
            </div>
          </>
        ) : mode === "tutor" ? (
          <>
            <div style={{ flex: 1, overflowY: "auto", padding: "24px 32px", maxWidth: 800, width: "100%", margin: "0 auto", boxSizing: "border-box" }}>
              {loadingConv ? (
                <div style={{ textAlign: "center", paddingTop: 80, color: "var(--ink-400)", fontSize: 13 }}>
                  Cargando conversación…
                </div>
              ) : msgs.length === 0 ? (
                <EmptyState subjectName={subjectName} className={className} />
              ) : (
                msgs.map((msg) => <MessageBubble key={msg.id} msg={msg} />)
              )}
              <div ref={bottomRef} />
            </div>

            <div style={{ borderTop: "1px solid var(--line)", padding: "16px 32px", background: "var(--surface-1)" }}>
              <div style={{ display: "flex", gap: 10, maxWidth: 800, margin: "0 auto", background: "var(--bg-raised)", border: "1px solid var(--line-strong)", borderRadius: "var(--r-lg)", padding: "12px 16px" }}>
                <textarea
                  ref={textareaRef}
                  value={input}
                  onChange={(e) => setInput(e.target.value)}
                  onKeyDown={handleKeyDown}
                  placeholder={`Pregunta sobre ${subjectName}…`}
                  rows={1}
                  disabled={loading}
                  style={{ flex: 1, border: "none", background: "transparent", resize: "none", fontSize: 14, color: "var(--ink-900)", outline: "none", fontFamily: "var(--font-sans)", lineHeight: 1.5 }}
                />
                <button onClick={handleSend} disabled={loading || !input.trim()} className="btn btn--primary" style={{ alignSelf: "flex-end", padding: "8px 16px", fontSize: 13 }}>
                  {loading ? "…" : "Enviar"}
                </button>
              </div>
              <p style={{ textAlign: "center", fontSize: 11, color: "var(--ink-400)", marginTop: 8 }}>
                Enter para enviar · Shift+Enter para nueva línea
              </p>
            </div>
          </>
        ) : (
          <div style={{ flex: 1, overflowY: "auto", padding: "24px 32px" }}>
            <div style={{ maxWidth: 980, margin: "0 auto", display: "flex", flexDirection: "column", gap: 14 }}>
              <div className="card">
                <h3 className="h-section" style={{ fontSize: 20, marginBottom: 8 }}>{MODE_LABELS[mode]}</h3>
                <p className="text-muted" style={{ fontSize: 13, marginBottom: 10 }}>
                  Escribe un tema concreto y genera contenido interactivo sobre los documentos de la clase.
                </p>
                <div style={{ display: "flex", gap: 10 }}>
                  <input className="input" value={studyPrompt} onChange={(e) => setStudyPrompt(e.target.value)} placeholder="Ej: accidente de avión del tema 3, fórmulas de energía..." />
                  <button className="btn btn--primary" onClick={() => void generateStudyMode()} disabled={studyLoading || !studyPrompt.trim()}>
                    {studyLoading ? "Generando…" : "Generar"}
                  </button>
                </div>
              </div>
              <StudyModeRenderer mode={mode} response={studyData} />
            </div>
          </div>
        )}
      </main>
    </div>
  );
}

function LiveMessageBubble({ msg }: { msg: LiveChatMessage }) {
  const isTeacher = msg.senderRole === "teacher" || msg.senderRole === "admin";
  const sender = msg.senderName?.trim() || msg.senderEmail;
  const roleLabel =
    msg.senderRole === "admin" ? "Admin" : msg.senderRole === "teacher" ? "Profesor" : "Alumno";
  return (
    <div style={{ marginBottom: 14 }}>
      <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 4 }}>
        <span style={{ fontSize: 12, fontWeight: 600, color: "var(--ink-700)" }}>{sender}</span>
        <span style={{ fontSize: 10.5, fontWeight: 700, borderRadius: 999, padding: "2px 7px", background: isTeacher ? "var(--brand-100)" : "var(--ink-100)", color: isTeacher ? "var(--brand-700)" : "var(--ink-600)" }}>
          {roleLabel}
        </span>
        <span style={{ fontSize: 11, color: "var(--ink-400)" }}>
          {new Date(msg.createdAt).toLocaleTimeString("es-ES", { hour: "2-digit", minute: "2-digit" })}
        </span>
      </div>
      <div style={{ border: "1px solid var(--line)", background: "var(--bg-raised)", borderRadius: 12, padding: "10px 12px", fontSize: 14, lineHeight: 1.5, whiteSpace: "pre-wrap" }}>
        {msg.content}
      </div>
    </div>
  );
}

function StudyModeRenderer({ mode, response }: { mode: StudyMode; response: StudyResponse | null }) {
  if (!response || response.mode !== mode) return <div className="card"><p className="text-muted">Genera contenido para este modo.</p></div>;
  const data = response.data ?? {};
  if (data.error) return <div className="card"><p style={{ color: "var(--danger-500)" }}>{data.error}</p></div>;

  if (mode === "flashcards") {
    const cards = Array.isArray(data.cards) ? data.cards : [];
    return (
      <div className="card">
        <h3 className="h-section" style={{ fontSize: 20, marginBottom: 12 }}>{data.title ?? "Flashcards"}</h3>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(220px,1fr))", gap: 12 }}>
          {cards.map((c: any, i: number) => <Flashcard key={i} front={String(c.front ?? "")} back={String(c.back ?? "")} />)}
        </div>
      </div>
    );
  }

  if (mode === "quiz") return <QuizView data={data} />;

  if (mode === "practice") {
    const exercises = Array.isArray(data.exercises) ? data.exercises : [];
    return (
      <div className="card">
        <h3 className="h-section" style={{ fontSize: 20, marginBottom: 12 }}>{data.title ?? "Ejercicios"}</h3>
        <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
          {exercises.map((ex: any, idx: number) => <ExerciseCard key={idx} idx={idx + 1} ex={ex} />)}
        </div>
      </div>
    );
  }

  if (mode === "guided_study") {
    const blocks = Array.isArray(data.blocks) ? data.blocks : [];
    return (
      <div className="card">
        <h3 className="h-section" style={{ fontSize: 20, marginBottom: 12 }}>{data.title ?? "Estudio guiado"}</h3>
        <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
          {blocks.map((b: any, idx: number) => (
            <div key={idx} style={{ border: "1px solid var(--line)", borderRadius: 10, padding: 12 }}>
              <div style={{ fontWeight: 700, marginBottom: 6 }}>{b.heading}</div>
              <div style={{ fontSize: 13.5, lineHeight: 1.55 }}>{b.content}</div>
              <div style={{ marginTop: 8, fontSize: 12.5, color: "var(--brand-700)", background: "var(--brand-50)", borderRadius: 6, padding: "6px 8px" }}>
                Checkpoint: {b.checkpoint}
              </div>
            </div>
          ))}
        </div>
      </div>
    );
  }

  if (mode === "summary") {
    const keyIdeas = Array.isArray(data.keyIdeas) ? data.keyIdeas : [];
    const keyTerms = Array.isArray(data.keyTerms) ? data.keyTerms : [];
    const studyPlan = Array.isArray(data.studyPlan) ? data.studyPlan : [];
    return (
      <div className="card">
        <h3 className="h-section" style={{ fontSize: 20, marginBottom: 12 }}>{data.title ?? "Resumen"}</h3>
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
          <div>
            <h4 style={{ marginBottom: 8 }}>Ideas clave</h4>
            <ul>{keyIdeas.map((x: string, i: number) => <li key={i}>{x}</li>)}</ul>
          </div>
          <div>
            <h4 style={{ marginBottom: 8 }}>Plan de estudio</h4>
            <ol>{studyPlan.map((x: string, i: number) => <li key={i}>{x}</li>)}</ol>
          </div>
        </div>
        <div style={{ marginTop: 12 }}>
          <h4 style={{ marginBottom: 8 }}>Términos</h4>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(220px,1fr))", gap: 8 }}>
            {keyTerms.map((t: any, i: number) => (
              <div key={i} style={{ border: "1px solid var(--line)", borderRadius: 8, padding: 8 }}>
                <div style={{ fontWeight: 700 }}>{t.term}</div>
                <div style={{ fontSize: 12.5 }}>{t.definition}</div>
              </div>
            ))}
          </div>
        </div>
      </div>
    );
  }

  return <div className="card"><p className="text-muted">Modo no soportado.</p></div>;
}

function Flashcard({ front, back }: { front: string; back: string }) {
  const [flipped, setFlipped] = useState(false);
  return (
    <button type="button" onClick={() => setFlipped((v) => !v)} style={{ minHeight: 140, textAlign: "left", border: "1px solid var(--line)", borderRadius: 12, background: flipped ? "var(--brand-50)" : "var(--bg-raised)", padding: 12 }}>
      <div style={{ fontSize: 11, color: "var(--ink-500)", marginBottom: 6 }}>{flipped ? "RESPUESTA" : "PREGUNTA"}</div>
      <div style={{ fontSize: 14, fontWeight: 600, lineHeight: 1.45 }}>{flipped ? back : front}</div>
      <div style={{ marginTop: 10, fontSize: 11, color: "var(--ink-500)" }}>Click para girar</div>
    </button>
  );
}

function QuizView({ data }: { data: any }) {
  const questions = Array.isArray(data.questions) ? data.questions : [];
  const [answers, setAnswers] = useState<Record<number, number>>({});
  const [submitted, setSubmitted] = useState(false);
  const total = questions.length;
  const score = submitted
    ? questions.reduce((acc: number, q: any, idx: number) => (answers[idx] === q.correctIndex ? acc + 1 : acc), 0)
    : 0;

  return (
    <div className="card">
      <h3 className="h-section" style={{ fontSize: 20, marginBottom: 12 }}>{data.title ?? "Test"}</h3>
      <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
        {questions.map((q: any, qi: number) => (
          <div key={qi} style={{ border: "1px solid var(--line)", borderRadius: 10, padding: 10 }}>
            <div style={{ fontWeight: 700, marginBottom: 8 }}>{qi + 1}. {q.question}</div>
            <div style={{ display: "grid", gap: 6 }}>
              {(q.options ?? []).map((opt: string, oi: number) => {
                const selected = answers[qi] === oi;
                const isCorrect = submitted && q.correctIndex === oi;
                const isWrongSel = submitted && selected && q.correctIndex !== oi;
                return (
                  <button key={oi} type="button" onClick={() => setAnswers((prev) => ({ ...prev, [qi]: oi }))} disabled={submitted} style={{ textAlign: "left", borderRadius: 8, padding: "8px 10px", border: "1px solid var(--line)", background: isCorrect ? "var(--success-50)" : isWrongSel ? "var(--danger-50)" : selected ? "var(--brand-50)" : "var(--bg-raised)" }}>
                    {opt}
                  </button>
                );
              })}
            </div>
            {submitted && <div style={{ marginTop: 8, fontSize: 12.5, color: "var(--ink-600)" }}>{q.explanation}</div>}
          </div>
        ))}
      </div>
      <div style={{ display: "flex", gap: 10, marginTop: 12 }}>
        {!submitted ? (
          <button className="btn btn--primary" onClick={() => setSubmitted(true)}>Corregir test</button>
        ) : (
          <div className="badge badge--success">Puntuación: {score}/{total}</div>
        )}
      </div>
    </div>
  );
}

function ExerciseCard({ idx, ex }: { idx: number; ex: any }) {
  const [showHint, setShowHint] = useState(false);
  const [showSol, setShowSol] = useState(false);
  return (
    <div style={{ border: "1px solid var(--line)", borderRadius: 10, padding: 12 }}>
      <div style={{ fontWeight: 700, marginBottom: 6 }}>Ejercicio {idx}</div>
      <div style={{ fontSize: 13.5 }}>{ex.prompt}</div>
      <div style={{ display: "flex", gap: 8, marginTop: 8 }}>
        <button className="btn btn--secondary btn--sm" onClick={() => setShowHint((v) => !v)} type="button">{showHint ? "Ocultar pista" : "Ver pista"}</button>
        <button className="btn btn--ghost btn--sm" onClick={() => setShowSol((v) => !v)} type="button">{showSol ? "Ocultar solución" : "Ver solución"}</button>
      </div>
      {showHint && <div style={{ marginTop: 8, fontSize: 12.5, color: "var(--brand-700)" }}>Pista: {ex.hint}</div>}
      {showSol && <div style={{ marginTop: 8, fontSize: 12.5 }}>Solución: {ex.solution}</div>}
    </div>
  );
}

function EmptyState({ subjectName, className }: { subjectName: string; className: string }) {
  return (
    <div style={{ textAlign: "center", paddingTop: 80 }}>
      <div style={{ display: "flex", justifyContent: "center", marginBottom: 16 }}>
        <GraduationCap size={48} style={{ color: "var(--brand-300)" }} />
      </div>
      <h2 style={{ fontFamily: "var(--font-heading, serif)", fontSize: 22, fontWeight: 700, color: "var(--ink-900)", marginBottom: 8 }}>
        Asistente de {className}
      </h2>
      <p style={{ fontSize: 14, color: "var(--ink-500)", maxWidth: 380, margin: "0 auto" }}>
        Hazme preguntas sobre los documentos de esta clase de <strong>{subjectName}</strong>. Mis respuestas están basadas exclusivamente en el material subido por tu profesor.
      </p>
    </div>
  );
}

function MessageBubble({ msg }: { msg: ChatMessage }) {
  const isUser = msg.role === "user";

  return (
    <div style={{ display: "flex", justifyContent: isUser ? "flex-end" : "flex-start", marginBottom: 20 }}>
      {!isUser && (
        <div style={{ width: 28, height: 28, borderRadius: "50%", background: "var(--brand-600)", color: "white", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 12, fontWeight: 700, flexShrink: 0, marginRight: 10, marginTop: 4 }}>
          AI
        </div>
      )}

      <div style={{ maxWidth: "75%" }}>
        <div style={{ padding: "10px 14px", borderRadius: isUser ? "16px 16px 4px 16px" : "4px 16px 16px 16px", background: isUser ? "var(--brand-600)" : "var(--bg-raised)", color: isUser ? "white" : "var(--ink-900)", border: isUser ? "none" : "1px solid var(--line)", fontSize: 14, lineHeight: 1.6 }}>
          {isUser ? (
            <div style={{ whiteSpace: "pre-wrap" }}>
              {msg.content || (msg.streaming && <span className="streaming-cursor" />)}
            </div>
          ) : (
            <div className="chat-markdown">
              <ReactMarkdown remarkPlugins={[remarkGfm]}>{msg.content || ""}</ReactMarkdown>
              {msg.streaming && <span className="streaming-cursor" />}
            </div>
          )}
        </div>

        {!isUser && msg.sources && msg.sources.length > 0 && !msg.streaming && (
          <div style={{ marginTop: 10, display: "flex", flexDirection: "column", gap: 6 }}>
            <p style={{ fontSize: 11, color: "var(--ink-400)", fontWeight: 600, textTransform: "uppercase", letterSpacing: "0.04em" }}>Fuentes</p>
            <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
              {msg.sources.map((src) => <SourceCard key={src.index} source={src} />)}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

function SourceCard({ source }: { source: Source }) {
  const [expanded, setExpanded] = useState(false);
  return (
    <div
      onClick={() => setExpanded((e) => !e)}
      style={{ border: "1px solid var(--line)", borderRadius: 8, background: "var(--surface-2)", padding: "8px 10px", cursor: "pointer" }}
    >
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 6, minWidth: 0 }}>
          <span style={{ fontSize: 10.5, fontWeight: 700, color: "var(--brand-700)", background: "var(--brand-100)", borderRadius: 999, padding: "2px 6px", flexShrink: 0 }}>
            [{source.index}]
          </span>
          <span style={{ fontSize: 12, color: "var(--ink-700)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
            {source.sectionTitle || "Fragmento"}
          </span>
        </div>
        <span style={{ color: "var(--ink-400)", flexShrink: 0 }}>
          {expanded ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
        </span>
      </div>

      {expanded && (
        <div style={{ marginTop: 8, fontSize: 12.5, color: "var(--ink-600)", lineHeight: 1.5, borderTop: "1px dashed var(--line)", paddingTop: 8 }}>
          {source.content || "(sin contenido)"}
          {(source.page || source.documentId) && (
            <div style={{ marginTop: 6, fontSize: 11, color: "var(--ink-400)" }}>
              {source.page ? `Página ${source.page}` : ""}
              {source.page && source.documentId ? " · " : ""}
              {source.documentId ? `Doc ${source.documentId.slice(0, 8)}...` : ""}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
