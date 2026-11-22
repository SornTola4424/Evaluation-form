"use client";

import React, { useState } from "react";
import Image from "next/image";
import { cn } from "@/lib/utils";

interface UserAvatarProps {
  userId?: number | string;
  name?: string;
  className?: string;
  size?: number;
}

export function UserAvatar({ userId, name = "U", className, size = 36 }: UserAvatarProps) {
  const [hasError, setHasError] = useState(false);

  // Compute initials (up to 2 chars)
  const initials = name
    .trim()
    .split(/\s+/)
    .map((n) => n[0])
    .slice(0, 2)
    .join("")
    .toUpperCase() || "U";

  const avatarUrl = userId ? `/api/v1/users/${userId}/avatar` : null;

  return (
    <div
      style={{ width: size, height: size }}
      className={cn(
        "relative rounded-full overflow-hidden flex items-center justify-center font-semibold text-xs shrink-0 select-none",
        "bg-gradient-to-tr from-blue-600 to-indigo-600 text-white shadow-sm ring-1 ring-border/20",
        className
      )}
    >
      {avatarUrl && !hasError ? (
        <Image
          src={avatarUrl}
          alt={name}
          width={size}
          height={size}
          className="w-full h-full object-cover"
          onError={() => setHasError(true)}
          unoptimized
        />
      ) : (
        <span>{initials}</span>
      )}
    </div>
  );
}
