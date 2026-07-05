"use client";

/**
 * AulAI — Design-system form components
 *
 * Usage examples
 *   <Input label="Título" required placeholder="…" value={v} onChange={…} />
 *   <Textarea label="Descripción" rows={5} value={v} onChange={…} />
 *   <DateTimeInput label="Fecha límite" value={v} onChange={…} />
 *   <Checkbox label="Fijar arriba" checked={v} onChange={…} />
 *   <Select label="Rol" value={v} onChange={…}><option …/></Select>
 *   <SearchSelect label="Alumno" options={…} value={v} onChange={…} />
 *   <FileUpload label="Adjunto" file={f} onChange={…} maxMb={20} />
 */

import { useState, useRef, useEffect, useId } from "react";
import { ChevronDown, Search, X, Calendar, Check, Upload, Paperclip } from "lucide-react";

// ─── Shared token helpers ────────────────────────────────────────────────────

const base: React.CSSProperties = {
  width: "100%",
  background: "var(--bg-raised)",
  border: "1px solid var(--line-strong)",
  borderRadius: "var(--r-sm)",
  padding: "9px 12px",
  fontSize: 13.5,
  color: "var(--ink-900)",
  outline: "none",
  transition: "border-color 120ms, box-shadow 120ms",
  fontFamily: "inherit",
};

function borderAndShadow(focused: boolean, hasError: boolean) {
  if (hasError && focused) return { borderColor: "var(--danger-500)", boxShadow: "0 0 0 3px color-mix(in srgb, var(--danger-500) 15%, transparent)" };
  if (hasError)            return { borderColor: "var(--danger-500)", boxShadow: "none" };
  if (focused)             return { borderColor: "var(--brand-500)", boxShadow: "0 0 0 3px var(--brand-100)" };
  return                          { borderColor: "var(--line-strong)", boxShadow: "none" };
}

// ─── Field wrapper ───────────────────────────────────────────────────────────

interface FieldProps {
  label?: string;
  hint?: string;
  error?: string | null;
  required?: boolean;
  htmlFor?: string;
  children: React.ReactNode;
}

export function Field({ label, hint, error, required, htmlFor, children }: FieldProps) {
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 5 }}>
      {label && (
        <label htmlFor={htmlFor} style={{ fontSize: 12.5, fontWeight: 600, color: "var(--ink-800)", display: "flex", alignItems: "center", gap: 3, userSelect: "none" }}>
          {label}
          {required && <span style={{ color: "var(--danger-500)", lineHeight: 1 }}>*</span>}
        </label>
      )}
      {children}
      {error
        ? <p style={{ fontSize: 12, color: "var(--danger-500)", margin: 0 }}>{error}</p>
        : hint
        ? <p style={{ fontSize: 12, color: "var(--ink-500)", margin: 0 }}>{hint}</p>
        : null}
    </div>
  );
}

// ─── Input ───────────────────────────────────────────────────────────────────

interface InputProps extends React.InputHTMLAttributes<HTMLInputElement> {
  label?: string;
  hint?: string;
  error?: string | null;
  icon?: React.ReactNode;
  iconRight?: React.ReactNode;
}

export function Input({ label, hint, error, icon, iconRight, style, onFocus, onBlur, ...props }: InputProps) {
  const uid = useId();
  const inputId = props.id ?? uid;
  const [focused, setFocused] = useState(false);

  const el = (
    <div style={{ position: "relative" }}>
      {icon && (
        <span style={{ position: "absolute", left: 10, top: "50%", transform: "translateY(-50%)", color: "var(--ink-400)", display: "flex", pointerEvents: "none", zIndex: 1 }}>
          {icon}
        </span>
      )}
      <input
        id={inputId}
        style={{ ...base, ...borderAndShadow(focused, !!error), paddingLeft: icon ? 34 : 12, paddingRight: iconRight ? 34 : 12, ...style }}
        onFocus={(e) => { setFocused(true); onFocus?.(e); }}
        onBlur={(e) => { setFocused(false); onBlur?.(e); }}
        {...props}
      />
      {iconRight && (
        <span style={{ position: "absolute", right: 10, top: "50%", transform: "translateY(-50%)", color: "var(--ink-400)", display: "flex", pointerEvents: "none" }}>
          {iconRight}
        </span>
      )}
    </div>
  );

  if (!label && !hint && !error) return el;
  return <Field label={label} hint={hint} error={error} required={props.required} htmlFor={inputId}>{el}</Field>;
}

// ─── Textarea ────────────────────────────────────────────────────────────────

interface TextareaProps extends React.TextareaHTMLAttributes<HTMLTextAreaElement> {
  label?: string;
  hint?: string;
  error?: string | null;
}

export function Textarea({ label, hint, error, style, onFocus, onBlur, ...props }: TextareaProps) {
  const uid = useId();
  const textareaId = props.id ?? uid;
  const [focused, setFocused] = useState(false);

  const el = (
    <textarea
      id={textareaId}
      style={{ ...base, ...borderAndShadow(focused, !!error), resize: "vertical", minHeight: 90, lineHeight: 1.55, ...style }}
      onFocus={(e) => { setFocused(true); onFocus?.(e); }}
      onBlur={(e) => { setFocused(false); onBlur?.(e); }}
      {...props}
    />
  );

  if (!label && !hint && !error) return el;
  return <Field label={label} hint={hint} error={error} required={props.required} htmlFor={textareaId}>{el}</Field>;
}

// ─── DateTimeInput ───────────────────────────────────────────────────────────

interface DateTimeInputProps extends Omit<React.InputHTMLAttributes<HTMLInputElement>, "type"> {
  label?: string;
  hint?: string;
  error?: string | null;
  type?: "date" | "datetime-local" | "time";
}

export function DateTimeInput({ label, hint, error, type = "datetime-local", style, onFocus, onBlur, ...props }: DateTimeInputProps) {
  const uid = useId();
  const inputId = props.id ?? uid;
  const [focused, setFocused] = useState(false);

  const el = (
    <div style={{ position: "relative" }}>
      <input
        id={inputId}
        type={type}
        style={{ ...base, ...borderAndShadow(focused, !!error), paddingRight: 36, colorScheme: "light", ...style }}
        onFocus={(e) => { setFocused(true); onFocus?.(e); }}
        onBlur={(e) => { setFocused(false); onBlur?.(e); }}
        {...props}
      />
      <Calendar size={15} style={{ position: "absolute", right: 10, top: "50%", transform: "translateY(-50%)", color: "var(--ink-400)", pointerEvents: "none" }} />
    </div>
  );

  if (!label && !hint && !error) return el;
  return <Field label={label} hint={hint} error={error} htmlFor={inputId}>{el}</Field>;
}

// ─── Checkbox ────────────────────────────────────────────────────────────────

interface CheckboxProps {
  label: string;
  hint?: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
  disabled?: boolean;
}

export function Checkbox({ label, hint, checked, onChange, disabled }: CheckboxProps) {
  const uid = useId();
  return (
    <label
      htmlFor={uid}
      style={{ display: "flex", alignItems: "flex-start", gap: 10, cursor: disabled ? "not-allowed" : "pointer", opacity: disabled ? 0.5 : 1, userSelect: "none" }}
    >
      <span style={{ position: "relative", flexShrink: 0, marginTop: 1 }}>
        <input id={uid} type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} disabled={disabled} style={{ position: "absolute", opacity: 0, width: 0, height: 0 }} />
        <span
          style={{
            display: "flex", alignItems: "center", justifyContent: "center",
            width: 18, height: 18,
            borderRadius: "var(--r-xs)",
            border: `2px solid ${checked ? "var(--brand-500)" : "var(--line-strong)"}`,
            background: checked ? "var(--brand-500)" : "var(--bg-raised)",
            transition: "all 120ms",
          }}
        >
          {checked && <Check size={11} color="white" strokeWidth={3} />}
        </span>
      </span>
      <span style={{ display: "flex", flexDirection: "column", gap: 2 }}>
        <span style={{ fontSize: 13.5, color: "var(--ink-900)", lineHeight: 1.4 }}>{label}</span>
        {hint && <span style={{ fontSize: 12, color: "var(--ink-500)" }}>{hint}</span>}
      </span>
    </label>
  );
}

// ─── Select ──────────────────────────────────────────────────────────────────

interface SelectProps extends React.SelectHTMLAttributes<HTMLSelectElement> {
  label?: string;
  hint?: string;
  error?: string | null;
  children: React.ReactNode;
}

export function Select({ label, hint, error, style, onFocus, onBlur, children, ...props }: SelectProps) {
  const uid = useId();
  const selectId = props.id ?? uid;
  const [focused, setFocused] = useState(false);

  const el = (
    <div style={{ position: "relative" }}>
      <select
        id={selectId}
        style={{ ...base, ...borderAndShadow(focused, !!error), paddingRight: 36, appearance: "none", cursor: props.disabled ? "not-allowed" : "pointer", ...style }}
        onFocus={(e) => { setFocused(true); onFocus?.(e); }}
        onBlur={(e) => { setFocused(false); onBlur?.(e); }}
        {...props}
      >
        {children}
      </select>
      <ChevronDown size={15} style={{ position: "absolute", right: 10, top: "50%", transform: "translateY(-50%)", color: "var(--ink-500)", pointerEvents: "none" }} />
    </div>
  );

  if (!label && !hint && !error) return el;
  return <Field label={label} hint={hint} error={error} required={props.required} htmlFor={selectId}>{el}</Field>;
}

// ─── SearchSelect ─────────────────────────────────────────────────────────────

export interface SearchSelectOption {
  value: string;
  label: string;
  sublabel?: string;
}

export interface FetchOptionsResult {
  options: SearchSelectOption[];
  hasMore: boolean;
  nextOffset: number;
}

interface SearchSelectProps {
  label?: string;
  hint?: string;
  error?: string | null;
  required?: boolean;
  disabled?: boolean;
  /** Static options list (small datasets). Mutually exclusive with fetchOptions. */
  options?: SearchSelectOption[];
  /**
   * Async search function for large datasets (lazy loading + infinite scroll).
   * Called with (query, offset). Return {options, hasMore, nextOffset} to enable
   * infinite scroll, or SearchSelectOption[] for a simple non-paginated result.
   */
  fetchOptions?: (query: string, offset: number) => Promise<SearchSelectOption[] | FetchOptionsResult>;
  /** Max options to render at once in static mode (default 50). Prevents DOM bloat with large lists. */
  maxVisible?: number;
  value: string;
  onChange: (value: string) => void;
  /** Called when an option is selected, with the full option object (useful for caching label/sublabel). */
  onSelectOption?: (option: SearchSelectOption | null) => void;
  placeholder?: string;
  searchPlaceholder?: string;
}

function avatarLetters(name: string) {
  return name.split(" ").map((w) => w[0]).slice(0, 2).join("").toUpperCase();
}

export function SearchSelect({
  label, hint, error, required, disabled,
  options: staticOptions, fetchOptions, maxVisible = 50,
  value, onChange, onSelectOption,
  placeholder = "Seleccionar…",
  searchPlaceholder = "Buscar…",
}: SearchSelectProps) {
  const uid = useId();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [asyncResults, setAsyncResults] = useState<SearchSelectOption[]>([]);
  const [loading, setLoading] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [hasMore, setHasMore] = useState(false);
  const [nextOffset, setNextOffset] = useState(0);
  // Cache of all options ever returned (for selected label lookup)
  const optionCache = useRef<Map<string, SearchSelectOption>>(new Map());
  const containerRef = useRef<HTMLDivElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const sentinelRef = useRef<HTMLDivElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const isAsync = !!fetchOptions;

  // For static mode: filter client-side then cap at maxVisible; for async mode: use fetched results
  const allMatchingStatic = isAsync
    ? asyncResults
    : (staticOptions ?? []).filter((o) =>
        !query ||
        o.label.toLowerCase().includes(query.toLowerCase()) ||
        o.sublabel?.toLowerCase().includes(query.toLowerCase())
      );
  const visibleOptions = isAsync ? allMatchingStatic : allMatchingStatic.slice(0, maxVisible);
  const hiddenCount = isAsync ? 0 : Math.max(0, allMatchingStatic.length - maxVisible);

  // Find selected option: check async cache first, then static options
  const selected: SearchSelectOption | null =
    value
      ? (optionCache.current.get(value) ?? staticOptions?.find((o) => o.value === value) ?? null)
      : null;

  function applyFetchResult(raw: SearchSelectOption[] | FetchOptionsResult, append: boolean) {
    const isPaged = !Array.isArray(raw) && "hasMore" in raw;
    const opts = isPaged ? raw.options : (raw as SearchSelectOption[]);
    opts.forEach((r) => optionCache.current.set(r.value, r));
    setAsyncResults((prev) => append ? [...prev, ...opts] : opts);
    setHasMore(isPaged ? raw.hasMore : false);
    setNextOffset(isPaged ? raw.nextOffset : 0);
  }

  // Async fetch with debounce (always resets to offset 0)
  function runFetch(q: string) {
    if (!fetchOptions) return;
    if (debounceRef.current) clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(async () => {
      setLoading(true);
      setHasMore(false);
      setNextOffset(0);
      try {
        const raw = await fetchOptions(q, 0);
        applyFetchResult(raw, false);
      } finally {
        setLoading(false);
      }
    }, q === "" ? 0 : 280);
  }

  // Load next page (infinite scroll)
  async function loadMore() {
    if (!fetchOptions || loadingMore || !hasMore) return;
    setLoadingMore(true);
    try {
      const raw = await fetchOptions(query, nextOffset);
      applyFetchResult(raw, true); // append
    } finally {
      setLoadingMore(false);
    }
  }

  // On open: initial fetch for async mode
  useEffect(() => {
    if (open && isAsync) runFetch(query);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  // On query change: re-fetch (async) or filter (static)
  useEffect(() => {
    if (open && isAsync) runFetch(query);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [query]);

  // IntersectionObserver for infinite scroll sentinel
  useEffect(() => {
    if (!isAsync || !open) return;
    const sentinel = sentinelRef.current;
    if (!sentinel) return;
    const obs = new IntersectionObserver((entries) => {
      if (entries[0]?.isIntersecting && hasMore && !loadingMore && !loading) {
        void loadMore();
      }
    }, { root: listRef.current, threshold: 0.1 });
    obs.observe(sentinel);
    return () => obs.disconnect();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, hasMore, loadingMore, loading, isAsync]);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false); setQuery("");
      }
    };
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") { setOpen(false); setQuery(""); } };
    document.addEventListener("mousedown", onDown);
    window.addEventListener("keydown", onKey);
    return () => { document.removeEventListener("mousedown", onDown); window.removeEventListener("keydown", onKey); };
  }, [open]);

  useEffect(() => {
    if (open) setTimeout(() => searchRef.current?.focus(), 0);
  }, [open]);

  function handleSelect(opt: SearchSelectOption) {
    optionCache.current.set(opt.value, opt);
    onChange(opt.value);
    onSelectOption?.(opt);
    setOpen(false);
    setQuery("");
  }

  function handleClear(e: React.MouseEvent) {
    e.stopPropagation();
    onChange("");
    onSelectOption?.(null);
  }

  const bs = borderAndShadow(open, !!error);

  const el = (
    <div ref={containerRef} style={{ position: "relative" }}>
      {/* Trigger */}
      <button
        id={uid}
        type="button"
        onClick={() => !disabled && setOpen((o) => !o)}
        aria-haspopup="listbox"
        aria-expanded={open}
        style={{
          ...base,
          ...bs,
          display: "flex", alignItems: "center", gap: 8,
          paddingRight: 36,
          cursor: disabled ? "not-allowed" : "pointer",
          opacity: disabled ? 0.5 : 1,
          textAlign: "left",
        }}
      >
        {selected ? (
          <span style={{ flex: 1, display: "flex", alignItems: "center", gap: 8, minWidth: 0 }}>
            <span style={{ width: 26, height: 26, borderRadius: "50%", background: "var(--brand-100)", color: "var(--brand-700)", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 10, fontWeight: 700, flexShrink: 0 }}>
              {avatarLetters(selected.label)}
            </span>
            <span style={{ flex: 1, minWidth: 0 }}>
              <span style={{ fontSize: 13.5, color: "var(--ink-900)", display: "block", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{selected.label}</span>
              {selected.sublabel && (
                <span style={{ fontSize: 11.5, color: "var(--ink-500)", display: "block", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{selected.sublabel}</span>
              )}
            </span>
          </span>
        ) : (
          <span style={{ flex: 1, color: "var(--ink-400)", fontSize: 13.5 }}>{placeholder}</span>
        )}

        <span style={{ display: "flex", alignItems: "center", gap: 4, flexShrink: 0 }}>
          {selected && (
            <span role="button" aria-label="Limpiar" onClick={handleClear}
              style={{ display: "flex", padding: 2, color: "var(--ink-400)", borderRadius: "var(--r-xs)", cursor: "pointer" }}
            >
              <X size={13} />
            </span>
          )}
          <ChevronDown size={14} style={{ color: "var(--ink-500)", transform: open ? "rotate(180deg)" : "none", transition: "transform 160ms" }} />
        </span>
      </button>

      {/* Dropdown */}
      {open && (
        <div
          style={{
            position: "absolute", top: "calc(100% + 6px)", left: 0, right: 0,
            background: "var(--bg-raised)", border: "1px solid var(--line-strong)",
            borderRadius: "var(--r-md)", boxShadow: "var(--shadow-lg)",
            zIndex: 300, overflow: "hidden", animation: "fadeIn 120ms ease-out",
          }}
        >
          {/* Search bar */}
          <div style={{ padding: "8px 8px 6px", borderBottom: "1px solid var(--line)" }}>
            <div style={{ position: "relative" }}>
              <Search size={14} style={{ position: "absolute", left: 9, top: "50%", transform: "translateY(-50%)", color: "var(--ink-400)", pointerEvents: "none" }} />
              <input
                ref={searchRef}
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={searchPlaceholder}
                style={{ width: "100%", background: "var(--bg-sunken)", border: "1px solid var(--line)", borderRadius: "var(--r-sm)", padding: "7px 10px 7px 30px", fontSize: 13, color: "var(--ink-900)", outline: "none", fontFamily: "inherit" }}
              />
              {loading && (
                <span style={{ position: "absolute", right: 9, top: "50%", transform: "translateY(-50%)", width: 12, height: 12, borderRadius: "50%", border: "2px solid var(--line-strong)", borderTopColor: "var(--brand-500)", animation: "spin 0.7s linear infinite", display: "inline-block" }} />
              )}
            </div>
          </div>

          {/* Options */}
          <div ref={listRef} style={{ maxHeight: 260, overflowY: "auto", padding: "4px" }} role="listbox">
            {!loading && visibleOptions.length === 0 ? (
              <div style={{ padding: "16px 12px", textAlign: "center", fontSize: 13, color: "var(--ink-500)" }}>
                {query ? "Sin resultados" : (isAsync ? "Escribe para buscar…" : "Sin opciones")}
              </div>
            ) : (
              <>
              {visibleOptions.map((opt) => {
                const isSelected = opt.value === value;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    role="option"
                    aria-selected={isSelected}
                    onClick={() => handleSelect(opt)}
                    style={{ width: "100%", display: "flex", alignItems: "center", gap: 10, padding: "8px 10px", borderRadius: "var(--r-sm)", background: isSelected ? "var(--brand-50)" : "none", border: "none", cursor: "pointer", textAlign: "left", transition: "background 80ms" }}
                  >
                    <span style={{ width: 30, height: 30, borderRadius: "50%", background: isSelected ? "var(--brand-200)" : "var(--ink-100)", color: isSelected ? "var(--brand-700)" : "var(--ink-700)", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 11, fontWeight: 700, flexShrink: 0 }}>
                      {avatarLetters(opt.label)}
                    </span>
                    <span style={{ flex: 1, minWidth: 0 }}>
                      <span style={{ fontSize: 13.5, color: "var(--ink-900)", display: "block", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", fontWeight: isSelected ? 600 : 400 }}>{opt.label}</span>
                      {opt.sublabel && (
                        <span style={{ fontSize: 11.5, color: "var(--ink-500)", display: "block", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{opt.sublabel}</span>
                      )}
                    </span>
                    {isSelected && <Check size={14} style={{ color: "var(--brand-600)", flexShrink: 0 }} />}
                  </button>
                );
              })}
              {/* Infinite scroll sentinel (async mode) */}
              {isAsync && (
                <div ref={sentinelRef} style={{ height: 4 }} aria-hidden />
              )}
              {loadingMore && (
                <div style={{ padding: "8px 12px", textAlign: "center" }}>
                  <span style={{ display: "inline-block", width: 14, height: 14, borderRadius: "50%", border: "2px solid var(--line-strong)", borderTopColor: "var(--brand-500)", animation: "spin 0.7s linear infinite" }} />
                </div>
              )}
              {hiddenCount > 0 && (
                <div style={{ padding: "8px 12px", fontSize: 12, color: "var(--ink-500)", textAlign: "center", borderTop: "1px solid var(--line)" }}>
                  {hiddenCount} más · escribe para filtrar
                </div>
              )}
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );

  if (!label && !hint && !error) return el;
  return <Field label={label} hint={hint} error={error} required={required} htmlFor={uid}>{el}</Field>;
}

// ─── FileUpload ───────────────────────────────────────────────────────────────

interface FileUploadProps {
  file: File | null;
  onChange: (file: File | null) => void;
  accept?: string;
  maxMb?: number;
  label?: string;
  hint?: string;
  error?: string | null;
}

export function FileUpload({ file, onChange, accept, maxMb = 20, label, hint, error }: FileUploadProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);

  function handleFile(f: File | null) {
    if (!f) { onChange(null); return; }
    if (f.size > maxMb * 1024 * 1024) return;
    onChange(f);
  }

  const el = (
    <>
      {file ? (
        <div style={{ display: "flex", alignItems: "center", gap: 10, padding: "10px 14px", background: "var(--brand-50)", border: "1px solid var(--brand-200)", borderRadius: "var(--r-md)" }}>
          <Paperclip size={15} style={{ color: "var(--brand-600)", flexShrink: 0 }} />
          <span style={{ flex: 1, fontSize: 13.5, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", color: "var(--ink-900)" }}>{file.name}</span>
          <span style={{ fontSize: 12, color: "var(--ink-500)", flexShrink: 0 }}>({(file.size / 1024 / 1024).toFixed(1)} MB)</span>
          <button
            type="button"
            onClick={() => { onChange(null); if (inputRef.current) inputRef.current.value = ""; }}
            style={{ display: "flex", background: "none", border: "none", cursor: "pointer", color: "var(--ink-500)", padding: 2, borderRadius: "var(--r-xs)" }}
          >
            <X size={15} />
          </button>
        </div>
      ) : (
        <button
          type="button"
          onClick={() => inputRef.current?.click()}
          onDragOver={(e) => { e.preventDefault(); setDragging(true); }}
          onDragLeave={() => setDragging(false)}
          onDrop={(e) => { e.preventDefault(); setDragging(false); handleFile(e.dataTransfer.files[0] ?? null); }}
          style={{
            width: "100%", display: "flex", flexDirection: "column", alignItems: "center", gap: 8,
            padding: "20px 16px",
            border: `2px dashed ${dragging ? "var(--brand-400)" : error ? "var(--danger-500)" : "var(--line-strong)"}`,
            borderRadius: "var(--r-md)",
            background: dragging ? "var(--brand-50)" : "none",
            cursor: "pointer", transition: "all 120ms",
          }}
        >
          <Upload size={20} style={{ color: dragging ? "var(--brand-600)" : "var(--ink-400)" }} />
          <span style={{ fontSize: 13, color: "var(--ink-600)", textAlign: "center" }}>
            Arrastra un archivo o <span style={{ color: "var(--brand-600)", fontWeight: 600 }}>haz clic para adjuntar</span>
          </span>
          <span style={{ fontSize: 11.5, color: "var(--ink-400)" }}>
            {accept ? accept.replace(/\./g, "").toUpperCase().replace(/,/g, " · ") : "Cualquier formato"} · Máx. {maxMb} MB
          </span>
        </button>
      )}
      <input
        ref={inputRef}
        type="file"
        accept={accept}
        style={{ display: "none" }}
        onChange={(e) => handleFile(e.target.files?.[0] ?? null)}
      />
    </>
  );

  if (!label && !hint && !error) return el;
  return <Field label={label} hint={hint} error={error}>{el}</Field>;
}
