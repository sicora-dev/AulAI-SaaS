"use client";

import { useState, useEffect } from "react";
import Link from "next/link";
import { ChevronRight, Download, Clock, Award, User, FileText, Paperclip, X } from "lucide-react";
import { Input, Textarea, FileUpload } from "@/components/ui/form-fields";

interface TaskDetail {
  id: string;
  title: string;
  description: string | null;
  dueDate: string | null;
  points: number;
  status: string;
  attachmentFileName: string | null;
  hasAttachment: boolean;
  authorName: string | null;
  authorEmail: string | null;
  submissionCount: number;
}

interface Submission {
  id: string;
  studentId?: string;
  studentName?: string | null;
  studentEmail?: string;
  content: string | null;
  blobFileName: string | null;
  hasBlobFile: boolean;
  submittedAt: string;
  grade: string | null;
  feedback: string | null;
}

interface Props {
  task: TaskDetail;
  classId: string;
  className: string;
  subjectId: string;
  subjectName: string;
  userRole: "admin" | "teacher" | "student";
  initialSubmissions: Submission[];
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function safeUuid(value: string): string {
  if (!UUID_RE.test(value)) throw new Error("Invalid UUID");
  return value;
}

function formatDate(iso: string) {
  return new Date(iso).toLocaleString("es-ES", {
    day: "2-digit", month: "short", year: "numeric",
    hour: "2-digit", minute: "2-digit",
  });
}

function formatDateShort(iso: string) {
  return new Date(iso).toLocaleString("es-ES", {
    day: "2-digit", month: "short",
    hour: "2-digit", minute: "2-digit",
  });
}

function dueDateColor(dueDate: string | null) {
  if (!dueDate) return "var(--ink-500)";
  const diff = new Date(dueDate).getTime() - Date.now();
  if (diff < 0) return "var(--error, #dc2626)";
  if (diff < 24 * 60 * 60 * 1000) return "var(--warning, #d97706)";
  return "var(--ink-500)";
}

function initials(name: string | null | undefined, email: string | undefined) {
  if (name) return name.split(" ").map((w) => w[0]).slice(0, 2).join("").toUpperCase();
  return (email?.[0] ?? "?").toUpperCase();
}

// ── Submission modal ─────────────────────────────────────────────────────────
function SubmissionModal({
  submission, taskId, index, showStudent, onClose,
}: {
  submission: Submission; taskId: string; index: number; showStudent: boolean; onClose: () => void;
}) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  return (
    <div
      style={{ position: "fixed", inset: 0, zIndex: 1000, background: "rgba(0,0,0,0.45)", backdropFilter: "blur(2px)", display: "flex", alignItems: "flex-start", justifyContent: "center", overflowY: "auto", padding: "40px 0" }}
      onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}
    >
      <div style={{ background: "var(--surface-0, #fff)", borderRadius: "var(--r-lg)", width: "100%", maxWidth: 860, margin: "0 24px", boxShadow: "0 24px 64px rgba(0,0,0,0.18)" }}>
        {/* Header */}
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: "20px 24px", borderBottom: "1px solid var(--line)" }}>
          <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
            {showStudent ? (
              <>
                <div style={{ width: 36, height: 36, borderRadius: "50%", background: "var(--brand-100)", color: "var(--brand-700)", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 13, fontWeight: 700, flexShrink: 0 }}>
                  {initials(submission.studentName, submission.studentEmail)}
                </div>
                <div>
                  <div style={{ fontWeight: 600, fontSize: 14 }}>{submission.studentName ?? submission.studentEmail}</div>
                  <div style={{ fontSize: 12, color: "var(--ink-500)", display: "flex", alignItems: "center", gap: 4 }}>
                    <Clock size={11} /> {formatDate(submission.submittedAt)}
                  </div>
                </div>
              </>
            ) : (
              <div>
                <div style={{ fontWeight: 600, fontSize: 14 }}>Entrega #{index}</div>
                <div style={{ fontSize: 12, color: "var(--ink-500)", display: "flex", alignItems: "center", gap: 4 }}>
                  <Clock size={11} /> {formatDate(submission.submittedAt)}
                </div>
              </div>
            )}
            {submission.grade != null && (
              <span className="badge badge--brand" style={{ fontSize: 12 }}>
                <Award size={11} style={{ display: "inline", marginRight: 3 }} />{submission.grade} pts
              </span>
            )}
          </div>
          <button onClick={onClose} style={{ background: "none", border: "none", cursor: "pointer", color: "var(--ink-500)", padding: 6, borderRadius: "var(--r-sm)", display: "flex" }}>
            <X size={20} />
          </button>
        </div>

        {/* Body */}
        <div style={{ padding: "24px", display: "flex", flexDirection: "column", gap: 20 }}>
          {submission.content ? (
            <div>
              <p style={{ fontSize: 11, fontWeight: 600, color: "var(--ink-400)", textTransform: "uppercase", letterSpacing: "0.06em", marginBottom: 10 }}>Respuesta</p>
              <div style={{ fontSize: 14.5, lineHeight: 1.75, whiteSpace: "pre-wrap", color: "var(--ink-800)", padding: "16px 20px", background: "var(--surface-1)", borderRadius: "var(--r-md)", border: "1px solid var(--line)" }}>
                {submission.content}
              </div>
            </div>
          ) : (!submission.hasBlobFile && (
            <p style={{ fontSize: 13, color: "var(--ink-400)", fontStyle: "italic" }}>Sin respuesta escrita.</p>
          ))}

          {submission.hasBlobFile && (
            <div>
              <p style={{ fontSize: 11, fontWeight: 600, color: "var(--ink-400)", textTransform: "uppercase", letterSpacing: "0.06em", marginBottom: 10 }}>Archivo adjunto</p>
              <a href={`/api/tasks/${safeUuid(taskId)}/submissions/${safeUuid(submission.id)}/download`} target="_blank" rel="noopener noreferrer"
                style={{ display: "inline-flex", alignItems: "center", gap: 8, padding: "10px 16px", background: "var(--brand-50)", border: "1px solid var(--brand-200)", borderRadius: "var(--r-md)", fontSize: 13, color: "var(--brand-700)", textDecoration: "none", fontWeight: 500 }}>
                <Download size={14} />{submission.blobFileName ?? "Descargar archivo"}
              </a>
            </div>
          )}

          {submission.feedback && (
            <div>
              <p style={{ fontSize: 11, fontWeight: 600, color: "var(--ink-400)", textTransform: "uppercase", letterSpacing: "0.06em", marginBottom: 10 }}>Feedback del profesor</p>
              <div style={{ padding: "12px 16px", background: "var(--brand-50)", borderRadius: "var(--r-md)", borderLeft: "3px solid var(--brand-400)", fontSize: 13.5, color: "var(--ink-800)", lineHeight: 1.6 }}>
                {submission.feedback}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

// ── Compact clickable row ────────────────────────────────────────────────────
function SubmissionRow({ submission, index, showStudent, onClick }: {
  submission: Submission; index: number; showStudent: boolean; onClick: () => void;
}) {
  const [hovered, setHovered] = useState(false);
  const preview = submission.content?.replace(/\n+/g, " ").trim();
  const truncated = preview && preview.length > 100 ? preview.slice(0, 100) + "…" : preview;

  return (
    <button onClick={onClick}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      style={{ display: "flex", alignItems: "center", gap: 14, padding: "12px 16px", border: `1px solid ${hovered ? "var(--brand-400)" : "var(--line)"}`, borderRadius: "var(--r-md)", background: hovered ? "var(--brand-50, #f5f3ff)" : "var(--surface-1)", cursor: "pointer", width: "100%", textAlign: "left" }}
    >
      {showStudent ? (
        <div style={{ width: 36, height: 36, borderRadius: "50%", background: "var(--brand-100)", color: "var(--brand-700)", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 12, fontWeight: 700, flexShrink: 0 }}>
          {initials(submission.studentName, submission.studentEmail)}
        </div>
      ) : (
        <div style={{ width: 36, height: 36, borderRadius: "var(--r-md)", background: "var(--surface-2)", color: "var(--ink-500)", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 12, fontWeight: 700, flexShrink: 0 }}>
          #{index}
        </div>
      )}

      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 3, flexWrap: "wrap" }}>
          {showStudent && (
            <span style={{ fontSize: 13.5, fontWeight: 600, color: "var(--ink-900)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
              {submission.studentName ?? submission.studentEmail}
            </span>
          )}
          <span style={{ fontSize: 12, color: "var(--ink-400)", display: "flex", alignItems: "center", gap: 3, flexShrink: 0 }}>
            <Clock size={11} /> {formatDateShort(submission.submittedAt)}
          </span>
          {submission.hasBlobFile && (
            <span style={{ fontSize: 11, color: "var(--brand-600)", display: "flex", alignItems: "center", gap: 3 }}>
              <Paperclip size={11} /> {submission.blobFileName ?? "Archivo"}
            </span>
          )}
          {submission.grade != null && (
            <span className="badge badge--brand" style={{ fontSize: 10 }}>{submission.grade} pts</span>
          )}
        </div>
        {truncated ? (
          <div style={{ fontSize: 12.5, color: "var(--ink-500)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{truncated}</div>
        ) : !submission.hasBlobFile ? (
          <div style={{ fontSize: 12.5, color: "var(--ink-400)", fontStyle: "italic" }}>Sin respuesta escrita</div>
        ) : null}
      </div>

      <ChevronRight size={16} style={{ color: "var(--ink-300)", flexShrink: 0 }} />
    </button>
  );
}

// ── Task info card ───────────────────────────────────────────────────────────
function TaskInfoCard({ task, safeId, isOverdue, isTeacher }: { task: TaskDetail; safeId: string; isOverdue: boolean; isTeacher: boolean }) {
  return (
    <div className="card">
      <div style={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between", gap: 12, marginBottom: 12 }}>
        <h1 style={{ fontFamily: "var(--font-fraunces, serif)", fontSize: 22, fontWeight: 700, lineHeight: 1.25, margin: 0 }}>
          {task.title}
        </h1>
        <span className="badge badge--brand" style={{ flexShrink: 0, fontSize: 12, padding: "4px 10px" }}>
          <Award size={11} style={{ display: "inline", marginRight: 4 }} />{task.points} pts
        </span>
      </div>

      <div style={{ display: "flex", flexDirection: "column", gap: 6, fontSize: 12.5, color: "var(--ink-500)", marginBottom: task.description ? 16 : 0 }}>
        {task.authorName && (
          <span style={{ display: "flex", alignItems: "center", gap: 4 }}><User size={12} /> {task.authorName}</span>
        )}
        {task.dueDate && (
          <span style={{ display: "flex", alignItems: "center", gap: 4, color: dueDateColor(task.dueDate), fontWeight: isOverdue ? 600 : 400 }}>
            <Clock size={12} />{isOverdue ? "Plazo vencido: " : "Entrega: "}{formatDate(task.dueDate)}
          </span>
        )}
        {isTeacher && (
          <span style={{ display: "flex", alignItems: "center", gap: 4 }}>
            <FileText size={12} />{task.submissionCount} {task.submissionCount === 1 ? "entrega recibida" : "entregas recibidas"}
          </span>
        )}
      </div>

      {task.description && (
        <div style={{ fontSize: 13.5, lineHeight: 1.75, whiteSpace: "pre-wrap", color: "var(--ink-800)", borderTop: "1px solid var(--line)", paddingTop: 14 }}>
          {task.description}
        </div>
      )}

      {task.hasAttachment && (
        <div style={{ marginTop: 14, paddingTop: 14, borderTop: "1px solid var(--line)" }}>
          <p style={{ fontSize: 11, fontWeight: 600, color: "var(--ink-400)", textTransform: "uppercase", letterSpacing: "0.06em", marginBottom: 8 }}>Adjunto</p>
          <a href={`/api/tasks/${safeId}/download`} target="_blank" rel="noopener noreferrer"
            style={{ display: "inline-flex", alignItems: "center", gap: 8, padding: "8px 14px", background: "var(--brand-50)", border: "1px solid var(--brand-200)", borderRadius: "var(--r-md)", fontSize: 13, color: "var(--brand-700)", textDecoration: "none", fontWeight: 500 }}>
            <Download size={14} />{task.attachmentFileName ?? "Descargar adjunto"}
          </a>
        </div>
      )}
    </div>
  );
}

// ── Main component ───────────────────────────────────────────────────────────
export function TaskDetailClient({ task, classId, className, subjectId, subjectName, userRole, initialSubmissions }: Props) {
  // Validate all IDs used in URLs to break taint flow (server already validates, but
  // explicit client-side assertion prevents static analyzers from flagging interpolated hrefs)
  const safeTaskId = safeUuid(task.id);
  const safeClassId = safeUuid(classId);
  const safeSubjectId = safeUuid(subjectId);

  const isTeacher = userRole === "teacher" || userRole === "admin";

  const [submissions, setSubmissions] = useState<Submission[]>(initialSubmissions);
  const [openSubmission, setOpenSubmission] = useState<Submission | null>(null);
  const [openIdx, setOpenIdx] = useState(0);
  const [gradingId, setGradingId] = useState<string | null>(null);
  const [gradeDrafts, setGradeDrafts] = useState<Record<string, string>>({});
  const [feedbackDrafts, setFeedbackDrafts] = useState<Record<string, string>>({});

  const [content, setContent] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitSuccess, setSubmitSuccess] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!content.trim() && !file) { setSubmitError("Añade texto o un archivo"); return; }
    setSubmitError(null);
    setSubmitting(true);
    try {
      const fd = new FormData();
      if (content.trim()) fd.append("content", content);
      if (file) fd.append("file", file);
      const res = await fetch(`/api/tasks/${safeTaskId}/submissions`, { method: "POST", body: fd });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        setSubmitError(data.error ?? "Error al enviar la entrega");
        return;
      }
      const submission = await res.json();
      setSubmissions((prev) => [submission, ...prev]);
      setContent("");
      setFile(null);
      setSubmitSuccess(true);
      setTimeout(() => setSubmitSuccess(false), 4000);
    } finally {
      setSubmitting(false);
    }
  }

  async function saveGrade(submissionId: string) {
    const raw = (gradeDrafts[submissionId] ?? "").trim();
    const grade = raw === "" ? null : Number(raw);
    if (grade != null && (!Number.isFinite(grade) || grade < 0 || grade > 1000)) return;
    const feedback = (feedbackDrafts[submissionId] ?? "").trim();

    setGradingId(submissionId);
    try {
      const res = await fetch(`/api/tasks/${safeTaskId}/submissions`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          submissionId,
          grade,
          feedback: feedback || null,
        }),
      });
      if (!res.ok) return;
      const updated = await res.json();
      setSubmissions((prev) =>
        prev.map((s) =>
          s.id === submissionId
            ? { ...s, grade: updated.grade, feedback: updated.feedback }
            : s
        )
      );
    } finally {
      setGradingId(null);
    }
  }

  const isOverdue = task.dueDate && new Date(task.dueDate) < new Date();

  return (
    <div style={{ padding: "32px 40px", width: "100%", maxWidth: "none", boxSizing: "border-box" }}>
      {/* Breadcrumb */}
      <div style={{ marginBottom: 24, fontSize: 13, color: "var(--ink-500)", display: "flex", gap: 6, alignItems: "center", flexWrap: "wrap" }}>
        <Link href="/asignaturas">Asignaturas</Link>
        <ChevronRight size={14} />
        <Link href={`/asignaturas/${safeSubjectId}`}>{subjectName}</Link>
        <ChevronRight size={14} />
        <Link href={`/clases/${safeClassId}`}>{className}</Link>
        <ChevronRight size={14} />
        <span style={{ color: "var(--ink-900)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", maxWidth: 280 }}>{task.title}</span>
      </div>

      {isTeacher ? (
        /* Teacher: two-column — task info left, submissions right */
        <div style={{ display: "grid", gridTemplateColumns: "360px 1fr", gap: 20, alignItems: "start" }}>
          <TaskInfoCard task={task} safeId={safeTaskId} isOverdue={!!isOverdue} isTeacher />

          <div className="card" style={{ minWidth: 0 }}>
            <h2 className="h-section" style={{ marginBottom: 16 }}>
              Entregas de alumnos
              <span className="badge badge--neutral" style={{ marginLeft: 8, fontSize: 11 }}>{submissions.length}</span>
            </h2>
            {submissions.length === 0 ? (
              <p className="text-muted" style={{ fontSize: 13 }}>No hay entregas todavía.</p>
            ) : (
              <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                {submissions.map((s, i) => (
                  <div key={s.id} style={{ border: "1px solid var(--line)", borderRadius: 10, padding: 8 }}>
                    <SubmissionRow submission={s} index={i + 1} showStudent onClick={() => { setOpenSubmission(s); setOpenIdx(i + 1); }} />
                    <div style={{ marginTop: 8, display: "grid", gridTemplateColumns: "120px 1fr auto", gap: 8 }}>
                      <Input
                        type="number"
                        min={0}
                        max={1000}
                        placeholder="Nota"
                        value={gradeDrafts[s.id] ?? (s.grade ?? "")}
                        onChange={(e) => setGradeDrafts((prev) => ({ ...prev, [s.id]: e.target.value }))}
                      />
                      <Input
                        type="text"
                        placeholder="Feedback breve para el alumno"
                        value={feedbackDrafts[s.id] ?? (s.feedback ?? "")}
                        onChange={(e) => setFeedbackDrafts((prev) => ({ ...prev, [s.id]: e.target.value }))}
                      />
                      <button
                        className="btn btn--primary btn--sm"
                        onClick={() => void saveGrade(s.id)}
                        disabled={gradingId === s.id}
                      >
                        {gradingId === s.id ? "Guardando…" : "Puntuar"}
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      ) : (
        /* Student: stacked */
        <div style={{ display: "flex", flexDirection: "column", gap: 20, maxWidth: 780 }}>
          <TaskInfoCard task={task} safeId={safeTaskId} isOverdue={!!isOverdue} isTeacher={false} />

          <div className="card">
            <h2 className="h-section" style={{ marginBottom: 16 }}>
              {submissions.length > 0 ? "Enviar nueva entrega" : "Tu entrega"}
            </h2>
            {isOverdue && (
              <div style={{ marginBottom: 12, padding: "8px 12px", background: "var(--warning-50, #fffbeb)", border: "1px solid var(--warning-200, #fde68a)", borderRadius: "var(--r-md)", fontSize: 13, color: "var(--warning-700, #92400e)" }}>
                El plazo de entrega ha vencido. Puedes seguir entregando pero se marcará como fuera de plazo.
              </div>
            )}
            <form onSubmit={handleSubmit} style={{ display: "flex", flexDirection: "column", gap: 16 }}>
              <Textarea
                label="Respuesta / Comentario"
                placeholder="Escribe tu respuesta o comentario sobre la tarea…"
                value={content}
                onChange={(e) => setContent(e.target.value)}
                rows={5}
                maxLength={10000}
              />
              <FileUpload
                label="Adjuntar archivo (opcional)"
                file={file}
                onChange={(f) => {
                  if (f && f.size > 50 * 1024 * 1024) { setSubmitError("El archivo supera los 50 MB"); return; }
                  setSubmitError(null);
                  setFile(f);
                }}
                accept=".pdf,.doc,.docx,.ppt,.pptx,.xls,.xlsx,.jpg,.jpeg,.png,.zip"
                maxMb={50}
              />
              {submitError && <p style={{ fontSize: 13, color: "var(--danger-500)", background: "var(--danger-50)", padding: "8px 12px", borderRadius: "var(--r-sm)", margin: 0 }}>{submitError}</p>}
              {submitSuccess && <p style={{ fontSize: 13, color: "var(--success-500)", background: "var(--success-50)", padding: "8px 12px", borderRadius: "var(--r-sm)", margin: 0 }}>Entrega enviada correctamente.</p>}
              <button className="btn btn--primary" type="submit" disabled={submitting}>{submitting ? "Enviando…" : "Enviar entrega"}</button>
            </form>
          </div>

          {submissions.length > 0 && (
            <div className="card">
              <h2 className="h-section" style={{ marginBottom: 16 }}>
                Mis entregas <span className="badge badge--neutral" style={{ marginLeft: 8, fontSize: 11 }}>{submissions.length}</span>
              </h2>
              <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                {submissions.map((s, i) => (
                  <SubmissionRow key={s.id} submission={s} index={submissions.length - i} showStudent={false} onClick={() => { setOpenSubmission(s); setOpenIdx(submissions.length - i); }} />
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {openSubmission && (
        <SubmissionModal submission={openSubmission} taskId={safeTaskId} index={openIdx} showStudent={isTeacher} onClose={() => setOpenSubmission(null)} />
      )}
    </div>
  );
}
