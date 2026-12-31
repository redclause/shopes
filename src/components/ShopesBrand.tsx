import { ShoppingBag } from "lucide-react";
export default function ShopesBrand() {
  return (
    <a
      href="/"
      aria-label="Shopes home"
      style={{
        display: "inline-flex",
        alignItems: "center",
        gap: 9,
        font: "800 24px Arial,sans-serif",
        letterSpacing: "-1.25px",
        color: "inherit",
        textDecoration: "none",
      }}
    >
      <span
        style={{
          background: "#49ddf5",
          color: "#07131a",
          borderRadius: 9,
          width: 32,
          height: 32,
          display: "grid",
          placeItems: "center",
        }}
      >
        <ShoppingBag size={19} aria-hidden="true" />
      </span>
      shopes.
    </a>
  );
}
