import { useState } from "react";
import { deleteAccount } from "../lib/api";
import { supabase } from "../lib/supabase";

/** Permanently delete your own account, after typing "delete". */
export function DeleteAccount() {
  const [open, setOpen] = useState(false);
  const [typed, setTyped] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const ok = typed.trim().toLowerCase() === "delete";
  async function go() {
    if (!ok || busy) return;
    setBusy(true); setErr("");
    try {
      await deleteAccount(typed);
      await supabase.auth.signOut().catch(() => undefined);
      location.replace("/");
    } catch (e: any) {
      // A retry after a lost reply finds the account already gone: that is a success.
      if (/sign in first/i.test(e.message || "")) { await supabase.auth.signOut().catch(() => undefined); location.replace("/"); return; }
      setErr(e.message || "Could not delete your account."); setBusy(false);
    }
  }
  if (!open) return <button type="button" className="linkbtn leave-town" style={{ alignSelf: "flex-start" }} onClick={() => setOpen(true)}>Delete my account</button>;
  return (
    <div className="card pad delete-account" style={{ display: "flex", flexDirection: "column", gap: 8 }}>
      <strong>Delete your account?</strong>
      <div className="sub2">Your character, habits, BUX and items are gone for good. Your home leaves the town right away. This can't be undone.</div>
      <div className="field"><label htmlFor="del-confirm">Type the word "delete" to confirm</label>
        <input id="del-confirm" className="input" value={typed} placeholder="delete" autoComplete="off" autoCapitalize="none" autoCorrect="off" spellCheck={false} onChange={e => setTyped(e.target.value)} /></div>
      {err && <div className="err">{err}</div>}
      <div className="row">
        <button type="button" className="btn small ghost leave-town" disabled={!ok || busy} onClick={() => void go()}>{busy ? "Deleting..." : "Delete my account"}</button>
        <button type="button" className="linkbtn" disabled={busy} onClick={() => { setOpen(false); setTyped(""); setErr(""); }}>Keep it</button>
      </div>
    </div>
  );
}
