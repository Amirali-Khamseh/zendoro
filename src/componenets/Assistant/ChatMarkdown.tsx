import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";

/** The assistant's reply text. Raw HTML in it is shown as text, never rendered. */
export function ChatMarkdown({ children }: { children: string }) {
  return (
    <div className="space-y-2 text-sm leading-relaxed text-white/90">
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        components={{
          p: ({ children }) => <p>{children}</p>,
          ul: ({ children }) => <ul className="list-disc space-y-1 pl-5">{children}</ul>,
          ol: ({ children }) => <ol className="list-decimal space-y-1 pl-5">{children}</ol>,
          strong: ({ children }) => <strong className="font-semibold text-white">{children}</strong>,
          em: ({ children }) => <em className="italic">{children}</em>,
          h1: ({ children }) => <p className="font-semibold text-white">{children}</p>,
          h2: ({ children }) => <p className="font-semibold text-white">{children}</p>,
          h3: ({ children }) => <p className="font-semibold text-white">{children}</p>,
          blockquote: ({ children }) => (
            <blockquote className="rounded-md bg-white/5 px-3 py-2 italic text-white/75">{children}</blockquote>
          ),
          code: ({ children }) => (
            <code className="rounded bg-white/10 px-1 py-0.5 font-mono text-[0.85em]">{children}</code>
          ),
          pre: ({ children }) => <pre className="overflow-x-auto rounded-md bg-white/10 p-2">{children}</pre>,
          a: ({ children, href }) => (
            <a href={href} target="_blank" rel="noopener noreferrer" className="text-sky-300 underline underline-offset-2">
              {children}
            </a>
          ),
          table: ({ children }) => (
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-xs">{children}</table>
            </div>
          ),
          th: ({ children }) => <th className="border-b border-white/15 px-2 py-1 text-left font-semibold">{children}</th>,
          td: ({ children }) => <td className="border-b border-white/10 px-2 py-1">{children}</td>,
        }}
      >
        {children}
      </ReactMarkdown>
    </div>
  );
}
