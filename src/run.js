// Entry point for the scheduler:  node src/run.js nightly|standup|learn|retention|accounts|leads|audit|report|daily|import-leads <file>|import-maps <file> <market> <search>|import-docs <file>
// In CI (GitHub Actions) logs can be public, so the brief's content is never
// printed there; only counts. Read the brief with `npm run brief` instead.
import { connect } from './db.js';
import { claudeBrain, claudeResearcher } from './llm.js';
import { runCoordinator } from './coordinator.js';
import { syncGithub } from './github.js';
import { runRetention } from './retention.js';
import { findMissingEmails, focusByChoice, leadAngles, runLeads } from './leads.js';
import { crmClient, crmConfigured, crmSnapshot, syncCrmClients } from './crm.js';
import { chooseModel, agentModels, secondModel, keyRefused, KEY_REFUSED } from './models.js';
import { askCheckins } from './projects.js';
import { runAccounts } from './accounts.js';
import { runReport, reportsDue } from './reports.js';
import { CHEAP } from './models.js';
import { postDailyReport } from './daily.js';
import { importLeads, autoSendOutreach, leadsToCrm, officeHours } from './outreach.js';
import { importPack } from './documents.js';
import { readReplies } from './replies.js';
import { bookingLinkFrom } from './pipeline.js';
import { recordPayments, runLearning } from './learning.js';
import { runAudits } from './audit.js';
import { promoteListings, readListing, saveListing, BATCH_MAX } from './maps.js';
import fs from 'node:fs';

const mode = process.argv[2] || 'nightly';
const quiet = process.env.CI === 'true' || process.env.JARVIS_QUIET === '1';
const db = connect();

// Each agent's model is learned from what the owner does with its work (src/models.js). If a run fails
// outright it is repeated once (models.secondModel says on which model), so the owner still gets the work:
// before, a trial of the stronger model that failed took the whole run down with it, and every step after it.
async function withModel(agent, make, work) {
  const pick = await chooseModel(db, agent);
  console.log(`${agent}: ${pick.model} (${pick.reason})`);
  try {
    return await work(make(pick.model));
  } catch (err) {
    if (keyRefused(err)) throw new Error(KEY_REFUSED);
    const next = secondModel(pick, agentModels(agent).strong);
    console.error(`${agent}: ${pick.model} failed (${err.message}); running again on ${next}`);
    return work(make(next));
  }
}

async function coordinator() {
  // Fresh project activity first. Only counts are printed: repository names can be private.
  try {
    const gh = await syncGithub(db);
    if (gh.checked || gh.failed) console.log(`github: checked=${gh.checked} updated=${gh.updated} failed=${gh.failed}`);
  } catch (err) {
    console.error(`github sync skipped: ${err.message}`);
  }
  // Projects that went quiet for their check-in period get a question for the owner. Counts only in the log.
  try {
    const c = await askCheckins(db);
    if (c.asked) console.log(`projects: asked ${c.asked} check-in(s)`);
  } catch (err) {
    console.error(`project check-ins skipped: ${err.message}`);
  }
  // The CRM is read before thinking. A failure never blocks the run; only whether it worked is printed, never data.
  let crm = null;
  if (crmConfigured()) {
    try {
      // No function time limit on a scheduled run: the delivery reads may take their time.
      crm = await crmSnapshot(crmClient(), { deliveryBudgetMs: 60000 });
      // The part names (overdue, onboarding, ...) say where to look; the CRM's error text stays out of public logs.
      const missing = crm.unavailable.map((u) => u.split(':')[0]);
      console.log(`crm: read, ${missing.length} part(s) unavailable${missing.length ? ` (${missing.join(', ')})` : ''}`);
    } catch (err) {
      console.error(`crm skipped: ${err.message}`);
    }
    // Then copy the CRM's clients into Auti's own list, so the Clients tab and the retention agent see them.
    try {
      const sync = await syncCrmClients(db, crmClient());
      console.log(`crm clients: seen=${sync.seen} added=${sync.added} updated=${sync.updated} linked=${sync.linked}${sync.inbound ? ` new_enquiries=${sync.inbound}` : ''}${sync.outreach ? ` outreach_started=${sync.outreach}` : ''}${sync.stages ? ` stages_moved=${sync.stages}` : ''}${sync.outreach_error ? ` outreach_skipped=(${sync.outreach_error})` : ''}`);
    } catch (err) {
      console.error(`crm client sync skipped: ${err.message}`);
    }
  }
  const { runId, brief, skipped } = await withModel('coordinator', (model) => claudeBrain({ model }), (brain) => runCoordinator({
    crm,
    db,
    brain,
    mode,
    timezone: process.env.JARVIS_TIMEZONE || 'Europe/Lisbon',
  }));
  if (skipped) return console.log(`[${new Date().toISOString()}] ${mode} run skipped: ${skipped}.`);
  console.log(`[${new Date().toISOString()}] ${mode} run ${runId} done.`);
  if (quiet) {
    console.log(`priorities=${brief.priorities.length} suggestions=${brief.suggestions.length} ` +
      `new_initiatives=${brief.created_initiatives.length} questions=${brief.questions_for_owner.length} ` +
      `actions_taken=${brief.actions_taken.length} actions_skipped=${brief.actions_skipped.length}`);
  } else {
    console.log(`Weakest link: ${brief.weakest_link.headline}`);
    console.log(`One thing today: ${brief.one_thing_today}`);
    for (const a of brief.actions_taken) console.log(`Done on its own: ${a.summary}`);
    if (brief.created_initiatives.length) {
      console.log(`Awaiting your approval: ${brief.created_initiatives.map((i) => i.title).join('; ')}`);
    }
  }
}

async function retention() {
  // First the answers: leads who wrote back in the CRM inbox stop their sequence, move on, and get our answer
  // drafted. Then the follow-ups due. Drafts only; the owner sends. Counts only, never client names.
  const crm = crmConfigured() ? crmClient() : null;
  const bookingLink = crm ? await bookingLinkFrom(crm) : null;     // the free 15-minute call, from the CRM
  if (crm) {
    try {
      const r = await withModel('retention', (model) => claudeBrain({ model }), (brain) => readReplies({ db, crm, brain, bookingLink }));
      console.log(`replies: leads_checked=${r.checked} answers=${r.replies} drafted=${r.drafted}${r.auto ? ` automatic=${r.auto}` : ''}${r.answered ? ` client_answers=${r.answered}` : ''}`
        + `${r.bounced ? ` bounced=${r.bounced}` : ''}${r.bounce_failed ? ` bounce_check_failed=${r.bounce_failed}` : ''}`);
    } catch (err) { console.error(`reply check skipped: ${err.message}`); }
  }
  const out = await withModel('retention', (model) => claudeBrain({ model }), (brain) => runRetention({ db, brain, bookingLink }));
  console.log(`[${new Date().toISOString()}] retention done. clients_due=${out.considered} drafts=${out.drafted}`);
  // Outreach touches to CRM prospects send themselves when the owner switched outreach_autosend on. Counts only.
  if (crmConfigured()) {
    try {
      if (!officeHours(new Date(), process.env.JARVIS_TIMEZONE || 'Europe/Lisbon')) {
        console.log('outreach autosend: outside office hours, the drafts wait for the next daytime run');
        return;
      }
      const a = await autoSendOutreach(db, crmClient());
      // Paused on bounces (src/bounces.js): counts only; the owner switches it back on from the Agents tab.
      if (a.paused) console.log(`outreach autosend: paused itself on bounces (bounced=${a.bounced} held_back=${a.blocked} of sent=${a.window_sent})`);
      else if (!a.skipped) console.log(`outreach autosend: sent=${a.sent} replied=${a.replied} bad_email=${a.bad_email} failed=${a.failed}${a.held ? ` held_for_holiday=${a.held}` : ''}`);
    } catch (err) { console.error(`outreach autosend skipped: ${err.message}`); }
  }
}

// Collections and renewals from the CRM. Drafts only. Needs the CRM; counts only in the log.
async function accounts() {
  if (!crmConfigured()) return console.log('accounts: skipped, the CRM is not connected');
  const client = crmClient();
  const crm = await crmSnapshot(client);
  // client: to read the phone on a card the snapshot did not list (a reminder goes by WhatsApp when there is one).
  const out = await runAccounts({ db, brain: claudeBrain({ model: process.env.AUTI_ACCOUNTS_MODEL || CHEAP }), crm, client });
  console.log(`[${new Date().toISOString()}] accounts done. items=${out.considered} drafts=${out.drafted}`);
  // Which reminders were followed by a payment: Auti learns from it (src/learning.js). Counts only.
  try {
    const p = await recordPayments(db, client);
    if (p.checked) console.log(`payments: reminders_checked=${p.checked} paid=${p.paid}`);
  } catch (err) { console.error(`payment check skipped: ${err.message}`); }
}

// Each night, before the coordinator: what happened to Auti's work (the owner's edits and drops and why, answers,
// payments, steps undone, leads kept or dismissed) becomes a few short lessons per agent (src/learning.js), which every
// agent reads. The cheaper model, one call per agent with something new. Counts only.
async function learn() {
  const out = await runLearning({ db, brain: claudeBrain({ model: process.env.AUTI_LEARNING_MODEL || CHEAP }) });
  console.log(`[${new Date().toISOString()}] learning ` + (out.skipped ? `skipped: ${out.skipped}`
    : `studied=${out.studied} signals=${out.signals} added=${out.added} revised=${out.revised} retired=${out.retired}${out.failed ? ` failed=${out.failed}` : ''}${out.waiting ? ` signals_waiting=${out.waiting}` : ''}`));
}

// Mondays the weekly report, the 1st the monthly one (REPORT=week|month forces one). Saved in the database only.
async function report() {
  const kinds = process.env.REPORT ? [process.env.REPORT] : reportsDue();
  if (!kinds.length) return console.log('report: none due today');
  let crm = null, ads = null;
  if (crmConfigured()) {
    try { crm = await crmSnapshot(crmClient(), { deliveryBudgetMs: 60000 }); } catch (err) { console.error(`report: crm skipped: ${err.message}`); }
    for (const k of kinds) {
      try { ads = await crmClient().get(`/ads?days=${k === 'month' ? 30 : 7}`); } catch (err) { console.error(`report: ads skipped: ${err.message}`); }
      const out = await runReport({ db, brain: claudeBrain({ model: process.env.AUTI_REPORT_MODEL || CHEAP }), kind: k, crm, ads });
      console.log(`[${new Date().toISOString()}] ${k} report ${out.skipped ? 'skipped: ' + out.skipped : 'written'}`);
    }
    return;
  }
  for (const k of kinds) {
    const out = await runReport({ db, brain: claudeBrain({ model: process.env.AUTI_REPORT_MODEL || CHEAP }), kind: k });
    console.log(`[${new Date().toISOString()}] ${k} report ${out.skipped ? 'skipped: ' + out.skipped : 'written'}`);
  }
}

async function leads() {
  // Research only; nothing is ever sent. Counts only, never company names or addresses.
  // First the leads still waiting without an email: Auti looks on their own website (at most 12 a run, src/verify.js).
  // Those with an email then go to the CRM before the search, so a slow search never holds them up.
  try {
    const m = await findMissingEmails(db);
    if (m.checked) console.log(`lead emails: checked=${m.checked} found=${m.found}`);
  } catch (err) { console.error(`lead email search skipped: ${err.message}`); }
  // Then the uploaded Google Maps lists: the strongest few waiting businesses become leads (src/maps.js). No model.
  try {
    const p = await promoteListings(db, { max: Number(process.env.AUTI_MAPS_PER_RUN) || undefined });
    if (p.skipped) console.log(`maps lists: skipped, ${p.skipped.replace(/^\d+ businesses/, 'the call list is full:')}`);
    else if (p.promoted || p.dropped || p.duplicates) console.log(`maps lists: leads=${p.promoted} to_call=${p.to_call} with_email=${p.with_email} dropped=${p.dropped} duplicates=${p.duplicates}`);
  } catch (err) { console.error(`maps lists skipped: ${err.message}`); }
  await leadsIntoCrm();
  // LEADS_FOCUS (the workflow's "focus" input) can point one run at an angle, e.g. UK trades for CallCatch.
  const focus = focusByChoice(process.env.LEADS_FOCUS, new Date(), await leadAngles(db));
  if (focus) console.log(`[${new Date().toISOString()}] leads focus: ${focus.market} (chosen)`);
  const out = await withModel('leads', (model) => claudeResearcher({ model }), (researcher) => runLeads({ db, researcher, focus }));
  console.log(`[${new Date().toISOString()}] leads done. ` + (out.skipped ? `skipped: ${out.skipped}` : `found=${out.found} saved=${out.saved} searches=${out.searches}${out.dropped ? ` dropped_by_checks=${out.dropped}` : ''}`));
  await leadsIntoCrm();
}

// After the leads agent, each night: the online presence of leads that could use what we sell (src/audit.js): their
// website, booking and CRM tools, enquiries and calls, social media, Google profile and reviews, the gaps, and which
// product fixes each. The cheaper model with a few web searches per lead. The summary goes on the lead, and for leads
// in the CRM into a note on their client there. Research only; counts only in the log, never a business's name.
async function audit() {
  const crm = crmConfigured() ? crmClient() : null;
  const researcher = claudeResearcher({ model: process.env.AUTI_AUDIT_MODEL || CHEAP, maxSearches: Number(process.env.AUTI_AUDIT_SEARCHES) || 3 });
  const out = await runAudits({ db, researcher, crm, max: Number(process.env.AUTI_AUDITS_PER_RUN) || 20, speed: process.env.AUTI_PAGESPEED === 'off' ? null : 'auto' });
  console.log(`[${new Date().toISOString()}] lead audits ` + (out.skipped ? `skipped: ${out.skipped}`
    : `considered=${out.considered} done=${out.done} unidentified=${out.unidentified} not_business=${out.not_business} failed=${out.failed} next_run=${out.later} searches=${out.searches} crm_notes=${out.noted}${out.note_failed ? ` crm_notes_failed=${out.note_failed}` : ''}`));
}

// Leads with a business email go straight into the CRM and the outreach queue (leads_to_crm). Counts only.
async function leadsIntoCrm() {
  if (!crmConfigured()) return;
  try {
    const c = await leadsToCrm(db, crmClient());
    if (!c.skipped && c.considered) console.log(`leads to crm: added=${c.added} no_email=${c.no_email} bad_email=${c.bad_email} refused=${c.refused}`);
  } catch (err) { console.error(`leads to crm skipped: ${err.message}`); }
}

// After the overnight run: the day's report to the team's WhatsApp group, through the CRM. Never prints the text.
async function daily() {
  if (!crmConfigured()) return console.log('daily report: skipped, the CRM is not connected');
  const client = crmClient();
  let crm = null;
  try { crm = await crmSnapshot(client); } catch (err) { console.error(`daily report: crm read skipped: ${err.message}`); }
  const out = await postDailyReport({ db, crm, client, timezone: process.env.JARVIS_TIMEZONE || 'Europe/Lisbon' });
  console.log(`[${new Date().toISOString()}] daily report ${out.posted ? 'posted to the team group' : 'not posted: ' + out.reason}`);
}

// A lead list the owner keeps outside the repository (seed/ is never published):
//   npm run import:leads -- seed/my-leads.json
// Counts only in the output, never names.
async function importLeadsFile() {
  const file = process.argv[3];
  if (!file) throw new Error('give the file: npm run import:leads -- path/to/leads.json');
  const rows = JSON.parse(fs.readFileSync(file, 'utf8'));
  const out = await importLeads(db, Array.isArray(rows) ? rows : rows.leads);
  console.log(`import: ${out.seen} in the file, ${out.added} added (${out.tracking} into the outreach sequence, ${out.waiting} waiting on the Leads tab), ${out.skipped} skipped${out.problems.length ? `; ${out.problems.length} rows had problems: ${out.problems.slice(0, 5).join('; ')}` : ''}`);
}

// A Google Maps list too large for the Leads tab's upload, kept outside the repository:
//   npm run import:maps -- seed/plumbers-bolton.csv uk "plumbers in Bolton"
// The same import as the Leads tab's. Counts only in the output, never names.
async function importMapsFile() {
  const [file, market, ...words] = process.argv.slice(3);
  if (!file || !market || !words.length) throw new Error('give the file, the market and what you searched for: npm run import:maps -- path/to/list.csv uk "plumbers in Bolton"');
  const rows = readListing(fs.readFileSync(file, 'utf8'));
  if (!rows.length) throw new Error('no businesses found in that file');
  const total = { rows: 0, kept: 0, strong: 0, duplicates: 0, skipped: 0 };
  let upload_id;
  for (let i = 0; i < rows.length; i += BATCH_MAX) {
    const out = await saveListing(db, { market, label: words.join(' '), filename: file.split(/[\\/]/).pop(), rows: rows.slice(i, i + BATCH_MAX), upload_id });
    upload_id = out.upload_id;
    for (const k of Object.keys(total)) total[k] += out[k];
  }
  console.log(`maps list: ${total.rows} in the file, ${total.kept} waiting (${total.strong} strong), ${total.duplicates} already known, ${total.skipped} not prospects. The strongest join the leads on the next run.`);
}

// The business document pack, kept outside the repository (company text is never published):
//   npm run import:docs -- ~/Downloads/document-pack.md
// The same import as the Documents tab's. Counts only in the output, never titles.
async function importDocsFile() {
  const file = process.argv[3];
  if (!file) throw new Error('give the file: npm run import:docs -- path/to/pack.md');
  const out = await importPack(db, fs.readFileSync(file, 'utf8'));
  console.log(`documents: ${out.total} in the pack, ${out.added} new, ${out.updated} updated`);
}

try {
  const MODES = { learn, retention, leads, audit, accounts, report, daily, 'import-leads': importLeadsFile, 'import-docs': importDocsFile, 'import-maps': importMapsFile };
  await (MODES[mode] ? MODES[mode]() : coordinator());
} catch (err) {
  console.error(`[${new Date().toISOString()}] ${mode} run failed: ${err.message}`);
  process.exitCode = 1;
} finally {
  await db.close();
}
