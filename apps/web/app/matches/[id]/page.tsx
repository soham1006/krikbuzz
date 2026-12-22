import React from "react";
import { MatchCentreClient } from "@/components/match/MatchCentreClient";

export default async function MatchCentrePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return <MatchCentreClient matchId={id} />;
}
