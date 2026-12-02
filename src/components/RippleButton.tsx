import React, { useState } from 'react';

interface Ripple {
  id: number;
  x: number;
  y: number;
  size: number;
}

interface RippleButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'secondary' | 'danger' | 'success' | 'ghost' | 'vip';
  rippleColor?: string;
}

export const RippleButton: React.FC<RippleButtonProps> = ({
  children,
  className = '',
  variant = 'primary',
  rippleColor,
  onClick,
  disabled,
  type = 'button',
  ...rest
}) => {
  const [ripples, setRipples] = useState<Ripple[]>([]);
  const [wobbling, setWobbling] = useState(false);

  const handleClick = (e: React.MouseEvent<HTMLButtonElement>) => {
    if (disabled) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const size = Math.max(rect.width, rect.height);
    const x = e.clientX ? e.clientX - rect.left : rect.width / 2;
    const y = e.clientY ? e.clientY - rect.top : rect.height / 2;
    const id = Date.now() + Math.random();

    setRipples((prev) => [...prev.slice(-3), { id, x, y, size }]);
    setWobbling(true);

    setTimeout(() => {
      setRipples((prev) => prev.filter((r) => r.id !== id));
    }, 550);
    setTimeout(() => {
      setWobbling(false);
    }, 360);

    onClick?.(e);
  };

  const variantClasses: Record<NonNullable<RippleButtonProps['variant']>, string> = {
    primary: 'glass-btn glass-btn-primary font-semibold',
    secondary: 'glass-btn glass-btn-secondary font-medium',
    danger: 'glass-btn glass-btn-danger font-semibold',
    success: 'glass-btn glass-btn-success font-semibold',
    ghost: 'glass-btn-ghost font-medium',
    vip: 'glass-btn glass-btn-vip font-semibold',
  };

  const resolvedRipple =
    rippleColor ||
    (variant === 'secondary' || variant === 'ghost'
      ? 'rgba(255, 255, 255, 0.36)'
      : 'rgba(255, 255, 255, 0.55)');

  return (
    <button
      type={type}
      disabled={disabled}
      onClick={handleClick}
      className={`relative overflow-hidden select-none whitespace-nowrap shrink-0 inline-flex items-center justify-center gap-2 rounded-xl transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--app-accent)] disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer ${
        variantClasses[variant]
      } ${wobbling ? 'animate-water-wobble' : ''} ${className}`}
      {...rest}
    >
      {ripples.map((r) => (
        <span
          key={r.id}
          aria-hidden="true"
          className="pointer-events-none absolute rounded-full animate-water-ripple"
          style={{
            left: r.x,
            top: r.y,
            width: r.size,
            height: r.size,
            background: `radial-gradient(circle, ${resolvedRipple} 0%, transparent 72%)`,
          }}
        />
      ))}
      <span className="relative z-10 inline-flex items-center justify-center gap-2">
        {children}
      </span>
    </button>
  );
};
