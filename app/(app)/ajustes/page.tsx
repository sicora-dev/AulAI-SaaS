import { redirect } from "next/navigation";
import { getAuthUser } from "@/lib/supabase/server";
import { db } from "@/lib/db";
import { profiles } from "@/lib/db/schema";
import { eq } from "drizzle-orm";
import { AjustesClient } from "./AjustesClient";

function splitName(fullName: string | null | undefined) {
  const raw = (fullName ?? "").trim();
  if (!raw) return { firstName: "", lastName: "" };
  const parts = raw.split(/\s+/);
  if (parts.length === 1) return { firstName: parts[0], lastName: "" };
  return { firstName: parts[0], lastName: parts.slice(1).join(" ") };
}

export default async function AjustesPage() {
  const user = await getAuthUser();
  if (!user) redirect("/login");

  const profile = await db.query.profiles.findFirst({
    where: eq(profiles.id, user.id),
    columns: { email: true, fullName: true, avatarUrl: true, role: true },
  });

  if (!profile) redirect("/login");

  const names = splitName(profile.fullName);

  return (
    <AjustesClient
      initialEmail={profile.email}
      initialRole={profile.role}
      initialFirstName={names.firstName}
      initialLastName={names.lastName}
      initialAvatarUrl={profile.avatarUrl ?? null}
    />
  );
}
