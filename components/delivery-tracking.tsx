"use client";

import { useEffect, useMemo, useState } from "react";
import { ArrowLeft, Bike, CheckCircle2, Clock3, Instagram, MapPin, PackageCheck, RefreshCw, Star, Store } from "lucide-react";
import { DELIVERY_RATING_TAGS, type DeliveryRatingSummary, type PublicDeliveryTracking } from "@/lib/delivery-types";

const steps = [
  ["pending", "Pedido recebido"],
  ["ready", "Pronto para sair"],
  ["out_for_delivery", "Saiu para entrega"],
  ["delivered", "Entregue"],
] as const;

const rank: Record<string, number> = { pending: 0, assigned: 0, ready: 1, out_for_delivery: 2, delivered: 3, cancelled: -1 };
const starLabels: Record<number, string> = {
  1: "Precisa melhorar",
  2: "Regular",
  3: "Boa",
  4: "Muito boa",
  5: "Excelente!",
};

export function DeliveryTracking({ token, slug }: { token: string; slug?: string }) {
  const backHref = slug ? `/loja/${encodeURIComponent(slug)}` : null;
  const [tracking, setTracking] = useState<PublicDeliveryTracking | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);

  async function refresh() {
    try {
      const response = await fetch(`/api/delivery/track/${encodeURIComponent(token)}`, { cache: "no-store" });
      const body = await response.json() as { tracking?: PublicDeliveryTracking; error?: string };
      if (!response.ok || !body.tracking) throw new Error(body.error || "Não foi possível acompanhar a entrega.");
      setTracking(body.tracking);
      setError("");
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "Não foi possível acompanhar a entrega.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void refresh();
    const timer = window.setInterval(() => void refresh(), 5000);
    return () => window.clearInterval(timer);
  }, [token]);

  const mapUrl = useMemo(() => {
    const loc = tracking?.currentLocation;
    if (!loc) return null;
    const d = 0.012;
    const bbox = `${loc.lng - d}%2C${loc.lat - d}%2C${loc.lng + d}%2C${loc.lat + d}`;
    return `https://www.openstreetmap.org/export/embed.html?bbox=${bbox}&layer=mapnik&marker=${loc.lat}%2C${loc.lng}`;
  }, [tracking?.currentLocation]);

  if (loading) return <main className="min-h-screen bg-slate-50 grid place-items-center p-6"><div className="text-center"><RefreshCw className="mx-auto mb-3 animate-spin"/><p>Localizando seu pedido...</p></div></main>;
  if (!tracking) return <main className="min-h-screen bg-slate-50 grid place-items-center p-6"><div className="max-w-md rounded-2xl bg-white p-8 shadow"><h1 className="text-xl font-black">Rastreamento indisponível</h1><p className="mt-3 text-sm text-slate-600">{error}</p>{backHref && <a href={backHref} className="mt-5 inline-flex items-center gap-2 rounded-xl bg-slate-950 px-4 py-2.5 text-sm font-bold text-white"><ArrowLeft size={16}/> Voltar à loja</a>}</div></main>;

  const currentRank = rank[tracking.deliveryStatus] ?? 0;
  const destination = tracking.destination ? [tracking.destination.street, tracking.destination.number, tracking.destination.district, tracking.destination.city].filter(Boolean).join(", ") : "Endereço de entrega";

  return <main className="min-h-screen bg-slate-100 text-slate-900">
    <header className="bg-slate-950 px-5 py-5 text-white">
      <div className="mx-auto max-w-3xl">
        {backHref && <a href={backHref} className="mb-3 inline-flex items-center gap-1.5 text-xs font-bold text-slate-300 hover:text-white"><ArrowLeft size={14}/> Voltar à loja</a>}
        <div className="flex items-center justify-between gap-4">
          <div><p className="text-xs font-black tracking-[.18em] text-sky-400">SIGA SUA ENTREGA</p><h1 className="mt-1 text-xl font-black">{tracking.storeName}</h1></div>
          <span className="rounded-xl bg-white/10 px-3 py-2 text-sm font-bold">Pedido #{tracking.orderNumber}</span>
        </div>
      </div>
    </header>

    <div className="mx-auto grid max-w-3xl gap-4 p-4 sm:p-6">
      {tracking.deliveryStatus === "cancelled" ? <section className="rounded-2xl bg-white p-6 shadow-sm"><h2 className="font-black text-red-600">Entrega cancelada</h2><p className="mt-2 text-sm text-slate-600">Entre em contato com o estabelecimento para mais informações.</p></section> : <>
        <section className="rounded-2xl bg-white p-5 shadow-sm">
          <div className="flex items-start gap-4">
            <span className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-sky-100 text-sky-700"><Bike/></span>
            <div className="min-w-0 flex-1"><p className="text-xs font-bold uppercase tracking-wider text-slate-500">Status agora</p><h2 className="mt-1 text-xl font-black">{tracking.deliveryStatus === "out_for_delivery" ? "Seu pedido está a caminho" : tracking.deliveryStatus === "delivered" ? "Pedido entregue" : tracking.deliveryStatus === "ready" ? "Pedido pronto" : tracking.driverName ? "Motoboy designado" : "Preparando seu pedido"}</h2>{tracking.driverName && !tracking.driverProfile && <p className="mt-2 text-sm text-slate-600">Entregador: <strong>{tracking.driverName}</strong></p>}</div>
          </div>
          {tracking.driverProfile && (
            <div className="mt-4 flex items-center gap-3.5 rounded-xl border border-slate-100 bg-slate-50 p-3.5">
              {tracking.driverProfile.photoUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={tracking.driverProfile.photoUrl} alt={tracking.driverProfile.name} className="h-14 w-14 shrink-0 rounded-full object-cover ring-2 ring-white shadow-sm" />
              ) : (
                <span className="grid h-14 w-14 shrink-0 place-items-center rounded-full bg-sky-100 text-base font-black text-sky-700 ring-2 ring-white shadow-sm">
                  {tracking.driverProfile.name.trim().split(/\s+/).map((p) => p[0]).slice(0, 2).join("").toUpperCase()}
                </span>
              )}
              <div className="min-w-0 flex-1">
                <p className="text-[10px] font-black uppercase tracking-wider text-slate-500">Seu entregador</p>
                <strong className="block truncate text-base font-black text-slate-900">{tracking.driverProfile.name}</strong>
                {(tracking.driverProfile.vehicleModel || tracking.driverProfile.vehicleColor || tracking.driverProfile.vehiclePlate) && (
                  <p className="text-xs font-semibold text-slate-600">
                    {[tracking.driverProfile.vehicleModel, tracking.driverProfile.vehicleColor].filter(Boolean).join(" · ")}
                    {tracking.driverProfile.vehiclePlate && (
                      <>
                        {(tracking.driverProfile.vehicleModel || tracking.driverProfile.vehicleColor) ? " · " : ""}
                        <span className="whitespace-nowrap">{tracking.driverProfile.vehiclePlate}</span>
                      </>
                    )}
                  </p>
                )}
                {tracking.driverProfile.instagram && (
                  <a
                    href={`https://instagram.com/${encodeURIComponent(tracking.driverProfile.instagram)}`}
                    target="_blank"
                    rel="noreferrer"
                    className="mt-1 inline-flex items-center gap-1 text-xs font-bold text-pink-600 hover:underline"
                  >
                    <Instagram size={12} /> @{tracking.driverProfile.instagram}
                  </a>
                )}
              </div>
            </div>
          )}
        </section>

        {tracking.deliveryStatus === "delivered" && (
          <DeliveryRatingCard
            token={token}
            driverName={tracking.driverName}
            existing={tracking.rating}
            onSaved={(saved) => setTracking((prev) => (prev ? { ...prev, rating: saved } : prev))}
          />
        )}

        <section className="overflow-hidden rounded-2xl bg-white shadow-sm">
          {mapUrl && tracking.deliveryStatus === "out_for_delivery" ? <iframe title="Localização do motoboy" src={mapUrl} className="h-72 w-full border-0" loading="lazy"/> : <div className="grid h-52 place-items-center bg-slate-200 p-6 text-center text-slate-600"><div><MapPin className="mx-auto mb-3"/><strong className="block">{tracking.deliveryStatus === "delivered" ? "Entrega concluída" : "O mapa aparece quando o motoboy iniciar a rota"}</strong><small className="mt-2 block">A localização é atualizada automaticamente.</small></div></div>}
          <div className="flex items-start gap-3 border-t border-slate-100 p-4"><MapPin className="mt-0.5 shrink-0 text-slate-500" size={18}/><div><small className="font-bold text-slate-500">Destino</small><p className="text-sm font-semibold">{destination}</p></div></div>
          {tracking.currentLocation && <div className="flex items-center gap-2 border-t border-slate-100 px-4 py-3 text-xs text-slate-500"><Clock3 size={14}/> Última localização: {new Date(tracking.currentLocation.updatedAt).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit", second: "2-digit" })}</div>}
        </section>

        <section className="rounded-2xl bg-white p-5 shadow-sm">
          <h2 className="mb-5 font-black">Andamento</h2>
          <div className="grid gap-4">
            {steps.map(([status,label], index) => {
              const done = currentRank >= index;
              const Icon = index === 0 ? Store : index === 1 ? PackageCheck : index === 2 ? Bike : CheckCircle2;
              return <div className="flex items-center gap-3" key={status}><span className={`grid h-9 w-9 place-items-center rounded-full ${done ? "bg-emerald-100 text-emerald-700" : "bg-slate-100 text-slate-400"}`}><Icon size={18}/></span><span className={done ? "font-bold" : "text-slate-400"}>{label}</span></div>;
            })}
          </div>
        </section>
      </>}
      {backHref && <a href={backHref} className="inline-flex w-full items-center justify-center gap-2 rounded-2xl bg-slate-950 px-5 py-3.5 text-sm font-bold text-white shadow-sm hover:bg-slate-800"><ArrowLeft size={16}/> Voltar à loja</a>}
      {error && <p className="text-center text-xs text-amber-700">Última atualização falhou. Tentando novamente automaticamente.</p>}
    </div>
  </main>;
}

function DeliveryRatingCard({
  token,
  driverName,
  existing,
  onSaved,
}: {
  token: string;
  driverName?: string;
  existing?: DeliveryRatingSummary;
  onSaved: (rating: DeliveryRatingSummary) => void;
}) {
  const [stars, setStars] = useState(0);
  const [tags, setTags] = useState<string[]>([]);
  const [comment, setComment] = useState("");
  const [busy, setBusy] = useState(false);
  const [formError, setFormError] = useState("");

  if (existing) {
    return (
      <section className="rounded-2xl border border-emerald-200 bg-emerald-50 p-5 text-emerald-950 shadow-sm">
        <p className="text-xs font-black uppercase tracking-wider text-emerald-700">Obrigado pela sua avaliação!</p>
        <div className="mt-2 flex items-center gap-1">
          {[1, 2, 3, 4, 5].map((n) => (
            <Star key={n} size={22} className={n <= existing.rating ? "fill-amber-400 text-amber-400" : "text-slate-300"} />
          ))}
          <span className="ml-2 text-sm font-bold">{starLabels[existing.rating] ?? `${existing.rating}/5`}</span>
        </div>
        {existing.tags.length > 0 && (
          <div className="mt-3 flex flex-wrap gap-1.5">
            {existing.tags.map((tag) => (
              <span key={tag} className="rounded-full bg-white px-2.5 py-1 text-xs font-bold text-emerald-800">{tag}</span>
            ))}
          </div>
        )}
        {existing.comment && <p className="mt-2 text-sm text-emerald-900">“{existing.comment}”</p>}
      </section>
    );
  }

  function toggleTag(tag: string) {
    setTags((prev) => (prev.includes(tag) ? prev.filter((t) => t !== tag) : [...prev, tag]));
  }

  async function submit() {
    if (stars < 1 || busy) return;
    setBusy(true);
    setFormError("");
    try {
      const response = await fetch(`/api/delivery/track/${encodeURIComponent(token)}/rating`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ rating: stars, tags, comment: comment.trim() || undefined }),
      });
      const body = await response.json() as { rating?: DeliveryRatingSummary; error?: string };
      if (!response.ok || !body.rating) {
        throw new Error(body.error || "Não foi possível enviar sua avaliação.");
      }
      onSaved(body.rating);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : "Não foi possível enviar sua avaliação.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="rounded-2xl bg-white p-5 shadow-sm">
      <p className="text-xs font-black uppercase tracking-wider text-sky-700">Avalie sua entrega</p>
      <h2 className="mt-1 text-lg font-black">
        {driverName ? `Como foi a entrega com ${driverName}?` : "Como foi sua entrega?"}
      </h2>

      <div className="mt-4 flex items-center justify-center gap-2 sm:justify-start" role="radiogroup" aria-label="Nota de 1 a 5 estrelas">
        {[1, 2, 3, 4, 5].map((n) => (
          <button
            key={n}
            type="button"
            aria-label={`${n} ${n === 1 ? "estrela" : "estrelas"}`}
            aria-checked={stars === n}
            role="radio"
            onClick={() => setStars(n)}
            className="rounded-xl p-1.5 transition hover:scale-110 focus:outline-none focus:ring-2 focus:ring-sky-500"
          >
            <Star size={34} className={n <= stars ? "fill-amber-400 text-amber-400" : "text-slate-300"} />
          </button>
        ))}
      </div>
      {stars > 0 && <p className="mt-1 text-center text-sm font-bold text-slate-700 sm:text-left">{starLabels[stars]}</p>}

      {stars > 0 && (
        <>
          <div className="mt-4 flex flex-wrap gap-2">
            {DELIVERY_RATING_TAGS.map((tag) => {
              const active = tags.includes(tag);
              return (
                <button
                  key={tag}
                  type="button"
                  onClick={() => toggleTag(tag)}
                  className={`rounded-full border px-3 py-1.5 text-xs font-bold transition ${active ? "border-slate-950 bg-slate-950 text-white" : "border-slate-200 bg-slate-50 text-slate-700 hover:border-slate-400"}`}
                >
                  {tag}
                </button>
              );
            })}
          </div>
          <textarea
            value={comment}
            onChange={(e) => setComment(e.target.value)}
            maxLength={500}
            rows={2}
            placeholder="Quer deixar um comentário rápido? (opcional)"
            className="mt-4 w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm focus:border-sky-500 focus:outline-none"
          />
          {formError && <p className="mt-2 text-xs font-semibold text-red-600">{formError}</p>}
          <button
            type="button"
            disabled={busy}
            onClick={() => void submit()}
            className="mt-3 w-full rounded-xl bg-emerald-600 px-4 py-3 text-sm font-black text-white hover:bg-emerald-700 disabled:opacity-50"
          >
            {busy ? "Enviando..." : "Enviar avaliação"}
          </button>
        </>
      )}
    </section>
  );
}
