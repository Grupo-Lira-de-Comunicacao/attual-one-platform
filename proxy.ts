import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { getSupabasePublicConfig } from "@/lib/supabase/config";
import { PUBLIC, MEMBERSHIP_ROUTES, PLATFORM_ADMIN_ROUTES, resolveAccessDecision } from "@/lib/access-control";

const STORE_HOST = "loja.attualone.com.br";
const APP_HOST = "app.attualone.com.br";
const ROOT_HOSTS = new Set(["attualone.com.br", "www.attualone.com.br"]);
const CUSTOM_STORE_HOSTS: Record<string, string> = {
  "padariaconquista.grupolira.com": "padaria-conquista",
  "www.padariaconquista.grupolira.com": "padaria-conquista",
};

export async function proxy(request: NextRequest) {
  const hostname = request.headers.get("host")?.split(":")[0]?.toLowerCase() ?? "";
  const pathname = request.nextUrl.pathname;

  if (request.method === "POST" && pathname === "/api/storefront/padaria-conquista" && request.cookies.get("attual_age_18")?.value !== "1") {
    return NextResponse.json({ error: "Confirme que você tem 18 anos ou mais antes de concluir pedidos nesta loja." }, { status: 403 });
  }

  const customSlug = CUSTOM_STORE_HOSTS[hostname];
  if (customSlug) {
    if (pathname.startsWith("/api/") || pathname.startsWith("/loja/")) {
      return NextResponse.next();
    }
    const url = request.nextUrl.clone();
    if (pathname === "/" || pathname === "/site") {
      url.pathname = `/loja/${customSlug}/site`;
      return NextResponse.rewrite(url);
    }
    if (pathname === "/menu" || pathname.startsWith("/menu/")) {
      url.pathname = `/loja/${customSlug}${pathname}`;
      return NextResponse.rewrite(url);
    }
    if (pathname === "/live" || pathname.startsWith("/live/")) {
      url.pathname = `/loja/${customSlug}${pathname}`;
      return NextResponse.rewrite(url);
    }
    if (pathname === "/pedido" || pathname === "/loja") {
      url.pathname = `/loja/${customSlug}`;
      return NextResponse.rewrite(url);
    }
    if (pathname.startsWith("/rastreamento/")) {
      url.pathname = `/loja/${customSlug}${pathname}`;
      return NextResponse.rewrite(url);
    }
    url.pathname = `/loja/${customSlug}/site`;
    return NextResponse.rewrite(url);
  }

  if (hostname === STORE_HOST) {
    if (pathname === "/") {
      const url = request.nextUrl.clone();
      url.pathname = "/loja";
      return NextResponse.rewrite(url);
    }
    if (!pathname.startsWith("/api/") && !pathname.startsWith("/loja/")) {
      const url = request.nextUrl.clone();
      url.pathname = `/loja${pathname}`;
      return NextResponse.rewrite(url);
    }
  }

  if (ROOT_HOSTS.has(hostname)) {
    if (pathname === "/") {
      const url = request.nextUrl.clone();
      url.pathname = "/site";
      return NextResponse.rewrite(url);
    }
    if (!pathname.startsWith("/_next/") && pathname !== "/favicon.ico") {
      return NextResponse.redirect(new URL(`https://${APP_HOST}${pathname}${request.nextUrl.search}`));
    }
  }

  const config = getSupabasePublicConfig();
  if (config.mode === "local") return NextResponse.next();
  if (!config.configured) return NextResponse.redirect(new URL("/login?erro=configuracao", request.url));

  let response = NextResponse.next({ request });
  const supabase = createServerClient(config.url, config.publishableKey, {
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll: (values) => {
        values.forEach(({ name, value }) => request.cookies.set(name, value));
        response = NextResponse.next({ request });
        values.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
      },
    },
  });

  const {
    data: { user },
  } = await supabase.auth.getUser();

  const isPublic = PUBLIC.some((prefix) => pathname.startsWith(prefix));
  const isPlatformAdminRoute = PLATFORM_ADMIN_ROUTES.some((prefix) => pathname.startsWith(prefix));
  let memberships: Array<{ company_id: string }> | null = null;
  let isPlatformAdmin = false;

  if (user && isPlatformAdminRoute) {
    const { data } = await supabase.from("platform_admins").select("id").eq("id", user.id).maybeSingle();
    isPlatformAdmin = Boolean(data);
  } else if (user && !isPublic && !MEMBERSHIP_ROUTES.some((prefix) => pathname.startsWith(prefix))) {
    const { data } = await supabase
      .from("company_users")
      .select("company_id")
      .eq("user_id", user.id)
      .eq("status", "active");
    memberships = data ?? [];
  }

  const decision = resolveAccessDecision({
    pathname,
    user,
    memberships,
    selectedCompanyId: request.cookies.get("attual_company_id")?.value ?? null,
    isPlatformAdmin,
  });

  if (decision.action === "redirect") return NextResponse.redirect(new URL(decision.to, request.url));
  return response;
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|manifest.webmanifest|sw.js|brands/|videos/|.*\\.(?:png|jpg|jpeg|webp|svg|gif|ico|mp4|webm|mov)$).*)"],
};
