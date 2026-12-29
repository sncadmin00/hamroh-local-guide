import { useRef, type ReactNode } from "react";
import { toast } from "sonner";
import { Icon, type IconName } from "./base";
import { shrink } from "./guide-files";
import { useDesk } from "./GuideParts";

/** A button that opens the file window; the picture comes back smaller. */
export function PhotoButton({ title, icon = "cam", className = "bt s", max = 1600, camera, disabled, onPick, label }: { title?: string; icon?: IconName; className?: string; max?: number; camera?: boolean; disabled?: boolean; onPick: (b: Blob) => void; label?: string }) {
  const { say } = useDesk();
  const field = useRef<HTMLInputElement>(null);
  return (
    <>
      <button type="button" className={className} disabled={disabled} aria-label={label} onClick={() => field.current?.click()}><Icon n={icon} />{title}</button>
      <input ref={field} type="file" accept="image/*" capture={camera ? "environment" : undefined} hidden onChange={async (e) => {
        const f = e.currentTarget.files?.[0];
        e.currentTarget.value = "";
        if (!f) return;
        const b = await shrink(f, max);
        if (b) onPick(b); else toast.error(say("invalidFile"));
      }} />
    </>
  );
}

export function Steps({ title, value, less, more, min, max }: { title: string; value: string; less: () => void; more: () => void; min?: boolean; max?: boolean }) {
  const { say } = useDesk();
  return <div className="nw_s" role="group" aria-label={title}><span>{title}</span><button type="button" disabled={min} aria-label={`${title}, ${say("less").toLowerCase()}`} onClick={less}>−</button><b aria-live="polite">{value}</b><button type="button" disabled={max} aria-label={`${title}, ${say("more").toLowerCase()}`} onClick={more}>+</button></div>;
}

export const Tile = ({ n }: { n: IconName }) => <i><Icon n={n} /></i>;

/** A small question over the page: the same window as everywhere, in the narrow size. */
export const Narrow = ({ children }: { children: ReactNode }) => <div className="scr"><div className="in fm gcn_">{children}</div></div>;
