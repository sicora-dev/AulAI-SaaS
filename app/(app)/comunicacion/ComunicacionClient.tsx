"use client";

import { useState } from "react";
import { Input, Textarea, DateTimeInput, Checkbox } from "@/components/ui/form-fields";

interface ClassOpt {
  id: string;
  name: string;
  subjectName: string;
}

interface FeedItem {
  id: string;
  title: string;
  createdAt: string;
  classId: string;
  className: string;
  subjectName: string;
}

export function ComunicacionClient({
  classes,
  initialTasks,
  initialPublications,
}: {
  classes: ClassOpt[];
  initialTasks: FeedItem[];
  initialPublications: FeedItem[];
}) {
  const [selected, setSelected] = useState<string[]>([]);
  const [mode, setMode] = useState<"task" | "publication">("publication");
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [dueDate, setDueDate] = useState("");
  const [points, setPoints] = useState(100);
  const [saving, setSaving] = useState(false);
  const [tasks, setTasks] = useState(initialTasks);
  const [publications, setPublications] = useState(initialPublications);

  function toggleClass(id: string) {
    setSelected((prev) => prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]);
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (selected.length === 0) return;
    setSaving(true);
    try {
      const res = await fetch("/api/organization/content", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          type: mode,
          classIds: selected,
          title,
          body,
          dueDate: mode === "task" && dueDate ? new Date(dueDate).toISOString() : undefined,
          points: mode === "task" ? points : undefined,
        }),
      });
      if (!res.ok) return;
      setTitle("");
      setBody("");
      setDueDate("");
      const feed = await fetch("/api/organization/content");
      if (feed.ok) {
        const data = await feed.json();
        setTasks(data.tasks ?? []);
        setPublications(data.publications ?? []);
      }
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="content">
      <div style={{ marginBottom: 18 }}>
        <span className="eyebrow">Multiclase</span>
        <h1 className="h-page" style={{ marginTop: 6 }}>Tareas y publicaciones globales</h1>
      </div>

      <div className="card" style={{ marginBottom: 20 }}>
        {/* Mode tabs */}
        <div className="tabs" style={{ marginBottom: 20 }}>
          <button className={`tab${mode === "publication" ? " is-active" : ""}`} onClick={() => setMode("publication")}>Publicación</button>
          <button className={`tab${mode === "task" ? " is-active" : ""}`} onClick={() => setMode("task")}>Tarea</button>
        </div>

        <form style={{ display: "flex", flexDirection: "column", gap: 18 }} onSubmit={submit}>
          <Input
            label="Título"
            required
            placeholder={mode === "task" ? "Ej: Tema 3 – ejercicios de repaso" : "Ej: Aviso sobre evaluación"}
            value={title}
            onChange={(e) => setTitle(e.target.value)}
          />

          <Textarea
            label={mode === "task" ? "Enunciado de la tarea" : "Texto de la publicación"}
            required
            rows={4}
            placeholder={mode === "task"
              ? "Describe objetivos, requisitos y formato de entrega..."
              : "Escribe el mensaje que verán las clases seleccionadas..."}
            value={body}
            onChange={(e) => setBody(e.target.value)}
          />

          {mode === "task" && (
            <div style={{ display: "grid", gridTemplateColumns: "1fr 140px", gap: 12 }}>
              <DateTimeInput
                label="Fecha límite"
                value={dueDate}
                onChange={(e) => setDueDate(e.target.value)}
              />
              <Input
                label="Puntuación"
                type="number"
                min={1}
                max={1000}
                value={points}
                onChange={(e) => setPoints(Number(e.target.value) || 1)}
              />
            </div>
          )}

          {/* Class selection */}
          <div>
            <p style={{ fontSize: 12.5, fontWeight: 600, color: "var(--ink-800)", marginBottom: 10 }}>
              Clases destino <span style={{ color: "var(--danger-500)" }}>*</span>
            </p>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(260px, 1fr))", gap: 8 }}>
              {classes.map((c) => (
                <div
                  key={c.id}
                  className="card"
                  style={{
                    padding: "10px 14px",
                    cursor: "pointer",
                    borderColor: selected.includes(c.id) ? "var(--brand-400)" : "var(--line)",
                    background: selected.includes(c.id) ? "var(--brand-50)" : "var(--bg-raised)",
                    transition: "all 120ms",
                  }}
                  onClick={() => toggleClass(c.id)}
                >
                  <Checkbox
                    label={c.name}
                    hint={c.subjectName}
                    checked={selected.includes(c.id)}
                    onChange={() => toggleClass(c.id)}
                  />
                </div>
              ))}
            </div>
            {selected.length === 0 && (
              <p style={{ fontSize: 12, color: "var(--ink-400)", marginTop: 6 }}>Selecciona al menos una clase.</p>
            )}
          </div>

          <button
            className="btn btn--primary"
            disabled={saving || selected.length === 0}
            style={{ alignSelf: "flex-start", minWidth: 220 }}
          >
            {saving ? "Publicando…" : `Publicar en ${selected.length || ""} ${selected.length === 1 ? "clase" : "clases"}`}
          </button>
        </form>
      </div>

      {/* Feed columns */}
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 20 }}>
        <div className="card">
          <h2 className="h-section" style={{ marginBottom: 12 }}>Últimas publicaciones</h2>
          <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
            {publications.length === 0
              ? <p className="text-muted" style={{ fontSize: 13 }}>Sin publicaciones todavía.</p>
              : publications.map((x) => (
                <div key={`${x.id}-${x.classId}`} className="card" style={{ padding: "8px 12px" }}>
                  <div style={{ fontSize: 13.5, fontWeight: 600 }}>{x.title}</div>
                  <div style={{ fontSize: 12, color: "var(--ink-500)" }}>{x.subjectName} · {x.className}</div>
                </div>
              ))}
          </div>
        </div>
        <div className="card">
          <h2 className="h-section" style={{ marginBottom: 12 }}>Últimas tareas</h2>
          <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
            {tasks.length === 0
              ? <p className="text-muted" style={{ fontSize: 13 }}>Sin tareas todavía.</p>
              : tasks.map((x) => (
                <div key={`${x.id}-${x.classId}`} className="card" style={{ padding: "8px 12px" }}>
                  <div style={{ fontSize: 13.5, fontWeight: 600 }}>{x.title}</div>
                  <div style={{ fontSize: 12, color: "var(--ink-500)" }}>{x.subjectName} · {x.className}</div>
                </div>
              ))}
          </div>
        </div>
      </div>
    </div>
  );
}
