import { ImageResponse } from "next/og";
import { Brote } from "@/components/ui/brote";

// El icono es siempre verde: next/og no conoce la paleta y el iPhone lo guarda al instalar.
const GREEN = { body: "#8FD694", leaf: "#5DBB63", leafDark: "#3E9A4A" };

/** Icono de la app (Brote sobre verde muy claro), en PNG del tamaño pedido. */
export function appIcon(size: number) {
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", alignItems: "center", justifyContent: "center", background: "#DCE9DD" }}>
        <Brote size={Math.round(size * 0.72)} colors={GREEN} />
      </div>
    ),
    { width: size, height: size },
  );
}
