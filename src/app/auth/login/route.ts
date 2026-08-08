import { NextResponse, type NextRequest } from "next/server";

import { createClient } from "@/lib/supabase/server";

export async function POST(request: NextRequest) {
  const formData = await request.formData();
  const email = String(formData.get("email") ?? "");
  const password = String(formData.get("password") ?? "");
  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword({ email, password });

  if (error) {
    const errorCode = error.code ?? "unknown_auth_error";
    console.error("Supabase sign-in failed", {
      code: errorCode,
      status: error.status,
    });
    return NextResponse.redirect(
      new URL(`/login?error=${encodeURIComponent(errorCode)}`, request.url),
      303,
    );
  }

  return NextResponse.redirect(new URL("/posts", request.url), 303);
}
