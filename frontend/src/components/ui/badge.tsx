import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

const badgeVariants = cva(
  "inline-flex items-center gap-gutter-xs rounded-full font-label whitespace-nowrap",
  {
    variants: {
      variant: {
        success: "bg-success-container text-on-success-container px-gutter-sm py-gutter-xs text-label-md",
        warning: "bg-warning-container text-on-warning-container px-gutter-sm py-gutter-xs text-label-md",
        error: "bg-light-error-container text-light-on-error-container px-gutter-sm py-gutter-xs text-label-md",
        info: "bg-info-container text-on-info-container px-gutter-sm py-gutter-xs text-label-md",
        sage: "bg-light-secondary-container text-light-on-secondary-container px-gutter-sm py-gutter-xs text-label-md",
        neutral:
          "bg-light-surface-container-low text-light-on-surface-variant border border-light-outline-variant px-gutter-sm py-gutter-xs text-label-md dark:bg-dark-surface-container dark:text-dark-on-surface-variant dark:border-dark-outline-variant",
        numeric:
          "bg-light-error-container text-light-on-error-container px-gutter-xs font-mono text-mono-sm tabular-nums",
      },
    },
    defaultVariants: {
      variant: "neutral",
    },
  }
);

export interface BadgeProps
  extends React.HTMLAttributes<HTMLSpanElement>,
    VariantProps<typeof badgeVariants> {}

export function Badge({ className, variant, ...props }: BadgeProps) {
  return <span className={cn(badgeVariants({ variant }), className)} {...props} />;
}
