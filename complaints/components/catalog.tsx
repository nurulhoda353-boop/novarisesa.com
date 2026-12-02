"use client";

import { createContext, useContext, useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  Ban,
  BedDouble,
  Bus,
  Clock,
  FileText,
  HardHat,
  HeartPulse,
  MessageSquare,
  Scale,
  ShieldAlert,
  UserX,
  Utensils,
  Wallet,
  Wrench,
  type LucideIcon,
} from "lucide-react";
import { pub } from "@/lib/api";
import { titleCase } from "@/lib/labels";
import type { PublicCategory, PublicSite } from "@/lib/types";

const ICONS: Record<string, LucideIcon> = {
  wallet: Wallet,
  utensils: Utensils,
  bed: BedDouble,
  bus: Bus,
  "user-x": UserX,
  alert: AlertTriangle,
  "hard-hat": HardHat,
  shield: ShieldAlert,
  scale: Scale,
  "heart-pulse": HeartPulse,
  "file-text": FileText,
  clock: Clock,
  wrench: Wrench,
  ban: Ban,
  message: MessageSquare,
};

export function CategoryIcon({ name, size = 20 }: { name: string; size?: number }) {
  const Icon = ICONS[name] ?? MessageSquare;
  return <Icon size={size} />;
}

export const ICON_NAMES = Object.keys(ICONS);

interface CatalogValue {
  loaded: boolean;
  categories: PublicCategory[];
  sites: PublicSite[];
  limits: { max_files: number; max_file_mb: number };
  /** English name of a category (staff screens are English). */
  categoryName: (key: string) => string;
  reload: () => void;
}

const CatalogContext = createContext<CatalogValue | null>(null);

export function CatalogProvider({ children }: { children: React.ReactNode }) {
  const [categories, setCategories] = useState<PublicCategory[]>([]);
  const [sites, setSites] = useState<PublicSite[]>([]);
  const [limits, setLimits] = useState({ max_files: 5, max_file_mb: 25 });
  const [loaded, setLoaded] = useState(false);
  const [tick, setTick] = useState(0);

  useEffect(() => {
    pub
      .config()
      .then((config) => {
        setCategories(config.categories);
        setSites(config.sites);
        setLimits(config.limits);
      })
      .catch(() => undefined)
      .finally(() => setLoaded(true));
  }, [tick]);

  const value = useMemo<CatalogValue>(
    () => ({
      loaded,
      categories,
      sites,
      limits,
      categoryName: (key) => categories.find((c) => c.key === key)?.labels.en ?? titleCase(key),
      reload: () => setTick((n) => n + 1),
    }),
    [loaded, categories, sites, limits],
  );
  return <CatalogContext.Provider value={value}>{children}</CatalogContext.Provider>;
}

export function useCatalog(): CatalogValue {
  const value = useContext(CatalogContext);
  if (!value) throw new Error("useCatalog outside provider");
  return value;
}
