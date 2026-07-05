"use client";

import { useRouter } from "next/navigation";
import { SearchSelect } from "@/components/ui/form-fields";

type Student = { id: string; name: string };

export function StudentFilter({
  students,
  selectedUserId,
  baseParams,
}: {
  students: Student[];
  selectedUserId?: string;
  baseParams: Record<string, string | undefined>;
}) {
  const router = useRouter();

  const options = students.map((s) => ({ value: s.id, label: s.name }));

  function goWithUser(userId: string) {
    const q = new URLSearchParams();
    Object.entries(baseParams).forEach(([k, v]) => { if (v) q.set(k, v); });
    if (userId) q.set("userId", userId);
    else q.delete("userId");
    router.push(`/analytics?${q.toString()}`);
  }

  return (
    <div style={{ maxWidth: 420 }}>
      <SearchSelect
        label="Filtrar por alumno"
        options={options}
        value={selectedUserId ?? ""}
        onChange={goWithUser}
        placeholder="Todos los alumnos"
        searchPlaceholder="Buscar alumno por nombre…"
      />
    </div>
  );
}
