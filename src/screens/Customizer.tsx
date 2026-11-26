import { useMemo, useState } from "react";
import { Pixel, PixelText, tileScene, moodFromBars } from "../ui/Pixel";
import { useFrame } from "../ui/useFrame";
import { character, HAIR_MENU, FACIAL_HAIRS, HAT_MENU, OUTFIT_MENU, SKINS, HAIR_COLORS, TOP_COLORS, DEFAULT_LOOK, type Look } from "../pixel/character";
import { blank, stamp } from "../pixel/grid";
import { sfx } from "../lib/sound";

function thumb(look: Look, rows = 24) {
  const ch = character(look);
  const g = blank(18, Math.min(rows, 24) + 1, null);
  stamp(g, ch, 1, 1);
  return g;
}

export function Customizer({ initial, status, step, onSave, onCancel, saveLabel }: { initial: Look | null; status?: { bars: number; tomatoed: boolean }; step?: string; onSave: (l: Look) => Promise<void>; onCancel?: () => void; saveLabel: string }) {
  const [look, setLook] = useState<Look>(initial || DEFAULT_LOOK);
  const [section, setSection] = useState<"character" | "outfit">("character");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const frame = useFrame();
  const set = (patch: Partial<Look>) => { sfx("tap"); setLook(l => ({ ...l, ...patch })); };
  const preview = useMemo(() => tileScene(look, { frame, mood: moodFromBars(status?.bars ?? 0), tomatoed: status?.tomatoed, w: 60, h: 44 }), [look, frame, status]);
  async function save() {
    setBusy(true); setErr("");
    try { await onSave(look); sfx("check"); } catch (e: any) { setErr(e.message); setBusy(false); }
  }
  return (
    <div className="screen customizer follow-time">
      <header className="look-header">
        <div className="look-head-row">
          <div className="look-title">
            {step && <div className="step">{step}</div>}
            <PixelText text="Your look" scales={[2]} />
            {onCancel && <button className="x" onClick={onCancel}>Close</button>}
          </div>
          <Pixel grid={preview} scale={2} label="your character" />
        </div>
        <div className="tabs look-tabs" aria-label="Customize">
          <button aria-pressed={section === "character"} className={section === "character" ? "on" : ""} onClick={() => setSection("character")}>Character</button>
          <button aria-pressed={section === "outfit"} className={section === "outfit" ? "on" : ""} onClick={() => setSection("outfit")}>Outfit</button>
        </div>
      </header>
      <div className={`card pad look-options show-${section}`}>
        <div className="look-character">
          <div className="k">Hair</div>
          <div className="opts grid">{HAIR_MENU.map(h => (
            <button key={h} className={`opt ${look.hair === h ? "on" : ""}`} aria-pressed={look.hair === h} onClick={() => set({ hair: h })}><Pixel grid={thumb({ ...look, hair: h, hat: "None" }, 14)} scale={2} label={h} />{h}</button>
          ))}</div>
          <div className="k">Facial hair</div>
          <div className="opts grid">{FACIAL_HAIRS.map(f => (
            <button key={f} className={`opt ${(look.facialHair ?? "None") === f ? "on" : ""}`} aria-pressed={(look.facialHair ?? "None") === f} onClick={() => set({ facialHair: f })}><Pixel grid={thumb({ ...look, facialHair: f, hat: "None" }, 14)} scale={2} label={f} />{f}</button>
          ))}</div>
          <div className="k">Hat</div>
          <div className="opts grid">{HAT_MENU.map(h => (
            <button key={h} className={`opt ${look.hat === h ? "on" : ""}`} aria-pressed={look.hat === h} onClick={() => set({ hat: h })}><Pixel grid={thumb({ ...look, hat: h }, 14)} scale={2} label={h} />{h}</button>
          ))}</div>
          <div className="k">Hair color</div>
          <div className="opts">{HAIR_COLORS.map(c => <button key={c} aria-label={`hair ${c}`} className={`sw ${look.hairColor === c ? "on" : ""}`} style={{ background: c }} onClick={() => set({ hairColor: c })} />)}</div>
          <div className="k">Skin</div>
          <div className="opts">{SKINS.map(c => <button key={c} aria-label={`skin ${c}`} className={`sw ${look.skin === c ? "on" : ""}`} style={{ background: c }} onClick={() => set({ skin: c })} />)}</div>
        </div>
        <div className="look-outfit">
          <div className="k">Wearing</div>
          <div className="opts grid">{OUTFIT_MENU.map(o => (
            <button key={o} className={`opt ${look.outfit === o ? "on" : ""}`} aria-pressed={look.outfit === o} onClick={() => set({ outfit: o })}><Pixel grid={thumb({ ...look, outfit: o })} scale={2} label={o} />{o}</button>
          ))}</div>
          <div className="k">Top color</div>
          <div className="opts">{TOP_COLORS.map(c => <button key={c} aria-label={`top ${c}`} className={`sw ${look.top === c ? "on" : ""}`} style={{ background: c }} onClick={() => set({ top: c })} />)}</div>
          <div className="k">Extras</div>
          <div className="choice">
            <button className={`pill ${look.bag ? "on" : ""}`} onClick={() => set({ bag: true })}>Backpack</button>
            <button className={`pill ${!look.bag ? "on" : ""}`} onClick={() => set({ bag: false })}>No bag</button>
          </div>
        </div>
      </div>
      {err && <div className="err">{err}</div>}
      <button className="btn" disabled={busy} onClick={save}>{busy ? "Saving" : saveLabel}</button>
    </div>
  );
}
