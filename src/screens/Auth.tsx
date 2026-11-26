import { useMemo, useState } from "react";
import { supabase } from "../lib/supabase";
import { signUp } from "../lib/api";
import { PixelText, Pixel, tileScene } from "../ui/Pixel";
import { useFrame } from "../ui/useFrame";
import { PRONOUN_OPTIONS, type Pronouns } from "../../shared/copy";
import { DEFAULT_LOOK, HAIR_COLORS, SKINS, TOP_COLORS } from "../pixel/character";
import { sfx } from "../lib/sound";

export function Auth({ invite }: { invite: string | null }) {
  const [mode, setMode] = useState<"in" | "up">(invite ? "up" : "in");
  const [profileDone, setProfileDone] = useState(false);
  const profile = mode === "up" && !profileDone;
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [name, setName] = useState("");
  const [pronouns, setPronouns] = useState<Pronouns>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const frame = useFrame();
  const looks = useMemo(() => [
    { ...DEFAULT_LOOK },
    { ...DEFAULT_LOOK, hair: "Curly" as const, hairColor: HAIR_COLORS[2], skin: SKINS[4], outfit: "Tee" as const, top: TOP_COLORS[3], bag: false },
    { ...DEFAULT_LOOK, hair: "Spiky" as const, hairColor: HAIR_COLORS[3], skin: SKINS[1], outfit: "Jacket" as const, top: TOP_COLORS[2], hat: "Cap" as const },
  ], []);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (profile) { setProfileDone(true); setErr(""); return; }
    setErr(""); setBusy(true); sfx("tap");
    try {
      if (mode === "up") {
        await signUp({ email, password, name, pronouns, invite });
      }
      const { error } = await supabase.auth.signInWithPassword({ email: email.trim().toLowerCase(), password });
      if (error) throw new Error(error.message === "Invalid login credentials" ? "That email and password don't match." : error.message);
    } catch (e: any) {
      setErr(e.message || "Something went wrong.");
    } finally { setBusy(false); }
  }

  return (
    <div className="screen follow-time">
      <div className="center" style={{ marginTop: 8 }}><PixelText text="Parasocial" /></div>
      <div className="center"><PixelText text="Network" /></div>
      <div className="center auth-art">
        {looks.map((l, i) => <Pixel key={i} grid={tileScene(l, { frame: frame + i * 3, w: 50, h: 46 })} scale={2} label="a friend" />)}
      </div>
      <p className="sub" style={{ textAlign: "center" }}>
        {invite ? "You've been invited to a town. Make an account to move in." : "Look after a friend's little character by doing your daily habits."}
      </p>
      <div className="tabs" role="tablist">
        <button className={mode === "up" ? "on" : ""} onClick={() => { setMode("up"); setProfileDone(false); setErr(""); }} type="button">Sign up</button>
        <button className={mode === "in" ? "on" : ""} onClick={() => { setMode("in"); setErr(""); }} type="button">Sign in</button>
      </div>
      <form className="card pad auth-form" onSubmit={submit}>
        {profile && (
          <>
            <div className="field"><label htmlFor="nm">Your name</label>
              <input id="nm" className="input" value={name} onChange={e => setName(e.target.value)} maxLength={24} autoComplete="given-name" required /></div>
            <div className="field"><label>Pronouns (optional)</label>
              <div className="choice">
                {PRONOUN_OPTIONS.map(p => (
                  <button type="button" key={p.value} className={`pill ${pronouns === p.value ? "on" : ""}`} onClick={() => setPronouns(pronouns === p.value ? null : p.value)}>{p.label}</button>
                ))}
                <button type="button" className={`pill ${pronouns === null ? "on" : ""}`} onClick={() => setPronouns(null)}>Skip</button>
              </div>
              <span className="sub2">Notifications use these. If you skip, we'll use your name.</span>
            </div>
          </>
        )}
        {!profile && <>
          <div className="field"><label htmlFor="em">Email</label>
            <input id="em" className="input" type="email" value={email} onChange={e => setEmail(e.target.value)} autoComplete="email" required /></div>
          <div className="field"><label htmlFor="pw">Password</label>
            <input id="pw" className="input" type="password" value={password} onChange={e => setPassword(e.target.value)} minLength={8}
              autoComplete={mode === "up" ? "new-password" : "current-password"} required /></div>
        </>}
        {mode === "up" && profileDone && <button className="linkbtn" type="button" onClick={() => setProfileDone(false)}>Edit name and pronouns</button>}
        {err && <div className="err">{err}</div>}
        <button className="btn" disabled={busy}>{busy ? "One sec" : profile ? "Continue" : mode === "up" ? "Make my account" : "Sign in"}</button>
      </form>
      {mode === "up" && !invite && <p className="note">It's invite only. Open the invite link a friend sent you to join their town.</p>}
    </div>
  );
}
