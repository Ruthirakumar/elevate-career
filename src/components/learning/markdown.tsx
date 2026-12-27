import ReactMarkdown, { type Components } from "react-markdown";
import remarkGfm from "remark-gfm";

/**
 * Renders lesson Markdown. Raw HTML is never rendered (react-markdown default),
 * and images are dropped so lessons can't load third-party content for children.
 * Works in Server and Client Components.
 */
const components: Components = {
  h1: (p) => <h2 className="mt-8 mb-3 text-2xl font-bold first:mt-0" {...p} />,
  h2: (p) => <h2 className="mt-8 mb-3 text-xl font-bold first:mt-0" {...p} />,
  h3: (p) => <h3 className="mt-6 mb-2 text-lg font-semibold" {...p} />,
  p: (p) => <p className="my-3 leading-relaxed" {...p} />,
  ul: (p) => <ul className="my-3 list-disc space-y-1.5 pl-6" {...p} />,
  ol: (p) => <ol className="my-3 list-decimal space-y-1.5 pl-6" {...p} />,
  li: (p) => <li className="leading-relaxed" {...p} />,
  strong: (p) => <strong className="font-semibold text-foreground" {...p} />,
  blockquote: (p) => (
    <blockquote className="my-4 rounded-r-xl border-l-4 border-brand-teal bg-brand-teal/5 py-2 pr-4 pl-4 text-foreground" {...p} />
  ),
  code: (p) => <code className="rounded bg-muted px-1.5 py-0.5 font-mono text-[0.9em]" {...p} />,
  pre: (p) => <pre className="my-4 overflow-x-auto rounded-xl bg-slate-900 p-4 text-sm text-slate-100 [&_code]:bg-transparent [&_code]:p-0" {...p} />,
  hr: () => <hr className="my-8 border-slate-200" />,
  a: ({ href, children }) => (
    <a href={href} target="_blank" rel="noopener noreferrer nofollow" className="font-medium text-primary underline underline-offset-2">
      {children}
    </a>
  ),
  table: (p) => (
    <div className="my-4 overflow-x-auto">
      <table className="w-full border-collapse text-sm" {...p} />
    </div>
  ),
  th: (p) => <th className="border-b-2 border-slate-200 px-3 py-2 text-left font-semibold" {...p} />,
  td: (p) => <td className="border-b border-slate-100 px-3 py-2" {...p} />,
};

export function Markdown({ children }: { children: string }) {
  return (
    <div className="text-[1.05rem] text-slate-700">
      <ReactMarkdown remarkPlugins={[remarkGfm]} components={components} disallowedElements={["img"]} unwrapDisallowed>
        {children}
      </ReactMarkdown>
    </div>
  );
}
