import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getAuthUser } from "@/lib/supabase/server";
import { getOpenAIClient, CHAT_DEPLOYMENT } from "@/lib/azure/openai";

const schema = z.object({
  className: z.string().min(2).max(100),
});

function extractPattern(raw: string): 1 | 2 | 3 | 4 {
  const m = raw.match(/[1-4]/);
  if (!m) return 1;
  const n = Number(m[0]);
  if (n >= 1 && n <= 4) return n as 1 | 2 | 3 | 4;
  return 1;
}

export async function POST(req: NextRequest) {
  const user = await getAuthUser();
  if (!user) return NextResponse.json({ error: "No autorizado" }, { status: 401 });
  if (user.role === "student") return NextResponse.json({ error: "Sin permisos" }, { status: 403 });

  const body = await req.json().catch(() => null);
  const parsed = schema.safeParse(body);
  if (!parsed.success) return NextResponse.json({ error: "Datos inválidos" }, { status: 400 });

  try {
    const client = getOpenAIClient();
    const completion = await client.chat.completions.create({
      model: CHAT_DEPLOYMENT,
      temperature: 0,
      max_tokens: 4,
      messages: [
        {
          role: "system",
          content:
            "Eres un selector de banner para clases. Responde solo con un número del 1 al 4.\n" +
            "1 = elegante/nocturno, 2 = natural/calmado, 3 = creativo/dinámico, 4 = cálido/intenso.",
        },
        {
          role: "user",
          content: `Clase: "${parsed.data.className}". Elige el banner más adecuado (1-4).`,
        },
      ],
    });

    const text = completion.choices[0]?.message?.content ?? "";
    const coverPattern = extractPattern(text);
    return NextResponse.json({ coverPattern });
  } catch {
    // Fallback deterministic if model call fails
    const hash = Array.from(parsed.data.className).reduce((a, ch) => a + ch.charCodeAt(0), 0);
    const coverPattern = ((hash % 4) + 1) as 1 | 2 | 3 | 4;
    return NextResponse.json({ coverPattern });
  }
}
