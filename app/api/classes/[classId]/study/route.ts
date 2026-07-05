import { NextRequest, NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import { getAuthUser } from "@/lib/supabase/server";
import { db } from "@/lib/db";
import { classes as classesTable, classMembersTable, analyticsEvents } from "@/lib/db/schema";
import { getOpenAIClient, CHAT_DEPLOYMENT, EMBEDDING_DEPLOYMENT } from "@/lib/azure/openai";
import { searchInClass } from "@/lib/azure/search";
import {
  buildModeInstruction,
  buildSettingsInstruction,
  coerceAssistantSettings,
  DEFAULT_ASSISTANT_SETTINGS,
  StudyMode,
} from "@/lib/ai/assistantConfig";
import { classAiSettings } from "@/lib/db/schema";

async function verifyClassMembership(classId: string, userId: string, orgId: string) {
  const cls = await db.query.classes.findFirst({
    where: eq(classesTable.id, classId),
    with: { subject: { columns: { organizationId: true, name: true } } },
  });
  if (!cls || cls.subject.organizationId !== orgId) return null;
  const membership = await db.query.classMembers.findFirst({
    where: and(eq(classMembersTable.classId, classId), eq(classMembersTable.userId, userId)),
  });
  return membership ? cls : null;
}

function schemaByMode(mode: StudyMode) {
  switch (mode) {
    case "flashcards":
      return `{"title":"string","cards":[{"front":"string","back":"string"}]}`;
    case "quiz":
      return `{"title":"string","questions":[{"question":"string","options":["A","B","C","D"],"correctIndex":0,"explanation":"string"}]}`;
    case "practice":
      return `{"title":"string","exercises":[{"prompt":"string","hint":"string","solution":"string"}]}`;
    case "guided_study":
      return `{"title":"string","blocks":[{"heading":"string","content":"string","checkpoint":"string"}]}`;
    case "summary":
      return `{"title":"string","keyIdeas":["string"],"keyTerms":[{"term":"string","definition":"string"}],"studyPlan":["string"]}`;
    case "tutor":
    default:
      return `{"title":"string","answer":"string"}`;
  }
}

function outputItemsForMode(mode: StudyMode, data: any): number {
  if (mode === "flashcards") return Array.isArray(data?.cards) ? data.cards.length : 0;
  if (mode === "quiz") return Array.isArray(data?.questions) ? data.questions.length : 0;
  if (mode === "practice") return Array.isArray(data?.exercises) ? data.exercises.length : 0;
  if (mode === "guided_study") return Array.isArray(data?.blocks) ? data.blocks.length : 0;
  if (mode === "summary") return Array.isArray(data?.keyIdeas) ? data.keyIdeas.length : 0;
  return 1;
}

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ classId: string }> }
) {
  const user = await getAuthUser();
  if (!user) return NextResponse.json({ error: "No autorizado" }, { status: 401 });

  const { classId } = await params;
  const cls = await verifyClassMembership(classId, user.id, user.organizationId ?? "");
  if (!cls) return NextResponse.json({ error: "Clase no encontrada" }, { status: 404 });

  const body = await req.json().catch(() => null);
  const mode = (body?.mode as StudyMode) ?? "tutor";
  const prompt = String(body?.prompt ?? "").trim();
  if (!prompt) return NextResponse.json({ error: "Prompt vacío" }, { status: 400 });

  const openai = getOpenAIClient();

  let queryVector: number[] | null = null;
  try {
    const embeddingResp = await openai.embeddings.create({
      model: EMBEDDING_DEPLOYMENT,
      input: prompt,
    });
    queryVector = embeddingResp.data[0].embedding;
  } catch {
    // proceed without retrieval context
  }

  let chunks: Awaited<ReturnType<typeof searchInClass>> = [];
  if (queryVector) {
    try {
      chunks = await searchInClass(classId, prompt, queryVector, 8);
    } catch {
      // ignore retrieval failure
    }
  }

  const contextBlock =
    chunks.length > 0
      ? chunks.map((c, i) => `[${i + 1}] ${c.content ?? ""}`).join("\n\n---\n\n")
      : "No se encontraron fragmentos relevantes en los documentos de la clase.";

  let settings = DEFAULT_ASSISTANT_SETTINGS;
  try {
    const cfg = await db.query.classAiSettings.findFirst({
      where: eq(classAiSettings.classId, classId),
    });
    settings = coerceAssistantSettings(cfg?.config);
  } catch {
    // defaults
  }

  const modeInstruction = buildModeInstruction(mode);
  const settingsInstruction = buildSettingsInstruction(settings);
  const jsonSchema = schemaByMode(mode);

  const systemPrompt = `Eres el asistente educativo de AulAI para "${cls.subject.name}".
Usa EXCLUSIVAMENTE los documentos de esta clase. Si falta contexto, dilo.
Responde en español.

Configuración del profesor:
${settingsInstruction}

Modo solicitado:
${modeInstruction}

Devuelve SOLO JSON válido, sin markdown, sin texto fuera del JSON.
Esquema JSON requerido:
${jsonSchema}

Contexto documental:
${contextBlock}`;

  try {
    const resp = await openai.chat.completions.create({
      model: CHAT_DEPLOYMENT,
      temperature: 0.2,
      max_tokens: 1800,
      messages: [
        { role: "system", content: systemPrompt },
        { role: "user", content: prompt },
      ],
    });
    const raw = resp.choices[0]?.message?.content ?? "{}";
    const start = raw.indexOf("{");
    const end = raw.lastIndexOf("}");
    const parsed = JSON.parse(start >= 0 && end > start ? raw.slice(start, end + 1) : raw);

    if (user.organizationId) {
      await db.insert(analyticsEvents).values({
        organizationId: user.organizationId,
        classId,
        userId: user.id,
        eventType: "study_mode_generation",
        mode,
        promptChars: prompt.length,
        outputItems: outputItemsForMode(mode, parsed),
        metadata: {
          subjectName: cls.subject.name,
        },
      });
    }

    return NextResponse.json({ mode, data: parsed });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Error IA";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
