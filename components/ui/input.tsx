import { forwardRef, type InputHTMLAttributes } from "react";
import { cn } from "@/lib/cn";

export const Input = forwardRef<HTMLInputElement, InputHTMLAttributes<HTMLInputElement>>(function Input(
  { className, ...props },
  ref,
) {
  // Senza un helper che risolva i conflitti tra classi, una larghezza passata da fuori (es. "w-16")
  // perderebbe contro w-full: la larghezza piena si mette solo se non ne arriva un'altra.
  const hasWidth = /(^|\s)w-/.test(className ?? "");
  return (
    <input
      ref={ref}
      className={cn(
        "block h-11 rounded-lg border border-stone-300 bg-white px-3 text-base text-stone-900 outline-none",
        !hasWidth && "w-full",
        "placeholder:text-stone-500 focus:border-stone-900 focus:ring-2 focus:ring-stone-900/10",
        "disabled:opacity-50",
        className,
      )}
      {...props}
    />
  );
});
