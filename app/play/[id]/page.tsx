import type { Metadata } from "next";
import SquadGame from "./SquadGame";

export const metadata: Metadata = {
  title: "Your squad · Last Trip Standing",
  robots: { index: false, follow: false },
};

export default async function SquadPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <SquadGame id={id} />;
}
