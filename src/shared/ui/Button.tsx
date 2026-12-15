import type { ComponentProps } from 'react';

const variants = {
  primary: 'border-transparent shadow-sm shadow-mint/15 bg-mint text-ink hover:enabled:bg-mint-light',
  secondary: 'border-control bg-ink text-content hover:enabled:border-mint',
  danger: 'border-danger/60 bg-danger/5 text-danger hover:enabled:bg-danger/10',
};

type ButtonProps = ComponentProps<'button'> & { variant?: keyof typeof variants };

export function Button({ variant = 'primary', type = 'button', className = '', ...props }: ButtonProps) {
  return (
    <button
      type={type}
      className={`min-h-10 justify-self-start rounded-md border px-4 py-2 text-sm font-semibold
        enabled:cursor-pointer disabled:cursor-not-allowed disabled:opacity-55 ${variants[variant]} ${className}`}
      {...props}
    />
  );
}
