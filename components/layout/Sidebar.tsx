"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  Home,
  BookOpen,
  LogOut,
  GraduationCap,
  BarChart3,
  Building2,
  Megaphone,
  MessageCircle,
  Settings,
} from "lucide-react";
import { BrandLockup } from "@/components/branding/BrandMark";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

interface NavItem {
  id: string;
  label: string;
  href: string;
  icon: React.ElementType;
  count?: number;
  roles: ("admin" | "teacher" | "student")[];
}

interface ClassItem {
  id: string;
  name: string;
  subject: string;
}

interface SidebarProps {
  role: "admin" | "teacher" | "student";
  userName: string;
  userMeta: string;
  avatarColor?: number;
  avatarUrl?: string | null;
  classes?: ClassItem[];
  currentClassId?: string | null;
}

const NAV_ITEMS: NavItem[] = [
  {
    id: "dashboard",
    label: "Inicio",
    href: "/dashboard",
    icon: Home,
    roles: ["admin", "teacher", "student"],
  },
  {
    id: "asignaturas",
    label: "Asignaturas",
    href: "/asignaturas",
    icon: BookOpen,
    roles: ["admin"],
  },
  {
    id: "organizacion",
    label: "Organización",
    href: "/organizacion",
    icon: Building2,
    roles: ["admin"],
  },
  {
    id: "analytics",
    label: "Analítica",
    href: "/analytics",
    icon: BarChart3,
    roles: ["admin", "teacher"],
  },
  {
    id: "mensajes",
    label: "Mensajes",
    href: "/mensajes",
    icon: MessageCircle,
    roles: ["admin", "teacher", "student"],
  },
  {
    id: "comunicacion",
    label: "Comunicación",
    href: "/comunicacion",
    icon: Megaphone,
    roles: ["admin", "teacher"],
  },
];

export function Sidebar({
  role,
  userName,
  userMeta,
  avatarColor = 1,
  avatarUrl = null,
  classes = [],
  currentClassId,
}: SidebarProps) {
  const pathname = usePathname();
  const router = useRouter();

  const visibleNav = NAV_ITEMS.filter((item) => item.roles.includes(role));
  const initials = userName
    .split(" ")
    .map((s) => s[0])
    .slice(0, 2)
    .join("")
    .toUpperCase();
  const groupedClasses = classes.reduce<Record<string, ClassItem[]>>((acc, cls) => {
    const key = cls.subject || "Sin asignatura";
    if (!acc[key]) acc[key] = [];
    acc[key].push(cls);
    return acc;
  }, {});
  const sortedSubjects = Object.keys(groupedClasses).sort((a, b) => a.localeCompare(b));

  return (
    <aside className="sidebar">
      {/* Brand */}
      <div className="sidebar__brand">
        <BrandLockup size={30} />
      </div>

      {/* Role badge */}
      <div style={{ margin: "0 14px 14px" }}>
        <span
          className="badge"
          style={{
            background:
              role === "student" ? "var(--brand-50)" : "var(--ink-100)",
            color:
              role === "student" ? "var(--brand-700)" : "var(--ink-700)",
          }}
        >
          <GraduationCap size={10} />
          {role === "admin"
            ? "Organización"
            : role === "teacher"
            ? "Profesor"
            : "Alumno"}
        </span>
      </div>

      {/* Primary nav */}
      <div className="sidebar__section">
        {visibleNav.map((item) => {
          const Icon = item.icon;
          const isActive =
            pathname === item.href ||
            (item.href !== "/dashboard" && pathname.startsWith(item.href));
          return (
            <Link
              key={item.id}
              href={item.href}
              className={`nav-item ${isActive ? "is-active" : ""}`}
            >
              <span className="nav-item__icon">
                <Icon size={16} />
              </span>
              {item.label}
              {item.count != null && (
                <span className="nav-item__count">{item.count}</span>
              )}
            </Link>
          );
        })}
      </div>

      <div className="sidebar__divider" />

      {/* Classes section */}
      <div className="sidebar__section">
        <div className="sidebar__section-title">
          {role === "admin" ? "Centro completo" : role === "teacher" ? "Mis clases" : "Clases"}
        </div>
      </div>
      <div className="sidebar__classes">
        {sortedSubjects.map((subject) => (
          <div key={subject} style={{ marginBottom: 10 }}>
            <div
              style={{
                fontSize: 11,
                color: "var(--ink-500)",
                fontWeight: 700,
                textTransform: "uppercase",
                letterSpacing: 0.4,
                padding: "2px 6px 6px",
              }}
            >
              {subject}
            </div>
            {groupedClasses[subject].map((c) => (
              <Link
                key={c.id}
                href={`/clases/${c.id}`}
                className={`class-pill ${
                  currentClassId === c.id ? "is-active" : ""
                }`}
              >
                <span className="class-pill__dot" />
                <span className="col" style={{ flex: 1, minWidth: 0, gap: 2 }}>
                  <span className="class-pill__name">{c.name}</span>
                </span>
              </Link>
            ))}
          </div>
        ))}
        {classes.length === 0 && (
          <p
            style={{
              fontSize: 12,
              color: "var(--ink-500)",
              padding: "8px 10px",
            }}
          >
            Sin clases aún.
          </p>
        )}
      </div>

      {/* User footer */}
      <div className="sidebar__footer">
        <DropdownMenu>
          <DropdownMenuTrigger
            className="btn btn--ghost"
            style={{
              width: "100%",
              justifyContent: "flex-start",
              gap: 10,
              padding: 0,
              borderRadius: 10,
              textAlign: "left",
            }}
          >
            <div
              className={`avatar avatar--c${avatarColor}`}
              style={{
                backgroundImage: avatarUrl ? `url(${avatarUrl})` : undefined,
                backgroundSize: "cover",
                backgroundPosition: "center",
                color: avatarUrl ? "transparent" : undefined,
              }}
            >
              {!avatarUrl && initials}
            </div>
            <div style={{ flex: 1, minWidth: 0 }}>
              <div
                className="sidebar__user-name"
                style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}
              >
                {userName}
              </div>
              <div className="sidebar__user-meta">{userMeta}</div>
            </div>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" side="top" sideOffset={8} className="w-56">
            <DropdownMenuGroup>
              <DropdownMenuLabel>Mi cuenta</DropdownMenuLabel>
            </DropdownMenuGroup>
            <DropdownMenuSeparator />
            <DropdownMenuItem onClick={() => router.push("/ajustes")}>
              <Settings size={14} /> Ajustes de perfil
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem>
              <form action="/api/auth/signout" method="POST" style={{ width: "100%" }}>
                <button
                  type="submit"
                  style={{
                    display: "flex",
                    width: "100%",
                    alignItems: "center",
                    gap: 8,
                    textAlign: "left",
                  }}
                >
                  <LogOut size={14} /> Cerrar sesión
                </button>
              </form>
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </aside>
  );
}
