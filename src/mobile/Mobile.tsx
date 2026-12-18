// The sorter's tab on Deck's phone app (the `Mobile` export), drawn with Deck's phone kit: Sort now, the folder,
// the background sort and its interval, the rules (a screen per category for its extensions) and what moved lately.
// The config is the PC's own (io.ts), written shortly after an edit. Browsing for a folder is the PC's, a dialog there;
// the phone takes the folder as typed.
import { useEffect, useRef, useState } from "react";
import { AnimatePresence } from "framer-motion";
import { Folder, Loader2, Play, Plus, Tag, Trash2, X } from "lucide-react";
import { Button, Group, Row, Sheet, Stack, Switch, toast, useNav } from "../../shim/mobile.js";
import { readConfig, readLog, runSort, writeConfig } from "../io";
import type { MovedEntry, SortConfig, SortRule } from "../sort";

const field = "h-11 w-full rounded-[10px] border border-subtle bg-app px-3 text-[16px] text-text-primary outline-none focus:border-[var(--accent)]";
type Change = (fn: (c: SortConfig) => SortConfig) => void;

function FolderScreen({ first, change }: { first: string; change: Change }) {
  const [dir, setDir] = useState(first);
  return (
    <div className="min-h-0 flex-1 overflow-y-auto pb-6">
      <Group title="Folder to sort" foot="A folder on the PC. Left empty, it is your Downloads folder.">
        <div className="p-3">
          <input value={dir} onChange={(e) => { setDir(e.target.value); change((c) => ({ ...c, dir: e.target.value })); }} placeholder="Downloads"
            autoCapitalize="off" autoCorrect="off" spellCheck={false} aria-label="Folder" className={field} />
        </div>
      </Group>
    </div>
  );
}

function RuleScreen({ i, first, change }: { i: number; first: SortRule; change: Change }) {
  const nav = useNav();
  const [r, setR] = useState(first);
  const [draft, setDraft] = useState("");
  const [ask, setAsk] = useState(false);
  const up = (next: SortRule) => { setR(next); change((c) => ({ ...c, rules: c.rules.map((x, k) => (k === i ? next : x)) })); };
  const add = () => {
    const e = draft.trim().toLowerCase().replace(/^\./, "");
    if (e && !r.extensions.includes(e)) up({ ...r, extensions: [...r.extensions, e] });
    setDraft("");
  };
  return (
    <div className="min-h-0 flex-1 overflow-y-auto pb-8">
      <Group title="Folder name">
        <div className="p-3"><input value={r.category} onChange={(e) => up({ ...r, category: e.target.value })} aria-label="Folder name" className={field} /></div>
      </Group>
      <Group title="File types" foot="Files with these extensions move into the folder.">
        <div className="flex flex-wrap gap-1.5 p-3">
          {r.extensions.map((e) => (
            <span key={e} className="flex h-9 items-center gap-1 rounded-full bg-card pl-3 pr-1 font-mono text-[14px] text-text-secondary">
              .{e}
              <button aria-label={`Remove .${e}`} onClick={() => up({ ...r, extensions: r.extensions.filter((x) => x !== e) })} className="grid size-7 place-items-center rounded-full text-text-muted active:bg-white/10"><X size={15} /></button>
            </span>
          ))}
          {!r.extensions.length && <span className="py-2 text-[14px] text-text-muted">None yet.</span>}
        </div>
        <form className="flex gap-2 px-3 pb-3" onSubmit={(e) => { e.preventDefault(); add(); }}>
          <input value={draft} onChange={(e) => setDraft(e.target.value)} placeholder="Add an extension, like pdf" aria-label="Extension"
            autoCapitalize="off" autoCorrect="off" spellCheck={false} className={field} />
          <Button type="submit" disabled={!draft.trim()}>Add</Button>
        </form>
      </Group>
      <div className="mx-4 mt-6"><Button kind="danger" icon={<Trash2 size={17} />} onClick={() => setAsk(true)} className="w-full">Remove category</Button></div>
      <AnimatePresence>
        {ask && (
          <Sheet title={`Remove ${r.category || "this category"}?`} onClose={() => setAsk(false)}>
            <p className="px-4 pb-3 text-[14px] leading-[1.5] text-text-secondary">Its file types stop being sorted. Files already moved stay where they are.</p>
            <div className="flex flex-col gap-2 px-4 pb-[max(16px,env(safe-area-inset-bottom))]">
              <Button kind="danger" onClick={() => { change((c) => ({ ...c, rules: c.rules.filter((_, k) => k !== i) })); setAsk(false); nav.back(); }} className="w-full">Remove</Button>
              <Button onClick={() => setAsk(false)} className="w-full">Cancel</Button>
            </div>
          </Sheet>
        )}
      </AnimatePresence>
    </div>
  );
}

function Home() {
  const nav = useNav();
  const [cfg, setCfg] = useState<SortConfig | null>(null);
  const [log, setLog] = useState<MovedEntry[]>([]);
  const [busy, setBusy] = useState(false);
  const synced = useRef("");
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const loadLog = () => { readLog().then(setLog).catch((e) => console.warn("[sorter] log load failed", e)); };
  useEffect(() => {
    readConfig().then((c) => { synced.current = JSON.stringify(c); setCfg(c); }).catch((e) => console.warn("[sorter] config load failed", e));
    loadLog();
  }, []);
  // Written when it differs from what was read or last written, shortly after the last edit.
  useEffect(() => {
    if (!cfg) return;
    const cur = JSON.stringify(cfg);
    if (cur === synced.current) return;
    clearTimeout(timer.current);
    timer.current = setTimeout(() => {
      synced.current = cur;
      writeConfig(cfg).catch((e) => { console.warn("[sorter] config save failed", e); toast("Could not save the sorter settings"); });
    }, 400);
  }, [cfg]);
  const change: Change = (fn) => setCfg((c) => (c ? fn(c) : c));
  const sortNow = async () => {
    if (!cfg) return;
    setBusy(true);
    try {
      const moved = await runSort(cfg);
      toast(moved.length ? `Sorted ${moved.length} file${moved.length === 1 ? "" : "s"}` : "Nothing to sort");
      loadLog();
    } catch (e) {
      console.warn("[sorter] sort failed", e);
      toast(`Could not sort: ${(e as Error)?.message ?? e}`);
    } finally { setBusy(false); }
  };
  if (!cfg) return <p className="mx-5 mt-6 flex items-center gap-2 text-[14px] text-text-muted"><Loader2 size={16} className="animate-spin" />Loading…</p>;
  const openRule = (i: number, r: SortRule) => nav.push(<RuleScreen i={i} first={r} change={change} />, r.category || "Category");
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="min-h-0 flex-1 overflow-y-auto pb-6">
        <Group>
          <Row icon={<Folder size={19} />} label="Folder" value={<span className="block max-w-[45vw] truncate">{cfg.dir.trim() || "Downloads"}</span>}
            onClick={() => nav.push(<FolderScreen first={cfg.dir} change={change} />, "Folder")} />
        </Group>
        <Group title="In the background" foot="Files touched in the last two minutes, and downloads still in progress, are left alone.">
          <Row label="Sort on its own" right={<Switch on={cfg.enabled} set={(v: boolean) => change((c) => ({ ...c, enabled: v }))} label="Sort on its own" />} />
          <Row label="Every" right={<span className="flex items-center gap-2 text-[15px] text-text-muted">
            <input type="number" inputMode="numeric" min={1} value={cfg.intervalMin} aria-label="Minutes between sorts"
              onChange={(e) => change((c) => ({ ...c, intervalMin: Math.max(1, Number(e.target.value) || 1) }))}
              className="h-9 w-16 rounded-[8px] border border-subtle bg-app text-center text-[16px] text-text-primary outline-none focus:border-[var(--accent)]" />min</span>} />
          <Row label="Other files go to Other" right={<Switch on={cfg.unmatchedToOther} set={(v: boolean) => change((c) => ({ ...c, unmatchedToOther: v }))} label="Unmatched files go to Other" />} />
        </Group>
        <Group title="Rules">
          {cfg.rules.map((r, i) => (
            <Row key={i} icon={<Tag size={19} />} label={r.category || "(unnamed)"} onClick={() => openRule(i, r)}
              note={r.extensions.length ? r.extensions.map((e) => "." + e).join(" ") : "No file types yet"} />
          ))}
          <Row icon={<Plus size={19} />} label="Add a category" chevron={false} onClick={() => {
            const r = { category: "New", extensions: [] };
            const i = cfg.rules.length;
            change((c) => ({ ...c, rules: [...c.rules, r] }));
            openRule(i, r);
          }} />
        </Group>
        {log.length > 0 && (
          <Group title="Sorted lately">
            {log.slice(0, 20).map((e, i) => <Row key={i} label={<span className="block truncate">{e.name}</span>} value={e.category} />)}
          </Group>
        )}
      </div>
      <div className="shrink-0 px-4 pb-[max(12px,env(safe-area-inset-bottom))] pt-2">
        <Button kind="primary" icon={busy ? <Loader2 size={18} className="animate-spin" /> : <Play size={18} />} onClick={sortNow} disabled={busy} className="w-full">Sort now</Button>
      </div>
    </div>
  );
}

export function Mobile() {
  return <div className="flex h-full min-h-0 flex-col bg-app text-text-primary"><Stack root={<Home />} /></div>;
}
