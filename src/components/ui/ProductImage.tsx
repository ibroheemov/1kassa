"use client";

import { useState } from "react";
import { ImageOff } from "lucide-react";
import { cn } from "@/lib/cn";

export function ProductImage({
  src,
  name,
  className,
  placeholder,
}: {
  src?: string | null;
  name: string;
  className?: string;
  /** Drawn when there is no photo, instead of the crossed-out image icon. */
  placeholder?: React.ReactNode;
}) {
  const [failed, setFailed] = useState(false);

  if (src && !failed) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={src}
        alt={name}
        loading="lazy"
        decoding="async"
        onError={() => setFailed(true)}
        className={cn("object-cover", className)}
      />
    );
  }

  return (
    <div
      role="img"
      aria-label={`${name} uchun rasm yo'q`}
      className={cn("flex items-center justify-center bg-surface-muted text-muted", className)}
    >
      {placeholder ?? <ImageOff className="h-[40%] w-[40%]" strokeWidth={1.5} />}
    </div>
  );
}
