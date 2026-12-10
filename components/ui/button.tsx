import { forwardRef, type ButtonHTMLAttributes } from "react";
import { cn } from "@/lib/cn";

/*
 * Pulsante del retro, nello stile di shadcn/ui (scritto a mano, senza dipendenze).
 * Altezza minima 44 px: si usa in piedi, con una mano.
 */
const VARIANTS = {
  default: "bg-stone-900 text-white hover:bg-stone-800 active:bg-stone-950",
  secondary: "bg-stone-100 text-stone-900 hover:bg-stone-200 active:bg-stone-300",
  outline: "border border-stone-300 bg-white text-stone-900 hover:bg-stone-50 active:bg-stone-100",
  ghost: "text-stone-700 hover:bg-stone-100 active:bg-stone-200",
  destructive: "bg-red-700 text-white hover:bg-red-800 active:bg-red-900",
} as const;

const SIZES = {
  default: "h-11 px-4 text-base",
  sm: "h-11 px-3 text-sm",
  lg: "h-14 px-6 text-lg",
  icon: "h-11 w-11",
} as const;

export type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: keyof typeof VARIANTS;
  size?: keyof typeof SIZES;
};

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  { variant = "default", size = "default", className, type = "button", ...props },
  ref,
) {
  return (
    <button
      ref={ref}
      type={type}
      className={cn(
        "inline-flex select-none items-center justify-center gap-2 rounded-lg font-medium whitespace-nowrap transition-colors",
        "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-stone-900",
        "disabled:pointer-events-none disabled:opacity-50",
        VARIANTS[variant],
        SIZES[size],
        className,
      )}
      {...props}
    />
  );
});
