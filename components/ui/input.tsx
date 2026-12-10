import { forwardRef, type InputHTMLAttributes } from "react";
import { cn } from "@/lib/cn";

export const Input = forwardRef<HTMLInputElement, InputHTMLAttributes<HTMLInputElement>>(function Input(
  { className, ...props },
  ref,
) {
  return (
    <input
      ref={ref}
      className={cn(
        "block h-11 w-full rounded-lg border border-stone-300 bg-white px-3 text-base text-stone-900 outline-none",
        "placeholder:text-stone-500 focus:border-stone-900 focus:ring-2 focus:ring-stone-900/10",
        "disabled:opacity-50",
        className,
      )}
      {...props}
    />
  );
});
