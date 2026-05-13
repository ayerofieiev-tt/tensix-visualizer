import { ReactNode } from "react";

/** A bordered panel — for content blocks on the light theme. */
export function Panel({
  children,
  className = "",
  title,
  eyebrow,
  right,
}: {
  children: ReactNode;
  className?: string;
  title?: ReactNode;
  eyebrow?: ReactNode;
  right?: ReactNode;
}) {
  return (
    <div
      className={`relative rounded-xl border border-zinc-200 bg-white shadow-[0_1px_2px_rgba(0,0,0,0.02)] ${className}`}
    >
      {(title || eyebrow || right) && (
        <div className="flex items-end justify-between px-5 pt-4 pb-3 border-b border-zinc-100">
          <div>
            {eyebrow && (
              <div className="text-[10px] uppercase tracking-[0.2em] text-amber-700 mono mb-0.5">{eyebrow}</div>
            )}
            {title && <h3 className="text-sm font-semibold text-zinc-900">{title}</h3>}
          </div>
          {right && <div className="text-xs text-zinc-500">{right}</div>}
        </div>
      )}
      <div className="px-5 py-4">{children}</div>
    </div>
  );
}

/** A pill / chip. */
export function Pill({
  children,
  tone = "zinc",
  className = "",
}: {
  children: ReactNode;
  tone?: "zinc" | "amber" | "teal" | "violet" | "rose" | "sky";
  className?: string;
}) {
  const tones: Record<string, string> = {
    zinc: "bg-zinc-100 text-zinc-700 ring-zinc-300",
    amber: "bg-amber-100 text-amber-800 ring-amber-300",
    teal: "bg-teal-100 text-teal-800 ring-teal-300",
    violet: "bg-violet-100 text-violet-800 ring-violet-300",
    rose: "bg-rose-100 text-rose-800 ring-rose-300",
    sky: "bg-sky-100 text-sky-800 ring-sky-300",
  };
  return (
    <span
      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] uppercase tracking-wider mono ring-1 ${tones[tone]} ${className}`}
    >
      {children}
    </span>
  );
}

/** Big stat number with label. */
export function Stat({ value, label, tone = "amber" }: { value: ReactNode; label: ReactNode; tone?: "amber" | "teal" | "violet" }) {
  const tones = {
    amber: "from-amber-600 to-orange-700",
    teal: "from-teal-600 to-emerald-700",
    violet: "from-violet-600 to-fuchsia-700",
  } as const;
  return (
    <div>
      <div className={`text-3xl md:text-4xl font-bold bg-clip-text text-transparent bg-gradient-to-br ${tones[tone]}`}>
        {value}
      </div>
      <div className="text-[11px] uppercase tracking-wider text-zinc-500 mono mt-0.5">{label}</div>
    </div>
  );
}

/** Section heading with eyebrow. */
export function SectionTitle({
  eyebrow,
  title,
  blurb,
}: {
  eyebrow?: ReactNode;
  title: ReactNode;
  blurb?: ReactNode;
}) {
  return (
    <div className="mb-6">
      {eyebrow && (
        <div className="text-[10px] uppercase tracking-[0.22em] text-amber-700 mono mb-2">{eyebrow}</div>
      )}
      <h2 className="text-2xl md:text-3xl font-bold text-zinc-900">{title}</h2>
      {blurb && <p className="mt-2 text-sm text-zinc-600 max-w-3xl">{blurb}</p>}
    </div>
  );
}

/** Inline source citation. */
export function SrcRef({ path }: { path: string }) {
  return (
    <code className="mono text-[11px] text-zinc-500 hover:text-amber-700 transition">{path}</code>
  );
}
