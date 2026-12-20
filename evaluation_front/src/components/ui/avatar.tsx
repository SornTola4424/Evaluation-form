"use client";

import React, { useState } from "react";
import Image from "next/image";
import { cn } from "@/lib/utils";

interface UserAvatarProps {
  userId?: number | string;
  name?: string;
  className?: string;
  size?: number;
  timestamp?: number;
}

/** The person's initials, covered by their photo once it has loaded (most people have none). */
export function UserAvatar({ userId, name = "U", className, size = 36, timestamp }: UserAvatarProps) {
  const url = userId ? `/api/proxy/v1/users/${userId}/avatar${timestamp ? `?t=${timestamp}` : ""}` : null;
  const [loadedUrl, setLoadedUrl] = useState<string | null>(null);

  const initials =
    name.trim().split(/\s+/).map((n) => n[0]).slice(0, 2).join("").toUpperCase() || "U";

  return (
    <div
      style={{ width: size, height: size }}
      className={cn(
        "relative rounded-full overflow-hidden flex items-center justify-center font-semibold text-xs shrink-0 select-none bg-blue-600 text-white",
        className
      )}
    >
      <span aria-hidden>{initials}</span>
      {url && (
        <Image
          key={url}
          src={url}
          alt=""
          width={size}
          height={size}
          className={cn("absolute inset-0 w-full h-full object-cover", loadedUrl !== url && "opacity-0")}
          onLoad={() => setLoadedUrl(url)}
          unoptimized
        />
      )}
    </div>
  );
}
