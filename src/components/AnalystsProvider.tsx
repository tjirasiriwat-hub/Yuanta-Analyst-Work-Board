"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { api } from "@/lib/client";
import { useRealtime } from "@/lib/useRealtime";
import type { Analyst } from "@/lib/types";

/**
 * The master analyst list, loaded once and kept fresh in real time. Every
 * analyst dropdown in the application reads from here, so adding or renaming
 * an analyst updates the whole board immediately - for every open browser.
 */
type AnalystsValue = {
  analysts: Analyst[];
  /** Only analysts that may be picked for NEW records. */
  selectable: Analyst[];
  byId: Map<string, Analyst>;
  loading: boolean;
  reload: () => Promise<void>;
};

const AnalystsContext = createContext<AnalystsValue | null>(null);

export function AnalystsProvider({ children }: { children: React.ReactNode }) {
  const [analysts, setAnalysts] = useState<Analyst[]>([]);
  const [loading, setLoading] = useState(true);

  const reload = useCallback(async () => {
    try {
      setAnalysts(await api.get<Analyst[]>("/api/analysts"));
    } catch {
      // Keep the previous list; the page-level error surfaces the problem.
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void reload();
  }, [reload]);

  useRealtime("analysts", () => void reload());

  const value = useMemo<AnalystsValue>(
    () => ({
      analysts,
      selectable: analysts.filter((a) => a.active),
      byId: new Map(analysts.map((a) => [a.id, a])),
      loading,
      reload,
    }),
    [analysts, loading, reload],
  );

  return <AnalystsContext.Provider value={value}>{children}</AnalystsContext.Provider>;
}

export function useAnalysts(): AnalystsValue {
  const context = useContext(AnalystsContext);
  if (!context) throw new Error("useAnalysts must be used inside <AnalystsProvider>");
  return context;
}

/**
 * Options for a dropdown: active analysts, plus the currently selected one even
 * if inactive, so editing an old record never silently drops its analyst.
 */
export function analystOptions(all: Analyst[], selectedId?: string | null): Analyst[] {
  const options = all.filter((a) => a.active);
  if (selectedId && !options.some((a) => a.id === selectedId)) {
    const selected = all.find((a) => a.id === selectedId);
    if (selected) options.push(selected);
  }
  return options;
}
