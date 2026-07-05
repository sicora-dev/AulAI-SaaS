"use client";

import { usePathname } from "next/navigation";
import { Sidebar } from "./Sidebar";
import { Header } from "./Header";
import type { ReactNode } from "react";

interface ClassItem {
  id: string;
  name: string;
  subject: string;
}

interface AppShellProps {
  role: "admin" | "teacher" | "student";
  userName: string;
  userMeta: string;
  avatarColor?: number;
  avatarUrl?: string | null;
  classes?: ClassItem[];
  children: ReactNode;
}

function buildCrumbs(pathname: string, classes: ClassItem[]): string[] {
  const segments = pathname.split("/").filter(Boolean);
  if (!segments.length) return ["Inicio"];

  const map: Record<string, string> = {
    dashboard: "Inicio",
    asignaturas: "Asignaturas",
    documentos: "Documentos",
    tareas: "Tareas",
    miembros: "Miembros",
    clases: "Clases",
    chat: "Asistente",
    analytics: "Analítica",
    comunicacion: "Comunicación",
    insights: "Insights",
    preguntas: "Preguntas",
    ajustes: "Ajustes",
    onboarding: "Configuración inicial",
  };

  const crumbs: string[] = [];
  for (let i = 0; i < segments.length; i++) {
    const seg = segments[i];
    if (seg === "clases" && segments[i + 1]) {
      const cls = classes.find((c) => c.id === segments[i + 1]);
      if (cls) {
        crumbs.push(cls.subject, cls.name);
        i++;
        continue;
      }
    }
    crumbs.push(map[seg] ?? seg);
  }
  return crumbs;
}

export function AppShell({
  role,
  userName,
  userMeta,
  avatarColor = 1,
  avatarUrl = null,
  classes = [],
  children,
}: AppShellProps) {
  const pathname = usePathname();

  // Extract current class ID from URL
  const classMatch = pathname.match(/\/clases\/([^/]+)/);
  const currentClassId = classMatch?.[1] ?? null;

  const crumbs = buildCrumbs(pathname, classes);

  return (
    <div className="app">
      <Sidebar
        role={role}
        userName={userName}
        userMeta={userMeta}
        avatarColor={avatarColor}
        avatarUrl={avatarUrl}
        classes={classes}
        currentClassId={currentClassId}
      />
      <main className="main">
        <Header crumbs={crumbs} />
        {children}
      </main>
    </div>
  );
}
