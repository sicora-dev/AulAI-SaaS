import { createSupabaseServerClient } from "@/lib/supabase/server";
import { NextRequest, NextResponse } from "next/server";

export async function POST(request: NextRequest) {
  const supabase = await createSupabaseServerClient();
  await supabase.auth.signOut();

  // Use request.nextUrl.origin (validated by Next.js framework, not raw Host header)
  // to prevent open redirect via Host header injection (CWE-601).
  return NextResponse.redirect(new URL("/login", request.nextUrl.origin), { status: 302 });
}
