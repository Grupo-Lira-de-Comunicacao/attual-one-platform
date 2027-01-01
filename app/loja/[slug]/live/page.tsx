import type { Metadata } from "next";
import { LiveCommerceView } from "@/components/live-commerce-view";

export const metadata: Metadata = {
  title: "Live Commerce | ATTUAL ONE",
};

export default async function LiveCommercePage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ mesa?: string; overlay?: string }>;
}) {
  const { slug } = await params;
  const { mesa, overlay } = await searchParams;
  const cleanMesa = typeof mesa === "string" && mesa.trim() ? mesa.trim().slice(0, 12) : undefined;
  const isOverlay = overlay === "1" || overlay === "true";
  return <LiveCommerceView slug={slug} mesa={cleanMesa} overlay={isOverlay} />;
}
