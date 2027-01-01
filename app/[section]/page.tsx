import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft, Construction, Plus } from "lucide-react";
import { notFound } from "next/navigation";
import { CatalogManager } from "@/components/catalog-manager";
import { CommerceManager } from "@/components/commerce-manager";
import { DeliveryManager } from "@/components/delivery-manager";
import { RewardsManager } from "@/components/rewards-manager";
import { ReportsManager } from "@/components/reports-manager";
import { LocalMigrationPanel } from "@/components/local-migration-panel";
import { CompanySettings } from "@/components/company-settings";
import { InstitutionalOrganogram } from "@/components/institutional-organogram";
import { LiveCommerceAdmin } from "@/components/live-commerce-admin";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { getSelectedCompanyId } from "@/lib/supabase/session";

const sections: Record<string, { title: string; description: string }> = {
  pedidos: { title: "Pedidos", description: "Acompanhe pedidos e status da operação." },
  entregas: { title: "Entregas", description: "Designe motoboys e acompanhe as rotas em tempo real." },
  produtos: { title: "Produtos", description: "Organize seu catálogo, categorias e disponibilidade." },
  estoque: { title: "Estoque", description: "Visualize saldos, movimentações e alertas." },
  live: { title: "Live Commerce", description: "Destaque produtos reais ao vivo e sincronize com OBS e celular." },
  clientes: { title: "Clientes", description: "Centralize contatos, histórico e preferências." },
  "cupons-e-fidelidade": { title: "Cupons e fidelidade", description: "Crie benefícios para aproximar seus clientes." },
  pagamentos: { title: "Pagamentos", description: "Acompanhe formas e status de pagamento." },
  relatorios: { title: "Relatórios", description: "Entenda vendas, produtos, clientes e estoque." },
  importacao: { title: "Importação", description: "Prepare a entrada segura de dados por CSV ou Excel." },
  configuracoes: { title: "Configurações", description: "Personalize a empresa, usuários e preferências." },
  organograma: { title: "Organograma Grupo Lira", description: "Gerencie a estrutura institucional oficial do Grupo Lira." },
};

export async function generateMetadata({ params }: { params: Promise<{ section: string }> }): Promise<Metadata> {
  const { section } = await params;
  return { title: sections[section]?.title ?? "ATTUAL ONE" };
}

export default async function SectionPage({ params }: { params: Promise<{ section: string }> }) {
  const { section } = await params;
  if (section === "produtos" || section === "estoque") {
    const companyId = await getSelectedCompanyId();
    let companyName: string | undefined;
    if (companyId) {
      const supabase = await createSupabaseServerClient();
      const { data } = await supabase.from("companies").select("name").eq("id", companyId).is("deleted_at", null).maybeSingle();
      companyName = typeof data?.name === "string" && data.name.trim() ? data.name.trim() : undefined;
    }
    return <CatalogManager initialView={section === "produtos" ? "products" : "stock"} companyId={companyId ?? undefined} companyName={companyName} />;
  }
  if (section === "clientes" || section === "pedidos") {
    const companyId = await getSelectedCompanyId();
    let padariaPizza = false;
    let companyName: string | undefined;
    if (companyId) {
      const supabase = await createSupabaseServerClient();
      const { data } = await supabase.from("companies").select("name,slug,public_profile").eq("id", companyId).is("deleted_at", null).maybeSingle();
      companyName = typeof data?.name === "string" && data.name.trim() ? data.name.trim() : undefined;
      padariaPizza = section === "pedidos" && data?.slug === "padaria-conquista" && data?.public_profile?.pizza_half_price_rule === "average" && data?.public_profile?.pizza_configurator_enabled === true;
    }
    return <CommerceManager view={section === "clientes" ? "customers" : "orders"} companyId={companyId ?? undefined} companyName={companyName} padariaPizza={padariaPizza} />;
  }
  if (section === "entregas") { const companyId = await getSelectedCompanyId(); return <DeliveryManager companyId={companyId ?? undefined} />; }
  if (section === "pagamentos" || section === "cupons-e-fidelidade") { const companyId = await getSelectedCompanyId(); return <RewardsManager initialTab={section === "pagamentos" ? "payments" : "coupons"} companyId={companyId ?? undefined} />; }
  if (section === "relatorios") { const companyId = await getSelectedCompanyId(); return <ReportsManager companyId={companyId ?? undefined} />; }
  if (section === "importacao") return <LocalMigrationPanel />;
  if (section === "configuracoes") { const companyId = await getSelectedCompanyId(); return <CompanySettings companyId={companyId ?? undefined} />; }
  if (section === "live") {
    const companyId = await getSelectedCompanyId();
    let companyName: string | undefined;
    let companySlug: string | undefined;
    if (companyId) {
      const supabase = await createSupabaseServerClient();
      const { data } = await supabase.from("companies").select("name,slug").eq("id", companyId).is("deleted_at", null).maybeSingle();
      companyName = typeof data?.name === "string" && data.name.trim() ? data.name.trim() : undefined;
      companySlug = typeof data?.slug === "string" && data.slug.trim() ? data.slug.trim() : undefined;
    }
    return <LiveCommerceAdmin companyId={companyId ?? undefined} companyName={companyName} companySlug={companySlug} />;
  }
  if (section === "organograma") return <InstitutionalOrganogram />;
  const current = sections[section];
  if (!current) notFound();
  return <div className="page placeholder-page">
    <section className="page-heading"><div><p className="eyebrow">MÓDULO</p><h1>{current.title}</h1><p>{current.description}</p></div><button className="primary-button"><Plus size={18} /> Nova ação</button></section>
    <section className="empty-state"><span><Construction size={32} /></span><h2>Fundação pronta</h2><p>Esta página já faz parte da navegação do MVP. Os fluxos e regras reais serão implementados em uma próxima etapa.</p><Link href="/"><ArrowLeft size={17} /> Voltar ao dashboard</Link></section>
  </div>;
}
