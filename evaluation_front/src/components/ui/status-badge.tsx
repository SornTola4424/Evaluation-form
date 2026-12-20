"use client";

import { useLanguage } from "@/app/providers";
import { statusLabel, statusTone } from "@/lib/labels";
import { cn } from "@/lib/utils";

export function StatusBadge({ status, className }: { status: string; className?: string }) {
  const { t } = useLanguage();
  return (
    <span
      className={cn(
        "inline-flex items-center whitespace-nowrap rounded-full px-2.5 py-0.5 text-[11px] font-semibold",
        statusTone(status),
        className
      )}
    >
      {statusLabel(status, t)}
    </span>
  );
}
