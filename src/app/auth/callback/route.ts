import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

export async function GET(request: NextRequest) {
  const { searchParams, origin } = request.nextUrl;
  const code = searchParams.get("code");
  const next = searchParams.get("next") || "/dashboard";
  const state = searchParams.get("state");
  const error = searchParams.get("error");

  if (error) {
    console.error("[Auth Callback] OAuth error:", error);
    return NextResponse.redirect(
      `${origin}/login?error=${encodeURIComponent(error)}`,
    );
  }

  if (code) {
    const supabase = await createClient();

    if (state) {
      try {
        const { verifyOAuthState } = await import("@/lib/meta/oauth");
        const stateData = verifyOAuthState(state);
        if (stateData) {
          const { exchangeCodeForToken } = await import("@/lib/meta/oauth");
          const redirectUri = `${origin}/auth/callback`;
          const tokenResult = await exchangeCodeForToken(code, redirectUri);

          if (tokenResult) {
            return NextResponse.redirect(
              `${origin}/dashboard/settings?meta_connected=true&business=${stateData.businessId}`,
            );
          }
        }
      } catch {
        // Not a Meta OAuth callback; fall through to Supabase auth
      }
    }

    const { error: exchangeError } =
      await supabase.auth.exchangeCodeForSession(code);

    if (exchangeError) {
      console.error("[Auth Callback] Session exchange failed:", exchangeError);
      return NextResponse.redirect(
        `${origin}/login?error=auth_failed`,
      );
    }

    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (user) {
      const { data: existingProfile } = await supabase
        .from("users")
        .select("id")
        .eq("id", user.id)
        .single();

      if (!existingProfile) {
        await supabase.from("users").insert({
          id: user.id,
          email: user.email || "",
          full_name:
            user.user_metadata?.full_name ||
            user.user_metadata?.name ||
            "",
          phone: user.user_metadata?.phone || "",
          role: "admin",
          is_trial_active: true,
          trial_start_date: new Date().toISOString(),
          trial_end_date: new Date(
            Date.now() + 14 * 24 * 60 * 60 * 1000,
          ).toISOString(),
          trial_days: 14,
        });
      }
    }

    const forwardedHost = request.headers.get("x-forwarded-host");
    const isLocalEnv = process.env.NODE_ENV === "development";

    if (isLocalEnv) {
      return NextResponse.redirect(`${origin}${next}`);
    } else if (forwardedHost) {
      return NextResponse.redirect(
        `https://${forwardedHost}${next}`,
      );
    } else {
      return NextResponse.redirect(`${origin}${next}`);
    }
  }

  return NextResponse.redirect(`${origin}/login?error=no_code`);
}
