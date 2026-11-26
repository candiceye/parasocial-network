# Parasocial Network: v1 spec

A habit app for a circle of friends who already share a group chat. Each week
you look after one friend's pixel character. Doing your own daily habits keeps
that friend's character clean and fed. It's easier to let yourself down than a
friend. Motto: don't leave a zero on the board.

## Stack and accounts

- Vite + React + TypeScript PWA, installed to the phone home screen.
- Hosting: Vercel, personal account `candiceye23-4938`, team `candice-s-team`
  (Hobby). Project name `parasocial-network` (aim for
  `parasocial-network.vercel.app`). Vercel CLI is logged in on this Mac.
- Backend: Supabase project "Parasocial Network", ref `wylvefdhxktyawerilaq`,
  region us-west-2, URL https://wylvefdhxktyawerilaq.supabase.co.
  Supabase CLI is logged in on this Mac with a project-scoped access token.
  RLS must be on for every table.
- Push: Web Push with VAPID keys (generate; store private key only in env).
  Server routes as Vercel functions under `/api`.
- Scheduling: Supabase `pg_cron` + `pg_net` calling a secret-protected Vercel
  route (Vercel Hobby cron is daily-only, too coarse).
- Times: group time zone `America/Los_Angeles`. A **game day** runs 3:00am to
  2:59am Pacific (`(now at time zone 'America/Los_Angeles' - interval '3 hours')::date`).
  A **week** runs Monday game day through Sunday game day.

## Accounts and access

- Sign up / log in with **email + password**. Turn off email confirmation.
  (Supabase's built-in mailer only reaches project team members, so email
  codes would not reach friends. Email codes can come later with custom SMTP.)
- Invite-only: signing up requires a valid group invite link, except creator
  emails listed in env `CREATOR_EMAILS` (Candice: candiceye23@gmail.com).
- Profile: display name, optional pronouns (he/him/his, she/her/hers,
  they/them/theirs, or skip), character look.
- One group per person. Up to 12 members.

## Flows

1. **Create a group (creator):** sign up, pick 1 to 3 daily habits, make a
   character, name the group, get an invite link to paste in the group chat.
   Then a waiting room shows who has joined. Creator taps **Start** to begin
   the first (short) week immediately; it runs until Sunday.
2. **Join from a link:** sign up, pick habits, make a character. Before the
   group has started they are in the waiting room. After it has started,
   mid-week joiners wait at the **bus stop** until Monday and their building
   lot shows traffic cones. They can practice logging meanwhile (no effect on
   anyone).
3. **Install + notifications:** after saving the first character, show its face
   on yellow and offer Add to Home Screen. Use that saved look for both the
   Apple touch icon and the Android manifest icons. The phone controls icon
   refresh after installation. Settings also offers installation from a browser.
   On iOS, open the installed app to enable notifications.
4. **Daily:** open to the town, your ward this week highlighted. Tap **Log a
   habit**, hold a habit for about 0.7 seconds to check it off. Once checked it cannot be undone in the app.
5. **Tap any building:** that person's character status (bars), who looks
   after them this week, their habit COUNT per day this week (e.g. Mon 3/3),
   their active habit names and BUX. Onboarding explains who can see habit names. Tapping a person also opens their details.
   Swipe horizontally to the previous or next resident. Hold a character in
   town or tap their avatar in details for hearts when clean or growls when
   dirty. Repeated reactions can overlap and leave the status badge visible.
6. **Sunday review:** on Sunday, keep / change / drop each habit, add new ones
   (1 to 3 total). Changes apply Monday. Skipping keeps current habits.
7. **Monday rollover:** new ring (random single cycle; avoid last week's pairs
   when possible; 2 people look after each other; 1 person looks after
   themself), bus-stop people move in, everyone resets to 0 bars. On first
   open Monday show the reveal: "This week you look after Ana."

## Health bars (core rule)

Each character has 0 to 3 bars of trouble, caused by its caretaker:
- At the end of a game day where the caretaker logged **zero** habits, add 1
  bar (max 3). Any habit that day prevents the new bar.
- 1 bar = **stinky** (stink lines, flies). 2 = stinky + **hungry** (upset,
  stomach growl). 3 = + **poop on the ground** (stomping mad, shaking fists).
- Each habit logged clears 1 bar, newest first.
- A habit logged while the ward already has 0 bars earns the caretaker **1 BUX**.
- Each habit counts once per game day. Bars reset to 0 every Monday.
- BUX persist across weeks and are visible to the whole group. Open the shop
  from the balance. One tomato costs 2 BUX. Choose one from the inventory sack and pick another resident to
  cover them in tomato splatter. The splatter replaces stink lines and counts
  as dirty for reactions. One new habit by the tomatoed resident washes it
  off while also applying that habit’s usual effect on their ward.
- Waiting-room/bus-stop people have no ward and earn nothing.

Compute deterministically from logs where possible; make habit logging a
server-side RPC so bars and BUX update atomically. The app no longer offers undo (hold to check, no unchecking); the RPC can still reverse a log if called directly.

## Notifications (Web Push)

- When a bar is added (at day rollover, 3am Pacific, but deliver at a humane
  hour, e.g. 8am):
  - Whole group: "Derek is stinky." / "Derek is hungry." / "Derek pooped."
  - Caretaker: "Derek is stinky. Please clean him up." / "Derek is hungry.
    Please feed him." Use pronouns; if none, repeat the name.
- Evening nudge (about 7pm) to anyone who hasn't logged today.
- Monday morning reveal: "New week! You're looking after Ana."
- Sunday evening: "Review your habits for next week."
- No duplicate sends (keep a notification log).

## Town and art

- Isometric pixel town (see `design/mockup-v9.html`): pannable diorama,
  one little building per member with the person's character standing in front,
  roads, trees, fountain, lamps, a bus stop for waiting people, construction
  lot for next Monday's arrivals. Grows to fit up to 12 homes.
- Characters in Softserve style (see `design/art-styles.html` style 4),
  facing the viewer, idle animation (blink, small hop). Stinky states animate
  as above. Calm animation: about 5 fps, whole-cell motion.
- Time of day follows the viewer's clock: sunrise (5 to 8am), day (8am to
  3pm), afternoon (3 to 7pm), night (7pm to 5am; lit windows, lamps, stars).
- Customizer: hairstyle (15: short, long, long side part, bob, wolf cut, bun,
  long curls, spiky, curly top, curly, afro, locs, braids, slick, bald),
  facial hair (none, scruff, beard, mustache), hat (none, cap, beanie, cowboy,
  santa, football helmet, cat ears, party hat), hair color, skin tone, outfit
  (jacket, tee, vertical stripe, horizontal stripe, hoodie, tank, dress), top
  color, backpack on/off. Option lists in `src/pixel/character.ts` are append
  only: their order is the saved-look encoding in install icon URLs. Mood and
  stink are not customizable.

## Sound and music

- Original chiptune made with the Web Audio API (no audio files from other
  games). Gentle background loop that changes with time of day; sound effects
  for tap, habit check (rising arpeggio), 1 BUX reward, bar cleared (sparkle),
  stinky (low buzz), Monday reveal (short fanfare).
- Starts only after the first tap (iOS rule). Music and sounds toggles in
  settings, remembered per device. Keep volume low and calm.

## v1 scope

In: auth, profile + pronouns, habits, customizer, groups + invite + start,
waiting room + bus stop, weekly ring, logging, bars + BUX, town, building
detail sheet, Monday reveal, Sunday review, push notifications, install guide,
sound + music, time of day, tomato shop. Out (later): outfit purchases, rest days, multiple groups,
leaving/removal flows beyond a simple "leave group" (takes effect Monday).
