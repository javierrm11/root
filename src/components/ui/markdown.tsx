import ReactMarkdown, { defaultUrlTransform } from "react-markdown";
import rehypeKatex from "rehype-katex";
import remarkGfm from "remark-gfm";
import remarkMath from "remark-math";
import "katex/dist/katex.min.css";
import { cn } from "@/lib/cn";
import { figureId } from "@/features/estudios/figure-input";

/**
 * Markdown con tablas y fórmulas LaTeX ($…$ y $$…$$), para guías, ejercicios y resúmenes.
 * Es un Server Component: se pinta en el servidor y se puede pasar ya hecho a un Client Component.
 * `figures` (id → URL) resuelve las imágenes `figura:<id>`; si falta una, se lee su descripción.
 * `math={false}` desactiva las fórmulas: para textos de fuera donde un «$» es un precio («$50k – $60k»), no una fórmula.
 */
export function Markdown({
  children,
  className,
  figures,
  math = true,
}: {
  children: string;
  className?: string;
  figures?: Record<string, string>;
  math?: boolean;
}) {
  return (
    <div className={cn("md", className)}>
      <ReactMarkdown
        remarkPlugins={math ? [remarkGfm, remarkMath] : [remarkGfm]}
        rehypePlugins={math ? [rehypeKatex] : []}
        urlTransform={(url, key, node) => {
          const id = figureId(url);
          if (id !== null) return figures?.[id] ?? "";
          // Solo se pintan las figuras propias: una imagen externa podría sacar datos a un tercero
          // (p. ej. si un PDF engaña a Claude). Sale como texto con su descripción. Los enlaces siguen.
          return node.tagName === "img" ? "" : defaultUrlTransform(url);
        }}
        components={{
          img: ({ src, alt }) =>
            src ? (
              // URL firmada y temporal de Storage: next/image no aporta nada aquí.
              // eslint-disable-next-line @next/next/no-img-element
              <img src={src as string} alt={alt ?? ""} loading="lazy" />
            ) : (
              <span className="text-muted">[{alt || "imagen"}]</span>
            ),
        }}
      >
        {children}
      </ReactMarkdown>
    </div>
  );
}
