"use client";

import { useEffect, useMemo, useState } from "react";
import { DeliveryZoneSettings } from "@/components/delivery-zone-settings";
import { createSupabaseBrowserClient } from "@/lib/supabase/browser";

type CompanyRow = {
  id: string;
  name: string;
  slug: string;
  public_store_enabled: boolean;
  public_store_open: boolean;
  public_profile: Record<string, unknown> | null;
};

const inputClass = "mt-2 w-full rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-sm outline-none focus:border-sky-400 disabled:bg-slate-100 disabled:text-slate-500";
const labelClass = "block text-xs font-semibold text-slate-600";

export function CompanySettings({ companyId }: { companyId?: string }) {
  const supabase = useMemo(() => createSupabaseBrowserClient(), []);
  const [company, setCompany] = useState<CompanyRow | null>(null);
  const [form, setForm] = useState({
    name: "", tagline: "", description: "", openingHours: "", city: "", state: "",
    deliveryFee: "0", storeEnabled: false, storeOpen: false,
    logoUrl: "", logoText: "", primaryColor: "#0f172a", secondaryColor: "#d79a36",
    coverMessage: "", promotionNote: "", requireAge18: false, pizzaConfiguratorEnabled: false,
  });
  const [status, setStatus] = useState<string>("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!companyId) return;
    let cancelled = false;
    const load = async () => {
      const result = await supabase.from("companies")
        .select("id,name,slug,public_store_enabled,public_store_open,public_profile")
        .eq("id", companyId)
        .single();
      if (cancelled) return;
      if (result.error) { setStatus(result.error.message); return; }
      const row = result.data as CompanyRow;
      const p = row.public_profile ?? {};
      setCompany(row);
      setForm({
        name: row.name,
        tagline: String(p.tagline ?? ""),
        description: String(p.description ?? ""),
        openingHours: String(p.opening_hours ?? ""),
        city: String(p.city ?? ""),
        state: String(p.state ?? ""),
        deliveryFee: String(Number(p.delivery_fee_cents ?? 0) / 100),
        storeEnabled: row.public_store_enabled,
        storeOpen: row.public_store_open,
        logoUrl: String(p.logo_url ?? ""),
        logoText: String(p.logo_text ?? ""),
        primaryColor: String(p.primary_color ?? "#0f172a"),
        secondaryColor: String(p.secondary_color ?? "#d79a36"),
        coverMessage: String(p.cover_message ?? ""),
        promotionNote: String(p.promotion_note ?? ""),
        requireAge18: Number(p.alcohol_min_age ?? 0) >= 18,
        pizzaConfiguratorEnabled: Boolean(p.pizza_configurator_enabled),
      });
    };
    void load();
    return () => { cancelled = true; };
  }, [companyId, supabase]);

  const save = async () => {
    if (!company) return;
    setSaving(true); setStatus("");
    const current = company.public_profile ?? {};
    const deliveryFeeCents = Math.max(0, Math.round(Number(form.deliveryFee.replace(",", ".")) * 100) || 0);
    const nextProfile: Record<string, unknown> = {
      ...current,
      tagline: form.tagline.trim(),
      description: form.description.trim(),
      opening_hours: form.openingHours.trim(),
      city: form.city.trim(),
      state: form.state.trim().toUpperCase().slice(0, 2),
      delivery_fee_cents: deliveryFeeCents,
      logo_url: form.logoUrl.trim(),
      logo_text: form.logoText.trim().toUpperCase().slice(0, 4),
      primary_color: form.primaryColor.trim(),
      secondary_color: form.secondaryColor.trim(),
      cover_message: form.coverMessage.trim(),
      promotion_note: form.promotionNote.trim(),
      alcohol_min_age: form.requireAge18 ? 18 : 0,
      pizza_configurator_enabled: form.pizzaConfiguratorEnabled,
    };
    const { error } = await supabase.from("companies").update({
      name: form.name.trim(),
      public_store_enabled: form.storeEnabled,
      public_store_open: form.storeOpen,
      public_profile: nextProfile,
    }).eq("id", company.id);
    setSaving(false);
    if (error) {
      setStatus(error.code === "42501" ? "Somente o proprietário da empresa pode alterar estas configurações." : `Não foi possível salvar: ${error.message}`);
      return;
    }
    setCompany({ ...company, name: form.name.trim(), public_store_enabled: form.storeEnabled, public_store_open: form.storeOpen, public_profile: nextProfile });
    setStatus("Configurações salvas com sucesso.");
  };

  if (!companyId) return <div className="page"><p>Selecione uma empresa.</p></div>;
  if (!company) return <div className="page"><p>{status || "Carregando configurações..."}</p></div>;

  return <div className="page">
    <section className="page-heading"><div><p className="eyebrow">CONFIGURAÇÕES</p><h1>Empresa e loja</h1><p>Dados usados no painel, no diretório e na loja pública.</p></div></section>
    <section className="panel max-w-4xl space-y-5">
      <div className="grid gap-5 md:grid-cols-2">
        <label className={labelClass}>Nome da empresa<input className={inputClass} value={form.name} onChange={(e)=>setForm(f=>({...f,name:e.target.value}))}/></label>
        <label className={labelClass}>Endereço público<input className={inputClass} value={`loja.attualone.com.br/${company.slug}`} disabled/></label>
      </div>
      <label className={labelClass}>Chamada da loja<input className={inputClass} value={form.tagline} onChange={(e)=>setForm(f=>({...f,tagline:e.target.value}))}/></label>
      <label className={labelClass}>Descrição<textarea className={`${inputClass} min-h-24 resize-y`} value={form.description} onChange={(e)=>setForm(f=>({...f,description:e.target.value}))}/></label>
      <label className={labelClass}>Horário de funcionamento<input className={inputClass} placeholder="Ex.: Seg a Sáb, 18h às 23h" value={form.openingHours} onChange={(e)=>setForm(f=>({...f,openingHours:e.target.value}))}/></label>
      <div className="grid gap-5 sm:grid-cols-3">
        <label className={labelClass}>Cidade<input className={inputClass} value={form.city} onChange={(e)=>setForm(f=>({...f,city:e.target.value}))}/></label>
        <label className={labelClass}>UF<input className={inputClass} value={form.state} maxLength={2} onChange={(e)=>setForm(f=>({...f,state:e.target.value}))}/></label>
        <label className={labelClass}>Taxa padrão / fallback (R$)<input className={inputClass} value={form.deliveryFee} inputMode="decimal" onChange={(e)=>setForm(f=>({...f,deliveryFee:e.target.value}))}/></label>
      </div>

      <div className="space-y-4 rounded-2xl border border-slate-200 bg-slate-50 p-5">
        <div>
          <p className="text-[11px] font-black uppercase tracking-[0.16em] text-sky-700">IDENTIDADE VISUAL &amp; REGRAS</p>
          <p className="mt-1 text-xs text-slate-600">Personalize cores, logotipo e regras desta empresa sem alterar código.</p>
        </div>
        <div className="grid gap-4 md:grid-cols-3">
          <label className={`${labelClass} md:col-span-2`}>
            URL do logotipo (ex.: /brands/bar-point-centro-logo.png)
            <input className={inputClass} placeholder="/brands/sua-logo.png ou https://..." value={form.logoUrl} onChange={(e)=>setForm(f=>({...f,logoUrl:e.target.value}))}/>
          </label>
          <label className={labelClass}>
            Sigla (fallback)
            <input className={inputClass} maxLength={4} placeholder="EX: BP" value={form.logoText} onChange={(e)=>setForm(f=>({...f,logoText:e.target.value}))}/>
          </label>
        </div>
        {form.logoUrl.trim() && (
          <div className="flex items-center gap-3 rounded-xl border border-slate-200 bg-white p-3">
            <img src={form.logoUrl.trim()} alt="Prévia da logo" className="h-12 w-12 rounded-lg object-contain" />
            <span className="text-xs text-slate-600">Prévia do logotipo configurado</span>
          </div>
        )}
        <div className="grid gap-4 sm:grid-cols-2">
          <label className={labelClass}>
            Cor principal
            <div className="mt-2 flex items-center gap-2">
              <input type="color" className="h-10 w-12 cursor-pointer rounded border border-slate-200 bg-white p-1" value={/^#[0-9a-f]{6}$/i.test(form.primaryColor) ? form.primaryColor : "#0f172a"} onChange={(e)=>setForm(f=>({...f,primaryColor:e.target.value}))}/>
              <input className={`${inputClass} !mt-0`} value={form.primaryColor} onChange={(e)=>setForm(f=>({...f,primaryColor:e.target.value}))}/>
            </div>
          </label>
          <label className={labelClass}>
            Cor secundária / destaque
            <div className="mt-2 flex items-center gap-2">
              <input type="color" className="h-10 w-12 cursor-pointer rounded border border-slate-200 bg-white p-1" value={/^#[0-9a-f]{6}$/i.test(form.secondaryColor) ? form.secondaryColor : "#d79a36"} onChange={(e)=>setForm(f=>({...f,secondaryColor:e.target.value}))}/>
              <input className={`${inputClass} !mt-0`} value={form.secondaryColor} onChange={(e)=>setForm(f=>({...f,secondaryColor:e.target.value}))}/>
            </div>
          </label>
        </div>
        <div className="grid gap-4 md:grid-cols-2">
          <label className={labelClass}>Mensagem de capa da loja<input className={inputClass} placeholder="Ex.: A nossa família servindo a sua!" value={form.coverMessage} onChange={(e)=>setForm(f=>({...f,coverMessage:e.target.value}))}/></label>
          <label className={labelClass}>Faixa de promoção (opcional)<input className={inputClass} placeholder="Ex.: Pizzas grandes por R$ 29,90 de seg a qui!" value={form.promotionNote} onChange={(e)=>setForm(f=>({...f,promotionNote:e.target.value}))}/></label>
        </div>
        <div className="grid gap-3 pt-1 sm:grid-cols-2">
          <label className="flex items-center gap-3 text-sm font-semibold text-slate-700"><input type="checkbox" checked={form.requireAge18} onChange={(e)=>setForm(f=>({...f,requireAge18:e.target.checked}))}/> Exigir confirmação 18+ (bebidas alcoólicas)</label>
          <label className="flex items-center gap-3 text-sm font-semibold text-slate-700"><input type="checkbox" checked={form.pizzaConfiguratorEnabled} onChange={(e)=>setForm(f=>({...f,pizzaConfiguratorEnabled:e.target.checked}))}/> Habilitar configurador de pizzas</label>
        </div>
      </div>

      <div className="grid gap-3 rounded-xl border border-slate-200 bg-slate-50 p-4 sm:grid-cols-2">
        <label className="flex items-center gap-3 text-sm font-semibold text-slate-700"><input type="checkbox" checked={form.storeEnabled} onChange={(e)=>setForm(f=>({...f,storeEnabled:e.target.checked}))}/> Loja pública habilitada</label>
        <label className="flex items-center gap-3 text-sm font-semibold text-slate-700"><input type="checkbox" checked={form.storeOpen} onChange={(e)=>setForm(f=>({...f,storeOpen:e.target.checked}))}/> Loja aberta para pedidos</label>
      </div>
      <div className="flex flex-wrap items-center gap-4"><button className="primary-button" onClick={save} disabled={saving || !form.name.trim()}>{saving?"Salvando...":"Salvar configurações"}</button>{status && <span className="text-xs text-slate-600">{status}</span>}</div>
    </section>
    <DeliveryZoneSettings companyId={company.id}/>
  </div>;
}
