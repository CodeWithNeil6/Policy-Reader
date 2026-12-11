import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

const buttonVariants = cva(
  "inline-flex items-center justify-center gap-gutter-sm rounded-full font-label transition-colors duration-state-change focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-light-primary disabled:opacity-40 disabled:cursor-not-allowed whitespace-nowrap",
  {
    variants: {
      variant: {
        primary:
          "bg-light-primary text-light-on-primary hover:bg-light-primary-container dark:bg-dark-primary dark:text-dark-on-primary",
        secondary:
          "bg-light-secondary-container text-light-on-secondary-container border border-light-primary-container hover:bg-light-surface-variant dark:bg-dark-secondary-container dark:text-dark-on-secondary-container",
        outline:
          "border border-light-outline-variant bg-light-surface-container-lowest text-light-on-surface hover:bg-light-surface-container dark:bg-dark-surface-container-lowest dark:text-dark-on-surface dark:border-dark-outline-variant",
        ghost:
          "text-light-on-surface-variant hover:text-light-on-surface hover:bg-light-surface-container dark:text-dark-on-surface-variant dark:hover:bg-dark-surface-container",
        destructive:
          "bg-light-error text-light-on-error hover:opacity-90 dark:bg-dark-error dark:text-dark-on-error",
        softDanger:
          "bg-light-error-container text-light-on-error-container hover:opacity-90",
      },
      size: {
        sm: "px-gutter-md py-gutter-xs text-label-md",
        md: "px-gutter-lg py-gutter-sm text-label-lg",
        lg: "px-gutter-xl py-gutter-md text-label-lg",
        icon: "w-8 h-8 p-0 text-body-md",
      },
    },
    defaultVariants: {
      variant: "primary",
      size: "md",
    },
  }
);

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {}

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, type = "button", ...props }, ref) => {
    return (
      <button
        ref={ref}
        type={type}
        className={cn(buttonVariants({ variant, size }), className)}
        {...props}
      />
    );
  }
);
Button.displayName = "Button";
