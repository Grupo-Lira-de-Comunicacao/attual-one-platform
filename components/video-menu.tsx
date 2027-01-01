"use client";

import { useEffect, useMemo, useState } from "react";
import {
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
  MapPin,
  MessageCircle,
  Play,
  ShieldCheck,
  ShoppingBag,
  Sparkles,
  Store,
  Volume2,
  VolumeX,
} from "lucide-react";
import type { PublicStoreCategory, PublicStorePayload, PublicStoreProduct } from "@/lib/public-storefront-types";

const money = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });

const PADARIA_INFO = {
  tagline: "A nossa família servindo a sua!",
  logo: "/brands/padaria-conquista-logo.jpg",
  whatsapp: "https://wa.me/5512996064752?text=Ol%C3%A1!%20Estou%20no%20card%C3%A1pio%20interativo%20da%20Padaria%20Conquista.",
  maps: "https://www.google.com/maps/search/?api=1&query=Padaria+Conquista+Cacapava+SP",
};

const MAX_CAROUSEL_ITEMS = 12;

type ViewState =
  | { mode: "hub" }
  | { mode: "carousel"; title: string; items: PublicStoreProduct[]; totalCount: number; index: number };

function effectivePrice(p: PublicStoreProduct): number {
  return typeof p.promotionalPrice === "number" && p.promotionalPrice > 0 ? p.promotionalPrice : p.price;
}

function sortByMediaAndPromo(items: PublicStoreProduct[]): PublicStoreProduct[] {
  return [...items].sort((a, b) => {
    const videoDiff = Number(Boolean(b.videoUrl)) - Number(Boolean(a.videoUrl));
    if (videoDiff !== 0) return videoDiff;
    const aPromo = typeof a.promotionalPrice === "number" && a.promotionalPrice > 0 && a.promotionalPrice < a.price;
    const bPromo = typeof b.promotionalPrice === "number" && b.promotionalPrice > 0 && b.promotionalPrice < b.price;
    return Number(bPromo) - Number(aPromo);
  });
}

export function VideoMenu({ slug, mesa }: { slug: string; mesa?: string }) {
  const isPadaria = slug === "padaria-conquista";
  const [store, setStore] = useState<PublicStorePayload | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [view, setView] = useState<ViewState>({ mode: "hub" });
  const [muted, setMuted] = useState(true);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    fetch(`/api/storefront/${encodeURIComponent(slug)}`, { cache: "no-store", signal: controller.signal })
      .then(async (res) => {
        const body = (await res.json()) as PublicStorePayload & { error?: string };
        if (!res.ok) throw new Error(body.error || "Cardápio indisponível.");
        setStore(body);
        setError("");
      })
      .catch((err) => {
        if ((err as Error).name !== "AbortError") {
          setError(err instanceof Error ? err.message : "Cardápio indisponível.");
        }
      })
      .finally(() => setLoading(false));
    return () => controller.abort();
  }, [slug]);

  const availableProducts = useMemo(
    () => (store?.products ?? []).filter((p) => p.status === "available"),
    [store],
  );

  // Prioriza produtos com vídeo real (sem repetir o mesmo vídeo no topo), seguidos por promoções e destaques
  const featuredItems = useMemo(() => {
    const withVideo = availableProducts.filter((p) => Boolean(p.videoUrl));
    const seenVideos = new Set<string>();
    const uniqueVideo: PublicStoreProduct[] = [];
    for (const p of withVideo) {
      if (p.videoUrl && !seenVideos.has(p.videoUrl)) {
        seenVideos.add(p.videoUrl);
        uniqueVideo.push(p);
      }
    }
    const promo = availableProducts.filter((p) => !p.videoUrl && typeof p.promotionalPrice === "number" && p.promotionalPrice < p.price);
    const rest = availableProducts.filter((p) => !p.videoUrl && !(typeof p.promotionalPrice === "number" && p.promotionalPrice < p.price));
    return [...uniqueVideo, ...promo, ...rest].slice(0, MAX_CAROUSEL_ITEMS);
  }, [availableProducts]);

  // Exibe todas as categorias ativas com produtos, respeitando a ordem do catálogo
  const orderedCategories = useMemo(() => {
    const cats: PublicStoreCategory[] = [...(store?.categories ?? [])].sort(
      (a, b) => (a.displayOrder ?? 999) - (b.displayOrder ?? 999),
    );
    return cats
      .map((cat) => {
        const allItems = sortByMediaAndPromo(availableProducts.filter((p) => p.categoryId === cat.id));
        return {
          category: cat,
          allItems,
          carouselItems: allItems.slice(0, MAX_CAROUSEL_ITEMS),
        };
      })
      .filter((entry) => entry.allItems.length > 0);
  }, [store, availableProducts]);

  const storeHref = mesa
    ? `/loja/${encodeURIComponent(slug)}?mesa=${encodeURIComponent(mesa)}`
    : `/loja/${encodeURIComponent(slug)}`;

  const accent = isPadaria
    ? {
        bg: "from-[#4A120C] via-[#7A1E15] to-[#1A0907]",
        card: "border-[#E8AC36]/35 bg-[#240B08]/90",
        gold: "text-[#E8AC36]",
        cta: "bg-[#E8AC36] text-[#2A0E0A] hover:bg-[#f2be53]",
        pill: "bg-[#A52C20] text-[#FFF8EE]",
      }
    : {
        bg: "from-slate-950 via-[#0f4c5c] to-slate-950",
        card: "border-white/15 bg-slate-900/90",
        gold: "text-sky-300",
        cta: "bg-sky-400 text-slate-950 hover:bg-sky-300",
        pill: "bg-sky-600 text-white",
      };

  if (loading) {
    return (
      <main className={`grid min-h-screen place-items-center bg-gradient-to-b ${accent.bg} p-6 text-white`}>
        <div className="text-center">
          <div className="mx-auto mb-3 h-10 w-10 animate-spin rounded-full border-4 border-white/25 border-t-white" />
          <p className="text-sm font-semibold text-white/80">Carregando cardápio interativo...</p>
        </div>
      </main>
    );
  }

  if (error || !store) {
    return (
      <main className={`grid min-h-screen place-items-center bg-gradient-to-b ${accent.bg} p-6 text-white`}>
        <div className="max-w-sm rounded-2xl border border-white/15 bg-black/40 p-6 text-center backdrop-blur">
          <Store className="mx-auto mb-3 opacity-80" size={32} />
          <h1 className="text-lg font-black">Cardápio indisponível</h1>
          <p className="mt-2 text-sm text-white/75">{error || "Não foi possível carregar este cardápio agora."}</p>
          <a href={storeHref} className={`mt-5 inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-sm font-black ${accent.cta}`}>
            <ShoppingBag size={16} /> Abrir loja
          </a>
        </div>
      </main>
    );
  }

  // =========================================================
  // VISÃO 2 — CARROSSEL IMERSIVO EM VÍDEO (estilo kv.nex)
  // =========================================================
  if (view.mode === "carousel" && view.items.length > 0) {
    const product = view.items[view.index];
    const price = effectivePrice(product);
    const hasPromo = typeof product.promotionalPrice === "number" && product.promotionalPrice > 0 && product.promotionalPrice < product.price;
    const prev = () => setView((v) => (v.mode === "carousel" ? { ...v, index: (v.index - 1 + v.items.length) % v.items.length } : v));
    const next = () => setView((v) => (v.mode === "carousel" ? { ...v, index: (v.index + 1) % v.items.length } : v));

    return (
      <main className="min-h-screen bg-[#0c0605] text-white sm:grid sm:place-items-center sm:p-4">
        <section className="relative flex h-screen w-full flex-col justify-between overflow-hidden sm:h-[780px] sm:max-w-[430px] sm:rounded-[32px] sm:border sm:border-white/15 sm:shadow-2xl">
          {/* Camada de mídia (vídeo real quando disponível, foto ou capa estilizada) */}
          {product.videoUrl ? (
            <video
              key={product.id}
              src={product.videoUrl}
              poster={product.imageUrl}
              autoPlay
              muted={muted}
              loop
              playsInline
              className="absolute inset-0 h-full w-full object-cover"
            />
          ) : product.imageUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={product.imageUrl} alt={product.name} className="absolute inset-0 h-full w-full object-cover" />
          ) : (
            <div
              className={`absolute inset-0 bg-gradient-to-br ${
                isPadaria ? "from-[#6E1A12] via-[#A52C20] to-[#230B08]" : "from-[#0f4c5c] via-slate-900 to-black"
              }`}
            >
              <div className="grid h-full place-items-center pb-28">
                <span className="grid h-36 w-36 place-items-center rounded-full border-2 border-white/20 bg-white/10 text-4xl font-black tracking-wide text-white/90 shadow-2xl">
                  {product.name.split(" ").map((w) => w[0]).slice(0, 2).join("").toUpperCase()}
                </span>
              </div>
            </div>
          )}

          {/* Gradiente de legibilidade */}
          <div className="pointer-events-none absolute inset-0 bg-gradient-to-b from-black/65 via-transparent to-black/92" />

          {/* Barra superior */}
          <header className="relative z-10 flex items-center justify-between gap-2 p-4">
            <button
              type="button"
              onClick={() => setView({ mode: "hub" })}
              className="inline-flex items-center gap-1.5 rounded-full border border-white/25 bg-black/45 px-3 py-1.5 text-xs font-bold text-white backdrop-blur hover:bg-black/65"
            >
              <ArrowLeft size={14} /> Voltar
            </button>

            <span className="rounded-full bg-black/45 px-3 py-1 text-[11px] font-bold tracking-wider text-white/90 backdrop-blur">
              {String(view.index + 1).padStart(2, "0")} / {String(view.items.length).padStart(2, "0")}
            </span>

            {product.videoUrl ? (
              <button
                type="button"
                aria-label={muted ? "Ativar som" : "Desativar som"}
                onClick={() => setMuted((m) => !m)}
                className="grid h-8 w-8 place-items-center rounded-full border border-white/25 bg-black/45 text-white backdrop-blur"
              >
                {muted ? <VolumeX size={15} /> : <Volume2 size={15} />}
              </button>
            ) : (
              <span className="inline-flex items-center gap-1 rounded-full bg-black/45 px-2.5 py-1 text-[10px] font-bold text-white/75 backdrop-blur">
                <Play size={11} /> Foto
              </span>
            )}
          </header>

          {/* Navegação lateral */}
          {view.items.length > 1 && (
            <div className="relative z-10 flex items-center justify-between px-3">
              <button
                type="button"
                onClick={prev}
                aria-label="Produto anterior"
                className="grid h-10 w-10 place-items-center rounded-full bg-black/40 text-white backdrop-blur hover:bg-black/65"
              >
                <ChevronLeft size={22} />
              </button>
              <button
                type="button"
                onClick={next}
                aria-label="Próximo produto"
                className="grid h-10 w-10 place-items-center rounded-full bg-black/40 text-white backdrop-blur hover:bg-black/65"
              >
                <ChevronRight size={22} />
              </button>
            </div>
          )}

          {/* Informações e ação */}
          <div className="relative z-10 p-5 pb-6">
            <div className="mb-2 flex flex-wrap items-center gap-2">
              <span className={`rounded-full px-2.5 py-1 text-[10px] font-black uppercase tracking-wider ${accent.pill}`}>
                {view.title}
              </span>
              {hasPromo && (
                <span className="rounded-full bg-[#E8AC36] px-2.5 py-1 text-[10px] font-black uppercase text-[#2a0f0a]">
                  Promoção
                </span>
              )}
              {product.requiresAgeVerification && (
                <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/90 px-2.5 py-1 text-[10px] font-black text-amber-950">
                  <ShieldCheck size={12} /> 18+
                </span>
              )}
              {mesa && (
                <span className="rounded-full bg-white/15 px-2.5 py-1 text-[10px] font-bold text-white backdrop-blur">
                  Mesa {mesa}
                </span>
              )}
            </div>

            <h2 className="text-2xl font-black leading-tight">{product.name}</h2>
            {product.description && (
              <p className="mt-1.5 line-clamp-3 text-sm leading-relaxed text-white/80">{product.description}</p>
            )}

            <div className="mt-3 flex items-baseline gap-2.5">
              <strong className="text-3xl font-black text-white">{money.format(price)}</strong>
              {hasPromo && <span className="text-sm text-white/55 line-through">{money.format(product.price)}</span>}
            </div>

            <a
              href={storeHref}
              className={`mt-4 flex w-full items-center justify-center gap-2 rounded-2xl px-5 py-3.5 text-sm font-black shadow-lg transition ${accent.cta}`}
            >
              <ShoppingBag size={17} /> Pedir agora na loja
            </a>
            {view.totalCount > view.items.length && (
              <a
                href={storeHref}
                className="mt-2 block text-center text-[11px] font-bold text-white/75 underline decoration-white/30 underline-offset-2 hover:text-white"
              >
                Mostrando {view.items.length} destaques · Ver todas ({view.totalCount}) na loja
              </a>
            )}
          </div>
        </section>
      </main>
    );
  }

  // =========================================================
  // VISÃO 1 — HUB DA CASA + GRADE 2×2 (estilo triade.ia + kv.nex)
  // =========================================================
  return (
    <main className={`min-h-screen bg-gradient-to-b ${accent.bg} px-4 py-7 text-white`}>
      <div className="mx-auto max-w-md">
        {/* Cabeçalho */}
        <header className="text-center">
          <div className="mx-auto mb-3 grid h-20 w-24 place-items-center overflow-hidden rounded-2xl border-2 border-white/25 bg-white p-1.5 shadow-xl">
            {isPadaria ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={PADARIA_INFO.logo} alt={store.config.name} className="h-full w-full object-contain" />
            ) : (
              <span className="text-2xl font-black text-slate-900">{store.config.logoText}</span>
            )}
          </div>
          {mesa && (
            <span className="mb-2 inline-block rounded-full border border-white/25 bg-white/10 px-3 py-1 text-[11px] font-black uppercase tracking-widest text-white">
              Mesa {mesa} · Cardápio Interativo
            </span>
          )}
          <h1 className="text-2xl font-black tracking-tight">{store.config.name}</h1>
          <p className={`mt-1 text-xs font-semibold italic ${accent.gold}`}>
            {isPadaria ? PADARIA_INFO.tagline : store.config.tagline}
          </p>
        </header>

        {/* Grade 2x2 estilo Capone / kv.nex */}
        <section className="mt-6">
          <p className="mb-2.5 text-center text-[11px] font-black uppercase tracking-[0.18em] text-white/70">
            O que você quer ver?
          </p>
          <div className="grid grid-cols-2 gap-3">
            {(() => {
              const featuredCover = featuredItems.find((i) => i.imageUrl)?.imageUrl;
              const featuredVideos = featuredItems.filter((i) => Boolean(i.videoUrl)).length;
              return (
                <button
                  type="button"
                  onClick={() =>
                    setView({
                      mode: "carousel",
                      title: "Destaques",
                      items: featuredItems,
                      totalCount: availableProducts.length,
                      index: 0,
                    })
                  }
                  className={`group relative flex aspect-[4/5] flex-col justify-between overflow-hidden rounded-2xl border p-4 text-left shadow-lg transition hover:-translate-y-0.5 ${accent.card}`}
                >
                  {featuredCover && (
                    <>
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={featuredCover} alt="" className="absolute inset-0 h-full w-full object-cover opacity-40 transition group-hover:scale-105" />
                      <div className="absolute inset-0 bg-gradient-to-t from-black/88 via-black/35 to-black/25" />
                    </>
                  )}
                  <span className={`relative z-10 inline-flex w-fit items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-black uppercase ${accent.pill}`}>
                    <Sparkles size={11} /> {featuredVideos > 0 ? `${featuredVideos} vídeos` : "Destaque"}
                  </span>
                  <div className="relative z-10">
                    <strong className="block text-base font-black leading-tight">Estrelas da Casa</strong>
                    <small className="mt-1 block text-[11px] text-white/75">{featuredItems.length} em destaque · tocar</small>
                  </div>
                </button>
              );
            })()}

            {orderedCategories.map(({ category, allItems, carouselItems }) => {
              const cover = allItems.find((i) => i.imageUrl)?.imageUrl;
              const videoCount = allItems.filter((i) => Boolean(i.videoUrl)).length;
              return (
                <button
                  key={category.id}
                  type="button"
                  onClick={() =>
                    setView({
                      mode: "carousel",
                      title: category.name,
                      items: carouselItems,
                      totalCount: allItems.length,
                      index: 0,
                    })
                  }
                  className={`group relative flex aspect-[4/5] flex-col justify-between overflow-hidden rounded-2xl border p-4 text-left shadow-lg transition hover:-translate-y-0.5 ${accent.card}`}
                >
                  {cover && (
                    <>
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={cover} alt="" className="absolute inset-0 h-full w-full object-cover opacity-35 transition group-hover:scale-105" />
                      <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/35 to-black/25" />
                    </>
                  )}
                  <span className="relative z-10 inline-flex w-fit items-center gap-1 rounded-full bg-black/45 px-2 py-0.5 text-[10px] font-bold text-white/90 backdrop-blur">
                    <Play size={10} /> {videoCount > 0 ? `${videoCount} vídeo${videoCount > 1 ? "s" : ""}` : "Fotos"}
                  </span>
                  <div className="relative z-10">
                    <strong className="block text-base font-black leading-tight">{category.name}</strong>
                    <small className="mt-1 block text-[11px] text-white/75">
                      {allItems.length} {allItems.length === 1 ? "opção" : "opções"}
                    </small>
                  </div>
                </button>
              );
            })}
          </div>
        </section>

        {/* Botões estilo Linktree premium */}
        <section className="mt-5 grid gap-2.5">
          <a
            href={storeHref}
            className={`flex items-center justify-between rounded-2xl px-5 py-4 text-sm font-black shadow-lg transition ${accent.cta}`}
          >
            <span className="flex items-center gap-2.5"><ShoppingBag size={18} /> Cardápio Completo &amp; Pedido</span>
            <ChevronRight size={18} />
          </a>

          {isPadaria && (
            <>
              <a
                href={PADARIA_INFO.whatsapp}
                target="_blank"
                rel="noreferrer"
                className="flex items-center justify-between rounded-2xl border border-white/20 bg-white/10 px-5 py-3.5 text-sm font-bold text-white backdrop-blur transition hover:bg-white/18"
              >
                <span className="flex items-center gap-2.5"><MessageCircle size={18} className="text-[#25D366]" /> Falar no WhatsApp</span>
                <ChevronRight size={16} className="opacity-70" />
              </a>
              <a
                href={PADARIA_INFO.maps}
                target="_blank"
                rel="noreferrer"
                className="flex items-center justify-between rounded-2xl border border-white/20 bg-white/10 px-5 py-3.5 text-sm font-bold text-white backdrop-blur transition hover:bg-white/18"
              >
                <span className="flex items-center gap-2.5"><MapPin size={18} className={accent.gold} /> Como Chegar</span>
                <ChevronRight size={16} className="opacity-70" />
              </a>
            </>
          )}
        </section>

        <footer className="mt-8 text-center text-[11px] text-white/55">
          {store.config.name} · Powered by ATTUAL ONE
        </footer>
      </div>
    </main>
  );
}
