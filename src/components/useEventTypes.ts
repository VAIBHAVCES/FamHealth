"use client";

import useSWR from "swr";
import { fetcher } from "@/lib/api";
import type { EventType } from "@/lib/types";
import { useFamily } from "./AppShell";

export function useEventTypes() {
  const { familyId } = useFamily();
  const { data } = useSWR<EventType[]>(`/api/families/${familyId}/event-types`, fetcher, { revalidateOnFocus: false });
  const byKey = new Map((data ?? []).map((t) => [t.key, t]));
  return { types: data ?? [], byKey, loading: !data };
}
