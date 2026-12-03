import { createPortal } from "react-dom";
import { Sheet } from "./Sheets";
import { CloseButton } from "../ui/CloseButton";
import { useEffect, useMemo, useRef, useState } from "react";
import { Icon, Pixel, PixelText, characterScene } from "../ui/Pixel";
import type { Health } from "../../shared/health";
import { useFrame } from "../ui/useFrame";
import { EntrySkyline } from "../ui/EntrySkyline";
import { character, HAIR_MENU, FACIAL_HAIRS, HAT_MENU, OUTFIT_MENU, NATURAL_SKINS, FANTASY_SKINS, HAIR_COLORS, TOP_COLORS, BOTTOM_MENU, getShoeColor, getHatColor, getBottomColor, getBottomType, DEFAULT_LOOK, type Look } from "../pixel/character";
import { blank, stamp } from "../pixel/grid";
import { sfx } from "../lib/sound";
import { hexRGB } from "../pixel/color";
import { currentSheetInk, currentSheetShadow, currentMemberSheetFills } from "../pixel/phase";

const colorLightness = (color: string) => hexRGB(color).map(v => {
  const c = v / 255;
  return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
}).reduce((sum, c, i) => sum + c * [0.2126, 0.7152, 0.0722][i], 0);
// Sort display copies only: palette indices and saved avatar colors keep their meaning.
function colorFamily(color: string) {
  const [r, g, b] = hexRGB(color).map(v => v / 255);
  const max = Math.max(r, g, b), min = Math.min(r, g, b), chroma = max - min;
  const lightness = (max + min) / 2;
  const saturation = chroma ? chroma / (1 - Math.abs(2 * lightness - 1)) : 0;
  const hue = chroma === 0 ? 0 : ((max === r ? (g - b) / chroma : max === g ? (b - r) / chroma + 2 : (r - g) / chroma + 4) * 60 + 360) % 360;
  // Black/gray/white, then natural browns and creams, then red through violet.
  if (saturation <= 0.2 || (lightness > 0.85 && chroma < 0.12)) return 0;
  if (NATURAL_SKINS.includes(color) || (hue >= 15 && hue < 50 && saturation < 0.45)) return 1;
  if (hue >= 330 || hue < 15) return 2;
  if (hue < 45) return 3;
  if (hue < 75) return 4;
  if (hue < 165) return 5;
  if (hue < 200) return 6;
  if (hue < 255) return 7;
  return 8;
}
const firstThenAlphabetical = (first: string) => (a: string, b: string) => a === first ? -1 : b === first ? 1 : a.localeCompare(b);
const orderedColors = (colors: readonly string[]) => [...new Set(colors)].sort((a, b) => colorFamily(a) - colorFamily(b) || colorLightness(a) - colorLightness(b));
const SKIN_MENU = [...NATURAL_SKINS].sort((a, b) => colorLightness(a) - colorLightness(b)).concat(orderedColors(FANTASY_SKINS));
const HAIR_COLOR_MENU = orderedColors(HAIR_COLORS);
const TOP_COLOR_MENU = orderedColors(TOP_COLORS);

function thumb(look: Look, rows = 24) {
  const ch = character(look);
  const g = blank(18, Math.min(rows, 24) + 1, null);
  stamp(g, ch, 1, 1);
  return g;
}

function WhiteOnlyNotice({ covered, onClose }: { covered: HTMLElement | null; onClose: () => void }) {
  const close = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null;
    if (covered) covered.inert = true;
    close.current?.focus({ preventScroll: true });
    return () => { if (covered) covered.inert = false; previous?.focus({ preventScroll: true }); };
  }, [covered]);
  return <div className="ward-care-layer" onKeyDown={e => {
    e.stopPropagation();
    if (e.key === "Escape") onClose();
    if (e.key === "Tab") {
      const buttons = [...e.currentTarget.querySelectorAll<HTMLButtonElement>("button")];
      const edge = e.shiftKey ? buttons[0] : buttons[buttons.length - 1];
      if (document.activeElement === edge) { e.preventDefault(); (e.shiftKey ? buttons[buttons.length - 1] : buttons[0])?.focus(); }
    }
  }}>
    <Sheet label="Tighty whities" aria-modal="true" className="sheet card sheet-mid choice-sheet" onClose={onClose}>
      <div className="row"><strong className="grow">Tighty whities can only be white.</strong><CloseButton ref={close} onClick={onClose} /></div>
      <button type="button" className="btn" onClick={onClose}>Got it</button>
    </Sheet>
  </div>;
}

export function Customizer({ initial, health, step, onSave, onCancel, saveLabel, modal = false }: { initial: Look | null; health?: Health | null; step?: string; onSave: (l: Look) => Promise<void>; onCancel?: () => void; saveLabel: string; modal?: boolean }) {
  const root = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!modal) return;
    const previous = document.activeElement as HTMLElement | null;
    root.current?.querySelector<HTMLButtonElement>(".look-close")?.focus({ preventScroll: true });
    return () => { if (previous?.isConnected) previous.focus({ preventScroll: true }); };
  }, [modal]);
  const [look, setLook] = useState<Look>(() => {
    const saved = initial || DEFAULT_LOOK;
    return { ...saved, hatColor: getHatColor(saved), bottomColor: getBottomColor(saved), shoeColor: getShoeColor(saved) };
  });
  const [shortViewport, setShortViewport] = useState(() => window.matchMedia("(max-height: 480px)").matches);
  useEffect(() => {
    const query = window.matchMedia("(max-height: 480px)");
    const update = () => setShortViewport(query.matches);
    query.addEventListener("change", update);
    return () => query.removeEventListener("change", update);
  }, []);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [whiteOnly, setWhiteOnly] = useState(false);
  const frame = useFrame();
  const set = (patch: Partial<Look>) => { sfx("tap"); setLook(l => ({ ...l, ...patch })); };
  const shadow = modal ? currentMemberSheetFills().panel : currentSheetShadow();
  const preview = useMemo(() => characterScene(look, { frame, health, w: 60, h: modal || step ? 34 : 44, cx: 30, shadow }), [look, frame, health, shadow, modal, step]);
  async function save() {
    setBusy(true); setErr("");
    try { await onSave(look); sfx("check"); } catch (e: any) { setErr(e.message); setBusy(false); }
  }
  return (
    <div ref={root} className={`customizer ${modal ? "customizer-modal-content" : "screen follow-time"}${!modal && step ? " entry-screen" : ""}`}
      onKeyDown={e => {
        if (!modal) return;
        if (e.key === "Escape" && !busy) { e.stopPropagation(); onCancel?.(); }
        if (e.key === "Tab") {
          const buttons = [...e.currentTarget.querySelectorAll<HTMLButtonElement>("button:not(:disabled)")];
          const first = buttons[0], last = buttons[buttons.length - 1];
          if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last?.focus(); }
          else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first?.focus(); }
        }
      }}>
      {!modal && step && <EntrySkyline />}
      <header className={`look-header ${onCancel ? "has-close" : ""}`}>
        {onCancel && <button type="button" className="close-button look-close" aria-label="Back" disabled={busy} onClick={onCancel}><span aria-hidden="true"><Icon name="back" color={currentSheetInk()} /></span></button>}
        {!modal && <div className="look-title">{step && <div className="step">{step}</div>}<PixelText text="Your look" scales={[2]} /></div>}
        {modal && <div className="look-title k">YOUR LOOK</div>}
        <div className="look-preview"><Pixel grid={preview} scale={modal && shortViewport ? 1 : 3} label="your character" /></div>
      </header>
      <div className="card pad look-options">
        <div className="look-character">
          <div className="k">Skin color</div>
          <div className="opts">{SKIN_MENU.map(c => <button key={c} aria-label={`skin ${c}`} className={`sw ${look.skin === c ? "on" : ""}`} style={{ background: c }} onClick={() => set({ skin: c })} />)}</div>
          <div className="k">Hair</div>
          <div className="opts grid">{[...HAIR_MENU].sort(firstThenAlphabetical("Bald")).map(h => (
            <button key={h} className={`opt ${look.hair === h ? "on" : ""}`} aria-pressed={look.hair === h} onClick={() => set({ hair: h })}><Pixel grid={thumb({ ...look, hair: h, hat: "None" }, 14)} scale={2} label={h} /></button>
          ))}</div>
          <div className="k">Facial hair</div>
          <div className="opts grid">{[...FACIAL_HAIRS].sort(firstThenAlphabetical("None")).map(f => (
            <button key={f} className={`opt ${(look.facialHair ?? "None") === f ? "on" : ""}`} aria-pressed={(look.facialHair ?? "None") === f} onClick={() => set({ facialHair: f })}><Pixel grid={thumb({ ...look, facialHair: f, hat: "None" }, 14)} scale={2} label={f === "None" ? "Clean shaven" : f} /></button>
          ))}</div>
          <div className="k">Hair color</div>
          <div className="opts">{HAIR_COLOR_MENU.map(c => <button key={c} aria-label={`hair ${c}`} className={`sw ${look.hairColor === c ? "on" : ""}`} style={{ background: c }} onClick={() => set({ hairColor: c })} />)}</div>
          <div className="k">Hat</div>
          <div className="opts grid">{[...HAT_MENU].sort(firstThenAlphabetical("None")).map(h => (
            <button key={h} className={`opt ${look.hat === h ? "on" : ""}`} aria-pressed={look.hat === h} onClick={() => set({ hat: look.hat === h ? "None" : h })}><Pixel grid={thumb({ ...look, hat: h }, 14)} scale={2} label={h === "None" ? "No hat" : h} /></button>
          ))}</div>
          <div className="k">Hat color</div>
          <div className="opts">{TOP_COLOR_MENU.map(c => <button key={c} aria-label={`hat color ${c}`} className={`sw ${look.hatColor === c ? "on" : ""}`} style={{ background: c }} onClick={() => set({ hatColor: c })} />)}</div>
        </div>
        <div className="look-outfit">
          <div className="k">Tops</div>
          <div className="opts grid">{[...OUTFIT_MENU].sort((a, b) => a.localeCompare(b)).map(o => (
            <button key={o} className={`opt ${look.outfit === o ? "on" : ""}`} aria-pressed={look.outfit === o} onClick={() => set({ outfit: o, ...(o !== look.outfit ? { bottom: getBottomType(look) } : {}) })}><Pixel grid={thumb({ ...look, outfit: o })} scale={2} label={o === "Crop top + shorts" ? "Crop top" : o === "Bikini top + pants" ? "Bikini top" : o} /></button>
          ))}</div>
          <div className="k">Top color</div>
          <div className="opts">{TOP_COLOR_MENU.map(c => <button key={c} aria-label={`top color ${c}`} className={`sw ${look.top === c ? "on" : ""}`} style={{ background: c }} onClick={() => set({ top: c })} />)}</div>
          <div className="k">Bottoms</div>
          <div className="opts grid">{BOTTOM_MENU.map(bottom => (
            <button key={bottom} className={`opt ${getBottomType(look) === bottom ? "on" : ""}`} aria-pressed={getBottomType(look) === bottom} onClick={() => set({ bottom, ...(bottom === "Tighty whities" && getBottomType(look) !== bottom ? { bottomColor: "#ffffff" } : {}) })}><Pixel grid={thumb({ ...look, bottom, ...(bottom === "Tighty whities" && getBottomType(look) !== bottom ? { bottomColor: "#ffffff" } : {}) })} scale={2} label={bottom === "Skirt" ? "Short skirt" : bottom} /></button>
          ))}</div>
          <div className="k">Bottom color</div>
          <div className="opts">{TOP_COLOR_MENU.map(c => <button key={c} aria-label={`bottom color ${c}`} className={`sw ${look.bottomColor === c ? "on" : ""}`} style={{ background: c }} onClick={() => {
            if (getBottomType(look) === "Tighty whities" && c !== "#ffffff") { sfx("tap"); setWhiteOnly(true); }
            else set({ bottomColor: c });
          }} />)}</div>
          <div className="k">Shoes</div>
          <div className="opts grid">{[true, false].map(shoes => (
            <button key={String(shoes)} className={`opt ${(look.shoes !== false) === shoes ? "on" : ""}`} aria-pressed={(look.shoes !== false) === shoes} onClick={() => set({ shoes })}><Pixel grid={thumb({ ...look, shoes })} scale={2} label={shoes ? "Shoes" : "Bare feet"} /></button>
          ))}</div>
          <div className="k">Shoe color</div>
          <div className="opts">{TOP_COLOR_MENU.map(c => <button key={c} aria-label={`shoe color ${c}`} className={`sw ${look.shoeColor === c ? "on" : ""}`} style={{ background: c }} onClick={() => set({ shoeColor: c })} />)}</div>
        </div>
      </div>
      {whiteOnly && createPortal(<WhiteOnlyNotice covered={root.current} onClose={() => setWhiteOnly(false)} />, document.querySelector(".app") ?? document.body)}
      {err && <div className="err">{err}</div>}
      <button className="btn" disabled={busy} onClick={save}>{busy ? "Saving" : saveLabel}</button>
    </div>
  );
}
