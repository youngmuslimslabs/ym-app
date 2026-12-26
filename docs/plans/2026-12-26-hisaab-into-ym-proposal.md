# Proposal: bring Hisaab into the YM app

## Idea

Hisaab feels like it should be part of the YM app in the long term - one place for YM leadership

First - want your thoughts on this idea in the first place.

My thought is that we should aim to get something in front of people soon, and optimize for that. Feedback from real users, I think is the most important thing. 

## Context

| | YM app | Hisaab |
|---|---|---|
| Frontend | Next.js | Static site |
| Server code | Next.js on Netlify | Netlify functions |
| Data | Supabase Postgres | Netlify Blobs |
| Login | Supabase Auth with Google | Emailed codes |
| Domain | app.youngmuslims.com | hisaab.finance |

## Options

| Option | What the user sees | How it works | Work | Limit |
|---|---|---|---|---|
| **A. Connect** | A menu link to Hisaab, already signed in | The YM server makes a short-lived signed token. Hisaab checks it and sets its own session cookie. | Small. One new endpoint on each side. | The two apps still look different. |
| **B. Embed** | Hisaab inside the YM app shell | Option A, plus an iframe. Hisaab moves to a `youngmuslims.com` subdomain, because Safari and Firefox block cookies from a different site in an iframe. Also needs frame headers, the token passed by `postMessage`, and code for deep links, the back button, and mobile height. | Small to medium | Two designs in one window. |
| **C. Absorb** | Hisaab screens rebuilt in the YM app | One screen at a time, most-used screens first. Each new screen can call the Hisaab functions at first, so the first one can ship early. Other screens stay on Hisaab until they move. | Large in total, but each step is small. | Two systems to maintain during the change. |

## Related project: shared auth and data

- Move Hisaab data from Netlify Blobs to Supabase Postgres, and use Supabase Auth for login.
- Users see no change.
- **Gain:** transactions, row-level security, backups, and one account system.
- Can run at the same time as any option. Option C needs it before the last screens move.

## A possible sequence

Maybe we start with Option A now, so people get one login right away and we can start hearing feedback. Then we slowly start rebuilding Hisaab into the app, one screen at a time, and let the feedback tell us which screens to do first. Somewhere along the way we move the data and login over to Supabase. Once everything has moved over, we retire hisaab.finance.

## Questions / assumptions to validate

1. Assumption (pls validate): Hisaab is for YM leadership so all of it sits behind a `@youngmuslims.com` account.
   - The YM app already applies this rule, so Hisaab would basically get roles for free (which I think you were trying to solve for)
2. Does a person without a YM account ever need to access any of this content? Can we assume this is all only for YM leadership? 
3. Any other thoughts or ideas here?
