# Application tracker

A job application board with Claude-tailored cover letters (English or German), a live A4 preview and PDF export.

- Board: Interested → Preparing → Applied → Interview → Offer → Closed, with deadline and follow-up reminders.
- Paste a job ad → Claude reads it (company, role, contact, deadline, requirements), or finds it online.
- "Write tailored letter" uses only the facts in your CV and follows your own base letter; it shortens itself to fit one page.
- Keyword check: the ad's key terms in its own wording, which ones your letter covers (live as you edit), which your CV supports (one click to work them in), and which your CV doesn't show (never added for you).
- Export the letter as a PDF and copy a matching email.

Everything you enter stays in your own browser (localStorage). Use "Download backup" under *Your details* to keep a copy or move computers.

## Using it

1. Open the site and go to **Your details**.
2. Fill in your name and contact details, your CV facts, and a base cover letter (optional, but letters sound more like you with one). Upload a signature PNG if you like.
3. Enter the **passcode** you were given.
4. Add a job, paste the ad, click **Read the ad**, then **Write tailored letter**.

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

## Credits

- [pdf-lib](https://github.com/Hopding/pdf-lib) and [@pdf-lib/fontkit](https://github.com/Hopding/fontkit) (MIT), in `vendor/`.
- [Instrument Sans](https://github.com/Instrument/instrument-sans) (SIL Open Font License 1.1), in `fonts/`.
