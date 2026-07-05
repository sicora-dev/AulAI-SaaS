/**
 * Seed académico realista para AulAI (colegio completo)
 * - >=10 tareas por clase con progresión y coherencia por asignatura
 * - Publicaciones variadas por clase
 * - Entregas por alumno (con 0..5 ausentes por tarea)
 * - Entregas con variación de calidad y estilo
 * - Parte de entregas con adjunto markdown en Blob Storage
 * - Chats tutor + uso de todos los modos (3..10 por alumno/clase/modo)
 *
 * Uso:
 *   bun run seed:activity:tajamar
 */

import { config } from "dotenv";
config({ path: ".env.local" });

import { randomUUID } from "crypto";
import { Pool } from "pg";
import { drizzle } from "drizzle-orm/node-postgres";
import { and, eq } from "drizzle-orm";
import * as schema from "../lib/db/schema";
import { BlobServiceClient } from "@azure/storage-blob";

type StudyMode = "tutor" | "guided_study" | "practice" | "quiz" | "flashcards" | "summary";

type TaskTpl = {
  title: string;
  description: string;
  kind: "ejercicios" | "problemas" | "redaccion" | "investigacion" | "comentario" | "practica" | "proyecto" | "repaso" | "examen";
};

const MODES: StudyMode[] = ["tutor", "guided_study", "practice", "quiz", "flashcards", "summary"];
const COURSE_START = new Date("2025-09-15T08:00:00Z");
const COURSE_END = new Date("2026-06-20T14:00:00Z");
const ADJ_CONTAINER = "task-submissions";
const blobConnectionString = process.env.AZURE_STORAGE_CONNECTION_STRING ?? "UseDevelopmentStorage=true";

const rawDbUrl = process.env.DATABASE_URL ?? "";
const dbUrl = (() => {
  if (!rawDbUrl) return "";
  const hasSslMode = /(?:\?|&)sslmode=/.test(rawDbUrl);
  const hasLibpqCompat = /(?:\?|&)uselibpqcompat=/.test(rawDbUrl);
  let out = rawDbUrl;
  if (!hasSslMode) out += `${out.includes("?") ? "&" : "?"}sslmode=require`;
  if (!hasLibpqCompat) out += `${out.includes("?") ? "&" : "?"}uselibpqcompat=true`;
  return out;
})();

if (!dbUrl) throw new Error("DATABASE_URL no definida en .env.local");

const pool = new Pool({ connectionString: dbUrl, ssl: { rejectUnauthorized: false } });
const db = drizzle(pool, { schema });

function randInt(min: number, max: number): number {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}

function pick<T>(arr: readonly T[]): T {
  return arr[randInt(0, arr.length - 1)];
}

function sampleN<T>(items: T[], n: number): T[] {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = randInt(0, i);
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr.slice(0, Math.max(0, Math.min(n, arr.length)));
}

function slug(s: string): string {
  return s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

function addDays(base: Date, days: number, hour = 10): Date {
  const d = new Date(base);
  d.setUTCDate(d.getUTCDate() + days);
  d.setUTCHours(hour, randInt(0, 50), randInt(0, 59), 0);
  return d;
}

function buildInterleavedTimeline(total: number): Date[] {
  const totalDays = Math.max(30, Math.floor((COURSE_END.getTime() - COURSE_START.getTime()) / (1000 * 60 * 60 * 24)));
  const dates: Date[] = [];
  for (let i = 0; i < total; i++) {
    const day = randInt(3, totalDays - 5);
    dates.push(addDays(COURSE_START, day, randInt(8, 18)));
  }
  dates.sort((a, b) => a.getTime() - b.getTime());
  return dates;
}

function extForMime(mime: string) {
  if (mime === "text/markdown") return "md";
  return "txt";
}

async function uploadMarkdownAttachment(orgId: string, classId: string, submissionId: string, fileName: string, content: string) {
  const bytes = Buffer.from(content, "utf8");
  const mime = "text/markdown";
  const blobPath = `${orgId}/${classId}/${submissionId}/${slug(fileName)}.${extForMime(mime)}`;

  const blobService = BlobServiceClient.fromConnectionString(blobConnectionString);
  const container = blobService.getContainerClient(ADJ_CONTAINER);
  await container.createIfNotExists();
  const blob = container.getBlockBlobClient(blobPath);
  await blob.uploadData(bytes, {
    blobHTTPHeaders: { blobContentType: mime },
  });

  return { blobPath, fileName: `${fileName}.md` };
}

function buildTaskTemplates(subject: string): TaskTpl[] {
  const s = subject.toLowerCase();

  if (s.includes("física") && s.includes("química")) {
    return [
      { title: "Medición y magnitudes en el laboratorio", description: "Ficha inicial de unidades, notación científica y errores de medida.", kind: "ejercicios" },
      { title: "Cambios físicos y químicos del entorno", description: "Clasifica fenómenos cotidianos y justifica con criterio científico.", kind: "comentario" },
      { title: "Leyes de Newton: fuerza y movimiento", description: "Problemas progresivos con diagrama de fuerzas y explicación del método.", kind: "problemas" },
      { title: "Densidad de materiales del aula", description: "Pequeña práctica guiada con tabla de datos y conclusiones.", kind: "practica" },
      { title: "Formulación inorgánica básica", description: "Serie de ejercicios de nomenclatura y ajuste con autocorrección.", kind: "ejercicios" },
      { title: "Energía, trabajo y potencia", description: "Aplicación a casos reales (ascensor, bici, mochila, escaleras).", kind: "problemas" },
      { title: "Disoluciones y concentración", description: "Actividad de cálculo + interpretación de etiquetas de productos.", kind: "investigacion" },
      { title: "Calor y temperatura", description: "Análisis de curvas de calentamiento y cambios de estado.", kind: "comentario" },
      { title: "Proyecto: experimento doméstico seguro", description: "Diseño de un mini experimento con hipótesis y resultados.", kind: "proyecto" },
      { title: "Repaso trimestral de física y química", description: "Cuaderno de repaso para consolidar conceptos antes del examen.", kind: "repaso" },
      { title: "Simulacro de prueba objetiva", description: "Modelo de examen con problemas y preguntas cortas.", kind: "examen" },
    ];
  }

  if (s.includes("matem")) {
    return [
      { title: "Cálculo mental y operaciones combinadas", description: "Rutina inicial para consolidar agilidad de cálculo y orden de operaciones.", kind: "ejercicios" },
      { title: "Fracciones y porcentajes en situaciones reales", description: "Aplicaciones a descuentos, impuestos y estadísticas sencillas.", kind: "problemas" },
      { title: "Ecuaciones de primer grado", description: "Secuencia de ejercicios con verificación del resultado.", kind: "ejercicios" },
      { title: "Sistemas de ecuaciones", description: "Problemas contextualizados y explicación del método elegido.", kind: "problemas" },
      { title: "Geometría: áreas y perímetros", description: "Cálculo y justificación de fórmulas en figuras compuestas.", kind: "ejercicios" },
      { title: "Funciones y representación gráfica", description: "Lectura e interpretación de gráficas con conclusiones.", kind: "comentario" },
      { title: "Estadística descriptiva", description: "Análisis de datos de clase: media, mediana, moda y dispersión.", kind: "investigacion" },
      { title: "Probabilidad elemental", description: "Experimentos simples y resolución razonada.", kind: "practica" },
      { title: "Modelización algebraica", description: "Traduce enunciados cotidianos a expresiones matemáticas.", kind: "problemas" },
      { title: "Repaso global del bloque", description: "Selección de ejercicios de dificultad mixta.", kind: "repaso" },
      { title: "Simulacro de examen del trimestre", description: "Prueba completa con timing real.", kind: "examen" },
    ];
  }

  if (s.includes("ingl")) {
    return [
      { title: "Diagnostic writing: my routine", description: "Pequeña redacción inicial para evaluar nivel de expresión.", kind: "redaccion" },
      { title: "Reading: school life in the UK", description: "Comprensión lectora con preguntas de inferencia y vocabulario.", kind: "comentario" },
      { title: "Grammar focus: present vs past", description: "Práctica guiada de tiempos verbales en contexto.", kind: "ejercicios" },
      { title: "Listening worksheet: daily situations", description: "Actividad de escucha con ideas principales y detalles.", kind: "practica" },
      { title: "Vocabulary notebook: technology", description: "Glosario personal con ejemplos propios.", kind: "investigacion" },
      { title: "Formal email to a school", description: "Redacción formal con estructura y registro adecuados.", kind: "redaccion" },
      { title: "Speaking prep: short presentation", description: "Guion y práctica oral sobre tema elegido.", kind: "proyecto" },
      { title: "Use of English challenge", description: "Transformaciones, huecos y corrección de errores.", kind: "ejercicios" },
      { title: "Opinion essay", description: "Texto argumentativo con conectores y revisión final.", kind: "redaccion" },
      { title: "Revision set", description: "Repaso de gramática, vocabulario y reading.", kind: "repaso" },
      { title: "Mock exam", description: "Simulación completa de prueba escrita.", kind: "examen" },
    ];
  }

  if (s.includes("historia")) {
    return [
      { title: "Cronología básica de la unidad", description: "Ordena hechos, fechas y protagonistas en una línea temporal.", kind: "ejercicios" },
      { title: "Fuentes históricas: lectura guiada", description: "Comentario corto de una fuente primaria.", kind: "comentario" },
      { title: "Causas y consecuencias", description: "Esquema argumentado de un proceso histórico relevante.", kind: "investigacion" },
      { title: "Cambios sociales y económicos", description: "Comparativa de etapas con datos y ejemplos.", kind: "redaccion" },
      { title: "Mapa histórico", description: "Análisis de fronteras y cambios territoriales.", kind: "practica" },
      { title: "Biografía comentada", description: "Perfil crítico de un personaje del periodo.", kind: "redaccion" },
      { title: "Debate histórico", description: "Preparación de argumentos opuestos con evidencias.", kind: "proyecto" },
      { title: "Comentario de imagen", description: "Interpretación de cartel, pintura o fotografía histórica.", kind: "comentario" },
      { title: "Síntesis de contenidos", description: "Resumen estructurado de la unidad.", kind: "repaso" },
      { title: "Pregunta larga tipo examen", description: "Desarrollo extenso con introducción, cuerpo y conclusión.", kind: "examen" },
      { title: "Autoevaluación de la unidad", description: "Reflexión sobre errores frecuentes y mejora personal.", kind: "repaso" },
    ];
  }

  if (s.includes("lengua")) {
    return [
      { title: "Diagnóstico de ortografía y puntuación", description: "Actividad inicial para detectar errores frecuentes.", kind: "ejercicios" },
      { title: "Comentario de texto narrativo", description: "Tema, estructura y recursos estilísticos.", kind: "comentario" },
      { title: "Análisis morfológico", description: "Clasificación de palabras y accidentes gramaticales.", kind: "ejercicios" },
      { title: "Sintaxis de oraciones compuestas", description: "Análisis completo con justificación.", kind: "problemas" },
      { title: "Resumen y esquema", description: "Síntesis de un texto expositivo.", kind: "ejercicios" },
      { title: "Texto argumentativo breve", description: "Redacción con tesis y argumentos ordenados.", kind: "redaccion" },
      { title: "Literatura: autor y contexto", description: "Comentario guiado de fragmento literario.", kind: "comentario" },
      { title: "Exposición oral", description: "Preparación de guion y defensa oral.", kind: "proyecto" },
      { title: "Taller de reescritura", description: "Mejora de coherencia y cohesión en textos propios.", kind: "practica" },
      { title: "Repaso de trimestre", description: "Cuaderno de consolidación de gramática y literatura.", kind: "repaso" },
      { title: "Prueba global", description: "Simulacro final con comentario y gramática.", kind: "examen" },
    ];
  }

  return [
    { title: `Actividad inicial de ${subject}`, description: `Diagnóstico de conocimientos previos en ${subject}.`, kind: "ejercicios" },
    { title: `Aplicación práctica de ${subject}`, description: `Trabajo aplicado con contexto real en ${subject}.`, kind: "practica" },
    { title: `Investigación guiada de ${subject}`, description: `Búsqueda y síntesis de información relevante.`, kind: "investigacion" },
    { title: `Comentario y análisis en ${subject}`, description: `Análisis razonado de material del tema.`, kind: "comentario" },
    { title: `Proyecto cooperativo de ${subject}`, description: `Producto final por fases y rúbrica.`, kind: "proyecto" },
    { title: `Repaso global de ${subject}`, description: `Consolidación de competencias del bloque.`, kind: "repaso" },
    { title: `Simulacro evaluable de ${subject}`, description: `Prueba de cierre con criterios de calificación.`, kind: "examen" },
    { title: `Producción escrita en ${subject}`, description: `Redacción o informe técnico según el nivel.`, kind: "redaccion" },
    { title: `Problemas de consolidación (${subject})`, description: `Resolución razonada de ejercicios complejos.`, kind: "problemas" },
    { title: `Actividad de cierre (${subject})`, description: `Síntesis final y autoevaluación.`, kind: "repaso" },
  ];
}

function publicationTemplates(className: string, subject: string): string[] {
  return [
    `Recordad traer la autorización firmada para la salida del próximo viernes.`,
    `Mañana la clase será en el laboratorio. Si tenéis bata, traedla.`,
    `El examen entra hasta el apartado 4.3. No entra la parte de ampliación.`,
    `Cambio de aula puntual: hoy nos vemos en el aula 2.14.`,
    `Traed calculadora/regla/cuaderno completo para la sesión práctica.`,
    `Os he subido material de repaso adicional para quien quiera practicar más.`,
    `En tutoría revisaremos organización del estudio de cara a la próxima evaluación.`,
    `Por favor, evitad dejar mesas desordenadas al salir de ${className}.`,
    `Aviso rápido: quien no haya entregado la actividad, que me escriba antes de las 20:00.`,
    `Incidencia de hoy: ha desaparecido un estuche. Si alguien lo encuentra, que lo deje en jefatura.`,
    `Recordatorio: mañana puntualidad máxima, empezamos con actividad inicial en los primeros 5 minutos.`,
    `Nota informal: no escondáis la tiza en sitios imposibles, luego perdemos media clase buscándola.`,
    `Para ${subject}, revisad el vocabulario/conceptos clave antes de venir.`,
    `El viernes haremos corrección colectiva y dudas de última hora.`,
    `Si alguien tiene dificultades con la tarea, puede pasar por el recreo y lo vemos juntos.`,
  ];
}

function studentStyle(userId: string): "excelente" | "correcta" | "incompleta" | "pobre" {
  const n = parseInt(userId.replace(/-/g, "").slice(0, 2), 16);
  const mod = n % 10;
  if (mod <= 2) return "excelente";
  if (mod <= 6) return "correcta";
  if (mod <= 8) return "incompleta";
  return "pobre";
}

function buildSubmissionContent(subject: string, task: TaskTpl, studentName: string, style: ReturnType<typeof studentStyle>): string {
  const intro = `Alumno: ${studentName}\nAsignatura: ${subject}\nActividad: ${task.title}\n`;

  const blocks = {
    excelente:
      "He desarrollado la actividad completa, justificando cada paso con ejemplos propios y revisando errores comunes.\n\nConclusiones:\n- Entiendo los conceptos principales.\n- He comprobado resultados con un método alternativo.\n- Duda pendiente: profundizar en un caso límite.",
    correcta:
      "He completado la mayor parte de la tarea y revisado los ejercicios más importantes.\n\nMe ha costado la parte final, pero creo que está bien planteada.",
    incompleta:
      "He hecho los primeros apartados y parte del desarrollo.\n\nMe faltó tiempo para terminarlo todo porque me atasqué en un ejercicio y no supe continuarlo.",
    pobre:
      "No me ha dado tiempo a terminar. Intenté empezar, pero me lié con los conceptos y lo dejé a medias.\n\n¿Podemos revisarlo en clase?",
  } as const;

  const extras = [
    "Perdón por entregar justo de hora.",
    "Lo repasé con un compañero antes de subirlo.",
    "Creo que confundí un paso, lo corregiré tras la corrección.",
    "He intentado explicarlo con mis palabras para entenderlo mejor.",
    "Si algo está mal, prefiero que me marques dónde me desvío.",
  ];

  return `${intro}\n${blocks[style]}\n\n${pick(extras)}`;
}

function buildMarkdownAttachment(subject: string, task: TaskTpl, studentName: string) {
  return `# Entrega de ${studentName}\n\n## Asignatura\n${subject}\n\n## Tarea\n${task.title}\n\n## Desarrollo\n${task.description}\n\n- Punto 1: He revisado la teoría previa.\n- Punto 2: He aplicado los pasos solicitados.\n- Punto 3: He comprobado errores típicos.\n\n## Comentario personal\nLa parte más difícil fue mantener el orden en el procedimiento.\n`;
}

function promptByMode(subject: string, mode: StudyMode): string {
  const base = {
    tutor: [
      "No entiendo bien este concepto, ¿me lo explicas fácil?",
      "¿Cómo lo resolvería en un examen sin bloquearme?",
      "Creo que estoy mezclando dos temas, ¿me ayudas a separarlos?",
      "Me queda poco para el examen, ¿qué repaso primero?",
      "¿Puedes corregirme este razonamiento?",
    ],
    guided_study: [
      "Hazme una guía de estudio por bloques para esta unidad.",
      "Planifícame una sesión de 40 minutos para repasar.",
      "Ordena los temas de más fácil a más difícil.",
    ],
    practice: [
      "Ponme ejercicios parecidos a los de clase pero un poco más difíciles.",
      "Dame 5 ejercicios y luego te paso mis respuestas.",
      "Necesito práctica rápida antes de mañana.",
    ],
    quiz: [
      "Hazme un test tipo examen de 10 preguntas.",
      "Quiero un quiz corto con autocorrección.",
      "Ponme preguntas trampa para comprobar si lo entiendo de verdad.",
    ],
    flashcards: [
      "Crea tarjetas para memorizar lo esencial del tema.",
      "Haz flashcards con definiciones breves.",
      "Necesito tarjetas para repasar en el bus.",
    ],
    summary: [
      "Resúmeme este tema en una hoja mental rápida.",
      "Haz un resumen con ideas clave y errores frecuentes.",
      "Necesito un resumen para estudiar esta noche.",
    ],
  } as const;

  return `${pick(base[mode])} (Asignatura: ${subject})`;
}

function assistantReply(subject: string, mode: StudyMode): string {
  const generic = [
    `Vamos paso a paso con ${subject}. Primero el concepto, luego ejemplo y finalmente comprobación.`,
    `Buena pregunta. Te dejo una estructura clara para que no te pierdas al estudiar ${subject}.`,
    `Te marco lo importante y después te propongo una mini práctica para afianzar ${subject}.`,
  ];

  if (mode === "tutor") return pick(generic);
  if (mode === "quiz") return `Aquí tienes un cuestionario breve de ${subject} con dificultad progresiva y feedback al final.`;
  if (mode === "flashcards") return `He preparado tarjetas de ${subject} con frente/reverso para repaso rápido.`;
  if (mode === "summary") return `Resumen listo de ${subject}: ideas clave, términos esenciales y plan de estudio corto.`;
  if (mode === "practice") return `Te propongo práctica guiada de ${subject} con soluciones explicadas paso a paso.`;
  return `Te he organizado una guía de estudio de ${subject} en bloques con tiempos y objetivos.`;
}

async function main() {
  console.log("🏫 Seed realista de actividad académica iniciado...");

  const org = await db.query.organizations.findFirst({ where: eq(schema.organizations.name, "Tajamar") });
  if (!org) throw new Error("No existe la organización 'Tajamar'");

  const classes = await db
    .select({
      classId: schema.classes.id,
      className: schema.classes.name,
      subjectId: schema.subjects.id,
      subjectName: schema.subjects.name,
      academicYear: schema.classes.academicYear,
    })
    .from(schema.classes)
    .innerJoin(schema.subjects, eq(schema.classes.subjectId, schema.subjects.id))
    .where(eq(schema.subjects.organizationId, org.id));

  let tasksCreated = 0;
  let publicationsCreated = 0;
  let submissionsCreated = 0;
  let conversationsCreated = 0;
  let messagesCreated = 0;
  let modeEventsCreated = 0;

  for (const cls of classes) {
    const members = await db
      .select({
        userId: schema.classMembers.userId,
        memberRole: schema.classMembers.role,
        fullName: schema.profiles.fullName,
      })
      .from(schema.classMembers)
      .innerJoin(schema.profiles, eq(schema.classMembers.userId, schema.profiles.id))
      .where(eq(schema.classMembers.classId, cls.classId));

    const teachers = members.filter((m) => m.memberRole === "teacher");
    const students = members.filter((m) => m.memberRole === "student");

    if (!teachers.length || !students.length) {
      console.log(`⏭️ ${cls.className} (${cls.subjectName}) sin profesor o alumnos; omitida.`);
      continue;
    }

    const teacherId = teachers[0].userId;

    // ── Tareas + publicaciones con timeline intercalado ─────────────────────
    const templates = buildTaskTemplates(cls.subjectName);
    const taskCount = Math.max(10, Math.min(12, templates.length));
    const pubPool = publicationTemplates(cls.className, cls.subjectName);
    const pubCount = randInt(8, 14);
    const classPubTexts = sampleN(pubPool, Math.min(pubCount, pubPool.length));
    const timeline = buildInterleavedTimeline(taskCount + classPubTexts.length);
    const taskSlots = sampleN(Array.from({ length: timeline.length }, (_, i) => i), taskCount).sort((a, b) => a - b);
    const taskSlotSet = new Set(taskSlots);

    const createdTasks: { id: string; title: string; tpl: TaskTpl; createdAt: Date; dueDate: Date }[] = [];
    let taskIx = 0;
    let pubIx = 0;

    for (let i = 0; i < timeline.length; i++) {
      const createdAt = timeline[i];
      if (taskSlotSet.has(i)) {
        const tpl = templates[taskIx++];
        const dueDate = addDays(createdAt, randInt(4, 12), 23);
        const [task] = await db
          .insert(schema.tasks)
          .values({
            createdBy: teacherId,
            title: tpl.title,
            description: `${tpl.description}\n\nIndicaciones: cuida presentación, justificación y vocabulario específico del tema.`,
            dueDate,
            points: [40, 50, 60, 70, 80, 100][randInt(0, 5)],
            status: "published",
            aiGenerated: false,
            createdAt,
          })
          .returning({ id: schema.tasks.id });

        await db.insert(schema.taskClassAssignments).values({ taskId: task.id, classId: cls.classId });
        createdTasks.push({ id: task.id, title: tpl.title, tpl, createdAt, dueDate });
        tasksCreated += 1;
      } else {
        const body = classPubTexts[pubIx++];
        const [pub] = await db
          .insert(schema.publications)
          .values({
            createdBy: teacherId,
            title: pick([
              "Aviso de clase",
              "Recordatorio importante",
              "Organización semanal",
              "Nota del profesor",
              "Información para el grupo",
            ]),
            body,
            pinned: Math.random() < 0.15,
            createdAt,
          })
          .returning({ id: schema.publications.id });

        await db.insert(schema.publicationClassAssignments).values({
          publicationId: pub.id,
          classId: cls.classId,
        });
        publicationsCreated += 1;
      }
    }

    // ── Entregas por alumno (0..5 ausentes por tarea, adjuntos en parte) ───
    for (const t of createdTasks) {
      const misses = randInt(0, Math.min(5, students.length));
      const missingIds = new Set(sampleN(students, misses).map((s) => s.userId));

      for (const st of students) {
        if (missingIds.has(st.userId)) continue;

        const style = studentStyle(st.userId);
        const content = buildSubmissionContent(cls.subjectName, t.tpl, st.fullName ?? "Alumno", style);

        const lateProbability = style === "pobre" ? 0.45 : style === "incompleta" ? 0.28 : 0.12;
        const isLate = Math.random() < lateProbability;

        const submittedAt = isLate
          ? addDays(t.dueDate, randInt(1, 4), randInt(18, 23))
          : addDays(t.createdAt, randInt(1, Math.max(2, Math.floor((t.dueDate.getTime() - t.createdAt.getTime()) / (1000 * 60 * 60 * 24) - 1))), randInt(17, 22));

        const submissionId = randomUUID();
        let blobPath: string | null = null;
        let blobFileName: string | null = null;

        const withAttachment = Math.random() < 0.42;
        if (withAttachment) {
          const mdName = `${slug(cls.className)}-${slug(t.title)}-${slug(st.fullName ?? "alumno")}`.slice(0, 80);
          const mdContent = buildMarkdownAttachment(cls.subjectName, t.tpl, st.fullName ?? "Alumno");
          const uploaded = await uploadMarkdownAttachment(org.id, cls.classId, submissionId, mdName, mdContent);
          blobPath = uploaded.blobPath;
          blobFileName = uploaded.fileName;
        }

        await db.insert(schema.taskSubmissions).values({
          id: submissionId,
          taskId: t.id,
          studentId: st.userId,
          content,
          blobPath,
          blobFileName,
          submittedAt,
        });

        submissionsCreated += 1;
      }
    }

    // ── Chats + uso de modos (3..10 cada modo por alumno y clase) ──────────
    for (const st of students) {
      for (const mode of MODES) {
        const uses = randInt(3, 10);

        for (let i = 0; i < uses; i++) {
          const prompt = promptByMode(cls.subjectName, mode);

          await db.insert(schema.analyticsEvents).values({
            organizationId: org.id,
            classId: cls.classId,
            userId: st.userId,
            eventType: mode === "tutor" ? "tutor_message" : "study_mode_generation",
            mode,
            promptChars: prompt.length,
            outputItems: mode === "quiz" ? randInt(8, 14) : mode === "flashcards" ? randInt(10, 24) : randInt(1, 7),
            metadata: {
              className: cls.className,
              subjectName: cls.subjectName,
              realism: true,
            },
            createdAt: addDays(COURSE_START, randInt(10, 260), randInt(15, 22)),
          });
          modeEventsCreated += 1;

          if (mode === "tutor") {
            const [conv] = await db
              .insert(schema.conversations)
              .values({
                studentId: st.userId,
                classId: cls.classId,
                title: prompt.slice(0, 60),
                createdAt: addDays(COURSE_START, randInt(10, 260), randInt(15, 22)),
              })
              .returning({ id: schema.conversations.id });
            conversationsCreated += 1;

            await db.insert(schema.messages).values({
              conversationId: conv.id,
              role: "user",
              content: prompt,
              createdAt: addDays(COURSE_START, randInt(10, 260), randInt(15, 22)),
            });
            messagesCreated += 1;

            await db.insert(schema.messages).values({
              conversationId: conv.id,
              role: "assistant",
              content: assistantReply(cls.subjectName, mode),
              citedChunkIds: [],
              createdAt: addDays(COURSE_START, randInt(10, 260), randInt(15, 22)),
            });
            messagesCreated += 1;
          }
        }
      }
    }

    console.log(`✓ Clase preparada: ${cls.className} · ${cls.subjectName}`);
  }

  console.log("\n✅ Seed realista completado");
  console.log(`Tareas creadas: ${tasksCreated}`);
  console.log(`Publicaciones creadas: ${publicationsCreated}`);
  console.log(`Entregas creadas: ${submissionsCreated}`);
  console.log(`Conversaciones tutor creadas: ${conversationsCreated}`);
  console.log(`Mensajes creados: ${messagesCreated}`);
  console.log(`Eventos de modos creados: ${modeEventsCreated}`);
}

main()
  .catch((e) => {
    console.error("❌ Error en seed-academic-activity:", e);
    process.exit(1);
  })
  .finally(async () => {
    await pool.end();
  });
