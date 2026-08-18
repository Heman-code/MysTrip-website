"use client";

import Image from "next/image";

interface AvatarProps {
  name: string;
  imageUrl?: string | null;
  size: number;
  rounded?: "full" | "2xl";
  className?: string;
}

export default function Avatar({ name, imageUrl, size, rounded = "full", className = "" }: AvatarProps) {
  const initials = name
    .split(" ")
    .filter(Boolean)
    .map((n) => n[0])
    .join("")
    .toUpperCase()
    .slice(0, 2) || "?";

  const roundedClass = rounded === "full" ? "rounded-full" : "rounded-2xl";

  if (imageUrl) {
    return (
      <div
        className={`relative overflow-hidden flex-shrink-0 ${roundedClass} ${className}`}
        style={{ width: size, height: size }}
      >
        <Image src={imageUrl} alt={name} fill sizes={`${size}px`} className="object-cover" />
      </div>
    );
  }

  return (
    <div
      className={`flex items-center justify-center font-bold text-white flex-shrink-0 ${roundedClass} ${className}`}
      style={{ background: "#FF6016", width: size, height: size, fontSize: size * 0.38 }}
    >
      {initials}
    </div>
  );
}
