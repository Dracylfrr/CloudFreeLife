# Plan: selling paid content through the Microsoft Store

Status: **plan only, nothing built.** Written 2026-11-27. Facts about Microsoft's rules were read from Microsoft's own pages
that day and can change; the ones marked (check) must be confirmed in Partner Center before relying on them.

## Where things stand today

- Paid packs are encrypted `.dreampack` files published on the public releases page. A signed `.dreamlicense` file holds the
  keys and opens only the packs it names (see `docs/PREMIUM_CONTENT.md`). The app holds no secrets.
- Free recordings are `voices_<voice>` releases (see `docs/VOICEPACKS.md`). Recordings of paid stories are planned as locked
  files that use the same key as their story pack.
- Updates come from the app's own updater, using the release assets `Cloud-Freelife_<v>_x64-setup.exe` and
  `cloud-freelife-release.json`.

## The two ways to sell

| | A. Sell outside the Store, email a license | B. Sell through the Microsoft Store |
|---|---|---|
| Works with today's app | yes, no new code | needs a Store build and new code |
| Who takes payment | a shop site (Gumroad, itch.io, Lemon Squeezy...) | Microsoft |
| How the buyer gets content | the shop emails a `.dreamlicense`; you make it with `dlc.mjs license` | the app asks the Store whether the pack is owned |
| Handing out keys | you, by hand at first | needs a small online service, or content hosted by the Store |
| Reach | people who find the shop page | people browsing the Store |

Recommendation: **start with A** (nothing to build, works now), then do B as its own version once there are buyers asking for it.
(check) Microsoft's current rules on selling content outside the Store from inside a Store app.

## Plan for B (Microsoft Store)

### 1. Account
- Make a Partner Center developer account (an individual account is enough). Microsoft announced individual registration is
  free (2025); older pages still show a one-time fee of about $19, which depends on how you sign up. (check)
- Reserve the app name. The name shown to people is Project D.R.E.A.M: Cloud Sonata; internal file names stay Cloud-Freelife.

### 2. Package
- Microsoft prefers **MSIX**; an ordinary EXE/MSI installer is also accepted, but it must be signed by you with a paid code
  signing certificate and carry an offline WebView2 installer. MSIX is signed by the Store.
- Tauri only builds EXE/MSI. Wrap the build in MSIX with Microsoft's `winapp` tool (guide: learn.microsoft.com, "winapp CLI -
  Tauri"). Purchases through the Store only work reliably from an MSIX package, because that gives the app a package identity.
- Make a **Store build** that differs from the GitHub build: no self-updater (the Store updates the app), a different update
  line in About/Updates, and the same data folder so a person's saved work carries over.

### 3. Paid items
- Create one durable add-on (one-time purchase) in Partner Center for each paid pack: `lantern_lane`, `cozy_collection`,
  `hero_adventures`. Use the same ids as the pack ids so the app can map one to the other.
- In the app, ask the Store which add-ons the person owns (`Windows.Services.Store.StoreContext`). A community crate,
  `tauri-plugin-iap`, wraps this; otherwise a few lines of native code using the `windows` crate. A known snag: an add-on not
  yet published or not tied to the package shows as not purchased; test with a Store test account.

### 4. Turning a purchase into content (the real work)
A Store purchase proves ownership but gives no key, and a key must not be placed inside the app. Pick one:
- **B1: a tiny online service.** The app sends the Store's proof of purchase; the service checks it with Microsoft and returns a
  signed license for that pack. Needs hosting (a serverless function is enough) and the signing key kept there. Costs money
  and has to be kept running.
- **B2: content hosted by the Store.** Ship the paid stories as Store-delivered content, unlocked by the purchase, with no keys.
  No server, but it replaces today's encrypted-pack download and license route for Store buyers, and recordings would ship the
  same way.
- Either way the existing license route stays for people who buy outside the Store (option A).

### 5. Review and listing
- Age rating, privacy policy page (the app collects nothing and runs offline; say so), screenshots, a short description, and the
  price of each add-on.
- Submit; Microsoft reviews it, which can take a few days. Fix anything they flag and resubmit.

## Build order

1. Option A first: pick a shop, make the product pages, make the first license by hand with `dlc.mjs`. (No code.)
2. Finish the paid stories and the recordings of them (plan in `docs/VOICEPACKS.md`).
3. Store build + MSIX wrapping + Partner Center account, free base app only. Test it as a free app.
4. Add-ons and the ownership check, then B1 or B2.

## Decisions still open

- Shop site for option A.
- B1 (small online service) or B2 (Store-hosted content).
- Prices per pack, and whether to offer a bundle.
