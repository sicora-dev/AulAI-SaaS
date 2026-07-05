export type AssistantTone = "cercano" | "formal" | "motivador";
export type AssistantVoice = "docente" | "coach" | "socratico";
export type AssistantStyle = "claro" | "tecnico" | "ameno";
export type AssistantDepth = "breve" | "medio" | "detallado";
export type AssistantDifficulty = "basico" | "intermedio" | "avanzado";
export type AssistantFormat = "libre" | "pasos" | "resumen";

export type StudyMode =
  | "tutor"
  | "guided_study"
  | "practice"
  | "quiz"
  | "flashcards"
  | "summary";

export interface AssistantSettings {
  tone: AssistantTone;
  voice: AssistantVoice;
  style: AssistantStyle;
  depth: AssistantDepth;
  difficulty: AssistantDifficulty;
  format: AssistantFormat;
  includeExamples: boolean;
  includeChecklist: boolean;
  strictGrounding: boolean;
  allowHints: boolean;
}

export const DEFAULT_ASSISTANT_SETTINGS: AssistantSettings = {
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

export function coerceAssistantSettings(input: unknown): AssistantSettings {
  const s = (input ?? {}) as Partial<AssistantSettings>;
  const tone: AssistantTone =
    s.tone === "formal" || s.tone === "motivador" || s.tone === "cercano"
      ? s.tone
      : DEFAULT_ASSISTANT_SETTINGS.tone;
  const voice: AssistantVoice =
    s.voice === "coach" || s.voice === "socratico" || s.voice === "docente"
      ? s.voice
      : DEFAULT_ASSISTANT_SETTINGS.voice;
  const style: AssistantStyle =
    s.style === "tecnico" || s.style === "ameno" || s.style === "claro"
      ? s.style
      : DEFAULT_ASSISTANT_SETTINGS.style;
  const depth: AssistantDepth =
    s.depth === "breve" || s.depth === "detallado" || s.depth === "medio"
      ? s.depth
      : DEFAULT_ASSISTANT_SETTINGS.depth;
  const difficulty: AssistantDifficulty =
    s.difficulty === "basico" || s.difficulty === "avanzado" || s.difficulty === "intermedio"
      ? s.difficulty
      : DEFAULT_ASSISTANT_SETTINGS.difficulty;
  const format: AssistantFormat =
    s.format === "pasos" || s.format === "resumen" || s.format === "libre"
      ? s.format
      : DEFAULT_ASSISTANT_SETTINGS.format;
  return {
    tone,
    voice,
    style,
    depth,
    difficulty,
    format,
    includeExamples: typeof s.includeExamples === "boolean" ? s.includeExamples : DEFAULT_ASSISTANT_SETTINGS.includeExamples,
    includeChecklist: typeof s.includeChecklist === "boolean" ? s.includeChecklist : DEFAULT_ASSISTANT_SETTINGS.includeChecklist,
    strictGrounding: typeof s.strictGrounding === "boolean" ? s.strictGrounding : DEFAULT_ASSISTANT_SETTINGS.strictGrounding,
    allowHints: typeof s.allowHints === "boolean" ? s.allowHints : DEFAULT_ASSISTANT_SETTINGS.allowHints,
  };
}

export function buildModeInstruction(mode: StudyMode): string {
  switch (mode) {
    case "guided_study":
      return "Modo estudio guiado: divide la explicación en bloques cortos y comprueba comprensión al final de cada bloque.";
    case "practice":
      return "Modo ejercicios: propone 3-5 ejercicios progresivos y al final da soluciones explicadas.";
    case "quiz":
      return "Modo test: genera un test tipo opción múltiple (A/B/C/D), luego ofrece corrección y explicación.";
    case "flashcards":
      return "Modo flashcards: devuelve tarjetas en formato 'Pregunta | Respuesta corta' para memorizar.";
    case "summary":
      return "Modo resumen: sintetiza en esquema con ideas clave, fórmulas y posibles trampas.";
    case "tutor":
    default:
      return "Modo tutor: respuesta conversacional y pedagógica normal.";
  }
}

export function buildSettingsInstruction(settings: AssistantSettings): string {
  const parts: string[] = [];
  parts.push(`Tono: ${settings.tone}.`);
  parts.push(`Voz docente: ${settings.voice}.`);
  parts.push(`Estilo de redacción: ${settings.style}.`);
  parts.push(`Profundidad: ${settings.depth}.`);
  parts.push(`Nivel objetivo del alumno: ${settings.difficulty}.`);

  if (settings.format === "pasos") parts.push("Formato: respuesta en pasos numerados.");
  if (settings.format === "resumen") parts.push("Formato: respuesta en resumen estructurado.");
  if (settings.includeExamples) parts.push("Incluye ejemplos concretos cuando sea útil.");
  if (settings.includeChecklist) parts.push("Termina con checklist breve de estudio.");
  if (!settings.allowHints) parts.push("No des pistas incompletas; da explicaciones completas.");
  if (settings.strictGrounding) parts.push("No inventes nada fuera de los documentos; si falta contexto, dilo explícitamente.");

  return parts.join(" ");
}
