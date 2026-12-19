import React from 'react';

export const VISPAY_LOGO_SRC = '/assets/aistudio/file_00000000c14081f4b3380ffcb107d53e_f35d34e0.png';

interface VisPayLogoProps {
  variant?: 'wordmark' | 'icon' | 'full';
  className?: string;
}

/**
 * Displays the official VisPay logo provided by Visibyl Technologies.
 */
export function VisPayLogo({ variant = 'wordmark', className = '' }: VisPayLogoProps) {
  if (variant === 'full') {
    return (
      <img
        src={VISPAY_LOGO_SRC}
        alt="VisPay — flexible payment"
        className={`object-contain select-none ${className}`}
      />
    );
  }

  if (variant === 'icon') {
    return (
      <div className={`overflow-hidden rounded-xl bg-white flex items-center justify-center shrink-0 ${className}`}>
        <img
          src={VISPAY_LOGO_SRC}
          alt="VisPay"
          className="w-[150%] h-[150%] max-w-none object-contain object-top -mt-[6%]"
        />
      </div>
    );
  }

  return (
    <span className={`inline-flex items-center gap-2.5 whitespace-nowrap shrink-0 ${className}`}>
      <span className="w-8 h-8 rounded-lg bg-white border border-slate-200/80 overflow-hidden flex items-center justify-center shrink-0">
        <img
          src={VISPAY_LOGO_SRC}
          alt=""
          aria-hidden="true"
          className="w-[140%] h-[140%] max-w-none object-contain object-top -mt-[4%]"
        />
      </span>
      <span className="font-[var(--font-display)] text-lg font-extrabold tracking-tight text-[#0A369D]">
        VisPay
      </span>
    </span>
  );
}
