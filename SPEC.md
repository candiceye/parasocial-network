# Parasocial Network: v1 spec

A habit app for a circle of friends who already share a group chat. Each week
you look after one friend's pixel character. Doing your own daily habits earns BUX to buy Food and Soap for
that friend's character. It's easier to let yourself down than a
friend. Motto: don't leave a zero on the board.

## Stack and accounts

- Vite + React + TypeScript PWA, installed to the phone home screen.
- Mobile-first layout. The town fills tablet and desktop windows with whole-pixel
  scaling; forms and dialogs retain a compact reading width.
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
- Anyone can make an account with email and password. Town membership uses a
  six-character code, or the person can create a new town.
- Profile: display name, pronouns (he/him, she/her, or
  they/them), character look.
- One account may belong to several towns, with one shared profile and habit list. Up to 14 members (people who are leaving still count until Monday).
  The limit is enforced in the database under a lock, so simultaneous signups cannot pass 12.

## Flows

1. **Create a group (creator):** sign up with email and password, add name and
   pronouns, pick 2 to 5 daily habits, make a character, see the optional
   Home Screen and notification prompts, then name the town and share its code.
   The host sees the invite code on Members, directly below the start instructions, without a separate Invite tab.
   Town setup uses Back to return through previous join/create screens before returning to the existing town.
   Then a waiting room shows who has joined. Only the creator holds **Hold to start the town** for one second to begin
   the first (short) week immediately; it runs until Sunday.
2. **Join with a code:** finish the same setup, then enter a town code. Before the
   group has started they are in the waiting room. After it has started,
   mid-week joiners wait at the **bus stop** until Monday and their building
   lot shows traffic cones. They can earn BUX by checking habits meanwhile, without changing anyone's meters.
3. **Install + notifications:** show the shared green-beanie character portrait
   and offer Add to Home Screen. Use this artwork for both the
   Apple touch icon and the Android manifest icons. The phone controls icon
   refresh after installation. Settings also offers installation from a browser.
   On iOS, open the installed app to enable notifications. The install button stays clickable
   and becomes secondary after its first use or detected installation, remembering first use on this browser.
   Send a test notification sits in its own block below notification settings.
4. **Daily:** open to the town, your ward this week highlighted. Tap **Check off a task**, then hold a habit to complete it. Its row fills during the hold and shows **HOLD** on the right; releasing early cancels. Supported phones give gentle vibration feedback. Task rows show the habit icon and left-aligned name, without checkboxes, including on other people's cards. Once checked, a habit can be undone from the three dots menu on its row, for 1 BUX (see Health). Each new check earns 1 BUX, regardless of ward health or whether you have a ward. There is no care choice while logging.
   Opening the signed-in app also earns **1 BUX once per game day**, starting with
   the first profile load during signup. A new player starts with exactly 1 BUX
   from that first daily check-in, with no separate starting grant. Starting a
   town, joining the ring, refreshing or returning that same day grants nothing extra.
   Bus-stop and solo players qualify. A town still in its waiting room is paid at Start instead (see Town wallets). Returning to the foreground
   checks the server's day again. The reset is 3am Pacific, not local midnight.
   A successful award refreshes the viewer's balance. Its non-modal, dismissible
   **Daily check-in · +1 BUX** status waits until the town home scene is visible,
   then shows for eight seconds. It stays pending through onboarding reloads on
   the same game day. An ordinary
   refresh does not repeat the notice. Failures never block app entry.
   Account-scoped, private receipts and town wallets enforce one atomic award
   per day. Uncertain requests keep their original account, day and request ID
   across reloads; an old request can recover its receipt but cannot claim a new
   day. No retroactive awards, public History entries or unauthenticated rewards.
5. **Tap any building:** a taller character card starts just below the You/Sack/BUX
   row. Its heading says Your Ward (including solo self-care) or the caretaker's
   name plus Ward. No separate Looked after by bar. Clean and Fed each show
   three separate segments, followed by the caretaker's tasks. Today's tasks can be checked or undone when they belong to the viewer,
   including solo self-care. Unchecked habits from earlier days this week can still be checked off for BUX (within that day's 5 paid checks) and undone like today's. Other people's tasks are read-only, and nothing older than 7 days can change.
   The M/T/W/T/F/S/S row is always visible with today selected by default.
   Tap a day to show its habits. There is no Day/Week toggle.
   Future days are disabled. Character cards do not display a BUX total.
   Card surfaces, controls and habit rows share a matching palette for sunrise,
   day, afternoon and night.
   Check off a task opens the ward's card, or your own card for solo/unassigned
   practice. The yellow Done button closes the card. This does not alter the server's solo ring.
   Your Ward's card has stacked square Food and Soap buttons in its top-left corner,
   below the closet button when present. Tomato uses the same square-button stack.
   The stack is part of the card's contents: it scrolls away with them and never floats
   over the habits. Only the close button stays put.
   Empty stock dims and disables the shortcut. An owned item opens a confirmation
   showing its sack count before use, then returns to the ward card with refreshed
   stock and health. Other people's wards do not show these shortcuts.
   Wards cared for by someone else show a Tomato shortcut instead, including
   the viewer's own character when another person cares for them. Empty stock
   and an existing tomato splat dim the icon but keep it tappable to explain why
   it cannot be used. Available tomatoes require confirmation before throwing.
   Swipe horizontally between residents. Avatar taps show hearts or growls.
   Current town members may read each other's task details for this game week.
6. **Sunday review:** on Sunday, keep / change / drop each habit, add new ones
   (2 to 5 total). Completed edits save automatically and apply Monday.
   Mid-week, the review's This week tab can add or rename a habit right away (up to 5).
   Habits can't be deleted mid-week; deleting happens in the Next week plan.
   No separate lock-in button. Making no changes keeps current habits.
7. **Monday rollover:** new ring (random single cycle; avoid last week's pairs
   when possible, then pairs from any earlier week, so people get wards they have not had yet; 2 people look after each other; 1 person looks after
   themself), bus-stop people move in, everyone resets to Clean 3 and Fed 3 with no splat. On first
   open Monday show the reveal: "This week you look after Ana." It is two pages so neither is too much at once: first who you look after
   and this week's ring (**Next**), then last week's first and last place and the fresh-start note
   (**Let's go**). With no ranking to show (a first week), it is one page. The button is pinned to the
   bottom of the screen, and a very big ring scrolls behind it.
   Both the server and database reject disconnected loops: every active person
   must belong to the same cycle, including practice residents.

## Town management

Only the creator, while still a resident of that exact town, can rename or
permanently disband it in Settings. Names are trimmed and must contain 1 to 40
characters. Each changed name adds a town History item naming the host and the new name. Repeating the same name adds no duplicate.

Settings shows only the current town. A bottom **Switch towns** button opens a modal listing all towns with **GO**, plus separate join and start actions. When an account is in more than one town, the town name at the top left of the home screen (shown with a small down arrow) opens the same modal directly. Beneath it, Leave the town sits at the left and the host-only Disband town sits at the right. Sign out is at the bottom of Profile. Delete my account is at the bottom of Device.

Disband requires typing the current town name exactly; a renamed
town or a stale dialog for a different town cannot be disbanded accidentally.

Disband removes the town, its invite, History, weekly assignments, meters,
billboard message and its local wallets. Other towns' wallets stay unchanged.
Accounts, profiles, habits and shared logs remain. Residents fall back to another
town they belong to, or return to town setup. Private receipts still make retries
of the original successful disband harmless, including after creating a new town.

A town outlives its creator. If the creator moves out (leaving takes effect at the
Monday rollover, or right away before Start) or deletes their account, the town
passes to the resident in the lowest slot, preferring people who are staying. If the
creator moves out and nobody is left, the empty town and its invite link are removed.
Before Start, anyone other than the creator can leave the waiting room.

## Town wallets

Habit completion is shared across towns. Each new check adds 1 BUX independently
to every **started** town the account currently belongs to. A town still in its
waiting room earns nothing, from habits or the daily check-in, so nobody stockpiles
before the game begins. When the host starts a town every wallet in it is emptied,
then anyone who already checked in that day gets that day's 1 BUX; everyone else
gets it when they next open the app. So the whole town has exactly 1 BUX on day one.
People who join a started town and wait at the bus stop do earn. Undo reverses that reward in those
same town wallets, even if the reward has already been spent and the balance goes
negative. Towns joined after the check do not gain retroactive earnings or receive
an undo debit for it. Rechecking earns again in the then-current towns.

Daily check-in is still once per account per game day, and independently adds
1 BUX to each current started town's wallet. A first signup reward earned before joining any
town transfers once to the first town. Joining additional towns does not grant
extra or retroactive BUX. Spending, Food, Soap, Tomatoes, Markers and the 30-item
Sack capacity are all local to a town. Using an item only changes that town.

Balances persist across weeks and when leaving/rejoining the same town. Disbanding
a town removes its wallet. Private operation receipts recover committed requests
without spending twice; new clients bind uncertain purchases and uses to the
original town so switching towns cannot spend another wallet.

The town-wallet migration snapshots the existing account-wide balance and stock,
assigns them once to the currently selected town (or an explicitly chosen migration
destination), and starts other town wallets empty. It never duplicates assets.
Pre-migration logs undone that day debit only the backfilled wallet. Legacy tables
remain for audit; `town_wallets` and `town_wallet_events` are authoritative afterward.

## Deleting an account

Settings (Device), the waiting room (Device) and the join screen offer **Delete my
account**, confirmed by typing "delete". `/api/delete-account` deletes the auth user;
the database cascades the profile, habits, logs, BUX, inventory and receipts. Their
home leaves the town right away. Their caretaker and ward have nobody assigned until
the next Monday ring, and past History entries keep the name they were written with.

## Health: Clean and Fed (core rule)

Each character in the ring has two meters, **Clean** and **Fed**, each 0 to 3.
More is better on both. Characters at the bus stop (or in the waiting room) have no
meters. The caretaker's habits look after the ward (in a solo ring, themself).

- **Start:** a new game's first ring starts at Clean 2 and Fed 2. Existing games keep
  their stored levels. Monday resets still start both meters at 3. The first drain
  is the first 3am boundary after the ring exists.
- **Daily drain:** at every 3am boundary each meter drops by 1 (minimum 0).
  Monday's boundary is the reset, not a drain.
- **Every new habit check earns 1 BUX** in each started town you are in (bus stop included, waiting rooms not), up to 5 paid checks a day. Later checks still count but pay nothing (and undoing one is free). With the 1 BUX daily check-in, the most anyone earns in a day is 6 BUX.
  It never raises a meter automatically. Historical logs keep their original effects.
- **Food and Soap each cost 1 BUX** and stay in the buyer's private sack until used.
  Food restores exactly 1 Fed; Soap restores exactly 1 Clean and washes off a splat.
  Use is only for the current ward (including a solo player's own character), with a
  preview and Cancel. A full meter or changed ward/week cannot consume an item.
  Purchases and uses are atomic with durable actor-scoped receipts. Uncertain requests
  retain their exact payload across reloads; retries cannot consume or debit twice.
- **Tomato:** thrown at a character it lowers **Clean** by 1 (minimum 0) and leaves a
  splat. The splat stays until that character's Clean next goes up (Soap used by the caretaker) or the Monday reset. Feeding does not remove
  it. A tomato cannot be thrown at someone with Clean 0, someone already splatted, or
  someone at the bus stop, or your own current ward. Self-targeting is allowed unless
  you are your own ward in a solo town. One tomato costs 2 BUX (choose it from the inventory sack,
  then pick a resident).
- **Locust staff:** costs 5 BUX in the shop, goes into the sack, one use. Using it asks for the
  **West block** (the left street, odd home slots) or the **East block** (the top street, even home
  slots), then confirms. Everyone living on that block, including the user and their own ward if
  they live there, loses **2 Fed and 1 Clean** at once (minimum 0). **One swarm per town per game
  day**; a staff that cannot be used keeps for another day. A few locusts stay on that block's
  homes, people and ground until 3am. The first time each person opens the app after a swarm, the
  town turns to that block and the swarm flies through once (remembered per device), with a note
  beside the ward saying who sent it. It shows in History ("Mira sent locusts at the East block")
  and everyone else in the town gets one push within about ten minutes (8am to 11pm). There is no
  per-person purchase limit: buying out the shelf is allowed. The points the swarm took count
  against the caretaker in the ranking from the moment it lands.
- **Shop stock:** the whole town buys from one shelf, restocked at 3am. For a town of N members:
  Food 2N, Soap 2N, Tomatoes N/2 rounded up, Markers N/2 rounded up, Locust staffs 2. Each shop
  row shows how many are left today, and a sold out item cannot be bought until the restock.
  Enforced in the database (`shop_sales`, counted as each purchase passes through the wallet).
- **Undo costs 1 BUX:** each checked habit has a three dots menu on the right. Undo asks
  "Undo this habit?" ("It costs 1 BUX. Your balance can go below zero.") with "Undo it (-1 BUX)"
  and "Keep it". One undo, atomically (`undo_habit`): deletes today's log, takes back the
  meter point that log gave (minimum 0), subtracts exactly
  1 BUX in total. Deleting the log removes its recorded earnings; a compensating
  ledger entry makes the net balance change exactly -1, without an extra fee on
  top. A check followed by an undo returns the balance to where it started. **The BUX balance may go negative** (HUD and balance
  show "-1 BUX"), but buying a tomato still needs a balance of at least its cost.
  An undo never brings a splat back and never creates one: if the point was a Clean point
  that washed off a tomato, the tomato stays washed off and Clean simply drops by 1.
  Your own habits can be undone for any day shown on the card (this week, at most 7 days back), a second undo does nothing and charges nothing,
  the habit can be checked again, and the same total cost applies to practice checks too. Existing balances and
  historical undo receipts stay unchanged; only new undos use the net -1 rule.
  Undo requests retain a request ID across retries and identify the exact check timestamp,
  so a delayed retry cannot undo a newer check or charge twice. Logs can be
  deleted only through `undo_habit` (or by deleting the account). `log_habit` still rejects
  `done = false` from old apps. Each log records the meter it raised (or that it earned a
  BUX), and History shows "Mira undid a habit (-1 BUX)" next to the original check.
- **Homes and furniture:** every house has an inside. Tapping a **building** in the town goes
  inside that person's home; tapping the **person** opens their character card, as before. The card
  has a small round house button that also goes inside. The home screen shows only the room (no
  status, bars or habits; those stay on the card). The room is centered in the space between the
  title and the foot pinned to the bottom. The foot holds the TV button (when you own a TV), then
  Rearrange and Furniture shop side by side, and a light line: "This feature is in beta." The home is one room, 3.5 floor tiles each way, in the same tilted view as the
  town and at the town's size on a phone (2x). The walls are tall, like the houses outside: about
  three times the resident's height, so the room is as tall as it is wide. The left wall has two
  tall windows side by side, each with one bar across the middle, a sill and a cap; the door in the
  right wall is tall too, with a small window over it. It is in the house's own colors, with the person
  standing in it; neglect shows indoors too (poop, flies, stink lines), and at night the windows are
  dark while the room stays lit. Window and door frames are one cell thick. The room is sized to
  fit the screen with its buttons, so nothing sits under the pinned shop button. **Every home starts with a mattress on the floor**, walls in the house's color
  and a wooden floor.
  Everything else is bought with BUX in the **Furniture shop**, which opens only from the button
  inside your own home (never from the town shop). It has four sections:
  - **Furniture:** Plant 2, Framed heart 2, Rug 3, Checkered rug 4 (cream and olive, an orange edge
    and a lilac edge), Bedside table and lamp 3, Bedside table and globe lamp 4, Bookshelf 4, Bed
    frame and blanket 5, Donut wall lamp 5, Fish tank 6, Three globe floor lamp 8, Curvy sofa 12,
    Low sofa 12, Corduroy sofa 12, TV 12, Luigi (a little chef statue) 50.
  - **Pets:** Orange, Black, Grey, Siamese and Tabby cats 8 each; Golden dog, German shepherd,
    Brown dog, Wiener dog and Maltipoo 10 each. Each pet has its own spot (floor, bed, window sill,
    sofa, by the door and so on).
  - **Walls (free):** the house's own color, Cream, Sky blue and Rose paint, Striped and Dotted
    wallpaper (in the house's color).
  - **Floors (free):** Wood planks, Dark wood, Checkered tile, Carpet.
  Walls and floors cost nothing and need no buying: anyone can put any of them up.
  Everything arrives in a spot of its own. Five spots hold one thing at a time: the rug, the bedside lamp,
  the sofa, the wall and the floor. You keep everything you buy; buying something for a shared spot
  puts it out, and **Use** in the shop swaps between what you own, or between the free walls and
  floors (`use_furniture`). Shop names are
  generic, with no brand names. The rug and door take the house's accent color and the blanket takes
  the owner's top color.
  **The TV** has one button: tapping the set (or the TV button under the room) turns it on at the
  channel after the last one watched, and tapping again turns it off, so it steps through five
  channels: an aquarium, a DJ at her decks, a football game, a card battle game and an arena battle
  game. All five are original art; none copies a real game. Only the owner can switch it
  (`switch_tv`); visitors see what is on.
  **Rearrange** (a button in your own home, beside Furniture shop) lets you move, turn and recolor
  what you have. The title changes to Rearrange and the foot becomes one card and a Done button. The
  card never changes size, so the room does not jump under a finger: with nothing picked it says
  "Tap a thing to pick it up. Then drag it where you want it."
  - **Pick up:** tap a thing (a near miss counts, since some are small). A green patch lights up
    under it, a small arrow bobs over it, and the card shows its name, a Turn button and its colors.
    Tapping bare floor puts it down. While rearranging, tapping the TV picks it up and does not switch it.
  - **Move:** drag it. It follows the finger in steps of a twelfth of a floor tile (two cells across,
    one down), so every drawing stays on whole cells, and it cannot leave the room. Things on the
    floor cannot stand in each other or on the resident. Rugs lie under everything. Where a thing does
    not fit, the patch and the thing itself turn red, and letting go there puts it back where it was.
  - **Wall things** (the framed heart, the bookshelf, the donut lamp) slide along either wall and go
    round the corner onto the other one. They keep off the two windows, the door and its light switch,
    and each other. The bookshelf is too wide for the wall with the windows.
  - **Turn:** each thing faces one of two ways (you never see the back of anything). Turn swings it
    about its own middle and sets it on the nearest place it fits; a wall thing moves to the other
    wall. If it fits nowhere facing that way, a message says so and nothing changes.
  - **Colors:** furniture you own can be changed, for free, to any of 17 colors or back to the one it
    came in: two rows of nine swatches. The color changes the main part (fabric, blanket, wood, pot,
    frame or glass). Pets keep their own colors ("Pets keep their own colors."), and the mattress has
    none until a bed frame is bought.
  - **What moves together:** the mattress every home starts with moves as the bed. The black cat
    stays on the bed and the maltipoo on the sofa, wherever those go; the grey cat stays in the
    window. Every other pet moves by itself. The windows, the door and the resident stay put.
  - **Shared spots keep one place:** a different sofa, rug or bedside lamp stands where the last one
    stood, and each keeps its own color.
  - **New things:** something bought arrives where it comes; if a moved thing is in the way, it is set
    down in the nearest free place.
  - **Saving:** every change saves as it is made, in order (`place_furniture`, `color_furniture`);
    Done and the X both keep them. If a save fails, Rearrange closes with a message and the room goes
    back to what was saved. The database keeps places inside the room and checks ownership; the app
    keeps things out of each other. Friends see the room the way its owner arranged it.
  Furniture is kept across weeks, is separate in each town (like BUX), takes no sack space and has
  no daily stock. Anyone in the town can look inside anyone's home; only the owner can buy,
  rearrange or switch the TV. People at the bus stop have no home yet. Buying something already
  owned charges nothing (`buy_furniture`); `pn_home_states` returns every home, with where things were moved to and their
  colors (the first release's `pn_homes` still answers older copies of the app, and copies from before
  Rearrange ignore the two new parts and draw everything where it comes).
- **Welfare dogs:** when a ward has been stinky (Clean 1 or less) or hungry (Fed 1 or less) for a
  full 24 hours, and their caretaker holds the Soap or Food to fix it or at least the 1 BUX it
  costs, three dogs wearing red and blue sirens sit outside the caretaker's home (one on each
  side, one at the curb). The sirens take turns slowly, and at night each dog has one small, single-tone light at its feet. Tapping a
  dog opens a **Welfare check** card: who can afford to help whom, how many days it has been,
  the caretaker's BUX, Food and Soap, and how the ward is doing. Visits are worked out fresh each
  time the town loads (`pn_welfare`), so the dogs leave once that bar is back to 2 or more, or if
  the caretaker can no longer afford the fix. A town of one is never visited. The dogs do not
  change the ranking and send no notification.
- BUX persist across weeks. Exact balances are private: only your own balance is
  returned by the server and shown in the app. Other residents' balances are null.
  The one exception is a caretaker the welfare dogs are visiting: their BUX, Food and Soap
  show on the dogs' card.
  History still shows earnings, undo events and tomato throws. Each earned BUX is
  stamped on the habit log that earned it.

How health looks (every surface: town, portraits, tile scenes, History, member sheet,
ward platform, Log sheet, install icon):
- **Face (Fed):** 3 happy smile, 2 light smile, 1 flat mouth, 0 frown (plus a growl).
- **Dirt (Clean):** 3 sparkles, 2 nothing, 1 stink lines and flies, 0 poop on the
  ground plus flies and stink lines. Portraits cannot show the ground, so flies stand in.
- **Shiny:** both meters 3 and no splat. Sparkles and the original small pink mouth.
  A splatted character is never shiny.
- **Splat:** the existing tomato splatter on the character.
- **Status text** (town labels, ward platform, member sheet): Shiny, otherwise Tomatoed
  when splatted, otherwise the lower meter's problem (Clean wins a tie): Clean 0
  Pooped, Clean 1 Stinky, Fed 0 Starving, Fed 1 Hungry, else Fine. The home ward summary shows the animated full-body character, name, Clean and Fed meters, without a redundant status label. The top profile badge shows no status text.
- **Meters:** two small pixel meters of 3 segments, a bowl for Fed and a bubble for
  Clean, recolored per time of day.

State is stored: one `ward_state` row per ward per week
(`clean`, `fed`, `splatted`, `drained_through`), changed only by security definer RPCs
(`use_care`, `undo_habit`, `throw_tomato`, the drain, the Monday ring). Drains are applied lazily and
idempotently by whoever touches a row first (cron, a habit, a tomato), and reads compute
the same result without writing. The pure rules live in `shared/health.ts` and are
mirrored by SQL functions; `tests/health_local.py` proves they agree.

History events: "Mira fed Derek", "Mira cleaned Derek up" (or "Mira ate" and "Mira cleaned up"
when looking after themself), "Derek is hungry", "Derek is starving", "Derek got stinky",
"Derek pooped", tomato throws and locust swarms. A check and an undo name the habit, which
town members can already see: "Mira checked off Walk the dog (+1 BUX)" and
"Mira undid Walk the dog (-1 BUX)". If the habit no longer exists they fall back to
"Mira earned 1 BUX" and "Mira undid a habit (-1 BUX)". Each row ends with a tiny pixel
icon for what happened: a green check for a checked habit, a red undo arrow, a tomato,
a bowl (fed), a bubble (cleaned), an empty bowl (hungry), stink lines, a poop, the
locust staff, the marker (sign) and a pen (rename).

The **Sack** shows 30 dim square slots in a 6-column, 5-row grid, one item per slot, including empty slots. New purchases across Food, Soap, Tomatoes and Markers share a server-enforced 30-item capacity. Successful purchase retries remain safe at capacity. Existing stock above 30 stays accessible on additional pages and can still be used.

Items are used from the Sack, which opens a centered **Use x1 [item]?** confirmation. Cancelling keeps the item. Tomatoes proceed to target selection; markers proceed to the message editor. Food is shown as a burger. Using it shows a larger animated ward eating, followed by their confirmed Fed state; no sack-count text. The success animation starts only after the use succeeds, respects reduced motion, and closes after a brief result view. A larger ward icon sits at the bottom left and opens their character card. Notices stack to its right instead of item icons: the caretaker ranking and the Sunday review. Each opens its screen and goes away once opened.

## Caretaker ranking, crown and dunce cap

Every night at 3am Pacific each town's standing is decided from **the week so far**. It
ranks caretakers, not wards, by how full their ward's Clean and Fed bars were on average over
that time: both full the whole time is 100%, both at 2 of 3 is 67%, both empty is 0%. (Until
2026-12-10 the score was the share of time both bars were at 2 or more.) BUX do not count.
Everyone's percent is shown.

- **Scoring** counts real time from the moment the week's ring exists. Every change to a
  ward's meters is logged with its time (`ward_state_log`), and 3am drains are replayed.
- **Sabotage counts:** a tomato's lost Clean point and a locust swarm's lost points lower the
  caretaker's score like any other drop, until the caretaker restores the bars. (Until
  2026-12-10 both were forgiven; the change applies to the whole current week at the next 3am.)
- **Crown:** up to 3 people tied on the top percent have a small crown floating above their
  head, over any hat. It is a marker, not clothing. When more than 3 are tied (typical on
  Tuesday, since Monday's refill leaves everyone at 100%), there is no real leader yet: the
  crown stays with whoever held it in the latest earlier standing, if they are still ranked,
  and nobody has one if nobody did. (Until 2026-12-15 everyone tied for first wore one.)
- **Dunce cap:** only the very bottom person wears it, with a potato sack that replaces
  their outfit. A tie at the bottom goes to whoever kept the meters lower, then a random
  pick, and the current holder keeps it while still tied. It cannot be bought off, taken off
  or passed on. Their saved look is untouched.
- **A good week for everyone:** if last place is at 70% or more, nobody gets the cap.
- On Monday the Ranking page, the dunce cap notice and the rule cards all say the cap comes from last week and can leave the next day.
- **Monday** uses the final standing of the week that just ended, and the Monday reveal
  shows its first and last place. A town's first week has no ranking. A town of one is
  ranked alone with no crown or cap. People at the bus stop are not ranked.
- **Ranking** button (a crown, left of History) opens the standings any day.
  Its **?** button opens ten cards on how the town works (including the locust staff and shop stock): your ward, BUX, Clean and Fed
  (every bar level, and what doing fine means), tomatoes, your home, welfare dogs, the ranking and crown, and the dunce cap.
- **Notice:** on the first open after the standing changes for you, a centered notice
  follows the daily check-in reward: you got the crown, you lost the crown (naming who is
  ahead), you got the dunce cap, or the dunce cap moved on. No push is sent.
- `town_standings` stores one standing per town per game day. The 10 minute tick calls
  `pn_decide_standings()`; residents read their town's latest with `pn_board()`.

## Billboard

The town sign is hidden on the original small block and appears after expansion. New markers unlock once the town expands beyond its original block, when a visible resident occupies home slot 5 or later (normally 5 people). This is enforced by the server. Already-owned markers remain usable if the town gets smaller.

The sign is a compact plaque mounted on a house's upper front wall, keeping the streets and residents clear. Tapping it opens the full message close-up.

A marker costs 3 BUX in the shop and goes into the buyer's private sack. After
buying, choose Use now or Later. Later and cancelling the message editor keep
the marker. Using a marker consumes one, replaces the town's current message
regardless of its author, and costs no extra BUX. Messages are plain text,
1 to 60 characters. Until a custom message exists, show "Welcome to [town name]"
in full (town names allow 40 characters, so the welcome fits the 60-character limit).

Purchases and uses share the account lock used by habits and tomatoes. Durable
actor-scoped receipts make retries safe, including after newer messages replace
the original. Inventory is server-owned and private, returned only in `me.signs`.
The client persists uncertain request IDs and exact payloads across reloads.
Migration08 preserves messages, balances, and original receipts without granting
inventory for already-used purchases. Older deployed clients retain their paid
3 BUX atomic buy-and-use RPC; retries still return their original receipt.

## Notifications (Web Push)

- When a drain takes a meter to 1 or to 0 (at the 3am boundary, delivered from 8am),
  once per transition:
  - The ward gets "You're hungry." (Fed 1), "You're starving." (Fed 0) and so on.
    Nobody else in the town is pinged about it (the town-wide digest was removed 2026-12-15).
  - Caretaker: "Derek is hungry. Please feed him." / "Derek is starving. Please feed
    him." / "Derek is stinky. Please clean him up." / "Derek pooped. Please clean him
    up." Use pronouns; if none, repeat the name.
  - A meter that stays at 0 does not ping again.
- Tomato: within about ten minutes (8am to 11pm), the person hit gets "Mira threw a tomato at
  you. You lost 1 Clean." and their caretaker gets "Mira threw a tomato at your ward Derek.
  Soap cleans it off." Nobody else is pinged.
- Locust swarm: everyone in the town except the sender hears once.
- Evening nudge (about 7pm) to anyone who hasn't logged today.
- Monday morning reveal: "New week! You're looking after Ana."
- Sunday evening: "Review your habits for next week."
- No duplicate sends (keep a notification log).

## Town and art

- Isometric pixel town (see `design/mockup-v9.html`): pannable diorama,
  one little building per member with the person's character standing in front,
  roads, trees, fountain, lamps, a bus stop for waiting people, construction
  lot for next Monday's arrivals. Grows to fit up to 14 homes. At night, light on the ground (street lamps, the car's lamps and the welfare dogs' sirens) is see-through: it tints whatever bare ground is there, brighter in the middle, and never covers people, lane markings or scenery.
- Characters in Softserve style (see `design/art-styles.html` style 4),
  facing the viewer, idle animation (blink, small hop). Stinky states animate
  as above. Calm animation: about 5 fps, whole-cell motion.
- Time of day follows the viewer's clock: sunrise (5 to 8am), day (8am to
  3pm), afternoon (3 to 7pm), night (7pm to 5am; lit windows, lamps, stars).
- Customizer: hairstyle (short, long, long side part, bob, wolf cut, bun,
  long curls, spiky, curly top, curly, afro, locs, braids, slick, bald, mohawk, short emo, short curls),
  facial hair (none, scruff, beard, mustache), hat (none, cap, beanie, cowboy,
  santa, football helmet, cat ears, hair bow, bear ears), hair color, skin tone, outfit
  (jacket, vertical stripe, horizontal stripe, hoodie, gym tank,
  basketball jersey, football jersey, crop top, bikini top, polka dot shirt). Bald, Clean shaven, and No hat lead their respective menus. Skin color comes first, hair color follows facial hair,
  and hat color follows hats. Top color and bottom color are independent. Bottoms are
  pants, shorts, a flared short skirt, a long skirt covering the feet, or tighty whities.
  Tighty whities stay white; selecting another bottom color opens the message
  "Tighty whities can only be white." Shoes are optional and have their own color.
  Hat, top, bottom, and shoe controls share the same ordered color palette. Changing a top preserves
  the chosen hat and bottoms. Existing saved looks retain their legacy defaults.
  Tapping the selected hat removes it. Backpacks are removed, including on previously saved looks. Option lists in `src/pixel/character.ts` are append
  only: their order is the saved-look encoding in install icon URLs. Mood and
  stink are not customizable.

## Sound and music

- Original chiptune made with the Web Audio API (no audio files from other
  games). Gentle background loop that changes with time of day; sound effects
  for tap, habit check (rising arpeggio), 1 BUX reward, meter raised (sparkle),
  stinky (low buzz), Monday reveal (short fanfare).
- Starts only after the first tap (iOS rule). Music and sounds toggles in
  settings, remembered per device. Keep volume low and calm.

## v1 scope

In: auth, profile + pronouns, habits, customizer, groups + invite + start,
waiting room + bus stop, weekly ring, logging, Clean and Fed meters + BUX, town, building
detail sheet, Monday reveal, Sunday review, push notifications, install guide,
sound + music, time of day, tomato shop. Out (later): outfit purchases, rest days, multiple groups,
leaving/removal flows beyond a simple "leave group" (takes effect Monday).

The shared app icon is the green-beanie character with a green striped shirt, cropped to the head and upper body on cream, for everyone. Installation does not encode a player’s look or health; legacy personalized icon URLs redirect to the shared assets.
