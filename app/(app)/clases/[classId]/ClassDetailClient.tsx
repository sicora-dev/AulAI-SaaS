"use client";

import { useState, useEffect } from "react";
import Link from "next/link";
import { ChevronRight, Sparkles, Check, Plus, Paperclip, Clock, Pencil, Trash2 } from "lucide-react";
import { DocumentsTab } from "./DocumentsTab";
import { Skeleton } from "@/components/ui/skeleton";
import { Input, Textarea, Select, SearchSelect, Checkbox } from "@/components/ui/form-fields";
import { safeUuid } from "@/lib/utils/uuid";

interface Member {
  id: string;
  fullName: string | null;
  email: string;
  avatarUrl: string | null;
  role: string;
}

interface Invitation {
  id: string;
  code: string;
  role: string;
  maxUses: number;
  useCount: number;
  expiresAt: string;
}

interface DocRow {
  id: string;
  title: string;
  fileType: string;
  processingStatus: "pending" | "processing" | "ready" | "error";
  chunksCount: number | null;
  errorMessage: string | null;
  createdAt: string;
  uploaderName: string | null;
  uploaderEmail: string | null;
}

interface TaskRow {
  id: string;
  title: string;
  description: string | null;
  dueDate: string | null;
  points: number;
  status: string;
  createdAt: string;
  authorName: string | null;
  authorEmail: string | null;
  submissionCount?: number;
  myLatestSubmissionAt?: string | null;
  hasAttachment?: boolean;
  attachmentFileName?: string | null;
}

interface PublicationRow {
  id: string;
  title: string;
  body: string;
  pinned: boolean;
  createdAt: string;
  authorName: string | null;
  authorEmail: string | null;
}

interface ExamGradeRow {
  studentId: string;
  grade: string | null;
  gradedAt: string | null;
}

interface ExamRow {
  id: string;
  classId: string;
  title: string;
  description: string | null;
  weightPercent?: string | null;
  createdAt: string;
  authorName?: string | null;
  authorEmail?: string | null;
  grades?: ExamGradeRow[];
  myGrade?: string | null;
  myGradedAt?: string | null;
}

interface Props {
  cls: { id: string; name: string; coverPattern: number; imageUrl: string | null; maxStudents: number; subject: { id: string; name: string } };
  members: Member[];
  activeInvites: Invitation[];
  initialDocs: DocRow[];
  canManage: boolean;
  canPublishContent: boolean;
  currentUserId: string;
  userRole: "admin" | "teacher" | "student";
}

type Tab = "resumen" | "documentos" | "contenido" | "examenes" | "gestion";

type AssistantSettings = {
  tone: "cercano" | "formal" | "motivador";
  voice: "docente" | "coach" | "socratico";
  style: "claro" | "tecnico" | "ameno";
  depth: "breve" | "medio" | "detallado";
  difficulty: "basico" | "intermedio" | "avanzado";
  format: "libre" | "pasos" | "resumen";
  includeExamples: boolean;
  includeChecklist: boolean;
  strictGrounding: boolean;
  allowHints: boolean;
};

const DEFAULT_SETTINGS: AssistantSettings = {
  tone: "cercano",
  voice: "docente",
  style: "claro",
  depth: "medio",
  difficulty: "intermedio",
  format: "libre",
  includeExamples: true,
  includeChecklist: false,
  strictGrounding: true,
  allowHints: true,
};

function initials(name: string | null, email: string) {
  if (name) return name.split(" ").map((w) => w[0]).slice(0, 2).join("").toUpperCase();
  return email[0].toUpperCase();
}

export function ClassDetailClient({ cls, members, activeInvites, initialDocs, canManage, canPublishContent, currentUserId, userRole }: Props) {
  const safeClsId = safeUuid(cls.id);
  const safeSubjectId = safeUuid(cls.subject.id);
  const [tab, setTab] = useState<Tab>("contenido");
  const [tasks, setTasks] = useState<TaskRow[]>([]);
  const [publications, setPublications] = useState<PublicationRow[]>([]);
  const [exams, setExams] = useState<ExamRow[]>([]);
  const [loadedContent, setLoadedContent] = useState(false);
  const [loadedExams, setLoadedExams] = useState(false);
  const [loadingContent, setLoadingContent] = useState(false);
  const [loadingExams, setLoadingExams] = useState(false);
  const [memberList, setMemberList] = useState<Member[]>(members);

  const teachers = memberList.filter((m) => m.role === "teacher");
  const students = memberList.filter((m) => m.role === "student");
  const readyDocs = initialDocs.filter((d) => d.processingStatus === "ready").length;

  const [invites, setInvites] = useState<Invitation[]>(activeInvites);
  const [creating, setCreating] = useState(false);
  const [newRole, setNewRole] = useState<"teacher" | "student">("student");
  const [maxUses, setMaxUses] = useState(30);
  const [expiresInDays, setExpiresInDays] = useState(7);
  const [loadingInvite, setLoadingInvite] = useState(false);
  const [copiedCode, setCopiedCode] = useState<string | null>(null);

  const [assistantSettings, setAssistantSettings] = useState<AssistantSettings>(DEFAULT_SETTINGS);
  const [assistantLoading, setAssistantLoading] = useState(false);
  const [assistantSaving, setAssistantSaving] = useState(false);
  const [assistantMsg, setAssistantMsg] = useState<string | null>(null);

  const [className, setClassName] = useState(cls.name);
  const [coverPattern, setCoverPattern] = useState(cls.coverPattern);
  const [imageUrl, setImageUrl] = useState<string | null>(cls.imageUrl ?? null);
  const [coverPrompt, setCoverPrompt] = useState("");
  const [updatingCover, setUpdatingCover] = useState(false);
  const [coverError, setCoverError] = useState<string | null>(null);
  const [maxStudents, setMaxStudents] = useState(cls.maxStudents);
  const [archived, setArchived] = useState(false);
  const [savingClass, setSavingClass] = useState(false);

  const [memberUserToAdd, setMemberUserToAdd] = useState("");
  const [memberUserToAddOption, setMemberUserToAddOption] = useState<{ id: string; fullName: string | null; email: string; role: string } | null>(null);
  const [savingMember, setSavingMember] = useState(false);
  const [savingContentId, setSavingContentId] = useState<string | null>(null);
  const [newExamTitle, setNewExamTitle] = useState("");
  const [newExamDescription, setNewExamDescription] = useState("");
  const [newExamWeight, setNewExamWeight] = useState("10");
  const [creatingExam, setCreatingExam] = useState(false);
  const [gradingExamId, setGradingExamId] = useState<string | null>(null);
  const [editingExam, setEditingExam] = useState<ExamRow | null>(null);
  const [editExamTitle, setEditExamTitle] = useState("");
  const [editExamDescription, setEditExamDescription] = useState("");
  const [editExamWeight, setEditExamWeight] = useState("");
  const coverImageSrc = imageUrl ? `/api/classes/${safeClsId}/cover?v=${encodeURIComponent(imageUrl)}` : null;

  useEffect(() => { void loadContent(); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  async function loadContent() {
    if (loadedContent) return;
    setLoadingContent(true);
    try {
      const [tasksRes, pubsRes] = await Promise.all([
        fetch(`/api/classes/${safeClsId}/tasks`),
        fetch(`/api/classes/${safeClsId}/publications`),
      ]);
      if (tasksRes.ok) setTasks(await tasksRes.json());
      if (pubsRes.ok) setPublications(await pubsRes.json());
      setLoadedContent(true);
    } finally {
      setLoadingContent(false);
    }
  }

  async function loadExams() {
    if (loadedExams) return;
    setLoadingExams(true);
    try {
      const res = await fetch(`/api/classes/${safeClsId}/exams`);
      if (res.ok) setExams(await res.json());
      setLoadedExams(true);
    } finally {
      setLoadingExams(false);
    }
  }

  async function saveClassSettings() {
    setSavingClass(true);
    try {
      await fetch(`/api/classes/${safeClsId}/settings`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: className, coverPattern, maxStudents, archived }),
      });
    } finally {
      setSavingClass(false);
    }
  }

  async function uploadCustomCover(file: File) {
    setUpdatingCover(true);
    setCoverError(null);
    try {
      const form = new FormData();
      form.set("file", file);
      const res = await fetch(`/api/classes/${safeClsId}/cover`, { method: "PUT", body: form });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setCoverError(data.error ?? "No se pudo subir la imagen");
        return;
      }
      setImageUrl(data.imageUrl ?? null);
      if (typeof data.coverPattern === "number") setCoverPattern(data.coverPattern);
    } finally {
      setUpdatingCover(false);
    }
  }

  async function generateCover(mode: "prompt" | "subject_random") {
    setUpdatingCover(true);
    setCoverError(null);
    try {
      const payload = mode === "prompt"
        ? { mode, prompt: coverPrompt.trim(), className, subjectName: cls.subject.name }
        : { mode, className, subjectName: cls.subject.name };
      const res = await fetch(`/api/classes/${safeClsId}/cover`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setCoverError(data.error ?? "No se pudo generar la imagen");
        return;
      }
      setImageUrl(data.imageUrl ?? null);
      if (typeof data.coverPattern === "number") setCoverPattern(data.coverPattern);
    } finally {
      setUpdatingCover(false);
    }
  }

  async function removeCustomCover() {
    setUpdatingCover(true);
    setCoverError(null);
    try {
      const res = await fetch(`/api/classes/${safeClsId}/cover`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ mode: "remove" }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setCoverError(data.error ?? "No se pudo quitar la imagen");
        return;
      }
      setImageUrl(null);
      if (typeof data.coverPattern === "number") setCoverPattern(data.coverPattern);
    } finally {
      setUpdatingCover(false);
    }
  }

  async function handleCreateInvite(e: React.FormEvent) {
    e.preventDefault();
    setLoadingInvite(true);
    try {
      const res = await fetch(`/api/classes/${safeClsId}/invitations`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ role: newRole, maxUses, expiresInDays }),
      });
      const data = await res.json();
      if (res.ok) {
        setInvites((prev) => [{ ...data, expiresAt: data.expiresAt }, ...prev]);
        setCreating(false);
      }
    } finally {
      setLoadingInvite(false);
    }
  }

  async function addMember() {
    if (!memberUserToAdd) return;
    setSavingMember(true);
    try {
      const res = await fetch(`/api/classes/${safeClsId}/members`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ userId: memberUserToAdd }),
      });
      if (!res.ok) return;
      if (memberUserToAddOption && !memberList.some((m) => m.id === memberUserToAddOption.id)) {
        setMemberList((prev) => [...prev, {
          id: memberUserToAddOption.id,
          fullName: memberUserToAddOption.fullName,
          email: memberUserToAddOption.email,
          avatarUrl: null,
          role: memberUserToAddOption.role === "teacher" ? "teacher" : "student",
        }]);
      }
      setMemberUserToAdd("");
      setMemberUserToAddOption(null);
    } finally {
      setSavingMember(false);
    }
  }

  async function removeMember(userId: string) {
    setSavingMember(true);
    try {
      const res = await fetch(`/api/classes/${safeClsId}/members`, {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ userId }),
      });
      if (!res.ok) return;
      setMemberList((prev) => prev.filter((m) => m.id !== userId));
    } finally {
      setSavingMember(false);
    }
  }

  function copyCode(code: string) {
    navigator.clipboard.writeText(code).then(() => {
      setCopiedCode(code);
      setTimeout(() => setCopiedCode(null), 2000);
    });
  }

  async function deletePublication(publicationId: string) {
    if (!confirm("¿Seguro que quieres borrar esta publicación?")) return;
    setSavingContentId(`p-${publicationId}`);
    try {
      const res = await fetch(`/api/classes/${safeClsId}/publications/${safeUuid(publicationId)}`, { method: "DELETE" });
      if (res.ok) setPublications((prev) => prev.filter((p) => p.id !== publicationId));
    } finally {
      setSavingContentId(null);
    }
  }

  async function editPublication(pub: PublicationRow) {
    const title = prompt("Título de la publicación", pub.title);
    if (!title || title.trim().length < 3) return;
    const body = prompt("Texto de la publicación", pub.body);
    if (!body || body.trim().length < 3) return;
    const pinned = confirm("¿Marcar como fijada?");

    setSavingContentId(`p-${pub.id}`);
    try {
      const res = await fetch(`/api/classes/${safeClsId}/publications/${safeUuid(pub.id)}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title: title.trim(), body: body.trim(), pinned }),
      });
      if (res.ok) {
        const updated = await res.json();
        setPublications((prev) => prev.map((p) => (p.id === pub.id ? { ...p, ...updated } : p)));
      }
    } finally {
      setSavingContentId(null);
    }
  }

  async function createExam(e: React.FormEvent) {
    e.preventDefault();
    if (!newExamTitle.trim()) return;
    const weight = newExamWeight.trim() === "" ? null : Number(newExamWeight);
    if (weight != null && (!Number.isFinite(weight) || weight < 0 || weight > 100)) return;
    setCreatingExam(true);
    try {
      const res = await fetch(`/api/classes/${safeClsId}/exams`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: newExamTitle.trim(),
          description: newExamDescription.trim() || null,
          weightPercent: weight,
        }),
      });
      if (!res.ok) return;
      setNewExamTitle("");
      setNewExamDescription("");
      setNewExamWeight("10");
      setLoadedExams(false);
      await loadExams();
    } finally {
      setCreatingExam(false);
    }
  }

  function openEditExamModal(exam: ExamRow) {
    setEditingExam(exam);
    setEditExamTitle(exam.title);
    setEditExamDescription(exam.description ?? "");
    setEditExamWeight(exam.weightPercent ?? "10");
  }

  async function saveExamEdits() {
    if (!editingExam) return;
    if (!editExamTitle.trim() || editExamTitle.trim().length < 3) return;
    const weight = editExamWeight.trim() === "" ? null : Number(editExamWeight);
    if (weight != null && (!Number.isFinite(weight) || weight < 0 || weight > 100)) return;

    setSavingContentId(`e-${editingExam.id}`);
    try {
      const res = await fetch(`/api/classes/${safeClsId}/exams/${safeUuid(editingExam.id)}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: editExamTitle.trim(),
          description: editExamDescription.trim() || null,
          weightPercent: weight,
        }),
      });
      if (!res.ok) return;
      const updated = await res.json();
      setExams((prev) => prev.map((e) => (e.id === editingExam.id ? { ...e, ...updated } : e)));
      setEditingExam(null);
    } finally {
      setSavingContentId(null);
    }
  }

  async function setExamGrade(examId: string, studentId: string, grade: string) {
    const parsed = grade.trim() === "" ? null : Number(grade);
    if (parsed != null && (!Number.isFinite(parsed) || parsed < 0 || parsed > 100)) return;
    setGradingExamId(`${examId}:${studentId}`);
    try {
      const res = await fetch(`/api/classes/${safeClsId}/exams/${safeUuid(examId)}/grades`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ studentId, grade: parsed }),
      });
      if (!res.ok) return;
      setExams((prev) =>
        prev.map((ex) =>
          ex.id === examId
            ? {
                ...ex,
                grades: [
                  ...(ex.grades ?? []).filter((g) => g.studentId !== studentId),
                  { studentId, grade: parsed == null ? null : String(parsed), gradedAt: new Date().toISOString() },
                ],
              }
            : ex
        )
      );
    } finally {
      setGradingExamId(null);
    }
  }


  async function loadAssistantSettings() {
    setAssistantLoading(true);
    setAssistantMsg(null);
    try {
      const res = await fetch(`/api/classes/${safeClsId}/assistant-settings`);
      const data = await res.json().catch(() => ({}));
      if (res.ok && data.settings) setAssistantSettings(data.settings);
      else setAssistantMsg(data.error ?? "No se pudo cargar configuración.");
    } finally {
      setAssistantLoading(false);
    }
  }

  async function saveAssistantSettings() {
    setAssistantSaving(true);
    setAssistantMsg(null);
    try {
      const res = await fetch(`/api/classes/${safeClsId}/assistant-settings`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ settings: assistantSettings }),
      });
      const data = await res.json().catch(() => ({}));
      setAssistantMsg(res.ok ? "Configuración guardada." : data.error ?? "No se pudo guardar.");
    } finally {
      setAssistantSaving(false);
    }
  }

  return (
    <div style={{ padding: "32px 40px", width: "100%", maxWidth: "none", boxSizing: "border-box" }}>
      <div style={{ marginBottom: 24, fontSize: 13, color: "var(--ink-500)", display: "flex", gap: 6, alignItems: "center" }}>
        <Link href="/asignaturas">Asignaturas</Link>
        <ChevronRight size={14} />
        <Link href={`/asignaturas/${safeSubjectId}`}>{cls.subject.name}</Link>
        <ChevronRight size={14} />
        <span style={{ color: "var(--ink-900)" }}>{className}</span>
      </div>

      <div
        className={imageUrl ? undefined : `cover-pattern-${coverPattern}`}
        style={{
          width: "100%",
          borderRadius: "var(--r-lg)",
          padding: "32px 32px 28px",
          marginBottom: 28,
          minHeight: 160,
          boxSizing: "border-box",
          backgroundImage: imageUrl
            ? `linear-gradient(rgba(0,0,0,0.26), rgba(0,0,0,0.38)), url(${coverImageSrc})`
            : undefined,
          backgroundSize: "cover",
          backgroundPosition: "center",
        }}
      >
        <h1 style={{ fontFamily: "var(--font-fraunces, serif)", fontSize: 28, fontWeight: 700, color: "white", textShadow: "0 1px 8px rgba(0,0,0,0.25)", marginBottom: 4 }}>
          {className}
        </h1>
        <p style={{ color: "rgba(255,255,255,0.85)", fontSize: 14, marginBottom: 16 }}>
          {cls.subject.name} · {memberList.length} {memberList.length === 1 ? "miembro" : "miembros"}
          {readyDocs > 0 && ` · ${readyDocs} ${readyDocs === 1 ? "documento" : "documentos"}`}
        </p>
        {updatingCover && (
          <div
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: 8,
              background: "rgba(0,0,0,0.32)",
              border: "1px solid rgba(255,255,255,0.28)",
              color: "white",
              borderRadius: 8,
              padding: "6px 10px",
              marginBottom: 12,
              fontSize: 12.5,
              fontWeight: 600,
            }}
          >
            <span
              style={{
                width: 12,
                height: 12,
                borderRadius: "50%",
                border: "2px solid rgba(255,255,255,0.45)",
                borderTopColor: "white",
                animation: "spin 0.8s linear infinite",
                display: "inline-block",
              }}
            />
            Actualizando portada...
          </div>
        )}
        <Link href={`/clases/${safeClsId}/chat`} style={{ display: "inline-flex", alignItems: "center", gap: 6, background: "rgba(255,255,255,0.18)", backdropFilter: "blur(4px)", color: "white", border: "1px solid rgba(255,255,255,0.35)", borderRadius: "var(--r-md)", padding: "7px 16px", fontSize: 13, fontWeight: 600, textDecoration: "none" }}>
          <Sparkles size={14} /> Asistente IA
        </Link>
      </div>

      <div className="tabs" style={{ marginBottom: 28 }}>
        <button className={`tab${tab === "contenido" ? " is-active" : ""}`} onClick={() => { setTab("contenido"); void loadContent(); }}>Tareas y Publicaciones</button>
        <button className={`tab${tab === "examenes" ? " is-active" : ""}`} onClick={() => { setTab("examenes"); void loadExams(); }}>Exámenes</button>
        <button className={`tab${tab === "documentos" ? " is-active" : ""}`} onClick={() => setTab("documentos")}>Documentos <span className="tab__count">{initialDocs.length}</span></button>
        <button className={`tab${tab === "resumen" ? " is-active" : ""}`} onClick={() => setTab("resumen")}>Resumen</button>
        {canManage && <button className={`tab${tab === "gestion" ? " is-active" : ""}`} onClick={() => { setTab("gestion"); void loadAssistantSettings(); }}>Gestión</button>}
      </div>

      {tab === "resumen" && (
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 20 }}>
          <div className="card">
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 16 }}>
              <h2 className="h-section">Profesores</h2>
              <span className="badge badge--neutral">{teachers.length}</span>
            </div>
            <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
              {teachers.map((m) => <MemberRow key={m.id} member={m} isCurrent={m.id === currentUserId} />)}
            </div>
          </div>
          <div className="card">
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 16 }}>
              <h2 className="h-section">Alumnos</h2>
              <span className="badge badge--neutral">{students.length}</span>
            </div>
            <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
              {students.length === 0 ? <p className="text-muted" style={{ fontSize: 13 }}>No hay alumnos aún.</p> : students.map((m) => <MemberRow key={m.id} member={m} isCurrent={m.id === currentUserId} />)}
            </div>
          </div>
        </div>
      )}

      {tab === "documentos" && <DocumentsTab classId={safeClsId} initialDocs={initialDocs} canUpload={canPublishContent} />}

      {tab === "contenido" && (
        <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
          {/* Teacher action buttons */}
          {canPublishContent && (
            <div style={{ display: "flex", gap: 10 }}>
              <Link
                href={`/clases/${safeClsId}/tareas/nueva`}
                className="btn btn--primary"
                style={{ display: "inline-flex", alignItems: "center", gap: 6 }}
              >
                <Plus size={15} /> Nueva tarea
              </Link>
              <Link
                href={`/clases/${safeClsId}/publicaciones/nueva`}
                className="btn btn--ghost"
                style={{ display: "inline-flex", alignItems: "center", gap: 6 }}
              >
                <Plus size={15} /> Nueva publicación
              </Link>
            </div>
          )}

          {/* Feed */}
          <div className="card">
            <h2 className="h-section" style={{ marginBottom: 14 }}>Feed de clase</h2>
            {loadingContent ? <ContentSkeleton /> : (
              <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
                {publications.map((p) => (
                  <div key={`p-${p.id}`} style={{ padding: "14px 16px", borderRadius: "var(--r-md)", border: "1px solid var(--line)", background: p.pinned ? "var(--brand-50)" : "var(--surface-1)" }}>
                    {p.pinned && <span className="badge badge--brand" style={{ fontSize: 10, marginBottom: 6, display: "inline-block" }}>Fijado</span>}
                    <div style={{ fontSize: 14, fontWeight: 700, marginBottom: 4 }}>{p.title}</div>
                    <div style={{ fontSize: 13, whiteSpace: "pre-wrap", color: "var(--ink-700)", lineHeight: 1.6 }}>{p.body}</div>
                    <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10, marginTop: 8 }}>
                      <div style={{ fontSize: 12, color: "var(--ink-400)" }}>
                        {p.authorName ?? p.authorEmail} · {new Date(p.createdAt).toLocaleDateString("es-ES")}
                      </div>
                      {canPublishContent && (
                        <div style={{ display: "flex", gap: 6, flexShrink: 0 }}>
                          <button className="btn btn--ghost btn--sm" onClick={() => void editPublication(p)} disabled={savingContentId === `p-${p.id}`}>
                            <Pencil size={12} /> Editar
                          </button>
                          <button className="btn btn--ghost btn--sm" onClick={() => void deletePublication(p.id)} disabled={savingContentId === `p-${p.id}`}>
                            <Trash2 size={12} /> Borrar
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                ))}

                {tasks.map((t) => (
                  <TaskCard key={t.id} task={t} classId={safeClsId} userRole={userRole} />
                ))}

                {tasks.length === 0 && publications.length === 0 && (
                  <p className="text-muted" style={{ fontSize: 13, textAlign: "center", padding: "24px 0" }}>
                    No hay contenido todavía.{canPublishContent && " Crea tu primera tarea o publicación."}
                  </p>
                )}
              </div>
            )}
          </div>
        </div>
      )}

      {tab === "examenes" && (
        <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
          {canPublishContent && (
            <form className="card" onSubmit={createExam} style={{ display: "grid", gap: 14 }}>
              <h2 className="h-section">Nuevo examen</h2>
              <Input label="Título del examen" required value={newExamTitle} onChange={(e) => setNewExamTitle(e.target.value)} placeholder="Ej: Parcial Tema 4" />
              <Textarea label="Descripción breve (opcional)" rows={3} value={newExamDescription} onChange={(e) => setNewExamDescription(e.target.value)} placeholder="Contenido evaluado, observaciones..." />
              <Input label="Ponderación (%)" type="number" min={0} max={100} step={0.01} value={newExamWeight} onChange={(e) => setNewExamWeight(e.target.value)} placeholder="Ej: 10" />
              <button className="btn btn--primary" disabled={creatingExam}>{creatingExam ? "Creando…" : "Crear examen"}</button>
            </form>
          )}

          <div className="card">
            <h2 className="h-section" style={{ marginBottom: 12 }}>Listado de exámenes</h2>
            {loadingExams ? (
              <ContentSkeleton />
            ) : exams.length === 0 ? (
              <p className="text-muted" style={{ fontSize: 13 }}>No hay exámenes todavía.</p>
            ) : (
              <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
                {exams.map((ex) => (
                  <div key={ex.id} style={{ border: "1px solid var(--line)", borderRadius: 10, padding: 12 }}>
                    <div style={{ display: "flex", justifyContent: "space-between", gap: 10, alignItems: "start" }}>
                      <div style={{ fontSize: 15, fontWeight: 700 }}>{ex.title}</div>
                      {canPublishContent && (
                        <button className="btn btn--ghost btn--sm" onClick={() => openEditExamModal(ex)} disabled={savingContentId === `e-${ex.id}`}>
                          <Pencil size={12} /> Editar
                        </button>
                      )}
                    </div>
                    {ex.description && <div style={{ fontSize: 13, color: "var(--ink-600)", marginTop: 4 }}>{ex.description}</div>}
                    <div style={{ fontSize: 12, color: "var(--ink-500)", marginTop: 4 }}>
                      {new Date(ex.createdAt).toLocaleDateString("es-ES")}
                      {ex.weightPercent != null ? ` · Ponderación ${ex.weightPercent}%` : ""}
                    </div>

                    {canPublishContent ? (
                      <div style={{ marginTop: 10, display: "grid", gap: 8 }}>
                        {students.map((s) => {
                          const grade = ex.grades?.find((g) => g.studentId === s.id)?.grade ?? "";
                          return (
                            <div key={s.id} style={{ display: "grid", gridTemplateColumns: "1.6fr 130px auto", gap: 8, alignItems: "center" }}>
                              <div style={{ fontSize: 13 }}>{s.fullName ?? s.email}</div>
                              <Input
                                type="number"
                                min={0}
                                max={100}
                                step={0.01}
                                defaultValue={grade}
                                placeholder="Nota"
                                onBlur={(e) => void setExamGrade(ex.id, s.id, e.target.value)}
                              />
                              <div style={{ fontSize: 12, color: "var(--ink-500)" }}>
                                {gradingExamId === `${ex.id}:${s.id}` ? "Guardando…" : ""}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    ) : (
                      <div style={{ marginTop: 10, fontSize: 14 }}>
                        Tu nota: <strong>{ex.myGrade ?? "Pendiente"}</strong>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {tab === "gestion" && canManage && (
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 20 }}>
          <div className="card">
            <h2 className="h-section" style={{ marginBottom: 10 }}>Configuración de clase</h2>
            <div className="col" style={{ gap: 14 }}>
              <Input label="Nombre de la clase" value={className} onChange={(e) => setClassName(e.target.value)} placeholder="Ej: 1º ESO A" />
              <Input label="Máximo de alumnos" type="number" min={1} max={200} value={maxStudents} onChange={(e) => setMaxStudents(Number(e.target.value) || 1)} />
              <div className="col" style={{ gap: 8 }}>
                <label style={{ fontSize: 12.5, fontWeight: 600, color: "var(--ink-800)" }}>Imagen de portada personalizada</label>
                <label
                  htmlFor="cover-upload"
                  style={{ display: "inline-flex", alignItems: "center", gap: 7, padding: "7px 14px", border: "1px solid var(--line-strong)", borderRadius: "var(--r-sm)", fontSize: 13, fontWeight: 600, color: "var(--ink-800)", cursor: "pointer", background: "var(--bg-raised)", width: "fit-content" }}
                >
                  Subir imagen
                </label>
                <input
                  id="cover-upload"
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  onChange={(e) => { const file = e.target.files?.[0]; if (file) void uploadCustomCover(file); e.currentTarget.value = ""; }}
                  style={{ display: "none" }}
                />
                <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                  <Input
                    style={{ flex: 1, minWidth: 240 }}
                    value={coverPrompt}
                    onChange={(e) => setCoverPrompt(e.target.value)}
                    placeholder="Prompt para generar portada IA"
                  />
                  <button
                    className="btn btn--secondary btn--sm"
                    onClick={() => void generateCover("prompt")}
                    disabled={updatingCover || coverPrompt.trim().length < 6}
                  >
                    {updatingCover ? "Generando..." : "Generar por prompt"}
                  </button>
                  <button
                    className="btn btn--secondary btn--sm"
                    onClick={() => void generateCover("subject_random")}
                    disabled={updatingCover}
                  >
                    {updatingCover ? "Generando..." : "Aleatoria por asignatura"}
                  </button>
                  <button
                    className="btn btn--ghost btn--sm"
                    onClick={() => void removeCustomCover()}
                    disabled={updatingCover || !imageUrl}
                  >
                    {updatingCover ? "Actualizando..." : "Quitar imagen"}
                  </button>
                </div>
                {updatingCover && <p style={{ fontSize: 12.5, color: "var(--ink-500)" }}>Procesando imagen de portada...</p>}
                {coverError && <p style={{ color: "var(--danger-500)", fontSize: 12.5 }}>{coverError}</p>}
              </div>
              <Checkbox label="Clase archivada" checked={archived} onChange={setArchived} />
              <button className="btn btn--primary" onClick={() => void saveClassSettings()} disabled={savingClass}>{savingClass ? "Guardando…" : "Guardar cambios"}</button>
            </div>
          </div>

          <div className="card">
            <h2 className="h-section" style={{ marginBottom: 10 }}>Gestión de miembros</h2>
            <div style={{ display: "grid", gridTemplateColumns: "1fr auto", gap: 8, marginBottom: 12, alignItems: "end" }}>
              <SearchSelect
                label="Usuario a añadir (profesor o alumno)"
                fetchOptions={async (q, offset) => {
                  const params = new URLSearchParams({ search: "true", q, limit: "25", offset: String(offset) });
                  const res = await fetch(`/api/organization/users?${params}`);
                  if (!res.ok) return [];
                  const data = await res.json() as { options: { value: string; label: string; sublabel?: string }[]; hasMore: boolean; nextOffset: number };
                  return {
                    options: data.options.filter((o) => !memberList.some((m) => m.id === o.value)),
                    hasMore: data.hasMore,
                    nextOffset: data.nextOffset,
                  };
                }}
                value={memberUserToAdd}
                onChange={setMemberUserToAdd}
                onSelectOption={(opt) => {
                  if (!opt) { setMemberUserToAddOption(null); return; }
                  const roleStr = opt.sublabel?.includes("Profesor") ? "teacher" : "student";
                  const email = opt.sublabel?.split("·")[0].trim() ?? "";
                  setMemberUserToAddOption({ id: opt.value, fullName: opt.label, email, role: roleStr });
                }}
                placeholder="Buscar usuario del centro"
                searchPlaceholder="Buscar por nombre o email…"
              />
              <button className="btn btn--primary btn--sm" onClick={() => void addMember()} disabled={savingMember || !memberUserToAdd} style={{ marginBottom: 1 }}>
                Añadir
              </button>
            </div>
            <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
              {memberList.map((m) => (
                <div key={m.id} className="card" style={{ padding: "8px 10px", display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                  <div style={{ fontSize: 13 }}>
                    <strong>{m.fullName ?? m.email}</strong> · {m.role === "teacher" ? "Profesor" : "Alumno"}
                  </div>
                  <button className="btn btn--ghost btn--sm" onClick={() => void removeMember(m.id)} disabled={savingMember}>
                    Quitar
                  </button>
                </div>
              ))}
            </div>
          </div>

          <div className="card" style={{ gridColumn: "1 / span 2" }}>
            <h2 className="h-section" style={{ marginBottom: 10 }}>Invitaciones</h2>
            {!creating && <button className="btn btn--primary btn--sm" onClick={() => setCreating(true)}>+ Generar código</button>}
            {creating && (
              <form onSubmit={handleCreateInvite} style={{ display: "flex", flexDirection: "column", gap: 14, marginTop: 12 }}>
                <Select label="Rol del código de invitación" value={newRole} onChange={(e) => setNewRole(e.target.value as "teacher" | "student")}>
                  <option value="student">Alumno</option>
                  <option value="teacher">Profesor</option>
                </Select>
                <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
                  <Input label="Número máximo de usos" type="number" min={1} max={200} value={maxUses} onChange={(e) => setMaxUses(Number(e.target.value) || 1)} />
                  <Input label="Días hasta expiración" type="number" min={1} max={30} value={expiresInDays} onChange={(e) => setExpiresInDays(Number(e.target.value) || 1)} />
                </div>
                <button className="btn btn--primary" disabled={loadingInvite}>{loadingInvite ? "Generando…" : "Crear código"}</button>
              </form>
            )}
            <div style={{ display: "flex", flexDirection: "column", gap: 8, marginTop: 12 }}>
              {invites.map((inv) => <InviteCard key={inv.id} invite={inv} onCopy={() => copyCode(inv.code)} copied={copiedCode === inv.code} />)}
            </div>
          </div>

          <div className="card" style={{ gridColumn: "1 / span 2" }}>
            <h2 className="h-section" style={{ marginBottom: 10 }}>Configuración del asistente</h2>
            {assistantLoading ? <AssistantSkeleton /> : (
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
                <Select label="Tono del asistente" value={assistantSettings.tone} onChange={(e) => setAssistantSettings((p) => ({ ...p, tone: e.target.value as AssistantSettings["tone"] }))}>
                  <option value="cercano">Cercano</option>
                  <option value="formal">Formal</option>
                  <option value="motivador">Motivador</option>
                </Select>
                <Select label="Profundidad de respuesta" value={assistantSettings.depth} onChange={(e) => setAssistantSettings((p) => ({ ...p, depth: e.target.value as AssistantSettings["depth"] }))}>
                  <option value="breve">Breve</option>
                  <option value="medio">Media</option>
                  <option value="detallado">Detallada</option>
                </Select>
              </div>
            )}
            <div style={{ marginTop: 10 }}>
              <button className="btn btn--primary" onClick={() => void saveAssistantSettings()} disabled={assistantSaving || assistantLoading}>{assistantSaving ? "Guardando…" : "Guardar configuración"}</button>
              {assistantMsg && <p style={{ marginTop: 8, fontSize: 12.5, color: "var(--ink-600)" }}>{assistantMsg}</p>}
            </div>
          </div>
        </div>
      )}

      {editingExam && (
        <div
          style={{
            position: "fixed",
            inset: 0,
            background: "rgba(0,0,0,0.35)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            zIndex: 80,
            padding: 16,
          }}
          onClick={(e) => {
            if (e.target === e.currentTarget) setEditingExam(null);
          }}
        >
          <div className="card" style={{ width: "100%", maxWidth: 560 }}>
            <h2 className="h-section" style={{ marginBottom: 12 }}>Editar examen</h2>
            <div style={{ display: "grid", gap: 12 }}>
              <Input
                label="Título del examen"
                value={editExamTitle}
                onChange={(e) => setEditExamTitle(e.target.value)}
                required
              />
              <Textarea
                label="Descripción breve (opcional)"
                rows={3}
                value={editExamDescription}
                onChange={(e) => setEditExamDescription(e.target.value)}
              />
              <Input
                label="Ponderación (%)"
                type="number"
                min={0}
                max={100}
                step={0.01}
                value={editExamWeight}
                onChange={(e) => setEditExamWeight(e.target.value)}
              />
            </div>
            <div style={{ display: "flex", justifyContent: "flex-end", gap: 8, marginTop: 16 }}>
              <button className="btn btn--ghost" onClick={() => setEditingExam(null)}>Cancelar</button>
              <button className="btn btn--primary" onClick={() => void saveExamEdits()} disabled={savingContentId === `e-${editingExam.id}`}>
                {savingContentId === `e-${editingExam.id}` ? "Guardando…" : "Guardar cambios"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function TaskCard({ task: t, classId, userRole }: { task: TaskRow; classId: string; userRole: string }) {
  const [hovered, setHovered] = useState(false);
  return (
    <div
      style={{
        padding: "14px 16px",
        borderRadius: "var(--r-md)",
        border: `1px solid ${hovered ? "var(--brand-400)" : "var(--line)"}`,
        background: "var(--surface-1)",
        transition: "border-color 0.15s",
      }}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
    >
      <Link href={`/clases/${classId}/tareas/${safeUuid(t.id)}`} style={{ textDecoration: "none", color: "inherit", display: "block", cursor: "pointer" }}>
        <div style={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between", gap: 8, marginBottom: 6 }}>
          <div style={{ fontSize: 14, fontWeight: 700 }}>{t.title}</div>
          <span className="badge badge--neutral" style={{ fontSize: 11, flexShrink: 0 }}>{t.points} pts</span>
        </div>
        {t.description && (
          <div style={{ fontSize: 13, color: "var(--ink-600)", marginBottom: 8, overflow: "hidden", display: "-webkit-box", WebkitLineClamp: 2, WebkitBoxOrient: "vertical" }}>
            {t.description}
          </div>
        )}
        <div style={{ display: "flex", gap: 12, flexWrap: "wrap", fontSize: 12, color: "var(--ink-500)", alignItems: "center" }}>
          {t.dueDate && (
            <span style={{ display: "flex", alignItems: "center", gap: 4 }}>
              <Clock size={11} />
              Entrega: {new Date(t.dueDate).toLocaleString("es-ES", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" })}
            </span>
          )}
          {t.hasAttachment && (
            <span style={{ display: "flex", alignItems: "center", gap: 4 }}>
              <Paperclip size={11} /> Adjunto
            </span>
          )}
          {(userRole === "teacher" || userRole === "admin") && (
            <span>{t.submissionCount ?? 0} entregas</span>
          )}
          {userRole === "student" && t.myLatestSubmissionAt && (
            <span className="badge badge--neutral" style={{ fontSize: 10 }}>Entregado</span>
          )}
          {userRole === "student" && !t.myLatestSubmissionAt && (
            <span className="badge" style={{ fontSize: 10, background: "var(--warning-50, #fffbeb)", color: "var(--warning-700, #92400e)", border: "1px solid var(--warning-200, #fde68a)" }}>Pendiente</span>
          )}
        </div>
      </Link>
    </div>
  );
}

function ContentSkeleton() {
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
      {Array.from({ length: 4 }).map((_, i) => (
        <div key={i} className="card" style={{ padding: "10px 12px" }}>
          <Skeleton className="h-4 w-56" />
          <Skeleton className="h-3 w-full" style={{ marginTop: 8 }} />
          <Skeleton className="h-3 w-4/5" style={{ marginTop: 6 }} />
          <Skeleton className="h-3 w-32" style={{ marginTop: 10 }} />
        </div>
      ))}
    </div>
  );
}

function AssistantSkeleton() {
  return (
    <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
      <Skeleton className="h-10 w-full" />
      <Skeleton className="h-10 w-full" />
      <Skeleton className="h-10 w-full" />
      <Skeleton className="h-10 w-full" />
    </div>
  );
}

function MemberRow({ member, isCurrent }: { member: Member; isCurrent: boolean }) {
  const abbr = initials(member.fullName, member.email);
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
      <div style={{ width: 32, height: 32, borderRadius: "50%", background: "var(--brand-100)", color: "var(--brand-700)", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 12, fontWeight: 700, flexShrink: 0 }}>
        {abbr}
      </div>
      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{ fontSize: 13.5, fontWeight: 500, color: "var(--ink-900)", display: "flex", gap: 6, alignItems: "center" }}>
          <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{member.fullName ?? member.email}</span>
          {isCurrent && <span className="badge badge--brand" style={{ fontSize: 10 }}>Tú</span>}
        </div>
        <div style={{ fontSize: 12, color: "var(--ink-500)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{member.email}</div>
      </div>
    </div>
  );
}

function InviteCard({ invite, onCopy, copied }: { invite: Invitation; onCopy: () => void; copied: boolean }) {
  const daysLeft = Math.ceil((new Date(invite.expiresAt).getTime() - Date.now()) / (1000 * 60 * 60 * 24));
  const pct = Math.round((invite.useCount / invite.maxUses) * 100);
  return (
    <div style={{ padding: "12px 14px", borderRadius: "var(--r-md)", border: "1px solid var(--line)", background: "var(--surface-2)" }}>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 8 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
          <span style={{ fontFamily: "var(--font-jetbrains, monospace)", fontSize: 15, fontWeight: 700, letterSpacing: "0.1em", color: "var(--ink-900)" }}>
            {invite.code}
          </span>
          <span className={`badge badge--${invite.role === "teacher" ? "brand" : "neutral"}`} style={{ fontSize: 10 }}>
            {invite.role === "teacher" ? "Profesor" : "Alumno"}
          </span>
        </div>
        <button className="btn btn--ghost" style={{ fontSize: 12, padding: "4px 10px" }} onClick={onCopy}>
          {copied ? <><Check size={12} /> Copiado</> : "Copiar"}
        </button>
      </div>
      <div style={{ fontSize: 11.5, color: "var(--ink-500)", display: "flex", gap: 12 }}>
        <span>{invite.useCount}/{invite.maxUses} usos</span>
        <span>Expira en {daysLeft}d</span>
      </div>
      {pct > 0 && (
        <div style={{ marginTop: 6, height: 3, borderRadius: 2, background: "var(--line)", overflow: "hidden" }}>
          <div style={{ width: `${pct}%`, height: "100%", background: "var(--brand-500)" }} />
        </div>
      )}
    </div>
  );
}
