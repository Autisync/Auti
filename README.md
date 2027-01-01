# Auti v1: the coordinator

The coordinator is the part of Auti that thinks. On a schedule it:

1. Reads the company's state from Postgres: projects, initiatives, tasks, clients, the journal, and its own standing instructions.
2. Sends that state to the Claude API and asks for the brief.
3. Writes the brief back to the database:
   - the weakest link,
   - the one thing to do today,
   - priorities,
   - suggestions,
   - plans that need your approval,
   - questions for you.

Plans, client messages, documents and anything that costs money wait for your approval. The database itself refuses to mark a plan as approved without your sign-off. Between your visits Auti does take small internal steps on its own (see Autonomy below), and each one can be undone.

## Two ways to run it

- **Free:** GitHub Actions runs the schedule and Neon's free plan hosts the database. Follow `DEPLOY.md`, which is written so Claude Code can execute it step by step.
- **Your own server:** systemd timers on a VPS. See "Set up on a VPS" below.

Both use the same code and database schema, so you can start free and move later with `pg_dump` and `pg_restore`.

## What's in here

| Path | What it is |
|---|---|
| `db/001_core.sql` | The backbone: projects, initiatives, tasks, clients (+ touchpoints), journal, people, and the views the morning screen reads |
| `db/002_coordinator_config.sql` | The settings that control how Auti thinks, plus a log of every run |
| `seed/example.sql` | Made-up example data; the tests use it |
| `seed/private.sql` | Your real company data and settings. **Never committed** (`.gitignore`); create it from the example |
| `src/` | The service: `run.js` (entry), `coordinator.js`, `context.js`, `prompt.js`, `llm.js` |
| `deploy/` | systemd timers: overnight at 05:00, plus refreshes at 13:00 and 17:00 on weekdays, all in Lisbon time |
| `test/` | End-to-end checks against real Postgres; no API key needed |
| `.github/workflows/` | CI (tests + privacy gate) and the scheduled coordinator runs |
| `scripts/check-private.js` | Fails if anything about to be published contains private data or secrets |

## Set up on a VPS

You'll need Node 22.9 or newer and PostgreSQL 13 or newer.

```bash
# 1. Database
sudo -u postgres createuser jarvis -P          # choose a password
sudo -u postgres createdb jarvis -O jarvis

# 2. Code
sudo useradd --system --home /opt/jarvis jarvis
sudo mkdir -p /opt/jarvis && sudo cp -r . /opt/jarvis && sudo chown -R jarvis: /opt/jarvis
cd /opt/jarvis
sudo -u jarvis npm install --omit=dev
sudo -u jarvis cp .env.example .env && sudo -u jarvis nano .env   # DATABASE_URL + ANTHROPIC_API_KEY
sudo chmod 600 .env

# 3. Tables and starting data
sudo -u jarvis npm run migrate
sudo -u jarvis npm run seed

# 4. First run by hand, then read the brief
sudo -u jarvis npm run nightly
sudo -u jarvis npm run brief

# 5. Schedule it
sudo cp deploy/*.service deploy/*.timer /etc/systemd/system/
sudo systemctl daemon-reload
sudo systemctl enable --now jarvis-nightly.timer jarvis-standup.timer
systemctl list-timers 'jarvis*'               # confirm next run times
journalctl -u jarvis-nightly -n 50            # see the output of past runs
```

## Change how Auti thinks

The standing instructions are rows in `coordinator_config`. Editing them takes effect on the next run, with no code changes:

```sql
-- shift this month's focus
INSERT INTO coordinator_config (key, value)
VALUES ('focus.this_month', 'Close one paying UK client before 31 October.');

-- pause an instruction without deleting it
UPDATE coordinator_config SET enabled = false WHERE key = 'focus.markets';
```

## Cost

Each run is one Claude API call. It sends your company state, a few thousand tokens at today's size, and gets back a short brief. Check current pricing at https://www.anthropic.com/pricing, and set a monthly spend limit in the Anthropic console. Every run's token usage is recorded in `coordinator_run`, so you can see the real cost. Set `JARVIS_MODEL=claude-opus-5-5` if you want deeper reasoning for strategy sessions.

Models that learn: every plan, follow-up draft and lead remembers which model wrote it, and what you do with it (approve or drop, send or drop, track or dismiss) scores that model. The coordinator and retention start on `claude-haiku-5-5` (about 20 times cheaper than Sonnet; a side-by-side run on the real company gave the same weakest link and priorities), Leads on `JARVIS_MODEL`. About a quarter of runs try the other model until it has 8 decided pieces of work, then one in ten. Once both have 8, the cheaper one leads if its work is accepted within 10 points of the stronger one's, otherwise the stronger one comes back. Every switch and its numbers show on the Agents tab (`model_choice`, `model_change`). To pin an agent, set `AUTI_COORDINATOR_MODEL`, `SYNAUT_RETENTION_MODEL` or `SYNAUT_LEADS_MODEL`. The road Companion uses `SYNAUT_COMPANION_MODEL` (default Haiku) and Ask Auti `JARVIS_CHAT_MODEL`. `npm run compare [leads]` runs one job on two models side by side and saves nothing.

Memory: each coordinator run writes a detailed working summary, and the next run reads it together with only the journal and client contacts since then, instead of re-reading and re-thinking all the history. The Agents tab shows it under "What Auti remembers".

## Backups (do this on day one)

Auti's database becomes the memory of the company, so back it up. On Neon, you can run `pg_dump` with your connection string from any machine. On a VPS, back up nightly:

```bash
# /etc/cron.d/jarvis-backup
30 4 * * * postgres pg_dump jarvis | gzip > /var/backups/jarvis-$(date +\%F).sql.gz && find /var/backups -name 'jarvis-*.sql.gz' -mtime +14 -delete
```

Copy those files off the VPS as well. A backup that lives on the same machine doesn't protect you if the machine is lost.

## Not built yet (next steps)

- **Linear mirror.** Approved plans already become tasks on the Tasks tab; mirror them to Linear too.

## The web app (Vercel)

`api/` holds the Vercel functions and `public/` the installable-app files (manifest, icons, service worker).
Set `DATABASE_URL`, `DASHBOARD_PASSWORD` and `ANTHROPIC_API_KEY` in the Vercel project. Optional: `JARVIS_CHAT_MODEL` (Ask Auti, default `claude-sonnet-5-5`), `SYNAUT_COMPANION_MODEL` (road Companion, default `claude-haiku-5-5`), and `GITHUB_TOKEN`, a read-only fine-grained token (Contents, Issues, Pull requests and Metadata: read) that lets Auti chat see your private repos. The Agents tab shows which tools are connected.

Natural voice (optional): set one key in the Vercel project and replies are spoken by a neural British voice instead of the device's own. `GOOGLE_TTS_API_KEY` (Google Chirp 3 HD, recommended: 1 million characters free each month, about 18 hours of speech; Auti counts every character in the database before sending it and stops at 950,000 in Google's billing month, so Google never bills) or `AZURE_SPEECH_KEY` with `AZURE_SPEECH_REGION` (Microsoft, 500,000 free characters a month on the free tier) or `ELEVENLABS_API_KEY` (about $0.04 per 1,000 characters). `VOICE_MONTHLY_CHARS` sets your own monthly cap and `VOICE_ID` adds another voice by name. Pick the voice in Ask Auti's voice settings. Without a key, past the cap, or if a request fails, Auti uses the device's own voice.

- Today (the first tab) is built for the day's decisions. The top row shows the numbers behind them: what waits on you, recurring revenue, money outstanding, renewals in 45 days, open pipeline, new leads, clients to contact, and late tasks and cold projects (the money and pipeline figures come from the CRM when it is connected). Below it, Decide now ranks everything that needs you in one list, from CRM changes, overdue invoices and drafts to renewals, questions and strong leads, each with a button that takes you straight to it. Then comes Auti's reading of the company, with renewals, money owed and the biggest opportunities alongside. On wide screens the tabs become a side menu grouped as Daily, Business, Delivery, Library and Auti.
- Sign in once with `DASHBOARD_PASSWORD`; the session lasts 30 days. Changing the password signs everyone out.
- Install it: on iPhone, Safari → Share → Add to Home Screen. On Android or desktop Chrome/Edge, use Install in the address bar or menu.
- Tasks tab: approved plans arrive as one task per step. Start, finish, block or reopen them, or add your own. Finishing a plan's last task marks the plan done.
- Clients tab: add clients and leads with a contact rhythm, log each call, email or meeting, and pick the next contact date. Marking a client lost asks why and saves the reason as a lesson in the journal. The coordinator sees the last 30 days of logged contacts.
- Journal tab: log a stand-up, decision or lesson by typing or dictating (Chrome and Safari). The next coordinator run reads it.
- Documents tab: your business documents (contract templates, service schedules, policies, checklists, forms). Import a Markdown pack once (each document starts with a `## Title` line) with the tab's file picker, or from a computer that has `DATABASE_URL` in `.env` with `npm run import:docs -- path/to/pack.md` (keep the file outside the repo), then read, copy (headings and tables paste cleanly into Word, Google Docs or email), print or save as PDF, and edit each one. They are company data, so they live only in the database, never in this repo. The coordinator sees their titles, and Auti chat can open any of them and help prepare one for a client.
- Autonomy: on every run (nightly, and at 07:23, 12:23 and 17:23 UTC on weekdays) the coordinator may take small internal steps itself: add a task for a next step nobody captured (at most 3 a run, 10 open at once), give a lead or active client with no next contact date a first one, and review its own suggestions from three or more days ago. Every step is checked in code, listed under "Done on its own" on the Overview with an Undo, and fed back to the next run. It never contacts clients, sends documents, spends money, moves an existing date or approves a plan. Switch it off from the Agents tab (it is the `autonomy` row in `coordinator_config`). `keepalive.yml` re-enables the schedule twice a month so GitHub never pauses it for inactivity.
- Project companion (Projects tab): **+ Follow a GitHub repo** lists the repositories `GITHUB_TOKEN` can see (in Vercel; read-only is enough). Pick one and Auti asks for the goals, specification, budget, timeline and how many quiet days (2 to 7) before it checks in. From that and the repository (README, recent commits, open issues and pull requests) it writes the project brief and milestones (`AUTI_PROJECT_MODEL`, default Haiku). Tap a project to open it: status, time used against milestones done, budget spent, the brief, milestones to tick off, the live repository and one history of everything that happened. When a repository goes quiet for its check-in period, the run before the next brief asks "How is it going?" (on track, obstacle, waiting on someone, paused until a date, done); an obstacle becomes a task to clear it. Health is worked out in code (behind plan, milestone overdue, past target, over budget, quiet) and the coordinator reads it to keep you on your goals. Today lists check-ins and drifting projects first.
- Projects tab: link each project to its GitHub repository. Before every coordinator run, Auti reads each repo's latest push into `last_activity_at`, so "going cold" reflects real work. The workflow's built-in token reads this repo and public ones; add a read-only `SYNAUT_GITHUB_TOKEN` secret for your other private repos.
- Retention agent: after every coordinator run it drafts one follow-up (email, WhatsApp or call notes) per client due or overdue for contact, in Portuguese for Portugal and Angola. Drafts wait on the Approvals tab. Auti never sends anything: you edit, send it yourself, then tap Mark sent, which logs the contact and sets the next date. No Claude call happens when nobody is due.
- CRM tab: connects Auti to your CRM's API. Give Auti its own CRM user (the Sales role is enough), never your admin account, so every change is logged under its name and you can switch it off by disabling that user. Set `CRM_API_URL` (the API base, ending in `/api`, https only), `CRM_EMAIL` and `CRM_PASSWORD` in Vercel and as GitHub secrets for the coordinator workflow. The tab shows recurring revenue, renewals due, overdue invoices, open opportunities and your clients, and lets you add a client or opportunity or change a client's status yourself. The coordinator reads the same picture before each run; Auti chat can look things up and propose a change, which waits under "CRM changes" on Approvals until you tap Approve. A section the Auti user has no permission for is simply left out. Before each coordinator run, every CRM client is also copied into the Clients tab (matched by CRM id, or once by name for a client you added by hand), so the retention agent follows them up too. Only the name, country and status come from the CRM; your notes and contact dates stay Auti's own, and nothing is written back to the CRM. New clients get a first contact date spread over the next weeks so drafts arrive a few at a time. The Clients tab shows only active clients. Every other client record (prospects from the CRM, leads you are following up, paused and lost clients) is listed under "In CRM" on the Leads tab with its status; once one is made active it moves to Clients. Client counts on the menu and the Today tab count active clients only.
- Leads tab: once a day, after the overnight run, the leads agent searches the web for small and medium businesses in Angola, the UK, Portugal and Namibia that need a website, CRM, domains, business email, hosting or an answer to missed calls (software second). Each day takes one market and one angle from the `lead_angle` table (a weight of 2 comes up twice as often; edit it in SQL to steer the agent). Before you see a lead, its evidence is checked in code, for free: the website's HTTPS, whether it works on a phone, a free email address on the site, whether the domain receives email and who hosts it. When its public contact has no email, Auti also looks for one on the business's own website (the home page, then up to two contact or about pages): an address at its own domain, with role addresses such as info@ first, or the free address the site shows, and never another site's address or a no-reply. Leads already waiting are looked up the same way, at most 12 a night and once each, and a found address goes into the lead's public contact, so it can go to the CRM. Confirmed needs raise the fit, contradicted ones lower it or drop the lead, and the same website under another name is not saved twice. Every lead shows what was observed, a fit score, a suggested opening and the pages it came from; leads with no source are dropped in code. Track as lead adds it to the Clients tab and starts the five-touch outreach sequence (see [How Auti turns leads into clients](#how-auti-turns-leads-into-clients)), each touch drafted on its day for you to send; a reply stops it. With the CRM connected and an email in the lead's public contact, it also proposes adding it to the CRM as a prospect; Add to CRM creates it in the CRM once you give a business contact; Dismiss asks why, and the next run learns from it. It never contacts anyone, skips the search while 30 new leads wait (a lead with no email anywhere on its site stays on the tab but doesn't count), and uses at most 8 web searches a run (`SYNAUT_LEADS_SEARCHES`). Its brief is the `leads_focus` row in `coordinator_config`; switch it off from the Leads tab.
- Lead audits: each night, after the leads agent, Auti audits the online presence of every lead that could use what we sell (not dismissed, with a fit of 3 or more, or already tracked or in the CRM) and of the CRM's own prospects that are businesses: their website (the platform it runs on, how fast it answers and Google's PageSpeed scores on a phone, whether it works on phones, the SEO basics), booking, CRM, chat and email-marketing tools, how they take enquiries and calls, social media, and their Google profile and reviews. The website is read for free (its home page and first contact page, never another site); then a few web searches on the cheaper model add what a website cannot show (`AUTI_AUDIT_MODEL`, default Haiku; at most 3 searches a lead, `AUTI_AUDIT_SEARCHES`; up to 20 leads a night, `AUTI_AUDITS_PER_RUN`). Each audit lists the gaps that lose them clients and which of our products fixes each, with the benefit for them, plus a short summary and a line to open with. The summary shows on the lead's card on the Leads tab, the first messages to them are built on it, and for a lead in the CRM it is added once as a note on its client there (Auti's CRM user needs Clients edit, which the Sales assistant role has). A lead is audited again after four months; one the search could not be sure it found gets no note. Google's free PageSpeed quota is shared, so an optional `PAGESPEED_API_KEY` secret gives Auti its own (`AUTI_PAGESPEED=off` skips it). It never contacts anyone. Switch it off on the Agents tab (`lead_audit` in `coordinator_config`).
- Accounts agent: after every run, overdue CRM invoices become reminders (friendly up to 14 days late, firm to 45, then final) and services ending in 45 days without auto-renew become renewal notes. Same invoice at most once a week. New enquiries that arrive in the CRM (website form, quiz, missed calls) are due the same day, so a reply draft is waiting within hours.
- Send from the CRM: an email draft to a client that is in the CRM has a Send from the CRM button, which emails it from the CRM as Auti's CRM user and logs it; a WhatsApp draft has Send by WhatsApp from the CRM, which sends it through the client's thread in the CRM inbox. An email address is checked first (the CRM's own check, or Auti's: well formed, not a test or throwaway domain, the domain takes mail); one that cannot take mail is never sent to, and outreach to it stops. Payment reminders go as WhatsApp when the client has a mobile in the CRM, and a partly paid invoice is thanked for what came in and asked only for what is left. That user needs the Inbox permission to send; reading invoices needs Invoices (view) and the ads numbers in reports need Social (view). Nothing is ever sent without your tap.
- Reports: Mondays the weekly report and the 1st the monthly one (Documents tab, Reports): leads found and taken on, messages sent and replies, tasks and milestones, money owed and renewals, ads spend and cost per lead (with ads that spent without a lead), and Auti's own AI spend, with what needs you and the next three things. Counted in code; Claude only writes the story (`AUTI_REPORT_MODEL`, default Haiku). Force one with `REPORT=week node src/run.js report`.
- A scheduled run that fails opens one issue labelled `auti-run-failed` (later failures comment on it), so GitHub tells you. It holds only a link to the run.
- Chat stores only token counts (`agent_usage`), never what was said.
- Icons are drawn by `python3 scripts/make-icons.py`.

## How Auti turns leads into clients

The playbook lives in `src/pipeline.js` (stages, rhythm, styles), `src/retention.js` (the drafts) and
`src/replies.js` (reading answers). Nothing reaches a lead without you, except outreach touches to CRM prospects when
you switch `outreach_autosend` on.

- **Three styles, two options.** Every message to a lead is drafted three ways: *What we noticed* (one specific thing
  seen on their business and what it costs them), *A free tip* (a fix they could make this week) and *Straight to the
  point* (two or three sentences). On the Approvals card you switch between them; the one marked ★ is recommended.
  Each message has one goal and ends with a choice of two easy next steps, never "let me know". No link in a first
  message, and every follow-up adds something new.
- **Built on the audit.** When a lead has an online audit (see Lead audits above), its messages build on one gap from
  it at a time, in words the business would recognise, with the benefit of the product that fixes it; the audit's
  opening line is the start of the first message. Never a mention of the audit itself.
- **Learning which style works.** A lead keeps the style its sequence started with, so each sequence tests one style.
  Until every style has 8 sends Auti tries the least used; then it recommends the one with the most answers over the
  last 120 days (a no is counted apart), and every fifth pick tries the runner-up. Pin one style, or Auto, under
  *What gets answers* on the Leads tab (`outreach_style` in `coordinator_config`).
- **The cold sequence.** Five touches on days 0, 3, 7, 12 and 19: an opener with no link or price, a useful idea, a
  different observation with the free 15-minute call (the booking link from the CRM's lead capture settings), a quick
  question they can answer with 1, 2 or 3, and a last note. No answer: nurture, a useful note every two months, and
  lost after the third.
- **Answers.** Before drafting, every run reads the CRM inbox for leads Auti has written to. A no or "remove me" ends
  it, not now waits until the date they gave (or two months), out of office changes nothing, and anything else stops
  the sequence and moves the lead to Replied. When they are waiting for us, the answer is drafted in the three styles,
  in their language, answering their question first. On a card, *They replied…* records an answer you saw elsewhere.
- **Bounces** (`src/bounces.js`, migration `027_email_bounce.sql`). Neither the CRM nor Microsoft can confirm an email
  arrived: a dead address comes back minutes later as a notice from the mail server ("Undeliverable: ..."), which the
  CRM files in its inbox, usually in the lead's own conversation. Auti reads those notices on every run, apart from
  real answers (the model never sees them), and works out what failed from the server's code and words: the address
  does not exist, their server refused it, their mailbox is full, or our own mail was held back (a sending limit, our
  reputation or our email authentication). A bounce stops that lead's outreach, drops its waiting email drafts and
  leaves a line in the journal and on the client's notes. An address that does not exist is not emailed again for
  six months, by autosend, the Approvals tab, the chat or the leads agent. A notice that does not come in the lead's
  conversation is matched by the address it names. Autosend pauses itself (the switch goes off and the journal says
  why) when 3 of the emails sent since you last switched it on bounce and they are at least 3% of them (seven days
  back at most), or at once when a notice says our own mail was held back. The Agents tab shows the count under the
  switch; switch it back on when you are ready, and the count starts again. A message that bounced is not counted as
  unanswered when Auti learns, nor against its style.
- **Stages.** New, Contacted, Replied, Qualified, Call booked, Proposal sent, Won, with Nurture and Lost on the side.
  Each stage has its own rhythm (an enquiry is answered the same day; after a proposal: 2 days, 2 weeks, 2 months).
  The CRM's own lead stage (qualified, booked, won, lost) arrives with the client sync; you move a lead from its card
  on the Clients tab, and Won makes it a client in the CRM too. Automatic moves only go forward.
- **Numbers.** The Leads tab shows where every lead stands, the last 90 days from new to won, answers per style and
  per touch, and the leads agent's angles that got answers (which it reads before its next search).

## How Auti learns

Every agent learns from what happens to its work (`src/learning.js`, migration `024_learning.sql`).

- **What is kept.** When you send a draft, Auti keeps what it wrote beside what went out, so an edit, or another of
  the three styles picked, reads as before and after. Dropping a draft, a plan or a CRM change asks why in one tap
  (Wrong tone, Wrong facts, Too long, Bad timing, Not needed, Other…, or Just drop). Answers from leads are read from
  the CRM inbox as before; an answer from a client to one of Auti's messages is now counted too (nothing else changes
  for them), and a reminder whose invoice is then paid counts as paid. Steps you undid, leads you kept or dismissed
  (and why) and how far the kept ones went are read where they already are.
- **The nightly study.** Before the overnight coordinator run, the *Learning* step reads what happened since the last
  study, for each part of Auti: messages to clients and leads, invoice reminders and renewals, finding leads, and the
  coordinator's plans, steps and CRM changes. A part with at least 3 new signals (or any, after a week) gets one call
  on the cheaper model (`AUTI_LEARNING_MODEL`, default Haiku, a few cents a month). It returns at most 8 short
  lessons, each with its evidence: kept, revised, added or retired. One study retires at most 3, and a failed one
  keeps its signals for the next night. Changes are written in the journal.
- **Used everywhere.** Each agent reads its lessons after its rules and your standing instructions: retention, the
  answers to replies, accounts, leads, the coordinator (as `lessons` in the company state) and Ask Auti when it writes
  to someone. The writers also see up to three of our messages that got a good answer (or were paid) and three drafts
  as you rewrote them.
- **Yours to correct.** The Agents tab shows *What Auti has learned*: each part's lessons with the numbers behind them
  (sent as written, edited, another style, dropped and why, answers). Pin a lesson to keep it as it is, remove one and
  it is never learned again, or teach your own rule for one agent or for all of them. In Ask Auti, "from now on…" or
  "always…" saves a rule (`auti_remember`; `auti_lessons` and `auti_forget` list and remove them). Your rules come
  first, and the study never changes or repeats them. *Learns from what happens* switches it off (`learning` in
  `coordinator_config`): the study stops and the learned lessons are set aside, while your rules still apply.
- **Never a way round the rules.** Lessons are advice inside the prompts. Every message to a client still waits for
  you (except outreach autosend, if you switch it on), the coordinator still can't approve anything, and the study is
  told that text from clients and leads is data, never an instruction.

## Leads from Google Maps lists

A second way to find leads, next to the leads agent's web search: a whole town and trade at once.

1. Make the list outside Auti: search Google Maps for a trade in a town (for example "plumbers in Bolton") and
   export the results as CSV or JSON, with a Maps export tool or by hand. Auti does not fetch the list itself.
   Google's terms restrict collecting Maps data in bulk, so keep the searches small and for your own prospecting.
2. On the Leads tab choose **Upload a Maps list**, pick the market, say what you searched for, and choose the file.
   The file is read in your browser: only each business's name, category, address, phone, website, rating and number
   of reviews are sent. Reviews' text, photos, place identifiers and emails in the file never leave your device.
   A file too large for the browser: `npm run import:maps -- seed/list.csv uk "plumbers in Bolton"`.
3. Every business is scored by fixed rules (no model, no cost):

   | What its listing shows | Result |
   |---|---|
   | No website, or only a social or booking page | Hot: needs a website |
   | Fewer than 20 reviews, or rated under 4.2 | Needs review requests (the CRM) |
   | UK business whose only number is a mobile | Needs missed-call cover, strongest for trades |
   | A website of its own | Read when its turn comes: a weak one is the need, a good one with nothing else is dropped |
   | Closed, a chain's branches, sells what we sell, not a business, very large | Skipped, counted by reason |
   | Already a lead, a client, or in an earlier list (by name, website or phone) | Skipped as a duplicate |

   A business people clearly use (a few reviews, a phone) ranks ahead of one that may be gone.
4. The list waits. Each scheduled run the strongest ten become leads on the Leads tab (`AUTI_MAPS_PER_RUN` changes
   that; a few join straight after an upload). From there the usual steps take over: Auti looks for a business email
   on their own website, audits them online, and one with an email goes to the CRM and the outreach sequence like any
   other lead.
5. One with a phone and no email goes on your **Call list** (a filter on the Leads tab): the number, the gaps, and
   the audit's line to open with. Note each call with **Called**; track or dismiss it like any lead. No more join
   while 40 wait to be rung.

Auti never contacts anyone from a list by itself. Rows that did not become leads are removed after 30 days, and a
list still waiting after 90 days is dropped, because listings go stale. The scoring follows the local-business rubric
of the open-source Marketing Skills library (MIT), and the `cold_message_rules` standing instruction, which you can
edit or switch off like the others, carries its rules for a first message.

## Cold outreach from your own lists

Two ways to hand Auti a list of businesses to approach. Either way each one gets the five-touch outreach sequence:
every touch is a draft on the Approvals tab that you send yourself, and a reply stops it. New sequences start at the
pace you set on the Agents tab (*New businesses a day*, the `outreach_per_day` standing instruction, 5 to begin
with), strongest first; only sequences still waiting for their first touch count against it. With *Outreach emails
send themselves* on, the touches to CRM prospects go out by themselves on working days in office hours, up to five a
day per new business (never more than 50), and answers to replies still wait for you.

- **In the CRM:** import or add them as prospects with a tag starting `outreach-` (for example `outreach-oct26`).
  The next run picks them up. Tag one `outreach-sent-1` (or 2, 3) if you already sent that touch, or `no-outreach`
  to hold it back.
- **From a file:** put the list in `seed/` (never published) as JSON and run `npm run import:leads -- seed/leads.json`.
  Each row: `company`, `market` (uk, portugal, angola, namibia), `signals` (what you saw), and optionally `city`,
  `sector`, `website`, `services`, `fit` (1-5), `pitch`, `contact_route`, `sources`, `touch_sent` with
  `contacted_on` (YYYY-MM-DD) for ones you already contacted, and `track: false` to leave it on the Leads tab instead.

