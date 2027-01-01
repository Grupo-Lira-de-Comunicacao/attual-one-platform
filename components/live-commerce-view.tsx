"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  ExternalLink,
  PauseCircle,
  Play,
  Radio,
  ShoppingBag,
  Store,
  Tv,
  Volume2,
  VolumeX,
} from "lucide-react";
import type { PublicLivePayload } from "@/lib/live-commerce";

const money = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });
const POLL_INTERVAL_MS = 3_000;

function trackEvent(slug: string, sessionId: string, eventType: "visit" | "click", productId?: string) {
  const endpoint = `/api/storefront/${encodeURIComponent(slug)}/live`;
  const payload = JSON.stringify({
    sessionId,
    eventType,
    ...(productId ? { productId } : {}),
  });

  if (typeof navigator !== "undefined" && typeof navigator.sendBeacon === "function") {
    const sent = navigator.sendBeacon(endpoint, new Blob([payload], { type: "application/json" }));
    if (sent) return;
  }

  void fetch(endpoint, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: payload,
    keepalive: true,
  }).catch(() => {
    /* telemetria não pode bloquear navegação */
  });
}

function effectivePrice(price: number, promotionalPrice?: number): number {
  return typeof promotionalPrice === "number" && promotionalPrice > 0 ? promotionalPrice : price;
}

export function LiveCommerceView({
  slug,
  mesa,
  overlay = false,
}: {
  slug: string;
  mesa?: string;
  overlay?: boolean;
}) {
  const isPadaria = slug === "padaria-conquista";
  const [data, setData] = useState<PublicLivePayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [muted, setMuted] = useState(true);

  const lastRevisionRef = useRef<number | null>(null);
  const lastSessionIdRef = useRef<string | null>(null);
  const visitSentForSessionRef = useRef<string | null>(null);

  const fetchLive = useCallback(
    async (signal?: AbortSignal) => {
      try {
        const res = await fetch(`/api/storefront/${encodeURIComponent(slug)}/live`, {
          cache: "no-store",
          signal,
        });
        const body = (await res.json()) as PublicLivePayload & { error?: string };
        if (!res.ok) throw new Error(body.error || "Não foi possível carregar a live.");

        const incomingSessionId = body.session?.id ?? null;
        const incomingRevision = body.session?.revision ?? null;

        // Só atualiza o estado quando algo realmente mudou (evita re-render desnecessário no celular).
        if (
          lastSessionIdRef.current !== incomingSessionId ||
          lastRevisionRef.current !== incomingRevision ||
          lastSessionIdRef.current === null
        ) {
          lastSessionIdRef.current = incomingSessionId;
          lastRevisionRef.current = incomingRevision;
          setData(body);
        }

        if (!overlay && incomingSessionId && visitSentForSessionRef.current !== incomingSessionId) {
          visitSentForSessionRef.current = incomingSessionId;
          trackEvent(slug, incomingSessionId, "visit");
        }
        setError("");
      } catch (err) {
        if ((err as Error).name !== "AbortError") {
          setError(err instanceof Error ? err.message : "Live temporariamente indisponível.");
        }
      } finally {
        setLoading(false);
      }
    },
    [slug, overlay],
  );

  useEffect(() => {
    const controller = new AbortController();
    void fetchLive(controller.signal);

    const timer = window.setInterval(() => {
      if (document.visibilityState === "visible") {
        void fetchLive();
      }
    }, POLL_INTERVAL_MS);

    return () => {
      controller.abort();
      window.clearInterval(timer);
    };
  }, [fetchLive]);

  const storeHref = mesa
    ? `/loja/${encodeURIComponent(slug)}?mesa=${encodeURIComponent(mesa)}`
    : `/loja/${encodeURIComponent(slug)}`;
  const menuHref = mesa
    ? `/loja/${encodeURIComponent(slug)}/menu?mesa=${encodeURIComponent(mesa)}`
    : `/loja/${encodeURIComponent(slug)}/menu`;

  const accent = isPadaria
    ? {
        bg: "from-[#4A120C] via-[#7A1E15] to-[#1A0907]",
        card: "border-[#E8AC36]/35 bg-[#240B08]/92",
        gold: "text-[#E8AC36]",
        cta: "bg-[#E8AC36] text-[#2A0E0A] hover:bg-[#f2be53]",
        badge: "bg-[#A52C20] text-[#FFF8EE]",
      }
    : {
        bg: "from-slate-950 via-[#0f4c5c] to-slate-950",
        card: "border-white/15 bg-slate-900/90",
        gold: "text-sky-300",
        cta: "bg-sky-400 text-slate-950 hover:bg-sky-300",
        badge: "bg-sky-600 text-white",
      };

  // Modo transparente para Browser Source no OBS Studio (?overlay=1)
  if (overlay) {
    const session = data?.session ?? null;
    const product = data?.highlightedProduct ?? null;
    if (!session || session.status !== "live" || !product) {
      return <main className="min-h-screen bg-transparent" />;
    }
    const obsPrice = effectivePrice(product.price, product.promotionalPrice);
    const obsHasPromo =
      typeof product.promotionalPrice === "number" &&
      product.promotionalPrice > 0 &&
      product.promotionalPrice < product.price;
    const targetUrl =
      slug === "padaria-conquista"
        ? "https://padariaconquista.grupolira.com/live"
        : typeof window !== "undefined"
          ? `${window.location.origin}/loja/${slug}/live`
          : `https://loja.attualone.com.br/loja/${slug}/live`;
    const qrSrc = `https://api.qrserver.com/v1/create-qr-code/?size=200x200&margin=6&data=${encodeURIComponent(targetUrl)}`;

    return (
      <main className="flex min-h-screen items-end justify-start bg-transparent p-6">
        <div className={`flex max-w-md items-center gap-4 rounded-2xl border p-3.5 text-white shadow-2xl backdrop-blur-md ${accent.card}`}>
          {product.imageUrl && (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={product.imageUrl}
              alt={product.name}
              className="h-20 w-20 shrink-0 rounded-xl object-cover"
            />
          )}
          <div className="min-w-0 flex-1">
            <span className="inline-flex items-center gap-1 rounded-full bg-red-600 px-2 py-0.5 text-[10px] font-black uppercase tracking-wider text-white">
              <Radio size={10} className="animate-pulse" /> No ar
            </span>
            <h2 className="mt-1 truncate text-base font-black leading-tight">{product.name}</h2>
            <div className="mt-0.5 flex items-baseline gap-2">
              <strong className={`text-xl font-black ${accent.gold}`}>{money.format(obsPrice)}</strong>
              {obsHasPromo && (
                <span className="text-xs text-white/50 line-through">{money.format(product.price)}</span>
              )}
            </div>
            <p className="mt-0.5 text-[10px] font-semibold text-white/75">Aponte a câmera para pedir</p>
          </div>
          <div className="shrink-0 overflow-hidden rounded-xl bg-white p-1 shadow">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={qrSrc} alt="QR Code da Live" className="h-20 w-20" />
          </div>
        </div>
      </main>
    );
  }

  if (loading) {
    return (
      <main className={`grid min-h-screen place-items-center bg-gradient-to-b ${accent.bg} p-6 text-white`}>
        <div className="text-center">
          <div className="mx-auto mb-3 h-10 w-10 animate-spin rounded-full border-4 border-white/25 border-t-white" />
          <p className="text-sm font-semibold text-white/80">Conectando à transmissão ao vivo...</p>
        </div>
      </main>
    );
  }

  if (error && !data) {
    return (
      <main className={`grid min-h-screen place-items-center bg-gradient-to-b ${accent.bg} p-6 text-white`}>
        <div className="max-w-sm rounded-2xl border border-white/15 bg-black/40 p-6 text-center backdrop-blur">
          <Store className="mx-auto mb-3 opacity-80" size={32} />
          <h1 className="text-lg font-black">Live indisponível</h1>
          <p className="mt-2 text-sm text-white/75">{error}</p>
          <a href={storeHref} className={`mt-5 inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-sm font-black ${accent.cta}`}>
            <ShoppingBag size={16} /> Abrir loja
          </a>
        </div>
      </main>
    );
  }

  const session = data?.session ?? null;
  const product = data?.highlightedProduct ?? null;
  const isLive = session?.status === "live";

  // Estado sem transmissão ativa
  if (!session) {
    return (
      <main className={`min-h-screen bg-gradient-to-b ${accent.bg} px-4 py-10 text-white`}>
        <div className="mx-auto max-w-md rounded-3xl border border-white/15 bg-black/35 p-6 text-center shadow-2xl backdrop-blur">
          <div className="mx-auto mb-4 grid h-16 w-16 place-items-center rounded-2xl border border-white/20 bg-white/10">
            <Tv size={30} className={accent.gold} />
          </div>
          <p className={`text-xs font-black uppercase tracking-[0.2em] ${accent.gold}`}>
            {data?.storeName ?? slug}
          </p>
          <h1 className="mt-2 text-2xl font-black">Nenhuma live no ar agora</h1>
          <p className="mt-2 text-sm leading-relaxed text-white/75">
            Enquanto a próxima transmissão não começa, você pode explorar o cardápio completo e fazer seu pedido normalmente.
          </p>
          <div className="mt-6 grid gap-2.5">
            <a
              href={storeHref}
              className={`flex items-center justify-center gap-2 rounded-2xl px-5 py-3.5 text-sm font-black shadow-lg transition ${accent.cta}`}
            >
              <ShoppingBag size={18} /> Abrir loja e pedir
            </a>
            <a
              href={menuHref}
              className="flex items-center justify-center gap-2 rounded-2xl border border-white/20 bg-white/10 px-5 py-3 text-sm font-bold text-white transition hover:bg-white/18"
            >
              <Play size={16} /> Ver cardápio em vídeo
            </a>
          </div>
        </div>
      </main>
    );
  }

  const price = product ? effectivePrice(product.price, product.promotionalPrice) : 0;
  const hasPromo = Boolean(
    product && typeof product.promotionalPrice === "number" && product.promotionalPrice > 0 && product.promotionalPrice < product.price,
  );

  return (
    <main className={`min-h-screen bg-gradient-to-b ${accent.bg} px-4 py-5 text-white`}>
      <div className="mx-auto max-w-md space-y-4">
        {/* Cabeçalho da sessão */}
        <header className="flex items-center justify-between gap-3">
          <div className="min-w-0">
            <p className={`truncate text-[11px] font-black uppercase tracking-[0.18em] ${accent.gold}`}>
              {data?.storeName}
            </p>
            <h1 className="truncate text-lg font-black leading-tight">{session.title}</h1>
          </div>
          <span
            className={`inline-flex shrink-0 items-center gap-1.5 rounded-full px-3 py-1 text-[11px] font-black uppercase tracking-wider ${
              isLive ? "bg-red-600 text-white" : "bg-amber-500 text-amber-950"
            }`}
          >
            {isLive ? <Radio size={13} className="animate-pulse" /> : <PauseCircle size={13} />}
            {isLive ? "Ao vivo" : "Pausada"}
          </span>
        </header>

        {/* Player externo opcional (apenas HTTPS validado no backend) */}
        {session.streamUrl && (
          <div className="overflow-hidden rounded-2xl border border-white/15 bg-black shadow-xl">
            <div className="aspect-video w-full">
              <iframe
                src={session.streamUrl}
                title={session.title}
                className="h-full w-full"
                allow="autoplay; encrypted-media; picture-in-picture"
                allowFullScreen
              />
            </div>
          </div>
        )}

        {/* Produto em destaque sincronizado */}
        <section className={`overflow-hidden rounded-3xl border shadow-2xl ${accent.card}`}>
          {product ? (
            <>
              <div className="relative aspect-[4/3] w-full overflow-hidden bg-black/50">
                {product.videoUrl ? (
                  <>
                    <video
                      key={product.id}
                      src={product.videoUrl}
                      poster={product.imageUrl}
                      autoPlay
                      muted={muted}
                      loop
                      playsInline
                      className="h-full w-full object-cover"
                    />
                    <button
                      type="button"
                      aria-label={muted ? "Ativar som" : "Desativar som"}
                      onClick={() => setMuted((m) => !m)}
                      className="absolute right-3 top-3 grid h-9 w-9 place-items-center rounded-full border border-white/25 bg-black/55 text-white backdrop-blur"
                    >
                      {muted ? <VolumeX size={16} /> : <Volume2 size={16} />}
                    </button>
                  </>
                ) : product.imageUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={product.imageUrl} alt={product.name} className="h-full w-full object-cover" />
                ) : (
                  <div className="grid h-full place-items-center">
                    <Store size={36} className="text-white/50" />
                  </div>
                )}

                <span className={`absolute left-3 top-3 rounded-full px-2.5 py-1 text-[10px] font-black uppercase tracking-wider ${accent.badge}`}>
                  Em destaque agora
                </span>
                {hasPromo && (
                  <span className="absolute bottom-3 left-3 rounded-full bg-[#E8AC36] px-2.5 py-1 text-[10px] font-black uppercase text-[#2A0E0A]">
                    Promoção da live
                  </span>
                )}
              </div>

              <div className="p-5">
                <h2 className="text-2xl font-black leading-tight">{product.name}</h2>
                {product.description && (
                  <p className="mt-1.5 text-sm leading-relaxed text-white/75">{product.description}</p>
                )}

                <div className="mt-4 flex items-baseline gap-2.5">
                  <strong className="text-3xl font-black text-white">{money.format(price)}</strong>
                  {hasPromo && (
                    <span className="text-sm text-white/50 line-through">{money.format(product.price)}</span>
                  )}
                </div>

                <a
                  href={storeHref}
                  onClick={() => trackEvent(slug, session.id, "click", product.id)}
                  className={`mt-4 flex w-full items-center justify-center gap-2 rounded-2xl px-5 py-3.5 text-sm font-black shadow-lg transition ${accent.cta}`}
                >
                  <ShoppingBag size={18} /> Pedir este produto na loja
                </a>
              </div>
            </>
          ) : (
            <div className="p-6 text-center">
              <p className={`text-xs font-black uppercase tracking-[0.18em] ${accent.gold}`}>Aguardando destaque</p>
              <p className="mt-2 text-sm text-white/75">
                A equipe já está ao vivo e vai colocar o próximo produto em destaque aqui em instantes.
              </p>
              <a
                href={storeHref}
                className={`mt-5 inline-flex items-center gap-2 rounded-2xl px-5 py-3 text-sm font-black ${accent.cta}`}
              >
                <ExternalLink size={16} /> Ver cardápio completo
              </a>
            </div>
          )}
        </section>

        <footer className="flex items-center justify-between px-1 text-[11px] text-white/55">
          <span>Atualização automática · {session.revision}</span>
          <a href={menuHref} className="font-bold text-white/75 underline underline-offset-2 hover:text-white">
            Cardápio em vídeo
          </a>
        </footer>
      </div>
    </main>
  );
}
