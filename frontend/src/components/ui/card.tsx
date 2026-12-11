import * as React from "react";
import { cn } from "@/lib/utils";

export function Card({
  className,
  ...props
}: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cn(
        "rounded-md bg-light-surface-container-lowest border border-light-outline-variant dark:bg-dark-surface-container-low dark:border-dark-outline-variant",
        className
      )}
      {...props}
    />
  );
}

export function CardLow({
  className,
  ...props
}: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cn(
        "rounded-md bg-light-surface-container-low border border-light-outline-variant dark:bg-dark-surface-container dark:border-dark-outline-variant",
        className
      )}
      {...props}
    />
  );
}
