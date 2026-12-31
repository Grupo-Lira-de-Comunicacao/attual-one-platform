"use client";

import { useEffect, useMemo, useState } from "react";
import {
  Bike,
  Camera,
  Check,
  Copy,
  Edit3,
  ExternalLink,
  Instagram,
  MapPin,
  MessageCircle,
  Phone,
  Plus,
  RefreshCw,
  Search,
  Send,
  ShieldCheck,
  Star,
  UserRound,
  X,
} from "lucide-react";
import { createSupabaseBrowserClient } from "@/lib/supabase/browser";
import type { DeliveryDriver, DeliveryStatus } from "@/lib/delivery-types";

type DeliveryRatingRow = {
  delivery_id: string;
  rating: number;
  tags: string[];
  comment: string | null;
  created_at: string;
};

type DeliveryRow = {
  id: string;
  status: DeliveryStatus;
  driver_id?: string | null;
  driver_name: string | null;
  driver_phone: string | null;
  public_tracking_token: string;
  driver_access_token: string;
  current_lat: number | null;
  current_lng: number | null;
  last_location_at: string | null;
  assigned_at: string | null;
  started_at: string | null;
  delivered_at: string | null;
  updated_at: string;
  orders: {
    number: number;
    status: string;
    customer_name: string;
    customer_phone: string | null;
    delivery_address: Record<string, unknown> | null;
    total_cents: number;
  } | null;
  companies: { name: string; slug: string } | null;
};

type DriverForm = {
  name: string;
  phone: string;
  photoUrl: string;
  vehicleModel: string;
  vehicleColor: string;
  vehiclePlate: string;
  instagram: string;
  showInstagramPublicly: boolean;
  active: boolean;
};

const emptyDriverForm: DriverForm = {
  name: "",
  phone: "",
  photoUrl: "",
  vehicleModel: "",
  vehicleColor: "",
  vehiclePlate: "",
  instagram: "",
  showInstagramPublicly: false,
  active: true,
};

const labels: Record<DeliveryStatus, string> = {
  pending: "Aguardando motoboy",
  assigned: "Motoboy designado",
  ready: "Pronto",
  out_for_delivery: "Em rota",
  delivered: "Entregue",
  cancelled: "Cancelada",
};
const statusPriority: Record<DeliveryStatus, number> = {
  pending: 0,
  ready: 1,
  assigned: 2,
  out_for_delivery: 3,
  delivered: 4,
  cancelled: 5,
};

function normalizeWhatsAppPhone(value: string) {
  let digits = value.replace(/\D/g, "");
  if (digits.length === 10 || digits.length === 11) digits = `55${digits}`;
  return digits;
}

function whatsappUrl(phone: string, message: string) {
  const digits = normalizeWhatsAppPhone(phone);
  if (!digits) return "";
  return `https://wa.me/${digits}?text=${encodeURIComponent(message)}`;
}

/**
 * Redimensiona e comprime uma foto selecionada pelo usuário para JPEG leve (240x240)
 * para caber com segurança no cadastro sem exigir configuração de bucket externo.
 */
function compressAvatarFile(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("Não foi possível ler a imagem."));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error("Arquivo de imagem inválido."));
      img.onload = () => {
        const size = 240;
        const canvas = document.createElement("canvas");
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext("2d");
        if (!ctx) {
          reject(new Error("Canvas indisponível no navegador."));
          return;
        }
        const side = Math.min(img.width, img.height);
        const sx = (img.width - side) / 2;
        const sy = (img.height - side) / 2;
        ctx.drawImage(img, sx, sy, side, side, 0, 0, size, size);
        resolve(canvas.toDataURL("image/jpeg", 0.8));
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}

function DriverAvatar({ name, photoUrl, size = "md" }: { name: string; photoUrl?: string | null; size?: "sm" | "md" | "lg" }) {
  const dims = size === "sm" ? "h-9 w-9 text-xs" : size === "lg" ? "h-16 w-16 text-lg" : "h-11 w-11 text-sm";
  const initials = name
    .trim()
    .split(/\s+/)
    .map((p) => p[0])
    .slice(0, 2)
    .join("")
    .toUpperCase() || "M";
  if (photoUrl) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={photoUrl} alt={name} className={`${dims} shrink-0 rounded-full object-cover ring-2 ring-white shadow-sm`} />;
  }
  return (
    <span className={`${dims} grid shrink-0 place-items-center rounded-full bg-sky-100 font-black text-sky-700 ring-2 ring-white shadow-sm`}>
      {initials}
    </span>
  );
}

export function DeliveryManager({ companyId }: { companyId?: string }) {
  const supabase = useMemo(() => createSupabaseBrowserClient(), []);
  const [tab, setTab] = useState<"deliveries" | "drivers">("deliveries");
  const [rows, setRows] = useState<DeliveryRow[]>([]);
  const [drivers, setDrivers] = useState<DeliveryDriver[]>([]);
  const [ratings, setRatings] = useState<DeliveryRatingRow[]>([]);
  const [driversAvailable, setDriversAvailable] = useState(true);
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("active");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [editing, setEditing] = useState<string | null>(null);
  const [selectedDriverId, setSelectedDriverId] = useState("");
  const [driverName, setDriverName] = useState("");
  const [driverPhone, setDriverPhone] = useState("");
  const [driverModalOpen, setDriverModalOpen] = useState(false);
  const [editingDriverId, setEditingDriverId] = useState<string | null>(null);
  const [driverForm, setDriverForm] = useState<DriverForm>({ ...emptyDriverForm });
  const [savingDriver, setSavingDriver] = useState(false);
  const [copied, setCopied] = useState("");
  const [appOrigin, setAppOrigin] = useState("https://app.attualone.com.br");

  async function load() {
    if (!companyId) return;
    setLoading(true);
    setError("");

    const deliveriesPromise = supabase
      .from("deliveries")
      .select("id,status,driver_id,driver_name,driver_phone,public_tracking_token,driver_access_token,current_lat,current_lng,last_location_at,assigned_at,started_at,delivered_at,updated_at,orders(number,status,customer_name,customer_phone,delivery_address,total_cents),companies(name,slug)")
      .eq("company_id", companyId)
      .order("updated_at", { ascending: false });

    const driversPromise = supabase
      .from("delivery_drivers")
      .select("id,company_id,name,phone,photo_url,vehicle_model,vehicle_color,vehicle_plate,instagram,show_instagram_publicly,active,created_at,updated_at")
      .eq("company_id", companyId)
      .order("active", { ascending: false })
      .order("name", { ascending: true });

    const ratingsPromise = supabase
      .from("delivery_ratings")
      .select("delivery_id,rating,tags,comment,created_at")
      .eq("company_id", companyId)
      .order("created_at", { ascending: false });

    const [{ data, error: requestError }, driversResult, ratingsResult] = await Promise.all([
      deliveriesPromise,
      driversPromise,
      ratingsPromise,
    ]);

    if (requestError) setError(requestError.message);
    else setRows((data ?? []) as unknown as DeliveryRow[]);

    if (driversResult.error) {
      // Fallback seguro enquanto a migration 202612300004 ainda não foi aplicada via Gate N4.
      setDriversAvailable(false);
      setDrivers([]);
    } else {
      setDriversAvailable(true);
      setDrivers((driversResult.data ?? []) as unknown as DeliveryDriver[]);
    }

    if (!ratingsResult.error) {
      setRatings((ratingsResult.data ?? []) as unknown as DeliveryRatingRow[]);
    }

    setLoading(false);
  }

  useEffect(() => {
    setAppOrigin(window.location.origin);
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [companyId]);

  useEffect(() => {
    const timer = window.setInterval(() => void load(), 15000);
    return () => window.clearInterval(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [companyId]);

  const activeDrivers = drivers.filter((d) => d.active);

  const filtered = rows
    .filter((row) => {
      const text = `${row.orders?.number ?? ""} ${row.orders?.customer_name ?? ""} ${row.orders?.customer_phone ?? ""} ${row.driver_name ?? ""}`.toLowerCase();
      const statusOk =
        status === "all" || (status === "active" ? !["delivered", "cancelled"].includes(row.status) : row.status === status);
      return text.includes(search.toLowerCase()) && statusOk;
    })
    .sort((a, b) => {
      const aNeedsDriver = a.status === "pending" && !a.driver_name ? -1 : 0;
      const bNeedsDriver = b.status === "pending" && !b.driver_name ? -1 : 0;
      if (aNeedsDriver !== bNeedsDriver) return aNeedsDriver - bNeedsDriver;
      if (statusPriority[a.status] !== statusPriority[b.status]) return statusPriority[a.status] - statusPriority[b.status];
      return Date.parse(b.updated_at) - Date.parse(a.updated_at);
    });

  const pendingCount = rows.filter((row) => row.status === "pending" && !row.driver_name).length;
  const assignedCount = rows.filter((row) => ["assigned", "ready"].includes(row.status)).length;
  const routeCount = rows.filter((row) => row.status === "out_for_delivery").length;
  const ratingsByDelivery = new Map(ratings.map((r) => [r.delivery_id, r]));
  const storeAvgRating = ratings.length > 0 ? ratings.reduce((sum, r) => sum + Number(r.rating), 0) / ratings.length : null;

  function driverStats(driver: DeliveryDriver) {
    const matched = rows
      .filter((row) =>
        row.driver_id
          ? row.driver_id === driver.id
          : Boolean(row.driver_name && row.driver_name.trim().toLowerCase() === driver.name.trim().toLowerCase()),
      )
      .map((row) => ratingsByDelivery.get(row.id))
      .filter((r): r is DeliveryRatingRow => Boolean(r));
    if (matched.length === 0) return null;
    const avg = matched.reduce((sum, r) => sum + Number(r.rating), 0) / matched.length;
    return { avg, count: matched.length };
  }

  function pickRegisteredDriver(driverId: string) {
    setSelectedDriverId(driverId);
    const found = drivers.find((d) => d.id === driverId);
    if (found) {
      setDriverName(found.name);
      setDriverPhone(found.phone ?? "");
    }
  }

  async function assign(row: DeliveryRow) {
    if (!driverName.trim()) return;
    const now = new Date().toISOString();
    const payload: Record<string, unknown> = {
      driver_name: driverName.trim(),
      driver_phone: driverPhone.trim() || null,
      status: row.status === "pending" || row.status === "ready" ? "assigned" : row.status,
      assigned_at: row.assigned_at ?? now,
      updated_at: now,
    };
    if (driversAvailable) {
      payload.driver_id = selectedDriverId || null;
    }
    const { error: updateError } = await supabase.from("deliveries").update(payload).eq("id", row.id);
    if (updateError) {
      setError(updateError.message);
      return;
    }
    setEditing(null);
    setSelectedDriverId("");
    setDriverName("");
    setDriverPhone("");
    await load();
  }

  function openNewDriver() {
    setEditingDriverId(null);
    setDriverForm({ ...emptyDriverForm });
    setDriverModalOpen(true);
  }

  function openEditDriver(driver: DeliveryDriver) {
    setEditingDriverId(driver.id);
    setDriverForm({
      name: driver.name,
      phone: driver.phone ?? "",
      photoUrl: driver.photo_url ?? "",
      vehicleModel: driver.vehicle_model ?? "",
      vehicleColor: driver.vehicle_color ?? "",
      vehiclePlate: driver.vehicle_plate ?? "",
      instagram: driver.instagram ?? "",
      showInstagramPublicly: driver.show_instagram_publicly,
      active: driver.active,
    });
    setDriverModalOpen(true);
  }

  async function handlePhotoUpload(file?: File | null) {
    if (!file) return;
    try {
      const dataUrl = await compressAvatarFile(file);
      setDriverForm((prev) => ({ ...prev, photoUrl: dataUrl }));
    } catch (uploadError) {
      setError(uploadError instanceof Error ? uploadError.message : "Erro ao processar foto.");
    }
  }

  async function saveDriver() {
    if (!companyId || !driverForm.name.trim() || savingDriver) return;
    setSavingDriver(true);
    setError("");
    const now = new Date().toISOString();
    const instagramClean = driverForm.instagram.trim().replace(/^@+/, "");
    const payload = {
      company_id: companyId,
      name: driverForm.name.trim(),
      phone: driverForm.phone.trim() || null,
      photo_url: driverForm.photoUrl.trim() || null,
      vehicle_model: driverForm.vehicleModel.trim() || null,
      vehicle_color: driverForm.vehicleColor.trim() || null,
      vehicle_plate: driverForm.vehiclePlate.trim().toUpperCase() || null,
      instagram: instagramClean || null,
      show_instagram_publicly: Boolean(instagramClean && driverForm.showInstagramPublicly),
      active: driverForm.active,
      updated_at: now,
    };

    const result = editingDriverId
      ? await supabase.from("delivery_drivers").update(payload).eq("id", editingDriverId).eq("company_id", companyId)
      : await supabase.from("delivery_drivers").insert(payload);

    setSavingDriver(false);
    if (result.error) {
      setError(result.error.message);
      return;
    }
    setDriverModalOpen(false);
    await load();
  }

  async function toggleDriverActive(driver: DeliveryDriver) {
    if (!companyId) return;
    const { error: toggleError } = await supabase
      .from("delivery_drivers")
      .update({ active: !driver.active, updated_at: new Date().toISOString() })
      .eq("id", driver.id)
      .eq("company_id", companyId);
    if (toggleError) {
      setError(toggleError.message);
      return;
    }
    await load();
  }

  async function copy(value: string, key: string) {
    await navigator.clipboard.writeText(value);
    setCopied(key);
    window.setTimeout(() => setCopied(""), 1800);
  }

  async function shareLink(title: string, text: string, url: string, key: string) {
    if (navigator.share) {
      try {
        await navigator.share({ title, text, url });
        return;
      } catch (shareError) {
        if (shareError instanceof DOMException && shareError.name === "AbortError") return;
      }
    }
    await copy(`${text}\n${url}`, key);
  }

  if (!companyId) return <div className="page"><p>Selecione uma empresa.</p></div>;

  return (
    <div className="page">
      <section className="page-heading">
        <div>
          <p className="eyebrow">OPERAÇÃO</p>
          <h1>{tab === "drivers" ? "Motoboys" : "Entregas"}</h1>
          <p>
            {tab === "drivers"
              ? "Cadastre e edite sua equipe de entregas com foto e veículo para gerar mais confiança ao cliente."
              : "Pedidos de entrega em prioridade, designação do motoboy e acompanhamento em tempo real."}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {tab === "drivers" ? (
            <button className="primary-button" disabled={!driversAvailable} onClick={openNewDriver}>
              <Plus size={16} /> Novo motoboy
            </button>
          ) : (
            <button className="outline-button" onClick={() => void load()}>
              <RefreshCw size={16} /> Atualizar
            </button>
          )}
        </div>
      </section>

      {/* Abas Entregas | Motoboys */}
      <div className="mb-5 flex flex-wrap gap-2 border-b border-slate-200 pb-3">
        <button
          type="button"
          onClick={() => setTab("deliveries")}
          className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-bold transition ${
            tab === "deliveries" ? "bg-slate-900 text-white" : "bg-slate-100 text-slate-700 hover:bg-slate-200"
          }`}
        >
          <MapPin size={15} /> Entregas ({rows.filter((r) => !["delivered", "cancelled"].includes(r.status)).length})
        </button>
        <button
          type="button"
          onClick={() => setTab("drivers")}
          className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-bold transition ${
            tab === "drivers" ? "bg-slate-900 text-white" : "bg-slate-100 text-slate-700 hover:bg-slate-200"
          }`}
        >
          <Bike size={15} /> Motoboys ({activeDrivers.length})
        </button>
      </div>

      {error && <div className="mb-4 rounded-xl bg-red-50 p-4 text-sm text-red-700">{error}</div>}

      {tab === "drivers" ? (
        !driversAvailable ? (
          <div className="panel p-6 text-sm text-amber-900 bg-amber-50 border border-amber-200">
            <strong>Cadastro de motoboys aguardando ativação no banco (Gate N4).</strong>
            <p className="mt-1">Assim que a migração <code>202612300004_delivery_drivers.sql</code> for aplicada no Supabase, o botão <strong>Novo motoboy</strong> será liberado automaticamente.</p>
          </div>
        ) : drivers.length === 0 ? (
          <div className="panel p-10 text-center">
            <Bike className="mx-auto mb-3 text-slate-400" size={32} />
            <h2 className="text-lg font-black">Nenhum motoboy cadastrado ainda</h2>
            <p className="mt-1 text-sm text-slate-500">Cadastre o primeiro entregador com foto e veículo para selecionar em 1 clique nas entregas.</p>
            <button className="primary-button mt-4 mx-auto" onClick={openNewDriver}>
              <Plus size={16} /> Cadastrar primeiro motoboy
            </button>
          </div>
        ) : (
          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            {drivers.map((driver) => {
              const vehicleText = [driver.vehicle_model, driver.vehicle_color, driver.vehicle_plate].filter(Boolean).join(" · ");
              const stats = driverStats(driver);
              return (
                <article key={driver.id} className={`panel grid gap-4 p-5 ${driver.active ? "" : "opacity-65"}`}>
                  <div className="flex items-start gap-3">
                    <DriverAvatar name={driver.name} photoUrl={driver.photo_url} size="lg" />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <strong className="truncate text-base font-black">{driver.name}</strong>
                        <span className={`rounded-full px-2 py-0.5 text-[10px] font-black ${driver.active ? "bg-emerald-100 text-emerald-800" : "bg-slate-200 text-slate-600"}`}>
                          {driver.active ? "Ativo" : "Inativo"}
                        </span>
                      </div>
                      <div className="mt-1 flex items-center gap-1 text-xs font-bold text-slate-700">
                        {stats ? (
                          <>
                            <Star size={13} className="fill-amber-400 text-amber-400" />
                            <span>{stats.avg.toFixed(1).replace(".", ",")}</span>
                            <span className="font-normal text-slate-500">
                              · {stats.count} {stats.count === 1 ? "avaliação" : "avaliações"}
                            </span>
                          </>
                        ) : (
                          <span className="font-normal text-slate-400">Sem avaliações ainda</span>
                        )}
                      </div>
                      {driver.phone && (
                        <small className="mt-1 flex items-center gap-1 text-xs text-slate-600">
                          <Phone size={12} /> {driver.phone} <span className="text-[10px] text-slate-400">(interno)</span>
                        </small>
                      )}
                      {vehicleText && <p className="mt-1 text-xs font-semibold text-slate-700">{vehicleText}</p>}
                      {driver.instagram && (
                        <small className="mt-1 flex items-center gap-1 text-xs text-slate-600">
                          <Instagram size={12} /> @{driver.instagram}
                          <span className="text-[10px] text-slate-400">
                            {driver.show_instagram_publicly ? "(público)" : "(privado)"}
                          </span>
                        </small>
                      )}
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <button className="outline-button !inline-flex flex-1 !flex-row items-center justify-center gap-1.5" onClick={() => openEditDriver(driver)}>
                      <Edit3 size={14} className="shrink-0" /> <span>Editar</span>
                    </button>
                    <button className="outline-button !inline-flex flex-1 !flex-row items-center justify-center gap-1.5" onClick={() => void toggleDriverActive(driver)}>
                      {driver.active ? "Desativar" : "Ativar"}
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        )
      ) : (
        <>
          <div className="mb-5 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            <button type="button" onClick={() => setStatus("pending")} className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-left shadow-sm transition hover:border-amber-300">
              <span className="text-xs font-bold text-amber-700">Aguardando motoboy</span>
              <strong className="mt-1 block text-2xl text-amber-950">{pendingCount}</strong>
              <small className="text-amber-700">prioridade operacional</small>
            </button>
            <button type="button" onClick={() => setStatus("assigned")} className="rounded-xl border border-sky-200 bg-sky-50 p-4 text-left shadow-sm transition hover:border-sky-300">
              <span className="text-xs font-bold text-sky-700">Designadas / prontas</span>
              <strong className="mt-1 block text-2xl text-sky-950">{assignedCount}</strong>
              <small className="text-sky-700">aguardando saída</small>
            </button>
            <button type="button" onClick={() => setStatus("out_for_delivery")} className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-left shadow-sm transition hover:border-emerald-300">
              <span className="text-xs font-bold text-emerald-700">Em rota agora</span>
              <strong className="mt-1 block text-2xl text-emerald-950">{routeCount}</strong>
              <small className="text-emerald-700">GPS em acompanhamento</small>
            </button>
            <button type="button" onClick={() => setStatus("delivered")} className="rounded-xl border border-violet-200 bg-violet-50 p-4 text-left shadow-sm transition hover:border-violet-300">
              <span className="text-xs font-bold text-violet-700">Avaliação média</span>
              <strong className="mt-1 flex items-center gap-1.5 text-2xl text-violet-950">
                <Star size={20} className="fill-amber-400 text-amber-400" />
                {storeAvgRating !== null ? storeAvgRating.toFixed(1).replace(".", ",") : "—"}
              </strong>
              <small className="text-violet-700">
                {ratings.length === 0 ? "nenhuma avaliação ainda" : `${ratings.length} ${ratings.length === 1 ? "avaliação" : "avaliações"}`}
              </small>
            </button>
          </div>

          {pendingCount > 0 && (
            <div className="mb-5 flex flex-col gap-3 rounded-xl border border-amber-300 bg-amber-50 p-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-center gap-3">
                <span className="grid h-10 w-10 place-items-center rounded-full bg-amber-100 text-amber-700"><Bike size={21} /></span>
                <div>
                  <strong className="block text-amber-950">
                    {pendingCount === 1 ? "1 pedido novo de entrega precisa de motoboy" : `${pendingCount} pedidos novos de entrega precisam de motoboy`}
                  </strong>
                  <small className="text-amber-700">Eles aparecem primeiro na fila até serem designados.</small>
                </div>
              </div>
              <button className="primary-button" onClick={() => setStatus("pending")}>Designar agora</button>
            </div>
          )}

          <div className="catalog-toolbar">
            <label className="catalog-search">
              <Search size={17} />
              <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Pedido, cliente, telefone ou motoboy..." />
            </label>
            <label className="catalog-select">
              <select value={status} onChange={(e) => setStatus(e.target.value)}>
                <option value="active">Em andamento</option>
                <option value="all">Todas</option>
                <option value="pending">Aguardando</option>
                <option value="assigned">Designadas</option>
                <option value="ready">Prontas</option>
                <option value="out_for_delivery">Em rota</option>
                <option value="delivered">Entregues</option>
              </select>
            </label>
          </div>

          {loading ? (
            <div className="catalog-loading">Carregando entregas...</div>
          ) : (
            <div className="grid gap-4 xl:grid-cols-2">
              {filtered.length === 0 && <div className="panel col-span-full p-8 text-center text-slate-500">Nenhuma entrega encontrada.</div>}
              {filtered.map((row) => {
                const addr = row.orders?.delivery_address ?? {};
                const destination = [addr.street, addr.number, addr.district, addr.city].filter(Boolean).join(", ");
                const driverUrl = `${appOrigin}/motoboy/${row.driver_access_token}`;
                const storeSlug = row.companies?.slug ?? "";
                const trackingUrl = `https://loja.attualone.com.br/${storeSlug}/rastreamento/${row.public_tracking_token}`;
                const activeLocation = row.current_lat != null && row.current_lng != null;
                const needsDriver = row.status === "pending" && !row.driver_name;
                const driverMessage = `Nova entrega do pedido #${row.orders?.number ?? ""} da ${row.companies?.name ?? "loja"}. Abra o link para ver cobrança, itens, destino e compartilhar o GPS:`;
                const customerMessage = `Seu pedido #${row.orders?.number ?? ""} está com acompanhamento de entrega. Você pode seguir o andamento por este link:`;
                const driverWhatsApp = row.driver_phone ? whatsappUrl(row.driver_phone, `${driverMessage}\n${driverUrl}`) : "";
                const customerWhatsApp = row.orders?.customer_phone ? whatsappUrl(row.orders.customer_phone, `${customerMessage}\n${trackingUrl}`) : "";
                return (
                  <article key={row.id} className={`panel overflow-hidden p-0 ${needsDriver ? "ring-2 ring-amber-300" : ""}`}>
                    <header className={`flex items-center justify-between border-b p-5 ${needsDriver ? "border-amber-200 bg-amber-50" : "border-slate-100"}`}>
                      <div>
                        <div className="flex items-center gap-2">
                          <p className="text-xs font-black tracking-wider text-slate-500">PEDIDO</p>
                          {needsDriver && <span className="rounded-full bg-amber-200 px-2 py-1 text-[10px] font-black text-amber-900">NOVA ENTREGA</span>}
                        </div>
                        <h2 className="text-xl font-black">#{row.orders?.number}</h2>
                      </div>
                      <span className={`order-status ${row.orders?.status ?? "new"}`}>{labels[row.status]}</span>
                    </header>
                    <div className="grid gap-4 p-5">
                      <div className="flex items-start gap-3">
                        <UserRound className="mt-0.5 text-slate-500" size={18} />
                        <div>
                          <strong>{row.orders?.customer_name}</strong>
                          {row.orders?.customer_phone && <small className="mt-1 flex items-center gap-1 text-slate-500"><Phone size={12} />{row.orders.customer_phone}</small>}
                        </div>
                      </div>
                      <div className="flex items-start gap-3">
                        <MapPin className="mt-0.5 text-red-500" size={18} />
                        <div>
                          <small className="font-bold text-slate-500">DESTINO</small>
                          <p className="text-sm font-semibold">{destination || "Endereço não informado"}</p>
                        </div>
                      </div>
                      {(() => {
                        const assignedDriver = row.driver_id
                          ? drivers.find((d) => d.id === row.driver_id)
                          : row.driver_name
                            ? drivers.find((d) => d.name.trim().toLowerCase() === row.driver_name!.trim().toLowerCase())
                            : undefined;
                        const assignedVehicle = assignedDriver
                          ? [assignedDriver.vehicle_model, assignedDriver.vehicle_color, assignedDriver.vehicle_plate].filter(Boolean).join(" · ")
                          : "";
                        return (
                          <div className={`rounded-xl p-4 ${needsDriver ? "bg-amber-50" : "bg-slate-50"}`}>
                            <div className="flex items-center gap-3">
                              {row.driver_name ? (
                                <DriverAvatar name={row.driver_name} photoUrl={assignedDriver?.photo_url} size="md" />
                              ) : (
                                <Bike className="text-amber-600" />
                              )}
                              <div className="min-w-0 flex-1">
                                <small className="font-bold text-slate-500">MOTOBOY</small>
                                <strong className="block truncate">{row.driver_name || "Ainda não designado"}</strong>
                                {row.driver_phone && <small className="block text-slate-600">{row.driver_phone}</small>}
                                {assignedVehicle && <small className="block text-xs font-semibold text-slate-700">{assignedVehicle}</small>}
                              </div>
                            </div>
                            {activeLocation && (
                              <p className="mt-3 text-xs text-emerald-700">
                                GPS ativo · última posição {row.last_location_at ? new Date(row.last_location_at).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" }) : "agora"}
                              </p>
                            )}
                          </div>
                        );
                      })()}

                      {editing === row.id ? (
                        <div className="grid gap-2 rounded-xl border border-slate-200 p-3">
                          {driversAvailable && activeDrivers.length > 0 && (
                            <select
                              className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm"
                              value={selectedDriverId}
                              onChange={(e) => pickRegisteredDriver(e.target.value)}
                            >
                              <option value="">Selecionar motoboy cadastrado...</option>
                              {activeDrivers.map((d) => (
                                <option key={d.id} value={d.id}>
                                  {d.name}{d.vehicle_model ? ` · ${d.vehicle_model}` : ""}{d.vehicle_plate ? ` (${d.vehicle_plate})` : ""}
                                </option>
                              ))}
                            </select>
                          )}
                          <input className="rounded-lg border border-slate-200 px-3 py-2 text-sm" value={driverName} onChange={(e) => setDriverName(e.target.value)} placeholder="Nome do motoboy" autoFocus />
                          <input className="rounded-lg border border-slate-200 px-3 py-2 text-sm" value={driverPhone} onChange={(e) => setDriverPhone(e.target.value)} placeholder="Telefone / WhatsApp" />
                          <div className="flex flex-wrap gap-2">
                            <button className="primary-button" onClick={() => void assign(row)}>Salvar motoboy</button>
                            <button className="outline-button" onClick={() => setEditing(null)}>Cancelar</button>
                          </div>
                        </div>
                      ) : (
                        <button
                          className={needsDriver ? "primary-button justify-center" : "outline-button justify-center"}
                          onClick={() => {
                            setEditing(row.id);
                            setSelectedDriverId(row.driver_id ?? "");
                            setDriverName(row.driver_name ?? "");
                            setDriverPhone(row.driver_phone ?? "");
                          }}
                        >
                          {needsDriver ? "Designar motoboy agora" : "Designar / alterar motoboy"}
                        </button>
                      )}

                      {row.driver_name && (
                        <div className="grid gap-2 sm:grid-cols-2">
                          {driverWhatsApp ? (
                            <a className="primary-button justify-center" target="_blank" rel="noreferrer" href={driverWhatsApp}><MessageCircle size={16} /> Enviar ao motoboy</a>
                          ) : (
                            <button className="primary-button justify-center" onClick={() => void shareLink(`Entrega #${row.orders?.number ?? ""}`, driverMessage, driverUrl, `${row.id}:driver-share`)}>
                              {copied === `${row.id}:driver-share` ? <Check size={16} /> : <Send size={16} />} Enviar ao motoboy
                            </button>
                          )}
                          {customerWhatsApp ? (
                            <a className="outline-button justify-center" target="_blank" rel="noreferrer" href={customerWhatsApp}><MessageCircle size={16} /> Enviar ao cliente</a>
                          ) : (
                            <button className="outline-button justify-center" onClick={() => void shareLink(`Pedido #${row.orders?.number ?? ""}`, customerMessage, trackingUrl, `${row.id}:customer-share`)}>
                              {copied === `${row.id}:customer-share` ? <Check size={16} /> : <Send size={16} />} Enviar ao cliente
                            </button>
                          )}
                        </div>
                      )}

                      <details className="rounded-xl border border-slate-200 p-3">
                        <summary className="cursor-pointer text-xs font-bold text-slate-600">Mais opções</summary>
                        <div className="mt-3 grid gap-2 sm:grid-cols-2">
                          <button className="outline-button justify-center" onClick={() => void copy(driverUrl, `${row.id}:driver`)}>
                            {copied === `${row.id}:driver` ? <Check size={16} /> : <Copy size={16} />} Copiar link do motoboy
                          </button>
                          <button className="outline-button justify-center" onClick={() => void copy(trackingUrl, `${row.id}:track`)}>
                            {copied === `${row.id}:track` ? <Check size={16} /> : <Copy size={16} />} Copiar link do cliente
                          </button>
                        </div>
                      </details>
                      {(() => {
                        const rowRating = ratingsByDelivery.get(row.id);
                        if (!rowRating) return null;
                        return (
                          <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-3.5 text-emerald-950">
                            <p className="text-[10px] font-black uppercase tracking-wider text-emerald-700">Avaliação do cliente</p>
                            <div className="mt-1 flex items-center gap-0.5">
                              {[1, 2, 3, 4, 5].map((n) => (
                                <Star key={n} size={16} className={n <= rowRating.rating ? "fill-amber-400 text-amber-400" : "text-slate-300"} />
                              ))}
                              <span className="ml-1.5 text-xs font-black">{rowRating.rating}/5</span>
                            </div>
                            {Array.isArray(rowRating.tags) && rowRating.tags.length > 0 && (
                              <div className="mt-2 flex flex-wrap gap-1">
                                {rowRating.tags.map((tag) => (
                                  <span key={tag} className="rounded-full bg-white px-2 py-0.5 text-[10px] font-bold text-emerald-800">{tag}</span>
                                ))}
                              </div>
                            )}
                            {rowRating.comment && <p className="mt-1.5 text-xs text-emerald-900">“{rowRating.comment}”</p>}
                          </div>
                        );
                      })()}

                      {activeLocation && (
                        <a className="outline-button justify-center" target="_blank" rel="noreferrer" href={`https://www.openstreetmap.org/?mlat=${row.current_lat}&mlon=${row.current_lng}#map=17/${row.current_lat}/${row.current_lng}`}>
                          <ExternalLink size={16} /> Ver posição no mapa
                        </a>
                      )}
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </>
      )}

      {/* Modal Cadastrar / Editar Motoboy */}
      {driverModalOpen && (
        <div className="modal-backdrop">
          <section className="modal commerce-modal" role="dialog" aria-modal="true" aria-label={editingDriverId ? "Editar motoboy" : "Novo motoboy"}>
            <header>
              <div>
                <p className="eyebrow">MOTOBOYS</p>
                <h2>{editingDriverId ? "Editar motoboy" : "Novo motoboy"}</h2>
              </div>
              <button onClick={() => !savingDriver && setDriverModalOpen(false)} aria-label="Fechar janela"><X /></button>
            </header>
            <div className="modal-body">
              <div className="mb-4 flex items-center gap-4 rounded-xl bg-slate-50 p-4">
                <DriverAvatar name={driverForm.name || "M"} photoUrl={driverForm.photoUrl} size="lg" />
                <div className="grid gap-1.5 text-xs">
                  <strong className="text-sm">Foto do motoboy</strong>
                  <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 font-bold text-slate-700 hover:bg-slate-100">
                    <Camera size={14} /> Enviar foto
                    <input type="file" accept="image/*" className="hidden" onChange={(e) => void handlePhotoUpload(e.target.files?.[0])} />
                  </label>
                  <small className="text-slate-500">Aparece para o cliente reconhecer o entregador.</small>
                </div>
              </div>

              <div className="form-grid">
                <label className="form-field wide">
                  <span>Nome completo ou apelido *</span>
                  <input value={driverForm.name} onChange={(e) => setDriverForm((p) => ({ ...p, name: e.target.value }))} placeholder="Ex.: Carlos Eduardo" />
                </label>
                <label className="form-field">
                  <span>WhatsApp (uso interno)</span>
                  <input value={driverForm.phone} onChange={(e) => setDriverForm((p) => ({ ...p, phone: e.target.value }))} placeholder="(12) 99999-0000" />
                </label>
                <label className="form-field">
                  <span>Veículo (modelo)</span>
                  <input value={driverForm.vehicleModel} onChange={(e) => setDriverForm((p) => ({ ...p, vehicleModel: e.target.value }))} placeholder="Ex.: Honda Fan 160" />
                </label>
                <label className="form-field">
                  <span>Cor</span>
                  <input value={driverForm.vehicleColor} onChange={(e) => setDriverForm((p) => ({ ...p, vehicleColor: e.target.value }))} placeholder="Ex.: Vermelha" />
                </label>
                <label className="form-field">
                  <span>Placa</span>
                  <input value={driverForm.vehiclePlate} onChange={(e) => setDriverForm((p) => ({ ...p, vehiclePlate: e.target.value.toUpperCase() }))} placeholder="ABC-1D23" />
                </label>
                <label className="form-field wide">
                  <span>Instagram (opcional)</span>
                  <input value={driverForm.instagram} onChange={(e) => setDriverForm((p) => ({ ...p, instagram: e.target.value }))} placeholder="@usuario" />
                </label>
                <label className="form-field wide flex flex-row items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 p-3">
                  <input
                    type="checkbox"
                    checked={driverForm.showInstagramPublicly}
                    onChange={(e) => setDriverForm((p) => ({ ...p, showInstagramPublicly: e.target.checked }))}
                    className="h-4 w-4"
                  />
                  <span className="text-xs font-semibold text-slate-700">
                    Autorizo exibir o Instagram na tela do cliente (LGPD). O WhatsApp pessoal nunca é exibido ao cliente.
                  </span>
                </label>
                <label className="form-field wide">
                  <span>Ou cole o link da foto (URL opcional)</span>
                  <input value={driverForm.photoUrl.startsWith("data:") ? "" : driverForm.photoUrl} onChange={(e) => setDriverForm((p) => ({ ...p, photoUrl: e.target.value }))} placeholder="https://..." />
                </label>
              </div>
              <p className="mt-3 flex items-center gap-1.5 text-[11px] text-slate-500">
                <ShieldCheck size={14} className="text-emerald-600" />
                Privacidade LGPD: WhatsApp fica somente neste painel interno da loja.
              </p>
            </div>
            <footer>
              <button className="text-button" disabled={savingDriver} onClick={() => setDriverModalOpen(false)}>Cancelar</button>
              <button className="primary-button" disabled={savingDriver || !driverForm.name.trim()} onClick={() => void saveDriver()}>
                {savingDriver ? "Salvando..." : editingDriverId ? "Salvar alterações" : "Cadastrar motoboy"}
              </button>
            </footer>
          </section>
        </div>
      )}
    </div>
  );
}
