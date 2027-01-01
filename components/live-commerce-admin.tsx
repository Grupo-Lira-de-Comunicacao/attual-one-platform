"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Check,
  Copy,
  ExternalLink,
  Eye,
  MousePointerClick,
  PauseCircle,
  Play,
  Plus,
  Radio,
  Search,
  Sparkles,
  Square,
  Tv,
} from "lucide-react";

const money = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });

interface LiveSessionRow {
  id: string;
  company_id: string;
  title: string;
  status: "draft" | "live" | "paused" | "ended";
  highlighted_product_id: string | null;
  stream_url: string | null;
  revision: number;
  started_at: string | null;
  ended_at: string | null;
  created_at: string;
  updated_at: string;
  metrics?: { visits: number; clicks: number };
}

interface CatalogProductRow {
  id: string;
  name: string;
  price: number;
  promotionalPrice?: number;
  imageUrl?: string;
  videoUrl?: string;
  status: string;
}

const STATUS_STYLE: Record<LiveSessionRow["status"], { text: string; className: string }> = {
  draft: { text: "Rascunho", className: "border-slate-600/60 bg-slate-800 text-slate-300" },
  live: { text: "Ao vivo", className: "border-red-500/50 bg-red-600/90 text-white" },
  paused: { text: "Pausada", className: "border-amber-400/50 bg-amber-400/20 text-amber-300" },
  ended: { text: "Encerrada", className: "border-slate-700 bg-slate-800/70 text-slate-400" },
};

function effectivePrice(p: CatalogProductRow): number {
  return typeof p.promotionalPrice === "number" && p.promotionalPrice > 0 ? p.promotionalPrice : p.price;
}

export function LiveCommerceAdmin({
  companyId,
  companyName,
  companySlug,
}: {
  companyId?: string;
  companyName?: string;
  companySlug?: string;
}) {
  const [sessions, setSessions] = useState<LiveSessionRow[]>([]);
  const [selectedSessionId, setSelectedSessionId] = useState<string | null>(null);
  const [products, setProducts] = useState<CatalogProductRow[]>([]);
  const [search, setSearch] = useState("");
  const [title, setTitle] = useState("");
  const [streamUrl, setStreamUrl] = useState("");
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<{ kind: "ok" | "err"; text: string } | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    if (!companyId) {
      setLoading(false);
      return;
    }
    try {
      const res = await fetch(`/api/live/sessions?companyId=${encodeURIComponent(companyId)}`, {
        cache: "no-store",
      });
      const body = (await res.json()) as { sessions?: LiveSessionRow[]; error?: string };
      if (!res.ok) throw new Error(body.error || "Não foi possível carregar as sessões.");
      const list = body.sessions ?? [];
      setSessions(list);
      setSelectedSessionId((prev) => {
        if (prev && list.some((s) => s.id === prev)) return prev;
        return list.find((s) => s.status === "live" || s.status === "paused")?.id ?? list[0]?.id ?? null;
      });
    } catch (err) {
      setFeedback({ kind: "err", text: err instanceof Error ? err.message : "Erro ao carregar sessões." });
    } finally {
      setLoading(false);
    }
  }, [companyId]);

  const loadProducts = useCallback(async () => {
    if (!companySlug) return;
    try {
      const res = await fetch(`/api/storefront/${encodeURIComponent(companySlug)}`, { cache: "no-store" });
      if (!res.ok) return;
      const body = (await res.json()) as { products?: CatalogProductRow[] };
      setProducts((body.products ?? []).filter((p) => p.status === "available"));
    } catch {
      /* catálogo opcional enquanto a loja não estiver pública */
    }
  }, [companySlug]);

  useEffect(() => {
    void loadData();
    void loadProducts();
  }, [loadData, loadProducts]);

  const activeSession = useMemo(
    () => sessions.find((s) => s.id === selectedSessionId) ?? null,
    [sessions, selectedSessionId],
  );

  const onAirProduct = useMemo(
    () =>
      activeSession?.highlighted_product_id
        ? products.find((p) => p.id === activeSession.highlighted_product_id) ?? null
        : null,
    [activeSession, products],
  );

  const totalLiveCount = useMemo(
    () => sessions.filter((s) => s.status === "live").length,
    [sessions],
  );
  const totalClicksCount = useMemo(
    () => sessions.reduce((acc, s) => acc + (s.metrics?.clicks ?? 0), 0),
    [sessions],
  );

  const filteredProducts = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = q ? products.filter((p) => p.name.toLowerCase().includes(q)) : products;
    return [...list].sort((a, b) => Number(Boolean(b.videoUrl)) - Number(Boolean(a.videoUrl)));
  }, [products, search]);

  const publicUrl = useMemo(() => {
    if (!companySlug) return "";
    if (companySlug === "padaria-conquista") return "https://padariaconquista.grupolira.com/live";
    if (typeof window !== "undefined") return `${window.location.origin}/loja/${companySlug}/live`;
    return `/loja/${companySlug}/live`;
  }, [companySlug]);

  const overlayUrl = publicUrl ? `${publicUrl}?overlay=1` : "";

  async function handleCopy(key: string, value: string) {
    if (!value) return;
    try {
      await navigator.clipboard.writeText(value);
      setCopiedKey(key);
      window.setTimeout(() => setCopiedKey(null), 1800);
    } catch {
      setFeedback({ kind: "err", text: "Não foi possível copiar o link." });
    }
  }

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    if (!companyId || !title.trim()) return;
    setBusy(true);
    setFeedback(null);
    try {
      const res = await fetch("/api/live/sessions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          companyId,
          title: title.trim(),
          streamUrl: streamUrl.trim() || null,
        }),
      });
      const body = (await res.json()) as { session?: LiveSessionRow; error?: string };
      if (!res.ok) throw new Error(body.error || "Erro ao criar sessão.");
      setTitle("");
      setStreamUrl("");
      if (body.session) {
        setSessions((prev) => [{ ...body.session!, metrics: { visits: 0, clicks: 0 } }, ...prev]);
        setSelectedSessionId(body.session.id);
      }
      setFeedback({ kind: "ok", text: "Sessão criada em rascunho." });
    } catch (err) {
      setFeedback({ kind: "err", text: err instanceof Error ? err.message : "Erro ao criar sessão." });
    } finally {
      setBusy(false);
    }
  }

  async function updateSession(patch: { status?: LiveSessionRow["status"]; highlightedProductId?: string | null }) {
    if (!companyId || !activeSession) return;
    setBusy(true);
    setFeedback(null);
    try {
      const res = await fetch("/api/live/sessions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          companyId,
          sessionId: activeSession.id,
          ...patch,
        }),
      });
      const body = (await res.json()) as { session?: LiveSessionRow; error?: string };
      if (!res.ok) throw new Error(body.error || "Falha ao atualizar sessão.");
      if (body.session) {
        setSessions((prev) =>
          prev.map((s) => (s.id === body.session!.id ? { ...body.session!, metrics: s.metrics } : s)),
        );
      }
      setFeedback({
        kind: "ok",
        text: patch.highlightedProductId !== undefined ? "Produto em destaque atualizado!" : "Status da live atualizado!",
      });
    } catch (err) {
      setFeedback({ kind: "err", text: err instanceof Error ? err.message : "Erro ao atualizar." });
    } finally {
      setBusy(false);
    }
  }

  if (!companyId) {
    return (
      <div className="page">
        <div className="rounded-3xl border border-[#232b42] bg-[#0b101d] p-8 text-slate-100 shadow-2xl">
          <p className="text-[11px] font-black uppercase tracking-[0.2em] text-[#b4a7ff]">LIVE COMMERCE</p>
          <h1 className="mt-1 text-2xl font-black">Mesa de operação da live</h1>
          <p className="mt-2 text-sm text-slate-400">Selecione uma empresa para gerenciar sessões ao vivo.</p>
        </div>
      </div>
    );
  }

  return (
    <div className="page">
      <div className="space-y-5 rounded-3xl border border-[#232b42] bg-[#0b101d] p-5 text-slate-100 shadow-2xl sm:p-6">
        {/* Cabeçalho */}
        <header className="flex flex-wrap items-end justify-between gap-4 border-b border-[#1d253a] pb-4">
          <div>
            <p className="text-[11px] font-black uppercase tracking-[0.2em] text-[#b4a7ff]">
              DIREÇÃO COMERCIAL · {companyName || "ATTUAL ONE"}
            </p>
            <h1 className="mt-1 text-2xl font-black tracking-tight text-white sm:text-3xl">
              Mesa de operação da live
            </h1>
            <p className="mt-1 text-xs text-slate-400 sm:text-sm">
              Atualize o produto exibido no celular dos clientes e no OBS Studio em tempo real.
            </p>
          </div>
          <span className="inline-flex items-center gap-2 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-3 py-1 text-[11px] font-bold text-emerald-300">
            <span className="h-2 w-2 rounded-full bg-emerald-400" />
            Sincronização conectada
          </span>
        </header>

        {feedback && (
          <div
            className={`rounded-xl border px-4 py-2.5 text-xs font-bold ${
              feedback.kind === "ok"
                ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-200"
                : "border-red-500/40 bg-red-500/10 text-red-200"
            }`}
          >
            {feedback.text}
          </div>
        )}

        {/* 4 KPIs superiores (estilo Live Commerce Control Lab) */}
        <section className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <div className="rounded-2xl border border-[#1f2840] bg-[#111728] p-4">
            <p className="text-[11px] font-bold text-slate-400">Sessões cadastradas</p>
            <strong className="mt-2 block text-3xl font-black text-white">{sessions.length}</strong>
            <small className="text-[10px] text-slate-500">Nesta empresa</small>
          </div>
          <div className="rounded-2xl border border-[#1f2840] bg-[#111728] p-4">
            <p className="text-[11px] font-bold text-slate-400">Sessões ao vivo</p>
            <strong className="mt-2 block text-3xl font-black text-white">{totalLiveCount}</strong>
            <small className="text-[10px] text-slate-500">Estado comercial</small>
          </div>
          <div className="rounded-2xl border border-[#1f2840] bg-[#111728] p-4">
            <p className="text-[11px] font-bold text-slate-400">Cliques contabilizados</p>
            <strong className="mt-2 block text-3xl font-black text-white">{totalClicksCount}</strong>
            <small className="text-[10px] text-slate-500">Interesse na vitrine</small>
          </div>
          <div className="rounded-2xl border border-[#1f2840] bg-[#111728] p-4">
            <p className="text-[11px] font-bold text-slate-400">Produtos disponíveis</p>
            <strong className="mt-2 block text-3xl font-black text-white">{products.length}</strong>
            <small className="text-[10px] text-slate-500">Catálogo real sincronizado</small>
          </div>
        </section>

        {/* Sessão selecionada + botões de estado */}
        {activeSession && (
          <section className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#1f2840] bg-[#111728] px-4 py-3.5">
            <div className="min-w-0">
              <p className="text-[10px] font-black uppercase tracking-[0.18em] text-slate-400">Sessão selecionada</p>
              <div className="mt-0.5 flex flex-wrap items-center gap-2">
                <strong className="truncate text-lg font-black text-white">{activeSession.title}</strong>
                <span className={`rounded-full border px-2.5 py-0.5 text-[10px] font-black uppercase ${STATUS_STYLE[activeSession.status].className}`}>
                  {STATUS_STYLE[activeSession.status].text}
                </span>
              </div>
            </div>
            <div className="flex flex-wrap gap-2">
              {(activeSession.status === "draft" || activeSession.status === "paused") && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void updateSession({ status: "live" })}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-red-600 px-3.5 py-2 text-xs font-black text-white transition hover:bg-red-500 disabled:opacity-50"
                >
                  <Radio size={14} /> Iniciar live
                </button>
              )}
              {activeSession.status === "live" && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void updateSession({ status: "paused" })}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-amber-400 px-3.5 py-2 text-xs font-black text-amber-950 transition hover:bg-amber-300 disabled:opacity-50"
                >
                  <PauseCircle size={14} /> Pausar
                </button>
              )}
              {activeSession.status !== "ended" && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void updateSession({ status: "ended" })}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-[#2d3857] bg-[#182038] px-3.5 py-2 text-xs font-bold text-slate-200 transition hover:bg-[#212c4a] disabled:opacity-50"
                >
                  <Square size={13} /> Encerrar
                </button>
              )}
            </div>
          </section>
        )}

        {/* Área principal: Produto NO AR (esq) + Link da vitrine & Estatísticas (dir) */}
        <div className="grid gap-4 lg:grid-cols-[1.45fr_1fr]">
          {/* Coluna Esquerda: Hero NO AR + Próximo item */}
          <div className="space-y-4">
            <section className="rounded-2xl border border-[#283352] bg-[#111728] p-4 sm:p-5">
              <div className="mb-3 flex items-center justify-between gap-2">
                <h2 className="text-sm font-black text-white">Produto NO AR</h2>
                {activeSession && (
                  <span className="rounded-full border border-[#2d3857] bg-[#182038] px-2.5 py-0.5 text-[11px] font-bold text-[#c4b8ff]">
                    Sequência {activeSession.revision}
                  </span>
                )}
              </div>

              <div className="relative overflow-hidden rounded-2xl border border-[#3a3366] bg-gradient-to-br from-[#1b1f3b] via-[#221d42] to-[#11162a] p-5">
                {onAirProduct ? (
                  <div className="flex flex-wrap items-center gap-4">
                    {onAirProduct.imageUrl ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={onAirProduct.imageUrl}
                        alt={onAirProduct.name}
                        className="h-24 w-24 shrink-0 rounded-xl border border-white/15 object-cover shadow-lg"
                      />
                    ) : (
                      <div className="grid h-24 w-24 shrink-0 place-items-center rounded-xl border border-white/15 bg-white/5 text-[#b4a7ff]">
                        <Sparkles size={28} />
                      </div>
                    )}
                    <div className="min-w-0 flex-1">
                      <span className="inline-flex items-center gap-1 rounded-full bg-white/10 px-2.5 py-0.5 text-[10px] font-black uppercase tracking-wider text-[#d6ccff]">
                        Produto em destaque
                      </span>
                      <h3 className="mt-2 text-2xl font-black leading-tight text-white">{onAirProduct.name}</h3>
                      <div className="mt-1.5 flex items-baseline gap-2.5">
                        <strong className="text-2xl font-black text-[#c7bcff]">
                          {money.format(effectivePrice(onAirProduct))}
                        </strong>
                        {typeof onAirProduct.promotionalPrice === "number" &&
                          onAirProduct.promotionalPrice > 0 &&
                          onAirProduct.promotionalPrice < onAirProduct.price && (
                            <span className="text-sm text-slate-400 line-through">
                              {money.format(onAirProduct.price)}
                            </span>
                          )}
                      </div>
                    </div>
                    {activeSession && activeSession.status !== "ended" && (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void updateSession({ highlightedProductId: null })}
                        className="shrink-0 rounded-xl border border-white/20 bg-white/10 px-3 py-1.5 text-xs font-bold text-white hover:bg-white/20"
                      >
                        Tirar do ar
                      </button>
                    )}
                  </div>
                ) : (
                  <div className="py-4 text-center">
                    <p className="text-xs font-black uppercase tracking-[0.18em] text-[#b4a7ff]">Nenhum produto no ar</p>
                    <p className="mt-1 text-xs text-slate-400">
                      Escolha um item na lista abaixo para exibir agora no celular e no OBS.
                    </p>
                  </div>
                )}
              </div>

              {/* Lista: Escolha o próximo item */}
              <div className="mt-5 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-xs font-black uppercase tracking-wider text-slate-300">
                    Escolha o próximo item ({filteredProducts.length})
                  </h3>
                  <div className="relative">
                    <Search size={13} className="pointer-events-none absolute left-2.5 top-2.5 text-slate-500" />
                    <input
                      value={search}
                      onChange={(e) => setSearch(e.target.value)}
                      placeholder="Buscar produto..."
                      className="rounded-xl border border-[#2a3452] bg-[#0b101d] py-1.5 pl-8 pr-3 text-xs text-slate-100 placeholder:text-slate-500 focus:border-[#b4a7ff] focus:outline-none"
                    />
                  </div>
                </div>

                {!activeSession ? (
                  <p className="text-xs text-slate-400">Crie uma sessão no painel ao lado para destacar produtos.</p>
                ) : filteredProducts.length === 0 ? (
                  <p className="text-xs text-slate-400">Nenhum produto público encontrado.</p>
                ) : (
                  <div className="max-h-[360px] space-y-2 overflow-y-auto pr-1">
                    {filteredProducts.map((p) => {
                      const isOnAir = activeSession.highlighted_product_id === p.id;
                      return (
                        <div
                          key={p.id}
                          className={`flex items-center justify-between gap-3 rounded-xl border px-3 py-2.5 transition ${
                            isOnAir
                              ? "border-[#8f7dff] bg-[#211d40]"
                              : "border-[#1f2840] bg-[#0d1323] hover:border-[#344166]"
                          }`}
                        >
                          <div className="flex min-w-0 items-center gap-3">
                            {p.imageUrl ? (
                              // eslint-disable-next-line @next/next/no-img-element
                              <img src={p.imageUrl} alt={p.name} className="h-10 w-10 shrink-0 rounded-lg object-cover" />
                            ) : (
                              <div className="grid h-10 w-10 shrink-0 place-items-center rounded-lg bg-[#182038] text-[#b4a7ff]">
                                <Sparkles size={14} />
                              </div>
                            )}
                            <div className="min-w-0">
                              <strong className="block truncate text-xs font-bold text-white">{p.name}</strong>
                              <span className="flex items-center gap-1.5 text-[11px] text-slate-400">
                                {money.format(effectivePrice(p))}
                                {p.videoUrl && <Play size={10} className="text-[#b4a7ff]" />}
                              </span>
                            </div>
                          </div>

                          <button
                            type="button"
                            disabled={busy || activeSession.status === "ended"}
                            onClick={() => void updateSession({ highlightedProductId: isOnAir ? null : p.id })}
                            className={`shrink-0 rounded-lg px-3 py-1.5 text-[11px] font-black transition disabled:opacity-40 ${
                              isOnAir
                                ? "bg-red-600 text-white hover:bg-red-500"
                                : "bg-[#c7bcff] text-[#14102b] hover:bg-[#d8d0ff]"
                            }`}
                          >
                            {isOnAir ? "No ar" : "Destacar"}
                          </button>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </section>
          </div>

          {/* Coluna Direita: Link da vitrine + Estatísticas + Sessões */}
          <div className="space-y-4">
            {/* Link da vitrine */}
            {publicUrl && (
              <section className="rounded-2xl border border-[#1f2840] bg-[#111728] p-4 space-y-3">
                <h2 className="text-sm font-black text-white">Link da vitrine</h2>
                <div className="rounded-xl border border-[#232d48] bg-[#0b101d] px-3 py-2">
                  <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500">Celular do cliente</p>
                  <code className="mt-1 block truncate text-xs text-slate-200">{publicUrl}</code>
                </div>
                <div className="flex flex-wrap gap-2">
                  <a
                    href={publicUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1.5 rounded-xl bg-[#c7bcff] px-3.5 py-2 text-xs font-black text-[#14102b] hover:bg-[#d8d0ff]"
                  >
                    <ExternalLink size={13} /> Abrir vitrine
                  </a>
                  <button
                    type="button"
                    onClick={() => void handleCopy("pub", publicUrl)}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-[#2d3857] bg-[#182038] px-3.5 py-2 text-xs font-bold text-slate-200 hover:bg-[#212c4a]"
                  >
                    {copiedKey === "pub" ? <Check size={13} /> : <Copy size={13} />}
                    {copiedKey === "pub" ? "Copiado" : "Copiar link"}
                  </button>
                </div>

                <div className="border-t border-[#1d253a] pt-3">
                  <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500">Overlay OBS (Browser Source)</p>
                  <div className="mt-1.5 flex items-center gap-2">
                    <code className="min-w-0 flex-1 truncate rounded-lg bg-[#0b101d] px-2.5 py-1.5 text-[11px] text-slate-300">
                      {overlayUrl}
                    </code>
                    <button
                      type="button"
                      onClick={() => void handleCopy("obs", overlayUrl)}
                      className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-[#2d3857] bg-[#182038] px-2.5 py-1.5 text-[11px] font-bold text-slate-200 hover:bg-[#212c4a]"
                    >
                      {copiedKey === "obs" ? <Check size={12} /> : <Copy size={12} />}
                      {copiedKey === "obs" ? "Copiado" : "OBS"}
                    </button>
                  </div>
                </div>
              </section>
            )}

            {/* Estatísticas da sessão */}
            <section className="rounded-2xl border border-[#1f2840] bg-[#111728] p-4">
              <p className="text-[10px] font-black uppercase tracking-[0.18em] text-slate-400">
                Estatísticas da sessão
              </p>
              <div className="mt-3 grid grid-cols-2 gap-3">
                <div className="rounded-xl border border-[#1f2840] bg-[#0b101d] p-3.5">
                  <span className="flex items-center gap-1.5 text-[11px] font-bold text-slate-400">
                    <Eye size={13} /> Visitas
                  </span>
                  <strong className="mt-1.5 block text-3xl font-black text-white">
                    {activeSession?.metrics?.visits ?? 0}
                  </strong>
                  <small className="text-[10px] text-slate-500">Na sessão atual</small>
                </div>
                <div className="rounded-xl border border-[#1f2840] bg-[#0b101d] p-3.5">
                  <span className="flex items-center gap-1.5 text-[11px] font-bold text-slate-400">
                    <MousePointerClick size={13} /> Cliques
                  </span>
                  <strong className="mt-1.5 block text-3xl font-black text-white">
                    {activeSession?.metrics?.clicks ?? 0}
                  </strong>
                  <small className="text-[10px] text-slate-500">Interesse no produto</small>
                </div>
              </div>
            </section>

            {/* Nova sessão + lista de sessões */}
            <section className="rounded-2xl border border-[#1f2840] bg-[#111728] p-4 space-y-3">
              <h2 className="text-sm font-black text-white">Sessões</h2>
              <form onSubmit={handleCreate} className="space-y-2">
                <input
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="Nova live (ex.: Sexta da Pizza)"
                  className="w-full rounded-xl border border-[#2a3452] bg-[#0b101d] px-3 py-2 text-xs text-white placeholder:text-slate-500 focus:border-[#b4a7ff] focus:outline-none"
                  required
                />
                <input
                  value={streamUrl}
                  onChange={(e) => setStreamUrl(e.target.value)}
                  placeholder="URL player HTTPS (opcional)"
                  className="w-full rounded-xl border border-[#2a3452] bg-[#0b101d] px-3 py-2 text-xs text-white placeholder:text-slate-500 focus:border-[#b4a7ff] focus:outline-none"
                />
                <button
                  type="submit"
                  disabled={busy || !title.trim()}
                  className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-[#c7bcff] px-3.5 py-2 text-xs font-black text-[#14102b] hover:bg-[#d8d0ff] disabled:opacity-45"
                >
                  <Plus size={14} /> Criar sessão
                </button>
              </form>

              <div className="space-y-2 border-t border-[#1d253a] pt-3">
                {loading ? (
                  <p className="text-xs text-slate-400">Carregando...</p>
                ) : sessions.length === 0 ? (
                  <div className="rounded-xl border border-dashed border-[#2a3452] p-4 text-center text-xs text-slate-500">
                    <Tv className="mx-auto mb-1.5 opacity-60" size={20} />
                    Nenhuma sessão ainda.
                  </div>
                ) : (
                  sessions.map((s) => {
                    const st = STATUS_STYLE[s.status];
                    const isSelected = s.id === activeSession?.id;
                    return (
                      <button
                        key={s.id}
                        type="button"
                        onClick={() => setSelectedSessionId(s.id)}
                        className={`w-full rounded-xl border p-3 text-left transition ${
                          isSelected
                            ? "border-[#8f7dff] bg-[#1e1b38]"
                            : "border-[#1f2840] bg-[#0b101d] hover:border-[#344166]"
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <strong className="truncate text-xs font-bold text-white">{s.title}</strong>
                          <span className={`shrink-0 rounded-full border px-2 py-0.5 text-[9px] font-black uppercase ${st.className}`}>
                            {st.text}
                          </span>
                        </div>
                        <div className="mt-1 flex items-center gap-3 text-[10px] text-slate-400">
                          <span>{s.metrics?.visits ?? 0} visitas</span>
                          <span>{s.metrics?.clicks ?? 0} cliques</span>
                          <span>rev {s.revision}</span>
                        </div>
                      </button>
                    );
                  })
                )}
              </div>
            </section>
          </div>
        </div>
      </div>
    </div>
  );
}
