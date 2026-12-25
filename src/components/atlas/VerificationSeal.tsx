export default function VerificationSeal({ compact = false }: { compact?: boolean }) {
  return (
    <span className={`atlas-verification-seal${compact ? ' atlas-verification-seal-compact' : ''}`} aria-label="Acta non verba">
      <svg viewBox="0 0 32 32" role="img" aria-hidden="true">
        <circle cx="16" cy="16" r="13" fill="none" stroke="currentColor" strokeWidth="1.5" />
        <circle cx="16" cy="16" r="9" fill="none" stroke="currentColor" strokeWidth="0.8" strokeDasharray="2 2" />
        <path d="M10 16.5 14 20l8-10" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
      <span>Acta non verba</span>
    </span>
  );
}
