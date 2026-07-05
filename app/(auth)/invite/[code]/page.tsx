import type { Metadata } from "next";
import { BrandLockup } from "@/components/branding/BrandMark";
import { InviteForm } from "./InviteForm";

export const metadata: Metadata = { title: "Unirse por invitación" };

interface Props {
  params: Promise<{ code: string }>;
}

export default async function InvitePage({ params }: Props) {
  const { code } = await params;

  return (
    <div style={{ width: "100%", maxWidth: 420 }}>
      <div style={{ display: "flex", justifyContent: "center", marginBottom: 32 }}>
        <BrandLockup size={36} />
      </div>
      <div className="card card--shadow">
        <div style={{ marginBottom: 24 }}>
          <div className="eyebrow eyebrow--brand" style={{ textAlign: "center", marginBottom: 8 }}>
            Invitación
          </div>
          <h1 className="h-section" style={{ textAlign: "center", marginBottom: 6 }}>
            Unirte a AulAI
          </h1>
          <p className="text-muted" style={{ fontSize: 13.5, textAlign: "center" }}>
            Código: <strong style={{ fontFamily: "var(--font-mono)", color: "var(--brand-600)" }}>{code.toUpperCase()}</strong>
          </p>
        </div>
        <InviteForm code={code} />
      </div>
    </div>
  );
}
