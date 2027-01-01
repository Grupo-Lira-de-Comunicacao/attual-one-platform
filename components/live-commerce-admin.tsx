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

const STATUS_LABEL: Record<LiveSessionRow["status"], { text: string; className: string }> = {
  draft: { text: "Rascunho", className: "bg-slate-200 text-slate-800" },
  live: { text: "Ao vivo", className: "bg-red-600 text-white" },
  paused: { text: "Pausada", className: "bg-amber-400 text-amber-950" },
  ended: { text: "Encerrada", className: "bg-slate-700 text-slate-100" },
};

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
        <section className="page-heading">
          <div>
            <p className="eyebrow">LIVE COMMERCE</p>
            <h1>Live Commerce</h1>
            <p>Selecione uma empresa para gerenciar sessões ao vivo.</p>
          </div>
        </section>
      </div>
    );
  }

  return (
    <div className="page space-y-6">
      <section className="page-heading">
        <div>
          <p className="eyebrow">{companyName || "LIVE COMMERCE"}</p>
          <h1>Mesa de Live Commerce</h1>
          <p>Destaque produtos reais do catálogo ao vivo — atualiza no celular e no OBS sem recarregar.</p>
        </div>
      </section>

      {feedback && (
        <div
          className={`rounded-xl border px-4 py-3 text-sm font-semibold ${
            feedback.kind === "ok"
              ? "border-emerald-300 bg-emerald-50 text-emerald-900"
              : "border-red-300 bg-red-50 text-red-900"
          }`}
        >
          {feedback.text}
        </div>
      )}

      {/* Links públicos e OBS */}
      {publicUrl && (
        <section className="grid gap-3 md:grid-cols-2">
          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
            <p className="text-xs font-bold uppercase tracking-wider text-slate-500">Vitrine do cliente (celular)</p>
            <div className="mt-2 flex items-center gap-2">
              <code className="min-w-0 flex-1 truncate rounded-lg bg-slate-100 px-2.5 py-1.5 text-xs text-slate-800">
                {publicUrl}
              </code>
              <button
                type="button"
                onClick={() => void handleCopy("pub", publicUrl)}
                className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-50"
              >
                {copiedKey === "pub" ? <Check size={14} /> : <Copy size={14} />}
                {copiedKey === "pub" ? "Copiado" : "Copiar"}
              </button>
              <a
                href={publicUrl}
                target="_blank"
                rel="noreferrer"
                className="inline-flex shrink-0 items-center rounded-lg border border-slate-200 p-1.5 text-slate-700 hover:bg-slate-50"
                aria-label="Abrir vitrine ao vivo"
              >
                <ExternalLink size={14} />
              </a>
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
            <p className="text-xs font-bold uppercase tracking-wider text-slate-500">Overlay transparente (OBS Browser Source)</p>
            <div className="mt-2 flex items-center gap-2">
              <code className="min-w-0 flex-1 truncate rounded-lg bg-slate-100 px-2.5 py-1.5 text-xs text-slate-800">
                {overlayUrl}
              </code>
              <button
                type="button"
                onClick={() => void handleCopy("obs", overlayUrl)}
                className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-50"
              >
                {copiedKey === "obs" ? <Check size={14} /> : <Copy size={14} />}
                {copiedKey === "obs" ? "Copiado" : "Copiar"}
              </button>
            </div>
          </div>
        </section>
      )}

      {/* Criar sessão */}
      <form onSubmit={handleCreate} className="grid gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm md:grid-cols-[1fr_1fr_auto] md:items-end">
        <label className="grid gap-1 text-xs font-bold text-slate-600">
          Título da live
          <input
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Ex.: Live Sexta da Pizza"
            className="rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-900"
            required
          />
        </label>
        <label className="grid gap-1 text-xs font-bold text-slate-600">
          URL do player HTTPS (opcional)
          <input
            value={streamUrl}
            onChange={(e) => setStreamUrl(e.target.value)}
            placeholder="https://www.youtube.com/embed/..."
            className="rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-900"
          />
        </label>
        <button
          type="submit"
          disabled={busy || !title.trim()}
          className="primary-button inline-flex items-center justify-center gap-2 disabled:opacity-50"
        >
          <Plus size={16} /> Nova sessão
        </button>
      </form>

      {/* Sessões + controle */}
      <div className="grid gap-4 lg:grid-cols-[320px_1fr]">
        <aside className="space-y-2">
          <h2 className="text-xs font-bold uppercase tracking-wider text-slate-500">Sessões</h2>
          {loading ? (
            <p className="text-sm text-slate-500">Carregando...</p>
          ) : sessions.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-300 p-5 text-center text-sm text-slate-500">
              <Tv className="mx-auto mb-2 opacity-60" size={24} />
              Nenhuma sessão criada ainda.
            </div>
          ) : (
            sessions.map((s) => {
              const st = STATUS_LABEL[s.status];
              const isSelected = s.id === activeSession?.id;
              return (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => setSelectedSessionId(s.id)}
                  className={`w-full rounded-2xl border p-3.5 text-left transition ${
                    isSelected
                      ? "border-[#0f4c5c] bg-[#0f4c5c]/5 shadow-sm"
                      : "border-slate-200 bg-white hover:border-slate-300"
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <strong className="truncate text-sm font-bold text-slate-900">{s.title}</strong>
                    <span className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-black uppercase ${st.className}`}>
                      {st.text}
                    </span>
                  </div>
                  <div className="mt-2 flex items-center gap-3 text-xs text-slate-500">
                    <span className="inline-flex items-center gap-1"><Eye size={12} /> {s.metrics?.visits ?? 0}</span>
                    <span className="inline-flex items-center gap-1"><MousePointerClick size={12} /> {s.metrics?.clicks ?? 0}</span>
                    <span>rev {s.revision}</span>
                  </div>
                </button>
              );
            })
          )}
        </aside>

        {/* Mesa de controle da sessão selecionada */}
        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          {!activeSession ? (
            <p className="text-sm text-slate-500">Crie ou selecione uma sessão ao lado para colocar produtos no ar.</p>
          ) : (
            <div className="space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2">
                    <h2 className="text-xl font-black text-slate-900">{activeSession.title}</h2>
                    <span className={`rounded-full px-2.5 py-0.5 text-[10px] font-black uppercase ${STATUS_LABEL[activeSession.status].className}`}>
                      {STATUS_LABEL[activeSession.status].text}
                    </span>
                  </div>
                  <p className="mt-1 text-xs text-slate-500">
                    Visitas: <strong>{activeSession.metrics?.visits ?? 0}</strong> · Cliques no produto:{" "}
                    <strong>{activeSession.metrics?.clicks ?? 0}</strong> · Revisão <strong>{activeSession.revision}</strong>
                  </p>
                </div>

                <div className="flex flex-wrap gap-2">
                  {(activeSession.status === "draft" || activeSession.status === "paused") && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void updateSession({ status: "live" })}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-red-600 px-3.5 py-2 text-xs font-black text-white hover:bg-red-700 disabled:opacity-50"
                    >
                      <Radio size={14} /> Iniciar live
                    </button>
                  )}
                  {activeSession.status === "live" && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void updateSession({ status: "paused" })}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-amber-400 px-3.5 py-2 text-xs font-black text-amber-950 hover:bg-amber-300 disabled:opacity-50"
                    >
                      <PauseCircle size={14} /> Pausar
                    </button>
                  )}
                  {activeSession.status !== "ended" && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void updateSession({ status: "ended" })}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 px-3.5 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
                    >
                      <Square size={13} /> Encerrar
                    </button>
                  )}
                </div>
              </div>

              {/* Catálogo real */}
              <div className="space-y-3 border-t border-slate-100 pt-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-sm font-black text-slate-800">Colocar produto no ar ({filteredProducts.length})</h3>
                  <div className="relative">
                    <Search size={14} className="pointer-events-none absolute left-2.5 top-2.5 text-slate-400" />
                    <input
                      value={search}
                      onChange={(e) => setSearch(e.target.value)}
                      placeholder="Buscar produto..."
                      className="rounded-xl border border-slate-300 py-1.5 pl-8 pr-3 text-xs text-slate-900"
                    />
                  </div>
                </div>

                {filteredProducts.length === 0 ? (
                  <p className="text-xs text-slate-500">
                    Nenhum produto público encontrado. Confirme se a loja está pública em Configurações.
                  </p>
                ) : (
                  <div className="grid max-h-[420px] gap-2 overflow-y-auto pr-1 sm:grid-cols-2">
                    {filteredProducts.map((p) => {
                      const isOnAir = activeSession.highlighted_product_id === p.id;
                      const displayPrice =
                        typeof p.promotionalPrice === "number" && p.promotionalPrice > 0 ? p.promotionalPrice : p.price;
                      return (
                        <div
                          key={p.id}
                          className={`flex items-center justify-between gap-3 rounded-xl border p-2.5 ${
                            isOnAir ? "border-red-500 bg-red-50" : "border-slate-200 bg-white"
                          }`}
                        >
                          <div className="flex min-w-0 items-center gap-2.5">
                            {p.imageUrl ? (
                              // eslint-disable-next-line @next/next/no-img-element
                              <img src={p.imageUrl} alt={p.name} className="h-11 w-11 shrink-0 rounded-lg object-cover" />
                            ) : (
                              <div className="grid h-11 w-11 shrink-0 place-items-center rounded-lg bg-slate-100 text-slate-400">
                                <Sparkles size={16} />
                              </div>
                            )}
                            <div className="min-w-0">
                              <strong className="block truncate text-xs font-bold text-slate-900">{p.name}</strong>
                              <span className="flex items-center gap-1.5 text-xs text-slate-600">
                                {money.format(displayPrice)}
                                {p.videoUrl && <Play size={10} className="text-sky-600" />}
                              </span>
                            </div>
                          </div>

                          <button
                            type="button"
                            disabled={busy || activeSession.status === "ended"}
                            onClick={() => void updateSession({ highlightedProductId: isOnAir ? null : p.id })}
                            className={`shrink-0 rounded-lg px-2.5 py-1.5 text-[11px] font-black transition disabled:opacity-40 ${
                              isOnAir
                                ? "bg-red-600 text-white hover:bg-red-700"
                                : "bg-[#0f4c5c] text-white hover:bg-[#136074]"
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
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
