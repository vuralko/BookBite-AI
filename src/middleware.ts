import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

export async function middleware(request: NextRequest) {
  const userAgent = request.headers.get('user-agent') || '';
  const path = request.nextUrl.pathname;

  if (
    path.startsWith('/api/webhooks/') ||
    path.startsWith('/api/webhook/') ||
    path.startsWith('/auth/callback') ||
    userAgent.includes('facebookexternalhit') ||
    userAgent.includes('FacebookBot') ||
    path === '/privacy-policy' ||
    path === '/terms-of-service'
  ) {
    const response = NextResponse.next();
    response.headers.set('X-Robots-Tag', 'noindex');
    return response;
  }

  let supabaseResponse = NextResponse.next({ request });

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() { return request.cookies.getAll(); },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
          supabaseResponse = NextResponse.next({ request });
          cookiesToSet.forEach(({ name, value, options }) => {
            supabaseResponse.cookies.set(name, value, {
              ...options, path: '/', sameSite: 'lax' as const,
              secure: process.env.NODE_ENV === 'production',
              maxAge: 60 * 60 * 24 * 7, httpOnly: false,
            });
          });
        },
      },
    }
  );

  if (path.startsWith('/api/')) {
    await supabase.auth.getUser();
    return supabaseResponse;
  }

  const isAdminLogin = path === "/admin/login";
  const isProtected =
    path.startsWith("/dashboard") ||
    path.startsWith("/customers") ||
    path.startsWith("/reservations") ||
    path.startsWith("/messages") ||
    path.startsWith("/analytics") ||
    path.startsWith("/settings") ||
    path.startsWith("/profile") ||
    path.startsWith("/business") ||
    path.startsWith("/tables") ||
    path.startsWith("/onboarding") ||
    (path.startsWith("/admin") && !isAdminLogin);

  const { data: { user }, error: userError } = await supabase.auth.getUser();

  if (isProtected && !user) {
    const url = request.nextUrl.clone();
    url.pathname = "/login";
    url.searchParams.set("redirect", path);
    return NextResponse.redirect(url);
  }

  const isGatedRoute = isProtected &&
    !path.startsWith("/settings") &&
    !path.startsWith("/profile") &&
    !path.startsWith("/admin") &&
    !path.startsWith("/trial-expired") &&
    !path.startsWith("/onboarding");

  if (isGatedRoute && user) {
    try {
      const { data: userSub } = await supabase
        .from("users")
        .select("subscription_tier, subscription_status, is_trial_active, trial_end_date")
        .eq("id", user.id)
        .maybeSingle();

      if (userSub) {
        let trialExpired = false;
        if (userSub.is_trial_active && userSub.trial_end_date) {
          if (new Date(userSub.trial_end_date) <= new Date()) {
            trialExpired = true;
            await supabase.from("users").update({ is_trial_active: false }).eq("id", user.id);
          }
        }

        const hasActiveTrial = userSub.is_trial_active && !trialExpired;
        const hasPaidSubscription = userSub.subscription_status === "active" &&
          userSub.subscription_tier && userSub.subscription_tier !== "free";

        if (!hasActiveTrial && !hasPaidSubscription) {
          const url = request.nextUrl.clone();
          url.pathname = "/trial-expired";
          return NextResponse.redirect(url);
        }
      }
    } catch (error) {
      console.warn("[Middleware] Trial check error:", error);
    }
  }

  if (path.startsWith('/admin') && !isAdminLogin && user) {
    const { data: isAdmin } = await supabase.rpc('is_platform_admin');
    if (!isAdmin) {
      const url = request.nextUrl.clone();
      url.pathname = '/admin/login';
      return NextResponse.redirect(url);
    }
  }

  if ((path === '/login' || path === '/signup' || path === '/register') && user) {
    const url = request.nextUrl.clone();
    url.pathname = '/dashboard';
    return NextResponse.redirect(url);
  }

  return supabaseResponse;
}

export const config = {
  matcher: [
    '/((?!_next/static|_next/image|favicon.ico|api/webhooks|api/webhook|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)',
  ],
};
