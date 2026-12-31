import type { Metadata } from "next";
import { VideoMenu } from "@/components/video-menu";

export const metadata: Metadata = {
  title: "Cardápio Interativo | ATTUAL ONE",
};

export default async function VideoMenuPage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ mesa?: string }>;
}) {
  const { slug } = await params;
  const { mesa } = await searchParams;
  const cleanMesa = typeof mesa === "string" && mesa.trim() ? mesa.trim().slice(0, 12) : undefined;
  return <VideoMenu slug={slug} mesa={cleanMesa} />;
}
