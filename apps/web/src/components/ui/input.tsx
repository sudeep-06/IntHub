import { forwardRef, type InputHTMLAttributes } from 'react';
import { cn } from '@/lib/cn';

export const Input = forwardRef<HTMLInputElement, InputHTMLAttributes<HTMLInputElement>>(function Input(
  { className, type = 'text', ...props },
  ref,
) {
  return (
    <input
      ref={ref}
      type={type}
      className={cn(
        'h-9 w-full rounded-md border border-line bg-card px-2.5 text-xs text-ink',
        'placeholder:text-faint disabled:cursor-not-allowed disabled:bg-canvas',
        className,
      )}
      {...props}
    />
  );
});
