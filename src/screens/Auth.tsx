import { useMemo, useState } from "react";
import { supabase } from "../lib/supabase";
import { signUp, updateProfile } from "../lib/api";
import { PixelText, Pixel } from "../ui/Pixel";
import { useFrame } from "../ui/useFrame";
import { PRONOUN_OPTIONS, type Pronouns } from "../../shared/copy";
import { character, DEFAULT_LOOK, type Look } from "../pixel/character";
import { blank, stamp } from "../pixel/grid";
import { setMusicOn, setSoundOn, sfx, unlockAudio } from "../lib/sound";
import { EntrySkyline } from "../ui/EntrySkyline";
import { prefs } from "../lib/prefs";
import { HUD, roundButtonGrid } from "../pixel/hud";
import { phaseForHour } from "../../shared/time";

export function Auth({ invite }: { invite: string | null }) {
  const [mode, setMode] = useState<"in" | "up">(invite ? "up" : "in");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [audioOn, setAudioOn] = useState(() => prefs.sound || prefs.music);
  const frame = useFrame();
  const phase = phaseForHour(new Date().getHours());
  const soundIcon = useMemo(() => roundButtonGrid(audioOn ? "soundOn" : "soundOff", HUD[phase]), [audioOn, phase]);
  // The friends who take turns on the entry screen, picked by Candice.
  const looks = useMemo((): Look[] => [
    { ...DEFAULT_LOOK, hair: "Short", hat: "Beanie", hatColor: "#a5d8a4", hairColor: "#813d55", skin: "#fde7d6", outfit: "Vertical stripe", top: "#a5d8a4", bottomColor: "#5e83be" },
    { ...DEFAULT_LOOK, hair: "Wolf cut", hat: "Cowboy", hairColor: "#79518d", skin: "#f1b0c8", outfit: "Gym tank", top: "#fbf3e6", bottom: "Skirt", bottomColor: "#813d55" },
    { ...DEFAULT_LOOK, hair: "Long curls", hat: "Cat ears", hairColor: "#292635", skin: "#a8714f", outfit: "Gym tank", top: "#929858", bottom: "Pants", bottomColor: "#929858" },
    { ...DEFAULT_LOOK, hair: "Long", hairColor: "#f4e1a1", skin: "#e8b48f", outfit: "Football jersey", top: "#79518d", bottom: "Shorts", bottomColor: "#292635", shoeColor: "#d6ae4b" },
    { ...DEFAULT_LOOK, hair: "Short emo", hairColor: "#292635", skin: "#fde7d6", outfit: "Hoodie", top: "#c95660", bottomColor: "#292635", shoeColor: "#b2b0b8" },
    { ...DEFAULT_LOOK, hair: "Short", hairColor: "#c99772", skin: "#956343", outfit: "Jacket", top: "#f5abc9", bottomColor: "#5e83be", shoeColor: "#7a7396" },
  ], []);
  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const cycleFrame = reducedMotion ? 0 : frame;
  const art = useMemo(() => {
    const g = blank(20, 29);
    const hop = [2, 3, 7, 8].includes(cycleFrame % 12) ? -1 : 0;
    stamp(g, character(looks[Math.floor(cycleFrame / 12) % looks.length], { blink: cycleFrame % 12 === 10 }), 2, 3 + hop);
    return g;
  }, [cycleFrame, looks]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setErr(""); setBusy(true); sfx("tap");
    try {
      if (mode === "up") await signUp({ email, password });
      const { error } = await supabase.auth.signInWithPassword({ email: email.trim().toLowerCase(), password });
      if (error) throw new Error(error.message === "Invalid login credentials" ? "That email and password don't match." : error.message);
    } catch (e: any) {
      setErr(e.message || "Something went wrong.");
    } finally { setBusy(false); }
  }

  return (
    <div className="screen follow-time entry-screen auth-screen">
      <EntrySkyline />
      <div className="auth-topline">
        <span className="step">Welcome</span>
        <button type="button" className="pixbtn auth-sound" aria-label={audioOn ? "Turn sound off" : "Turn sound on"} aria-pressed={audioOn} title={audioOn ? "Sound on" : "Sound off"}
          onClick={() => { const next = !audioOn; setSoundOn(next); setMusicOn(next); setAudioOn(next); if (next) { unlockAudio(); sfx("tap"); } }}>
          <Pixel grid={soundIcon} scale={2} />
        </button>
      </div>
      <div className="center" style={{ marginTop: 8 }}><PixelText text="Parasocial" /></div>
      <div className="center"><PixelText text="Network" /></div>
      <div className="center auth-art"><Pixel grid={art} scale={4} label="a rotating pixel friend" /></div>
      <p className="sub" style={{ textAlign: "center" }}>Look after a pixel friend by doing your daily habits.</p>
      <div className="tabs" role="tablist">
        <button className={mode === "up" ? "on" : ""} onClick={() => { setMode("up"); setErr(""); }} type="button">Sign up</button>
        <button className={mode === "in" ? "on" : ""} onClick={() => { setMode("in"); setErr(""); }} type="button">Sign in</button>
      </div>
      <form className="card pad auth-form" onSubmit={submit}>
          <div className="field"><label htmlFor="em">Email</label>
            <input id="em" className="input" type="email" value={email} onChange={e => setEmail(e.target.value)} autoComplete="email" required /></div>
          <div className="field"><label htmlFor="pw">Password</label>
            <input id="pw" className="input" type="password" value={password} onChange={e => setPassword(e.target.value)} minLength={8}
              autoComplete={mode === "up" ? "new-password" : "current-password"} required /></div>
        {err && <div className="err">{err}</div>}
        <button className="btn" disabled={busy}>{busy ? "One sec" : mode === "up" ? "Make my account" : "Sign in"}</button>
      </form>
    </div>
  );
}

export function ProfileStep({ id, onDone }: { id: string; onDone: () => void }) {
  const [name, setName] = useState("");
  const [pronouns, setPronouns] = useState<Pronouns>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (!pronouns) { setErr("Pick your pronouns to continue."); return; }
    setBusy(true); setErr("");
    try {
      await updateProfile(id, { display_name: name.trim(), pronouns });
      onDone();
    } catch (e: any) { setErr(e.message || "Could not save your profile."); setBusy(false); }
  }
  return <form className="screen follow-time entry-screen about-you" onSubmit={save}>
    <EntrySkyline />
    <div className="step">Your profile</div>
    <div style={{ marginBottom: 8 }}><PixelText text="About you" /></div>
    <div className="field"><label htmlFor="profile-name">Your name</label>
      <input id="profile-name" className="input" value={name} onChange={e => setName(e.target.value)} maxLength={24} autoComplete="given-name" required /></div>
    <div className="field"><label>Pronouns</label><div className="choice">
      {PRONOUN_OPTIONS.map(p => <button type="button" key={p.value} className={`pill ${pronouns === p.value ? "on" : ""}`} onClick={() => setPronouns(p.value)}>{p.label}</button>)}
    </div></div>
    {err && <div className="err">{err}</div>}
    <button className="btn" disabled={busy || !name.trim()} style={{ marginTop: "auto" }}>{busy ? "Saving" : "Continue"}</button>
  </form>;
}
