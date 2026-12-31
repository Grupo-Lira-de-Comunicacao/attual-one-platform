import type { Metadata } from "next";
import { StoreLandingPage } from "@/components/store-landing-page";

export const metadata: Metadata = {
  title: "Padaria & Pizzaria Conquista | Site Oficial",
  description: "Pizzas artesanais, lanches na chapa, cardápio em vídeo e pedido online com rastreamento da entrega.",
};

export default async function StoreSitePage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  return <StoreLandingPage slug={slug} />;
}
