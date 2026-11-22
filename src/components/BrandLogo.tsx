import React from 'react';

interface BrandLogoProps {
  className?: string;
}

export const BrandLogo: React.FC<BrandLogoProps> = ({ className = 'h-7 w-7 shrink-0' }) => {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 32 32"
      fill="none"
      aria-hidden="true"
      className={className}
    >
      <rect
        x="1"
        y="1"
        width="30"
        height="30"
        rx="7.5"
        fill="var(--bg-surface)"
        stroke="var(--text-primary)"
        strokeOpacity="0.14"
        strokeWidth="1.2"
      />
      <path
        d="M11.2 10.4C11.2 8.7 12.5 8.1 12.5 6"
        stroke="var(--accent)"
        strokeWidth="1.8"
        strokeLinecap="round"
      />
      <path
        d="M15.4 10.4C15.4 8.7 16.7 8.1 16.7 6"
        stroke="var(--accent)"
        strokeWidth="1.8"
        strokeLinecap="round"
      />
      <path
        d="M7 13.5H20V19.3C20 22.1 17.9 24 15.2 24H11.8C9.1 24 7 22.1 7 19.3V13.5Z"
        fill="var(--bg-elevated)"
        stroke="var(--text-primary)"
        strokeWidth="1.75"
        strokeLinejoin="round"
      />
      <path
        d="M20 15.2H22.2C23.9 15.2 25 16.4 25 18C25 19.6 23.9 20.8 22.2 20.8H20"
        stroke="var(--text-primary)"
        strokeWidth="1.75"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M11.1 17.2L13.3 18.8L11.1 20.4"
        stroke="var(--accent)"
        strokeWidth="1.65"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M14.5 20.4H16.4"
        stroke="var(--accent)"
        strokeWidth="1.65"
        strokeLinecap="round"
      />
      <path
        d="M7 26.8H20"
        stroke="var(--text-muted)"
        strokeWidth="1.75"
        strokeLinecap="round"
      />
    </svg>
  );
};
