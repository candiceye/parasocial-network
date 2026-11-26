/* Invite-only sign up. Public sign up is off in Supabase; this route creates the
   account after checking the invite code (or a creator email from CREATOR_EMAILS). */
import type { VercelRequest, VercelResponse } from "@vercel/node";
import { db, fail, onlyPost } from "./_lib/server.js";

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (!onlyPost(req, res)) return;
  try {
    const { email, password, name, pronouns, invite } = (req.body || {}) as Record<string, string | undefined>;
    const mail = String(email || "").trim().toLowerCase();
    const display = String(name || "").trim();
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(mail)) return fail(res, 400, "That email doesn't look right.");
    if (!password || password.length < 8) return fail(res, 400, "Use a password with at least 8 characters.");
    if (!display || display.length > 24) return fail(res, 400, "Add your name (up to 24 characters).");
    const pr = pronouns && ["he", "she", "they"].includes(pronouns) ? pronouns : null;
    const creators = (process.env.CREATOR_EMAILS || "").split(",").map(s => s.trim().toLowerCase()).filter(Boolean);
    const code = String(invite || "").trim();
    const s = db();
    if (code) {
      const { data: g } = await s.from("groups").select("id").eq("invite_code", code).maybeSingle();
      if (!g) return fail(res, 400, "That invite link is not valid. Ask your friend for a fresh one.");
      const { count } = await s.from("profiles").select("id", { count: "exact", head: true }).eq("group_id", g.id);
      if ((count || 0) >= 12) return fail(res, 400, "This group is full (12 people).");
    } else if (!creators.includes(mail)) {
      return fail(res, 403, "Parasocial Network is invite only. Ask a friend for their invite link.");
    }
    const { error } = await s.auth.admin.createUser({
      email: mail, password, email_confirm: true,
      user_metadata: { display_name: display, pronouns: pr, invite_code: code || null },
    });
    if (error) {
      const msg = /already|registered|exists/i.test(error.message) ? "There's already an account with that email. Try signing in." : error.message;
      return fail(res, 400, msg);
    }
    res.status(200).json({ ok: true });
  } catch (e: any) {
    fail(res, 500, e?.message || "Something went wrong.");
  }
}
