import { STAFF_ITEM } from "../pixel/locust";
import { useEffect, useRef, useState } from "react";
import { CloseButton } from "../ui/CloseButton";
import { Pixel, characterScene, tileScene } from "../ui/Pixel";
import { useModalStack } from "../ui/useModalStack";
import { DEFAULT_LOOK, type Look } from "../pixel/character";
import { DOLLAR_BILL, meterPillGrid } from "../pixel/icons";
import { TOMATO } from "../pixel/props";
import { dogSprite } from "../pixel/dog";
import { furnitureIcon } from "../pixel/room";
import { currentSheetShadow } from "../pixel/phase";
import { sfx } from "../lib/sound";
import type { Health } from "../../shared/health";

const LEVELS = { fed: ["Starving", "Hungry", "Fine", "Full"], clean: ["Filthy", "Stinky", "Fine", "Clean"] } as const;
const OK: Health = { clean: 3, fed: 3, splatted: false };

/** Every level of both bars, drawn with the same meters as the character card. */
function Meters() {
  return <>{(["fed", "clean"] as const).map(kind => <div key={kind} className="rules-meters">
    <span className="rules-meter-name">{kind === "fed" ? "Fed" : "Clean"}</span>
    {[3, 2, 1, 0].map(v => <div key={v} className="rules-meter-row">
      <Pixel grid={meterPillGrid(kind, v)} scale={2} label={`${v} of 3`} />
      <span className="member-meter-description" data-tone={v === 3 ? "good" : v === 2 ? "okay" : "low"}>{LEVELS[kind][v]}</span>
      <span className="sub2">{v} of 3</span>
    </div>)}
  </div>)}</>;
}

/** How the town works, as a short stack of cards. Opened from the ? button on the Ranking page. */
export function Rules({ look, onClose }: { look: Look | null; onClose: () => void }) {
  const [k, setK] = useState(0);
  const dialog = useRef<HTMLDivElement>(null);
  const next = useRef<HTMLButtonElement>(null);
  useModalStack(dialog);
  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null;
    next.current?.focus({ preventScroll: true });
    return () => { if (previous?.isConnected) previous.focus({ preventScroll: true }); };
  }, []);
  const me = look ?? DEFAULT_LOOK;
  const person = (l: Look, health: Health) => <Pixel grid={characterScene(l, { health, frame: 3, w: 34, cx: 17, shadow: currentSheetShadow() })} scale={3} />;
  const cards = [
    { title: "Your ward", art: <Pixel grid={tileScene(me, { health: OK, frame: 2, w: 56, h: 50 })} scale={3} />,
      lines: ["Each week you look after one friend's character. That's your ward.", "Someone else looks after yours."] },
    { title: "BUX", art: <Pixel grid={DOLLAR_BILL} scale={6} />,
      lines: ["Each habit you check off earns 1 BUX, up to 5 a day.", "Opening the app earns 1 more.", "Forgot one? You can still check off earlier days this week.", "Food and Soap cost 1 BUX each."] },
    { title: "Clean and Fed", art: null, body: <>
        <p className="rules-line">Every character has two bars. Both drop by 1 every night at 3am, and both refill on Monday.</p>
        <Meters />
        <p className="rules-line">The ranking counts how full both bars are. Full is worth more than fine.</p>
        <p className="rules-line">Food adds 1 Fed. Soap adds 1 Clean.</p>
      </>, lines: [] },
    { title: "Tomatoes", art: <div className="rules-art-row"><Pixel grid={TOMATO} scale={6} />{person(me, { clean: 2, fed: 3, splatted: true })}</div>,
      lines: ["A tomato costs 2 BUX. Throw it at anyone except your own ward.", "It takes 1 Clean and leaves a splat.", "The splat stays until their caretaker uses Soap. The lost Clean counts against the caretaker in the ranking."] },
    { title: "Locust staff", art: <Pixel grid={STAFF_ITEM} scale={6} />,
      lines: ["A locust staff costs 5 BUX. Use it on the West block or the East block.", "Everyone living there loses 2 Fed and 1 Clean right away.", "Only one swarm can hit a town per day. The lost bars count against caretakers in the ranking right away."] },
    { title: "Shop stock", art: <Pixel grid={DOLLAR_BILL} scale={6} />,
      lines: ["The whole town buys from one shelf, and it restocks at 3am.", "For a town of N people: 2 Food and 2 Soap per person, half of N Tomatoes, half of N Markers, and 2 Locust staffs a day.", "When something sells out, it's gone until tomorrow. There is no limit on how much one person can buy."] },
    { title: "Your home", art: <div className="rules-art-row"><Pixel grid={furnitureIcon("sofa_cord", me, 0)} scale={2} /><Pixel grid={furnitureIcon("tv", me, 0)} scale={2} /><Pixel grid={furnitureIcon("cat_siamese", me, 0)} scale={3} /></div>,
      lines: ["Tap a house to go inside. Tap a person to see their habits.", "Every home starts with a mattress on the floor.", "The furniture shop opens only inside your own home. Furniture and pets cost BUX. Walls and floors are free.", "Anyone can come and look. Only you can switch your TV."] },
    { title: "Welfare dogs", art: <div className="rules-art-row"><Pixel grid={dogSprite(0, "red")} scale={4} /><Pixel grid={dogSprite(2, "blue", true)} scale={4} /></div>,
      lines: ["If your ward stays stinky or hungry for a full day while you have the Soap or Food to fix it, or the BUX to buy it, three dogs with sirens sit outside your home.", "Anyone can tap them to see your BUX, Food and Soap.", "They leave once your ward is no longer stinky or hungry."] },
    { title: "Ranking and crown", art: person({ ...me, award: "crown" }, OK),
      lines: ["Every night at 3am, caretakers are ranked by how full their ward's bars were over the week so far.", "Both bars full all week is 100%. Both at 2 of 3 is 67%.", "Up to 3 people tied for first share the crown. If more are tied, the last winner keeps it. On Monday the crowns come from last week."] },
    { title: "Dunce cap", art: person({ ...me, award: "dunce" }, { clean: 2, fed: 2, splatted: false }),
      lines: ["Last place wears the dunce cap and a potato sack.", "It moves every night at 3am. On Monday it comes from last week, so looking after your ward that day can get it off you by Tuesday.", "Nobody gets it if last place is at 70% or more."] },
  ];
  const card = cards[k], last = k === cards.length - 1;
  const go = (to: number) => { sfx("tap"); setK(to); };
  return <div className="rules-layer follow-time">
    <div className="scrim" onClick={onClose} />
    <div ref={dialog} className="sheet card sheet-mid rules-card" role="dialog" aria-modal="true" aria-label="How the town works"
      onKeyDown={e => { if (e.key === "Escape") { e.stopPropagation(); onClose(); } }}>
      <div className="row"><span className="sub2 grow">{k + 1} of {cards.length}</span><CloseButton onClick={onClose} /></div>
      {card.art && <div className="rules-art">{card.art}</div>}
      <strong className="rules-title">{card.title}</strong>
      {card.body}
      {card.lines.map(line => <p key={line} className="rules-line">{line}</p>)}
      <div className="row rules-nav">
        {k > 0 && <button type="button" className="btn ghost small" onClick={() => go(k - 1)}>Back</button>}
        <button ref={next} type="button" className="btn small rules-next" onClick={() => last ? onClose() : go(k + 1)}>{last ? "Done" : "Next"}</button>
      </div>
    </div>
  </div>;
}
