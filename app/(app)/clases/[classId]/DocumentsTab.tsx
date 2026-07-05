"use client";

import { useState, useRef, useCallback, useEffect } from "react";
import { FileText, FileType, AlignLeft, FileCode, Upload, Loader2, BookOpen, RotateCw, Trash2 } from "lucide-react";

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

const FILE_ICON_COMPONENTS: Record<string, React.ElementType> = {
  pdf: FileText,
  docx: FileType,
  txt: AlignLeft,
  md: FileCode,
};

const STATUS_LABEL: Record<string, string> = {
  pending: "En cola",
  processing: "Procesando…",
  ready: "Listo",
  error: "Error",
};

const STATUS_BADGE: Record<string, string> = {
  pending: "badge--neutral",
  processing: "badge--warning",
  ready: "badge--success",
  error: "badge--danger",
};

interface Props {
  classId: string;
  initialDocs: DocRow[];
  canUpload: boolean;
}

export function DocumentsTab({ classId, initialDocs, canUpload }: Props) {
  const [docs, setDocs] = useState<DocRow[]>(initialDocs);
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [dragOver, setDragOver] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  async function uploadFiles(files: File[]) {
    if (files.length === 0) return;
    setUploading(true);
    setUploadError(null);
    const errors: string[] = [];

    for (const file of files) {
      try {
        const fd = new FormData();
        fd.append("file", file);
        const res = await fetch(`/api/classes/${classId}/documents`, {
          method: "POST",
          body: fd,
        });
        const data = await res.json();
        if (!res.ok) {
          errors.push(`${file.name}: ${data.error ?? "Error al subir el archivo"}`);
          continue;
        }
        setDocs(prev => [{
          id: data.id,
          title: data.title,
          fileType: data.fileType,
          processingStatus: "pending",
          chunksCount: null,
          errorMessage: null,
          createdAt: new Date().toISOString(),
          uploaderName: null,
          uploaderEmail: null,
        }, ...prev]);
      } catch {
        errors.push(`${file.name}: Error de conexión`);
      }
    }

    if (errors.length > 0) {
      setUploadError(errors.join(" | "));
    }
    setUploading(false);
  }

  async function deleteDocument(documentId: string) {
    if (!confirm("¿Eliminar este documento? También se eliminará del índice de búsqueda.")) return;
    try {
      const res = await fetch(`/api/classes/${classId}/documents/${documentId}`, {
        method: "DELETE",
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        setUploadError(data.error ?? "No se pudo eliminar el documento");
        return;
      }
      setDocs((prev) => prev.filter((d) => d.id !== documentId));
    } catch {
      setUploadError("Error de conexión al eliminar el documento");
    }
  }

  function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const files = Array.from(e.target.files ?? []);
    if (files.length > 0) void uploadFiles(files);
    e.target.value = "";
  }

  const handleDrop = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    setDragOver(false);
    const files = Array.from(e.dataTransfer.files ?? []);
    if (files.length > 0) void uploadFiles(files);
  }, [classId]);

  function handleDragOver(e: React.DragEvent) {
    e.preventDefault();
    setDragOver(true);
  }

  const refreshDocs = useCallback(async () => {
    try {
      const res = await fetch(`/api/classes/${classId}/documents`);
      if (!res.ok) return;
      const data: DocRow[] = await res.json();
      setDocs(data);
    } catch {
      // ignore transient polling errors
    }
  }, [classId]);

  useEffect(() => {
    const hasPending = docs.some(
      (d) => d.processingStatus === "pending" || d.processingStatus === "processing"
    );
    if (!hasPending) return;

    const interval = setInterval(() => {
      void refreshDocs();
    }, 4000);

    return () => clearInterval(interval);
  }, [docs, refreshDocs]);

  return (
    <div>
      {/* Upload zone */}
      {canUpload && (
        <div
          onDrop={handleDrop}
          onDragOver={handleDragOver}
          onDragLeave={() => setDragOver(false)}
          onClick={() => fileInputRef.current?.click()}
          style={{
            border: `2px dashed ${dragOver ? "var(--brand-500)" : "var(--line-strong)"}`,
            borderRadius: "var(--r-lg)",
            padding: "28px 20px",
            textAlign: "center",
            cursor: "pointer",
            background: dragOver ? "var(--brand-50)" : "var(--bg-sunken)",
            marginBottom: 24,
            transition: "all 150ms",
          }}
        >
          <input
            ref={fileInputRef}
            type="file"
            accept=".pdf,.docx,.txt,.md"
            multiple
            style={{ display: "none" }}
            onChange={handleFileChange}
          />
          {uploading ? (
            <div>
              <div style={{ display: "flex", justifyContent: "center", marginBottom: 8 }}>
                <Loader2 size={28} style={{ color: "var(--brand-500)", animation: "spin 1s linear infinite" }} />
              </div>
              <p style={{ color: "var(--ink-700)", fontSize: 13 }}>Subiendo archivo…</p>
            </div>
          ) : (
            <div>
              <div style={{ display: "flex", justifyContent: "center", marginBottom: 8 }}>
                <Upload size={28} style={{ color: "var(--ink-400)" }} />
              </div>
              <p style={{ color: "var(--ink-700)", fontSize: 13, fontWeight: 600 }}>
                Arrastra un archivo o haz clic para seleccionar
              </p>
              <p className="text-muted" style={{ fontSize: 12, marginTop: 4 }}>
                PDF, DOCX, TXT o MD · Máx. 50 MB
              </p>
            </div>
          )}
        </div>
      )}

      {uploadError && (
        <div style={{
          background: "var(--danger-50)", color: "var(--danger-500)",
          border: "1px solid #fecaca", borderRadius: 8,
          padding: "10px 14px", fontSize: 13, marginBottom: 16,
        }}>
          {uploadError}
        </div>
      )}

      {/* Document list */}
      {docs.length === 0 ? (
        <div style={{ textAlign: "center", padding: "48px 0" }}>
          <div style={{ display: "flex", justifyContent: "center", marginBottom: 12 }}>
            <BookOpen size={36} style={{ color: "var(--ink-300)" }} />
          </div>
          <p className="text-muted" style={{ fontSize: 13 }}>
            {canUpload
              ? "Sube el primer documento para que el asistente pueda responder preguntas sobre él."
              : "El profesor aún no ha subido documentos a esta clase."}
          </p>
        </div>
      ) : (
        <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
          {docs.map(doc => (
            <DocRow
              key={doc.id}
              doc={doc}
              canDelete={canUpload}
              onDelete={() => void deleteDocument(doc.id)}
            />
          ))}
        </div>
      )}
    </div>
  );
}

function DocRow({
  doc,
  canDelete,
  onDelete,
}: {
  doc: DocRow;
  canDelete: boolean;
  onDelete: () => void;
}) {
  const isPending = doc.processingStatus === "pending" || doc.processingStatus === "processing";

  return (
    <div style={{
      display: "flex", alignItems: "center", gap: 12,
      padding: "14px 16px",
      borderRadius: "var(--r-md)",
      border: "1px solid var(--line)",
      background: "var(--bg-raised)",
    }}>
      <span style={{ flexShrink: 0, color: "var(--ink-400)" }}>
        {(() => { const Icon = FILE_ICON_COMPONENTS[doc.fileType] ?? FileText; return <Icon size={22} />; })()}
      </span>

      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{ fontSize: 13.5, fontWeight: 600, color: "var(--ink-900)", display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
          <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
            {doc.title}
          </span>
          <span className={`badge ${STATUS_BADGE[doc.processingStatus]}`} style={{ fontSize: 10.5 }}>
            {isPending && <RotateCw size={10} style={{ marginRight: 3, display: "inline" }} />}
            {STATUS_LABEL[doc.processingStatus]}
          </span>
        </div>

        <div style={{ fontSize: 12, color: "var(--ink-500)", marginTop: 3, display: "flex", gap: 12, flexWrap: "wrap" }}>
          {doc.processingStatus === "ready" && doc.chunksCount !== null && (
            <span>{doc.chunksCount} fragmentos indexados</span>
          )}
          {doc.processingStatus === "error" && doc.errorMessage && (
            <span style={{ color: "var(--danger-500)" }}>{doc.errorMessage}</span>
          )}
          <span>{new Date(doc.createdAt).toLocaleDateString("es-ES", { day: "2-digit", month: "short", year: "numeric" })}</span>
          {(doc.uploaderName || doc.uploaderEmail) && (
            <span>por {doc.uploaderName ?? doc.uploaderEmail}</span>
          )}
        </div>
      </div>

      <span style={{ fontSize: 11, color: "var(--ink-400)", textTransform: "uppercase", fontWeight: 600 }}>
        {doc.fileType}
      </span>
      {canDelete && (
        <button
          type="button"
          className="btn btn--ghost"
          onClick={onDelete}
          style={{ padding: "6px 8px" }}
          title="Eliminar documento"
        >
          <Trash2 size={14} />
        </button>
      )}
    </div>
  );
}
