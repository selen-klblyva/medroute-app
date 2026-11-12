import { Info } from "lucide-react";

/** Stage header band (03): teal gradient pill + title on the left, info box on the right. */
export default function StageBand({ icon: Icon, pill, title, info, muted = false }: {
  icon: typeof Info; pill: string; title: string; info: string; muted?: boolean;
}) {
  return (
    <div className={`flex items-center gap-[0.75rem] rounded-ds-card bg-ds-band px-[0.4rem] py-[0.25rem] ${muted ? "opacity-80" : ""}`}>
      <span className="flex shrink-0 items-center gap-[0.55rem] rounded-ds-panel bg-ds-teal-pill py-[0.3rem] pl-[0.5rem] pr-[0.75rem] text-white shadow-ds-green">
        <Icon className="h-[1.2rem] w-[1.2rem]" strokeWidth={1.9} />
        <span className="text-[0.94rem] font-bold">{pill}</span>
      </span>
      <h2 className="min-w-0 flex-1 text-[0.94rem] font-bold text-ds-ink">{title}</h2>
      <p className="flex w-[34.5rem] shrink-0 items-center gap-[0.6rem] rounded-ds-panel border border-white/70 bg-ds-info px-[0.75rem] py-[0.3rem] text-[0.6rem] leading-snug text-ds-body">
        <Info className="h-[1.05rem] w-[1.05rem] shrink-0 text-ds-ink" strokeWidth={1.8} />
        <span>{info}</span>
      </p>
    </div>
  );
}
