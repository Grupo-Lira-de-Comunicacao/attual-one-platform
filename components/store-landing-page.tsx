"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  Clock,
  Flame,
  MapPin,
  MessageCircle,
  Phone,
  Play,
  QrCode,
  ShoppingBag,
  Sparkles,
  UtensilsCrossed,
} from "lucide-react";
import type { PublicStorePayload } from "@/lib/public-storefront-types";

interface VideoShowcase {
  id: string;
  label: string;
  title: string;
  subtitle: string;
  videoUrl: string;
  posterUrl: string;
  priceTag: string;
}

const PADARIA_SHOWCASE: VideoShowcase[] = [
  {
    id: "pizza",
    label: "Pizza Grande",
    title: "Pizza de Calabresa saindo do forno",
    subtitle: "Massa artesanal, queijo derretendo e entrega rápida na região.",
    videoUrl: "/videos/padaria-conquista/pizza-calabresa-h.mp4",
    posterUrl: "/videos/padaria-conquista/pizza-calabresa-h.jpg",
    priceTag: "Seg–Qui R$ 37,90*",
  },
  {
    id: "xbacon",
    label: "Lanches",
    title: "X-Bacon na chapa",
    subtitle: "Pão macio, bacon crocante, queijo e preparo na hora.",
    videoUrl: "/videos/padaria-conquista/x-bacon-h.mp4",
    posterUrl: "/videos/padaria-conquista/x-bacon-h.jpg",
    priceTag: "Feito na hora",
  },
  {
    id: "misto",
    label: "Padaria & Café",
    title: "Misto Quente prensado",
    subtitle: "Clássico da casa para o café da manhã ou lanche da tarde.",
    videoUrl: "/videos/padaria-conquista/misto-quente-h.mp4",
    posterUrl: "/videos/padaria-conquista/misto-quente-h.jpg",
    priceTag: "Todos os dias",
  },
];

const PADARIA_PROMO_FLAVORS = ["Moda da Casa", "Calabresa", "Bauru", "Lombo"];

export function StoreLandingPage({ slug }: { slug: string }) {
  const isPadaria = slug === "padaria-conquista";
  const [store, setStore] = useState<PublicStorePayload | null>(null);
  const [activeIndex, setActiveIndex] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    fetch(`/api/storefront/${encodeURIComponent(slug)}`, { cache: "no-store", signal: controller.signal })
      .then(async (res) => {
        if (!res.ok) return;
        const body = (await res.json()) as PublicStorePayload;
        setStore(body);
      })
      .catch(() => {
        /* fallback visual mantido se a API oscilar */
      });
    return () => controller.abort();
  }, [slug]);

  const activeVideo = PADARIA_SHOWCASE[activeIndex];
  const storeName = store?.config?.name ?? (isPadaria ? "Padaria e Pizzaria Conquista" : slug.replace(/-/g, " "));
  const storeHref = `/loja/${encodeURIComponent(slug)}`;
  const menuHref = `/loja/${encodeURIComponent(slug)}/menu`;
  const whatsappUrl =
    "https://wa.me/5512996064752?text=Ol%C3%A1!%20Vim%20pelo%20site%20da%20Padaria%20Conquista%20e%20gostaria%20de%20fazer%20um%20pedido.";
  const mapsUrl = "https://www.google.com/maps/search/?api=1&query=Padaria+Conquista+Cacapava+SP";

  if (!isPadaria) {
    return (
      <main className="min-h-screen bg-slate-950 text-white">
        <div className="mx-auto flex max-w-4xl flex-col items-center px-6 py-24 text-center">
          <span className="inline-flex items-center gap-2 rounded-full border border-sky-400/30 bg-sky-500/10 px-4 py-1.5 text-xs font-semibold uppercase tracking-widest text-sky-300">
            <Sparkles className="h-3.5 w-3.5" /> ATTUAL ONE
          </span>
          <h1 className="mt-6 text-4xl font-bold capitalize tracking-tight sm:text-5xl">{storeName}</h1>
          <p className="mt-4 max-w-xl text-base text-slate-300">
            Conheça nosso cardápio interativo e faça seu pedido online com acompanhamento em tempo real.
          </p>
          <div className="mt-8 flex flex-wrap justify-center gap-3">
            <Link
              href={storeHref}
              className="inline-flex items-center gap-2 rounded-full bg-sky-400 px-6 py-3 text-sm font-bold text-slate-950 transition hover:bg-sky-300"
            >
              <ShoppingBag className="h-4 w-4" /> Pedir agora
            </Link>
            <Link
              href={menuHref}
              className="inline-flex items-center gap-2 rounded-full border border-white/20 bg-white/10 px-6 py-3 text-sm font-semibold text-white transition hover:bg-white/20"
            >
              <QrCode className="h-4 w-4" /> Cardápio em vídeo
            </Link>
          </div>
        </div>
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-[#1A0806] text-[#FFF8EE]">
      {/* Header */}
      <header className="sticky top-0 z-30 border-b border-[#E8AC36]/20 bg-[#1A0806]/90 backdrop-blur-md">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-5 py-3">
          <div className="flex items-center gap-3">
            <img
              src="/brands/padaria-conquista-logo.jpg"
              alt="Logo Padaria e Pizzaria Conquista"
              className="h-11 w-11 rounded-full border border-[#E8AC36]/60 bg-white object-cover shadow"
            />
            <div className="leading-tight">
              <p className="font-serif text-sm font-bold tracking-wide text-[#F7EAD5] sm:text-base">
                Padaria &amp; Pizzaria Conquista
              </p>
              <p className="text-[11px] text-[#E8AC36]">A nossa família servindo a sua!</p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <Link
              href={menuHref}
              className="hidden items-center gap-1.5 rounded-full border border-[#E8AC36]/40 bg-[#A52C20]/30 px-4 py-2 text-xs font-semibold text-[#F7EAD5] transition hover:bg-[#A52C20]/60 sm:inline-flex"
            >
              <QrCode className="h-3.5 w-3.5" /> Cardápio em Vídeo
            </Link>
            <Link
              href={storeHref}
              className="inline-flex items-center gap-1.5 rounded-full bg-[#E8AC36] px-4 py-2 text-xs font-bold text-[#2A0E0A] transition hover:bg-[#f3be52]"
            >
              <ShoppingBag className="h-3.5 w-3.5" /> Pedir Online
            </Link>
          </div>
        </div>
      </header>

      {/* Hero with interactive horizontal video showcase */}
      <section className="relative overflow-hidden bg-gradient-to-b from-[#4A120C] via-[#2A0B08] to-[#1A0806]">
        <div
          aria-hidden
          className="pointer-events-none absolute -top-32 left-1/2 h-96 w-[700px] -translate-x-1/2 rounded-full bg-[#C84830]/25 blur-3xl"
        />
        <div className="relative mx-auto grid max-w-6xl items-center gap-10 px-5 py-12 lg:grid-cols-12 lg:py-16">
          <div className="lg:col-span-5">
            <span className="inline-flex items-center gap-2 rounded-full border border-[#E8AC36]/40 bg-[#A52C20]/60 px-3.5 py-1 text-xs font-semibold uppercase tracking-widest text-[#F7EAD5]">
              <Flame className="h-3.5 w-3.5 text-[#E8AC36]" /> Forno, chapa &amp; padaria
            </span>
            <h1 className="mt-5 font-serif text-3xl font-bold leading-tight text-white sm:text-5xl">
              Sabor de verdade, <span className="text-[#E8AC36]">feito na hora</span> para a sua mesa.
            </h1>
            <p className="mt-4 text-sm leading-relaxed text-[#F7EAD5]/85 sm:text-base">
              Pizzas artesanais, lanches na chapa, misto quente, pão quentinho e conveniência completa.
              Peça online com rastreamento da entrega ou escaneie o cardápio em vídeo na mesa.
            </p>

            <div className="mt-7 flex flex-wrap gap-3">
              <Link
                href={storeHref}
                className="inline-flex items-center gap-2 rounded-full bg-[#E8AC36] px-6 py-3.5 text-sm font-bold text-[#2A0E0A] shadow-lg shadow-[#E8AC36]/20 transition hover:bg-[#f3be52]"
              >
                <ShoppingBag className="h-4 w-4" /> Fazer pedido agora <ArrowRight className="h-4 w-4" />
              </Link>
              <Link
                href={menuHref}
                className="inline-flex items-center gap-2 rounded-full border border-[#E8AC36]/50 bg-[#A52C20]/40 px-6 py-3.5 text-sm font-semibold text-[#FFF8EE] transition hover:bg-[#A52C20]/70"
              >
                <Play className="h-4 w-4 fill-current" /> Ver cardápio em vídeo
              </Link>
            </div>

            <div className="mt-6 flex flex-wrap items-center gap-4 text-xs text-[#F7EAD5]/75">
              <span className="inline-flex items-center gap-1.5">
                <Clock className="h-3.5 w-3.5 text-[#E8AC36]" /> Atendimento diário
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Phone className="h-3.5 w-3.5 text-[#E8AC36]" /> (12) 3653-1586
              </span>
            </div>
          </div>

          {/* Horizontal Video Showcase */}
          <div className="lg:col-span-7">
            <div className="overflow-hidden rounded-3xl border border-[#E8AC36]/35 bg-[#120504] shadow-2xl shadow-black/50">
              <div className="relative aspect-video w-full bg-black">
                <video
                  key={activeVideo.videoUrl}
                  src={activeVideo.videoUrl}
                  poster={activeVideo.posterUrl}
                  autoPlay
                  loop
                  muted
                  playsInline
                  preload="metadata"
                  className="h-full w-full object-cover"
                />
                <div className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/85 via-black/35 to-transparent p-4 sm:p-5">
                  <span className="inline-block rounded-full bg-[#A52C20] px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wide text-[#FFF8EE]">
                    {activeVideo.priceTag}
                  </span>
                  <h2 className="mt-1.5 font-serif text-lg font-bold text-white sm:text-xl">
                    {activeVideo.title}
                  </h2>
                  <p className="text-xs text-[#F7EAD5]/85 sm:text-sm">{activeVideo.subtitle}</p>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-2 border-t border-[#E8AC36]/20 bg-[#1F0907] p-2.5">
                {PADARIA_SHOWCASE.map((item, idx) => {
                  const active = idx === activeIndex;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setActiveIndex(idx)}
                      className={`rounded-xl px-2.5 py-2 text-center text-xs font-semibold transition ${
                        active
                          ? "bg-[#E8AC36] text-[#2A0E0A] shadow"
                          : "bg-white/5 text-[#F7EAD5]/80 hover:bg-white/10"
                      }`}
                    >
                      {item.label}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Promo Strip Mon-Thu */}
      <section className="border-y border-[#E8AC36]/25 bg-[#A52C20]">
        <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-5 px-5 py-8 md:flex-row">
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.2em] text-[#E8AC36]">
              Promoção de segunda a quinta*
            </p>
            <h2 className="mt-1 font-serif text-2xl font-bold text-white sm:text-3xl">
              Pizza Grande por <span className="text-[#E8AC36]">R$ 37,90</span>
            </h2>
            <p className="mt-1 text-xs text-[#F7EAD5]/90">
              Sabores participantes: {PADARIA_PROMO_FLAVORS.join(" · ")}. *Exceto feriados.
            </p>
          </div>
          <Link
            href={storeHref}
            className="shrink-0 rounded-full bg-[#F7EAD5] px-6 py-3 text-sm font-bold text-[#7A1E15] transition hover:bg-white"
          >
            Aproveitar promoção
          </Link>
        </div>
      </section>

      {/* Cards: Pedir Online / Cardápio em Vídeo / Balcão & Conveniência */}
      <section className="mx-auto max-w-6xl px-5 py-14">
        <div className="grid gap-5 md:grid-cols-3">
          <div className="rounded-2xl border border-[#E8AC36]/25 bg-[#240B08] p-6">
            <div className="grid h-11 w-11 place-items-center rounded-xl bg-[#A52C20] text-[#E8AC36]">
              <ShoppingBag className="h-5 w-5" />
            </div>
            <h3 className="mt-4 font-serif text-lg font-bold text-white">Delivery com Rastreio</h3>
            <p className="mt-2 text-sm text-[#F7EAD5]/80">
              Monte sua pizza meio a meio, acompanhe o pedido em tempo real e veja quem é o motoboy na hora da entrega.
            </p>
            <Link
              href={storeHref}
              className="mt-4 inline-flex items-center gap-1.5 text-sm font-semibold text-[#E8AC36] hover:underline"
            >
              Ir para a loja <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>

          <div className="rounded-2xl border border-[#E8AC36]/25 bg-[#240B08] p-6">
            <div className="grid h-11 w-11 place-items-center rounded-xl bg-[#A52C20] text-[#E8AC36]">
              <QrCode className="h-5 w-5" />
            </div>
            <h3 className="mt-4 font-serif text-lg font-bold text-white">Cardápio em Vídeo (QR/NFC)</h3>
            <p className="mt-2 text-sm text-[#F7EAD5]/80">
              Veja os pratos reais em vídeo direto no celular — rápido no 4G, feito para as mesas e para compartilhar.
            </p>
            <Link
              href={menuHref}
              className="mt-4 inline-flex items-center gap-1.5 text-sm font-semibold text-[#E8AC36] hover:underline"
            >
              Abrir cardápio <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>

          <div className="rounded-2xl border border-[#E8AC36]/25 bg-[#240B08] p-6">
            <div className="grid h-11 w-11 place-items-center rounded-xl bg-[#A52C20] text-[#E8AC36]">
              <UtensilsCrossed className="h-5 w-5" />
            </div>
            <h3 className="mt-4 font-serif text-lg font-bold text-white">Padaria &amp; Conveniência</h3>
            <p className="mt-2 text-sm text-[#F7EAD5]/80">
              Pão fresco, frios, lanches, café, bebidas geladas e itens do dia a dia reunidos em um só lugar.
            </p>
            <a
              href={whatsappUrl}
              target="_blank"
              rel="noreferrer"
              className="mt-4 inline-flex items-center gap-1.5 text-sm font-semibold text-[#E8AC36] hover:underline"
            >
              Falar no WhatsApp <ArrowRight className="h-3.5 w-3.5" />
            </a>
          </div>
        </div>
      </section>

      {/* Contact / Footer CTA */}
      <footer className="border-t border-[#E8AC36]/20 bg-[#120504]">
        <div className="mx-auto flex max-w-6xl flex-col items-start justify-between gap-6 px-5 py-10 md:flex-row md:items-center">
          <div>
            <p className="font-serif text-lg font-bold text-[#F7EAD5]">Padaria e Pizzaria Conquista</p>
            <p className="mt-1 text-sm text-[#F7EAD5]/75">
              Telefone: (12) 3653-1586 · WhatsApp: (12) 99606-4752
            </p>
          </div>

          <div className="flex flex-wrap gap-3">
            <a
              href={whatsappUrl}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-2 rounded-full bg-emerald-600 px-5 py-2.5 text-sm font-bold text-white transition hover:bg-emerald-500"
            >
              <MessageCircle className="h-4 w-4" /> WhatsApp
            </a>
            <a
              href={mapsUrl}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-2 rounded-full border border-[#E8AC36]/40 bg-white/5 px-5 py-2.5 text-sm font-semibold text-[#F7EAD5] transition hover:bg-white/10"
            >
              <MapPin className="h-4 w-4 text-[#E8AC36]" /> Como chegar
            </a>
          </div>
        </div>
        <div className="border-t border-white/10 py-4 text-center text-xs text-[#F7EAD5]/50">
          Padaria e Pizzaria Conquista · Plataforma ATTUAL ONE
        </div>
      </footer>
    </main>
  );
}
