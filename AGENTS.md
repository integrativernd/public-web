# Agent notes

Read `README.md` first — it documents deploying, the infrastructure, and the DNS
layout. This file records only the things that are easy to get wrong.

## Deploying

`npm run deploy` (wraps `cf deploy`). Nothing else is required; the custom domain
binding is permanent and needs no DNS step.

## This is a `cf` project, not a Wrangler project

`cloudflare.config.ts` exists, so use the `cf` CLI. Do **not** add a
`wrangler.jsonc`/`wrangler.toml`, and do not run `wrangler deploy`. The
`wrangler.config.ts` present here is generated config that `cf` uses when it
delegates the build — it is not a Wrangler project file.

Product documentation often shows only Wrangler commands. Translate them to `cf`
(`cf cli search "<task>"`) rather than running them.

## Verify the account before deploying

```sh
cf auth whoami     # expect the personal account, not Serspace Labs
```

`cf auth login` overwrites the `default` profile, so a login for a different
Cloudflare account silently redirects deploys. There is a second account
(Serspace Labs) in play on this machine.

## Do not touch the email records

Seven DNS records at the apex serve ProtonMail for `info@integrativernd.com`:
2 MX, 2 TXT (SPF + verification), 3 DKIM CNAMEs. They must stay, and the DKIM
CNAMEs must stay unproxied. Nothing about deploying the site requires changing
DNS — if a task seems to, stop and confirm.

Cloudflare is authoritative for the zone. Namecheap holds the registration only;
edits made in the Namecheap DNS panel have no effect.

## The www redirect lives in Cloudflare, not in this repo

A Single Redirect rule in the `http_request_dynamic_redirect` phase. Changing
`www` behavior means editing that ruleset, not the site code. See `README.md` for ids.

## Verifying a deploy actually took effect

Response headers do **not** distinguish Cloudflare from the old DigitalOcean
origin — DigitalOcean App Platform also sits behind Cloudflare, so both return
`server: cloudflare` and a `cf-ray`. To prove which origin served a request,
compare content that exists on only one of them.

The edge may serve stale CSS/JS for a few seconds after deploying. Append
`?v=$RANDOM` to bust the cache key when verifying.

## Content constraints

- Written in the first person plural ("we"). No first-person singular.
- No "X, not Y" antithesis constructions in headings — state positions directly.
- No named employers or personal profile links; the practice is the subject.
- Claims about experience should be traceable to real work. Do not invent clients,
  testimonials, metrics, or collaborator names.

## Accessibility is a requirement, not a nicety

Every text/background pair meets WCAG AA (4.5:1). Re-check contrast after any
color-token change. Keep `prefers-reduced-motion` and `prefers-contrast` support,
the skip link, the `aria-labelledby` on each section, and `aria-hidden` on the canvas.
Also keep the `forced-colors` and `prefers-reduced-transparency` blocks, `role="list"`
on the two `list-style: none` lists, and `tabindex="-1"` on `<main>`.

Three invariants are easy to break by accident:

- **`--border` and `--border-soft` are decorative only.** Anything that draws the
  boundary of an interactive control uses `--border-strong`, which is the only
  border token that clears 3:1 (WCAG 1.4.11).
- **The hero canvas's CSS `opacity: 0.15` is a contrast guarantee, not styling.**
  It caps the brightest pixel the animation can produce, so overlapping nodes can
  never pull hero text below AA. The alphas in `main.js` are relative to it. Above
  1024px a mask raises the opacity to 0.45 only past the text column — that band is
  sized around `--hero-col`, so widening the hero text means re-checking the mask.
- **The pause control is required by WCAG 2.2.2**, not optional polish. The
  animation starts on its own and runs indefinitely; honoring
  `prefers-reduced-motion` alone does not satisfy that criterion.

Nothing in the nav may be hidden at narrow widths — the links wrap instead.

## Before deploying, validate

No duplicate `id`s, every `href="#…"` resolves to an existing `id`, tags balanced,
JSON-LD parses, CSS braces balanced. Also prune dead CSS rules and dead selectors
in `main.js`'s reveal observer when removing markup.
