# Application tracker

A job application board with Claude-tailored cover letters (English or German), a live A4 preview and PDF export.

- Board: Interested → Preparing → Applied → Interview → Offer → Closed, with deadline and follow-up reminders.
- Paste a job ad → Claude reads it (company, role, contact, deadline, requirements), or finds it online.
- No open job? Choose **No open job**, add the company website and the area: Claude reads the site and writes a speculative application (Initiativbewerbung).
- "Write tailored letter" uses only the facts in your CV and follows your own base letter; it shortens itself to fit one page.
- Keyword check: the ad's key terms in its own wording, which ones your letter covers (live as you edit), which your CV supports (one click to work them in), and which your CV doesn't show (never added for you).
- "Tailor my CV" rewords and reorders your CV to match the ad. Every change needs a quote from your own CV as proof, new numbers and unsupported keywords are blocked in code, and nothing is exported until you accept or reject each change.
- Score per application (0–100) with checkpoints for profile, letter and CV: shows what to improve next. It measures the match with the ad, not the chance of being hired.
- Export the letter and the CV as PDFs and copy a matching email.

Everything you enter stays in your own browser (localStorage). Use "Download backup" under *Your details* to keep a copy or move computers.

## Using it

1. Open the site and enter the **passcode** you were given. The browser remembers it until you log out. Then go to **Your details**.
2. Fill in your name and contact details, your CV facts, and a base cover letter (optional, but letters sound more like you with one). Upload a signature PNG if you like.
3. Under **CV to export**, paste the CV as it should appear on the page (or leave it empty to use the CV facts) and upload a photo if you want one.
4. Add a job and follow the four steps: paste the ad and click **Read ad & write my letter**, check the letter, click **Tailor my CV**, then send. With only a link, the same button looks for the ad online first. For a company without an open job, switch to **No open job** and give its website and your area instead.

## How Claude is reached

The page never holds an API key. Requests go to a small Cloudflare Worker (`worker/`) that keeps the owner's Anthropic API key as a secret, checks the passcode, and only accepts calls from this site.

### Deploy the worker (owner, once)

```sh
cd worker
npm install
npx wrangler login                          # Cloudflare account
npx wrangler secret put ANTHROPIC_API_KEY   # paste your Anthropic API key when asked
npx wrangler secret put PASSCODE            # the passcode you give to friends
npx wrangler deploy                         # prints https://application-tracker-proxy.<you>.workers.dev
```

Put the printed URL in `config.js` (`proxyUrl`) and push. Wrangler needs Node.js 22.19 or newer.

Change the passcode any time with `npx wrangler secret put PASSCODE`. Set a monthly spend limit in the Anthropic Console to cap costs.

### Starting details for new users (optional)

After the right passcode, a browser without any details gets the ones you stored in the worker. **Everyone with the passcode can see them**, so pick a long passcode. They are kept in Cloudflare KV, never in this public repo.

```sh
cd worker
node make-defaults.mjs ~/Downloads/<backup>.json ~/defaults-profile.json   # from "Download backup"; leaves out applications
npx wrangler deploy                                                       # needs the DEFAULTS storage from wrangler.toml (wrangler kv namespace create)
npx wrangler kv key put --binding DEFAULTS --remote profile --path ~/defaults-profile.json
```

The same storage keeps the mini game's scoreboard (`score:<name>`: name, best score, date). Remove a player with `npx wrangler kv key delete --binding DEFAULTS --remote "score:<name in lower case>"`.

## Credits

- [pdf-lib](https://github.com/Hopding/pdf-lib) and [@pdf-lib/fontkit](https://github.com/Hopding/fontkit) (MIT), in `vendor/`.
- [Instrument Sans](https://github.com/Instrument/instrument-sans) (SIL Open Font License 1.1), and [Tinos](https://fonts.google.com/specimen/Tinos) (SIL Open Font License 1.1), in `fonts/`.
