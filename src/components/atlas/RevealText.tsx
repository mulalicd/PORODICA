import type { ReactNode } from 'react';

export default function RevealText({ children }: { children: ReactNode }) {
  return (
    <span className="atlas-reveal-mask">
      <span className="atlas-reveal-inner">{children}</span>
    </span>
  );
}
