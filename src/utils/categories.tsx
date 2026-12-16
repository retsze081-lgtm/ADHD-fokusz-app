import {
  Briefcase,
  HeartPulse,
  Home,
  Loader2,
  Smile,
  Wallet,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";
import type { LifeCategory } from "../types";

export const LIFE_CATEGORIES: LifeCategory[] = [
  "Munka / Tanulás",
  "Háztartás",
  "Egészség / Mozgás",
  "Pénzügyek / Ügyintézés",
  "Személyes / Szabadidő",
];

interface CategoryMeta {
  icon: LucideIcon;
  badgeClass: string;
  activeFilterClass: string;
  iconClass: string;
}

export const CATEGORY_META: Record<LifeCategory, CategoryMeta> = {
  "Munka / Tanulás": {
    icon: Briefcase,
    badgeClass:
      "bg-sky-500/12 text-sky-800 dark:bg-sky-400/15 dark:text-sky-300",
    activeFilterClass:
      "border-sky-600/40 bg-sky-500/18 text-sky-900 dark:border-sky-400/40 dark:bg-sky-400/20 dark:text-sky-200",
    iconClass: "text-sky-600 dark:text-sky-300",
  },
  Háztartás: {
    icon: Home,
    badgeClass:
      "bg-orange-500/12 text-orange-800 dark:bg-orange-400/15 dark:text-orange-300",
    activeFilterClass:
      "border-orange-600/40 bg-orange-500/18 text-orange-900 dark:border-orange-400/40 dark:bg-orange-400/20 dark:text-orange-200",
    iconClass: "text-orange-600 dark:text-orange-300",
  },
  "Egészség / Mozgás": {
    icon: HeartPulse,
    badgeClass:
      "bg-emerald-500/12 text-emerald-800 dark:bg-emerald-400/15 dark:text-emerald-300",
    activeFilterClass:
      "border-emerald-600/40 bg-emerald-500/18 text-emerald-900 dark:border-emerald-400/40 dark:bg-emerald-400/20 dark:text-emerald-200",
    iconClass: "text-emerald-600 dark:text-emerald-300",
  },
  "Pénzügyek / Ügyintézés": {
    icon: Wallet,
    badgeClass:
      "bg-amber-500/15 text-amber-900 dark:bg-amber-400/15 dark:text-amber-300",
    activeFilterClass:
      "border-amber-600/40 bg-amber-500/20 text-amber-950 dark:border-amber-400/40 dark:bg-amber-400/20 dark:text-amber-200",
    iconClass: "text-amber-700 dark:text-amber-300",
  },
  "Személyes / Szabadidő": {
    icon: Smile,
    badgeClass:
      "bg-violet-500/12 text-violet-800 dark:bg-violet-400/15 dark:text-violet-300",
    activeFilterClass:
      "border-violet-600/40 bg-violet-500/18 text-violet-900 dark:border-violet-400/40 dark:bg-violet-400/20 dark:text-violet-200",
    iconClass: "text-violet-600 dark:text-violet-300",
  },
};

export function CategoryTag({
  category,
  isCategorizing,
}: {
  category?: LifeCategory;
  isCategorizing?: boolean;
}) {
  if (isCategorizing) {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#5A6660] dark:text-[#9AA6B5]">
        <Loader2 className="h-3 w-3 animate-spin" />
        <span>Besorolás...</span>
      </span>
    );
  }

  if (!category || !CATEGORY_META[category]) return null;

  const meta = CATEGORY_META[category];
  const Icon = meta.icon;

  return (
    <span
      className={`inline-flex items-center gap-1.5 text-xs font-semibold whitespace-nowrap ${meta.iconClass}`}
    >
      <Icon className="h-3.5 w-3.5 shrink-0" />
      <span>{category}</span>
    </span>
  );
}
