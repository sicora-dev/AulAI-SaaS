interface BrandMarkProps {
  size?: number;
}

export function BrandMark({ size = 32 }: BrandMarkProps) {
  return (
    <div
      className="brand-mark"
      style={{
        width: size,
        height: size,
        borderRadius: size * 0.25,
        fontSize: size * 0.4,
      }}
    >
      AI
    </div>
  );
}

export function BrandLockup({ size = 32 }: BrandMarkProps) {
  return (
    <div className="row" style={{ gap: 10 }}>
      <BrandMark size={size} />
      <span className="brand-wordmark">
        Aul<em>AI</em>
      </span>
    </div>
  );
}
