import { NextRequest } from "next/server";
import { getAuthUser } from "@/lib/supabase/server";
import { db } from "@/lib/db";
import {
  conversations,
  messages,
  classes as classesTable,
  classMembersTable,
  analyticsEvents,
} from "@/lib/db/schema";
import { eq, and } from "drizzle-orm";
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

// ─── Helpers ─────────────────────────────────────────────────────────────────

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

function buildSSEMessage(event: string, data: unknown): string {
  return `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`;
}

// ─── POST /api/classes/[classId]/chat ────────────────────────────────────────
// Body: { conversationId?: string; question: string }
// Streams: event:sources (chunk metadata), event:delta (text tokens), event:done

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ classId: string }> }
) {
  const user = await getAuthUser();
  if (!user) return new Response("No autorizado", { status: 401 });

  const { classId } = await params;
  const cls = await verifyClassMembership(classId, user.id, user.organizationId ?? "");
  if (!cls) return new Response("No encontrado", { status: 404 });

  let body: { conversationId?: string; question: string; mode?: StudyMode };
  try {
    body = await req.json();
  } catch {
    return new Response("JSON inválido", { status: 400 });
  }

  const question = (body.question ?? "").trim();
  if (!question || question.length > 2000) {
    return new Response("Pregunta inválida", { status: 400 });
  }
  const mode: StudyMode = body.mode ?? "tutor";

  // ── Resolve or create conversation ──────────────────────────────────────────
  let convId = body.conversationId;
  if (convId) {
    const existing = await db.query.conversations.findFirst({
      where: and(
        eq(conversations.id, convId),
        eq(conversations.studentId, user.id),
        eq(conversations.classId, classId)
      ),
      columns: { id: true },
    });
    if (!existing) return new Response("Conversación no encontrada", { status: 404 });
  } else {
    const [newConv] = await db
      .insert(conversations)
      .values({ studentId: user.id, classId, title: question.slice(0, 60) })
      .returning({ id: conversations.id });
    convId = newConv.id;
  }

  // ── Save user message ───────────────────────────────────────────────────────
  const [userMsg] = await db
    .insert(messages)
    .values({ conversationId: convId, role: "user", content: question })
    .returning({ id: messages.id });

  if (user.organizationId) {
    await db.insert(analyticsEvents).values({
      organizationId: user.organizationId,
      classId,
      userId: user.id,
      eventType: "tutor_message",
      mode,
      promptChars: question.length,
      outputItems: 1,
      metadata: { conversationId: convId },
    });
  }

  // ── Stream response ─────────────────────────────────────────────────────────
  const openai = getOpenAIClient();

  const stream = new ReadableStream({
    async start(controller) {
      const enc = new TextEncoder();
      const send = (event: string, data: unknown) =>
        controller.enqueue(enc.encode(buildSSEMessage(event, data)));

      try {
        // 1. Embed the question
        let queryVector: number[] | null = null;
        try {
          const embeddingResp = await openai.embeddings.create({
            model: EMBEDDING_DEPLOYMENT,
            input: question,
          });
          queryVector = embeddingResp.data[0].embedding;
        } catch (embeddingError) {
          // Keep chat operational even if embeddings deployment is misconfigured.
          send("sources", {
            conversationId: convId,
            sources: [],
            warning: `Embeddings no disponibles (${EMBEDDING_DEPLOYMENT}).`,
          });
          console.error("[chat_embedding_error]", {
            classId,
            conversationId: convId,
            deployment: EMBEDDING_DEPLOYMENT,
            raw: embeddingError,
          });
        }

        // 2. Hybrid search (vector + keyword + semantic)
        let chunks: Awaited<ReturnType<typeof searchInClass>> = [];
        if (queryVector) {
          try {
            chunks = await searchInClass(classId, question, queryVector, 6);
          } catch {
            // AI Search may not be configured in dev — continue without context
          }
        }

        // 3. Send source cards immediately so UI can render them before text
        const sources = chunks.map((c, i) => ({
          index: i + 1,
          chunkId: c.id,
          documentId: c.document_id,
          content: (c.content ?? "").slice(0, 280),
          page: c.page,
          sectionTitle: c.section_title,
        }));
        send("sources", { conversationId: convId, sources });

        // 4. Build system prompt
        const subjectName = (cls as any).subject?.name ?? "la asignatura";
        const contextBlock =
          chunks.length > 0
            ? chunks
                .map((c, i) => `[${i + 1}] ${c.content ?? ""}`)
                .join("\n\n---\n\n")
            : "No se encontraron fragmentos relevantes en los documentos de la clase.";

        const systemPrompt = `Eres el asistente educativo de AulAI, especializado en la asignatura "${subjectName}".
Tu conocimiento está **aislado exclusivamente** a los documentos de esta clase — no uses conocimiento externo.
Responde siempre en español, de forma clara y pedagógica.
Cuando cites información de los fragmentos, referencia el número entre corchetes (ej. [1], [2]).
Si la respuesta no está en los fragmentos, dilo honestamente y sugiere al alumno preguntar al profesor.

## Fragmentos de los documentos de la clase:
${contextBlock}`;

        let settings = DEFAULT_ASSISTANT_SETTINGS;
        try {
          const cfg = await db.query.classAiSettings.findFirst({
            where: eq(classAiSettings.classId, classId),
          });
          settings = coerceAssistantSettings(cfg?.config);
        } catch {
          // keep defaults if settings table not available
        }

        const modeInstruction = buildModeInstruction(mode);
        const settingsInstruction = buildSettingsInstruction(settings);
        const finalSystemPrompt = `${systemPrompt}

## Configuración pedagógica (profesor)
${settingsInstruction}

## Modo de trabajo (alumno)
${modeInstruction}`;

        // 5. Stream gpt-4o response
        const chatStream = await openai.chat.completions.create({
          model: CHAT_DEPLOYMENT,
          messages: [
            { role: "system", content: finalSystemPrompt },
            { role: "user", content: question },
          ],
          stream: true,
          max_tokens: 1024,
          temperature: 0.3,
        });

        let fullContent = "";
        for await (const chunk of chatStream) {
          const delta = chunk.choices[0]?.delta?.content ?? "";
          if (delta) {
            fullContent += delta;
            send("delta", { text: delta });
          }
        }

        if (!fullContent.trim()) {
          fullContent = "No he podido generar una respuesta en este momento. Inténtalo de nuevo.";
        }

        // 6. Save assistant message
        const [assistantMsg] = await db
          .insert(messages)
          .values({
            conversationId: convId,
            role: "assistant",
            content: fullContent,
            citedChunkIds: sources.map(s => s.chunkId).filter(Boolean) as string[],
          })
          .returning({ id: messages.id });

        send("done", {
          conversationId: convId,
          messageId: assistantMsg.id,
          userMessageId: userMsg.id,
        });
      } catch (err) {
        const message = err instanceof Error ? err.message : "Error interno";
        console.error("[chat_stream_error]", {
          classId,
          conversationId: convId,
          userId: user.id,
          message,
          raw: err,
        });
        send("error", { message });
      } finally {
        controller.close();
      }
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-cache",
      Connection: "keep-alive",
      "X-Accel-Buffering": "no",
    },
  });
}
