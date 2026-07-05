import * as React from "react";

interface AvatarProps extends React.HTMLAttributes<HTMLSpanElement> {
  children?: React.ReactNode;
}

export function Avatar({ children, style, ...props }: AvatarProps) {
  return (
    <span
      style={{
        display: "inline-flex",
        alignItems: "center",
        justifyContent: "center",
        borderRadius: "50%",
        overflow: "hidden",
        flexShrink: 0,
        ...style,
      }}
      {...props}
    >
      {children}
    </span>
  );
}

export function AvatarFallback({ children, style, ...props }: AvatarProps) {
  return (
    <span
      style={{
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        width: "100%",
        height: "100%",
        background: "var(--brand-100, #e0e7ff)",
        color: "var(--brand-700, #3730a3)",
        fontWeight: 600,
        fontSize: 13,
        ...style,
      }}
      {...props}
    >
      {children}
    </span>
  );
}
