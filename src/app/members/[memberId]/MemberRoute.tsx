"use client";

import { useParams } from "next/navigation";
import { MemberView } from "@/components/MemberView";

export function MemberRoute() {
  const { memberId } = useParams<{ memberId: string }>();
  return <MemberView memberId={memberId} />;
}
