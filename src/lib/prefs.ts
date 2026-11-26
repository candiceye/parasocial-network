/* Per-device preferences (sound, music). */
const get = (k: string, d: boolean) => { try { const v = localStorage.getItem(k); return v === null ? d : v === "1"; } catch { return d; } };
const set = (k: string, v: boolean) => { try { localStorage.setItem(k, v ? "1" : "0"); } catch { /* private mode */ } };
export const prefs = {
  get sound() { return get("pn.sound", true); }, set sound(v: boolean) { set("pn.sound", v); },
  get music() { return get("pn.music", true); }, set music(v: boolean) { set("pn.music", v); },
};
