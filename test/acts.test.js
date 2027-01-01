// Auti acting at the owner's word in the chat, leads going straight into the CRM, and outreach that sends itself
// when the owner switches it on. PGlite and a fake CRM: no network, no API key.
import assert from 'node:assert/strict';
import { PGlite } from '@electric-sql/pglite';
import { migrate } from '../src/migrate.js';

let passed = 0;
const check = async (name, fn) => { await fn(); passed++; console.log(`ok - ${name}`); };

const db = new PGlite();
await migrate(db, () => {});
const crm = await import('../src/crm.js');
const outreach = await import('../src/outreach.js');

const ID = (n) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
// A working day with no holiday in any market (Thursday 29 October 2026), for the cold-email tests.
const WORKDAY = new Date('2026-10-29T12:00:00Z');

// A CRM that records what it was asked. conversations: what the inbox holds, per client id.
let made = 100;     // CRM ids stay unique across fakes, as they do in the CRM
function fakeCrm({ conversations = {}, refuse = [] } = {}) {
  const calls = [];
  const api = {
    calls,
    async get(path) {
      calls.push({ method: 'GET', path });
      const one = path.match(/^\/clients\/([0-9a-f-]{36})$/);
      if (one) return { client: { id: one[1], company_name: 'Casa Azul', country: 'Portugal', status: 'prospect' } };
      if (path.startsWith('/conversations?')) {
        return { conversations: Object.entries(conversations).map(([clientId, c]) => ({ id: c.id, contact_id: clientId, last_message_at: c.at })) };
      }
      const conv = path.match(/^\/conversations\/([0-9a-f-]{36})$/);
      if (conv) {
        const c = Object.values(conversations).find((x) => x.id === conv[1]);
        return { conversation: { id: conv[1] }, messages: c?.messages || [] };
      }
      throw new Error('the CRM said: not found');
    },
    async post(path, body) {
      calls.push({ method: 'POST', path, body });
      if (path === '/clients') {
        if (refuse.includes(body.email)) throw new Error('the CRM said: a client with this email already exists');
        return { client: { id: ID(made++), ...body } };
      }
      if (path === '/conversations/start') return { conversationId: ID(900), created: true };
      return { ok: true };
    },
    async patch(path, body) { calls.push({ method: 'PATCH', path, body }); return { ok: true }; },
    async put(path, body) { calls.push({ method: 'PUT', path, body }); return { ok: true }; },
  };
  return api;
}

await check('the chat has tools to act, and its instructions let it act when the owner asks', async () => {
  const f = fakeCrm();
  const tools = crm.crmTools(db, { client: () => f });
  for (const t of ['crm_inbox', 'crm_do', 'crm_send_email', 'crm_send_whatsapp', 'crm_reply', 'auti_schedule_contact', 'crm_propose_change']) {
    assert.ok(tools.defs.some((d) => d.name === t), t);
  }
  const chat = await import('../src/chat.js');
  const sys = await chat.systemFor('assistant', db);
  assert.doesNotMatch(sys, /cannot approve, change or send anything/);
  assert.match(sys, /cannot approve your own plans/);
  assert.match(sys, /crm_send_whatsapp/);
});

await check('at the owner\'s word: a prospect is added now, emailed, sent a WhatsApp, and each one is logged', async () => {
  const f = fakeCrm();
  const tools = crm.crmTools(db, { client: () => f });
  const add = await tools.call('crm_do', { kind: 'create_client', payload: { companyName: 'Casa Azul', email: 'geral@casaazul.example', status: 'prospect' } });
  assert.equal(add.done, true);
  const id = add.id;
  assert.ok(f.calls.some((c) => c.method === 'POST' && c.path === '/clients'));
  assert.ok(f.calls.some((c) => c.method === 'PATCH' && c.path === `/clients/${id}` && c.body.status === 'prospect'));

  const mail = await tools.call('crm_send_email', { clientId: id, subject: 'Your listings', body: 'Hello from us.' });
  assert.equal(mail.sent, true);
  assert.deepEqual(f.calls.find((c) => c.path === `/clients/${id}/email`).body, { subject: 'Your listings', body: 'Hello from us.' });

  const wa = await tools.call('crm_send_whatsapp', { clientId: id, message: 'Olá! Podemos falar amanhã?' });
  assert.equal(wa.sent, true);
  assert.deepEqual(f.calls.find((c) => c.path === `/conversations/${ID(900)}/reply`).body, { content: 'Olá! Podemos falar amanhã?' });

  const auti = (await db.query(`SELECT id FROM clients WHERE crm_id = $1`, [id])).rows[0];
  assert.ok(auti, 'Auti has its own row for the CRM client');
  const touches = (await db.query(`SELECT channel FROM client_touchpoint WHERE client_id = $1 ORDER BY happened_at`, [auti.id])).rows.map((r) => r.channel);
  assert.deepEqual(touches.sort(), ['email', 'whatsapp']);
  const j = (await db.query(`SELECT body FROM journal WHERE body LIKE '%owner''s word%'`)).rows;
  assert.ok(j.length >= 3);

  // Bad input never reaches the CRM.
  const before = f.calls.length;
  assert.match((await tools.call('crm_send_email', { clientId: 'Casa Azul', subject: 's', body: 'b' })).error, /CRM id/);
  assert.match((await tools.call('crm_send_whatsapp', { clientId: id, message: '  ' })).error, /required/);
  assert.equal(f.calls.length, before);
});

await check('at the owner\'s word: a contact or an outreach sequence is scheduled for a date', async () => {
  const f = fakeCrm();
  const tools = crm.crmTools(db, { client: () => f });
  const day = (await db.query(`SELECT (current_date + 3)::text AS d`)).rows[0].d;
  const out = await tools.call('auti_schedule_contact', { clientId: ID(555), date: day, outreach: true, note: 'Met at the fair' });
  assert.deepEqual([out.scheduled, out.date, out.outreach], [true, day, true]);
  const c = (await db.query(`SELECT status::text, outreach_step, next_contact_due::text AS due, notes FROM clients WHERE crm_id = $1`, [ID(555)])).rows[0];
  assert.deepEqual([c.status, c.outreach_step, c.due], ['lead', 1, day]);
  assert.match(c.notes, /fair/);
  assert.match((await tools.call('auti_schedule_contact', { clientId: ID(555), date: '2020-01-01' })).error, /today or later/);
});

await check('leads with a business email go into the CRM as prospects, paced; the rest wait; off means off', async () => {
  await db.query(`UPDATE coordinator_config SET value = '2 a day' WHERE key = 'outreach_per_day'`);
  const lead = (n, route) => db.query(
    `INSERT INTO lead (company, market, services, fit, signals, sources, contact_route) VALUES ($1, 'portugal', '{website}', 4, 'no site', '{https://x.example}', $2) RETURNING id`,
    [`Lead ${n}`, route]);
  await lead(1, 'geral@lead1.example · +351 210 000 001');
  await lead(2, 'contact page only');
  await lead(3, 'info@lead3.example');
  await lead(4, 'dup@lead4.example');

  await db.query(`UPDATE coordinator_config SET enabled = false WHERE key = 'leads_to_crm'`);
  assert.equal((await outreach.leadsToCrm(db, fakeCrm())).skipped, 'switched off');
  await db.query(`UPDATE coordinator_config SET enabled = true WHERE key = 'leads_to_crm'`);

  const f = fakeCrm({ refuse: ['dup@lead4.example'] });
  // These made-up addresses are on a reserved test domain, so the email check is stood in for (test/billing.test.js covers it).
  const out = await outreach.leadsToCrm(db, f, { checkEmail: async (email) => ({ email, valid: true, reason: 'test' }) });
  assert.deepEqual([out.added, out.no_email, out.refused], [2, 1, 1]);
  const posted = f.calls.filter((c) => c.path === '/clients').map((c) => c.body);
  assert.equal(posted.find((b) => b.email === 'geral@lead1.example').phone, '+351 210 000 001');
  assert.equal(posted[0].country, 'Portugal');
  // The leads agent's finds say who put them there.
  assert.ok(posted.every((b) => b.source === 'Auti (leads agent)' && b.tags.join() === 'auti,auti-leads'), JSON.stringify(posted));
  const st = Object.fromEntries((await db.query(`SELECT company, status FROM lead WHERE company LIKE 'Lead %'`)).rows.map((r) => [r.company, r.status]));
  assert.deepEqual(st, { 'Lead 1': 'in_crm', 'Lead 2': 'new', 'Lead 3': 'in_crm', 'Lead 4': 'new' });
  const cl = (await db.query(`SELECT name, crm_id, outreach_step, (next_contact_due - current_date) AS days FROM clients WHERE name IN ('Lead 1', 'Lead 3') ORDER BY name`)).rows;
  assert.ok(cl.every((c) => c.crm_id && c.outreach_step === 1));
});

await check('leads without an email never take the places of newer leads that have one', async () => {
  for (let i = 0; i < 21; i++) {
    await db.query(`INSERT INTO lead (company, market, services, fit, signals, sources, contact_route) VALUES ($1, 'uk', '{website}', 5, 'no site', '{https://x.example}', 'phone only')`, [`Phone Only ${i}`]);
  }
  await db.query(`INSERT INTO lead (company, market, services, fit, signals, sources, contact_route) VALUES ('Has Email Ltd', 'uk', '{website}', 2, 'old site', '{https://x.example}', 'hello@has-email.example')`);
  const out = await outreach.leadsToCrm(db, fakeCrm(), { max: 20, checkEmail: async (email) => ({ email, valid: true, reason: 'test' }) });
  assert.ok(out.added >= 1, JSON.stringify(out));   // also Lead 4, which the first fake CRM refused
  assert.ok(out.no_email >= 21, JSON.stringify(out));
  assert.equal((await db.query(`SELECT status FROM lead WHERE company = 'Has Email Ltd'`)).rows[0].status, 'in_crm');
  await db.query(`UPDATE lead SET status = 'dropped' WHERE company LIKE 'Phone Only %'`).catch(() => db.query(`DELETE FROM lead WHERE company LIKE 'Phone Only %'`));
});

await check('no cold email on public holidays or between 24 December and 1 January', async () => {
  const { quietDay, holidays, easter } = await import('../src/holidays.js');
  assert.deepEqual(easter(2026), [4, 5]);
  assert.deepEqual(easter(2027), [3, 28]);
  assert.equal(quietDay('uk', new Date('2026-12-25T12:00:00Z')), true);
  assert.equal(quietDay('portugal', new Date('2026-12-29T12:00:00Z')), true);
  assert.equal(quietDay('angola', new Date('2027-01-01T12:00:00Z')), true);
  assert.equal(quietDay('uk', new Date('2027-01-04T12:00:00Z')), false);
  assert.equal(quietDay('uk', new Date('2026-10-29T12:00:00Z')), false);
  // England and Wales 2026: Good Friday 3 Apr, Easter Monday 6 Apr, 4 May, 25 May, 31 Aug, 26 Dec is a Saturday so 28 Dec.
  const uk = holidays('uk', 2026);
  for (const d of ['2026-04-03', '2026-04-06', '2026-05-04', '2026-05-25', '2026-08-31', '2026-12-28']) assert.ok(uk.has(d), d);
  assert.equal(quietDay('uk', new Date('2027-05-31T12:00:00Z')), true);       // spring bank holiday 2027
  assert.equal(quietDay('portugal', new Date('2026-06-10T12:00:00Z')), true);
  assert.equal(quietDay('portugal', new Date('2026-06-04T12:00:00Z')), true);  // Corpus Christi 2026
  assert.equal(quietDay('uk', new Date('2026-06-10T12:00:00Z')), false);
  // A UK lead's touch waits on a UK holiday and goes out the next working day.
  await db.query(`UPDATE coordinator_config SET value = '2 a day', enabled = true WHERE key = 'outreach_per_day'`);
  await db.query(`UPDATE coordinator_config SET enabled = true WHERE key = 'outreach_autosend'`);
  const c = (await db.query(`INSERT INTO clients (name, market, status, crm_id, outreach_step, next_contact_due) VALUES ('Holiday Ltd', 'uk', 'lead', $1, 1, current_date) RETURNING id`, [ID(990)])).rows[0].id;
  await db.query(`INSERT INTO follow_up (client_id, channel, subject, body, created_by_agent, step) VALUES ($1, 'email', 'Hello', 'Hi. If it isn''t for you, just reply no.', 'outreach', 1)`, [c]);
  const held = await outreach.autoSendOutreach(db, fakeCrm(), { now: new Date('2026-08-31T12:00:00Z') });
  assert.ok(held.held >= 1, JSON.stringify(held));
  assert.equal((await db.query(`SELECT status FROM follow_up WHERE client_id = $1`, [c])).rows[0].status, 'awaiting_approval');
  await db.query(`UPDATE follow_up SET status = 'dropped' WHERE client_id = $1`, [c]).catch(() => db.query(`DELETE FROM follow_up WHERE client_id = $1`, [c]));
  await db.query(`UPDATE coordinator_config SET enabled = false WHERE key = 'outreach_autosend'`);
});

await check('outreach emails send themselves only when switched on, never after a reply, and move the sequence on', async () => {
  const mk = async (name, crmId) => {
    const c = (await db.query(
      `INSERT INTO clients (name, market, status, crm_id, outreach_step, next_contact_due) VALUES ($1, 'uk', 'lead', $2, 2, current_date) RETURNING id`,
      [name, crmId])).rows[0].id;
    await db.query(`INSERT INTO client_touchpoint (client_id, happened_at, channel, summary) VALUES ($1, now() - interval '5 days', 'email', 'touch 1')`, [c]);
    const f = (await db.query(
      `INSERT INTO follow_up (client_id, channel, subject, body, created_by_agent, step) VALUES ($1, 'email', 'Quick idea', 'Hi. If it isn''t for you, just reply no.', 'outreach', 2) RETURNING id`, [c])).rows[0].id;
    return { c, f };
  };
  const quiet = await mk('Quiet Ltd', ID(701));
  const wrote = await mk('Wrote Back Ltd', ID(702));

  assert.equal((await outreach.autoSendOutreach(db, fakeCrm())).skipped, 'switched off');
  await db.query(`UPDATE coordinator_config SET enabled = true WHERE key = 'outreach_autosend'`);

  const f = fakeCrm({ conversations: { [ID(702)]: { id: ID(800), at: new Date().toISOString(), messages: [{ direction: 'inbound', created_at: new Date().toISOString() }] } } });
  const out = await outreach.autoSendOutreach(db, f, { now: WORKDAY });
  assert.deepEqual([out.sent, out.replied, out.failed], [1, 1, 0]);
  assert.ok(f.calls.some((c) => c.path === `/clients/${ID(701)}/email`));
  assert.ok(!f.calls.some((c) => c.path === `/clients/${ID(702)}/email`));

  const q = (await db.query(`SELECT f.status::text, f.sent_via, c.outreach_step FROM follow_up f JOIN clients c ON c.id = f.client_id WHERE f.id = $1`, [quiet.f])).rows[0];
  assert.deepEqual([q.status, q.sent_via, q.outreach_step], ['sent', 'auto', 3]);
  const w = (await db.query(`SELECT outreach_ended FROM clients WHERE id = $1`, [wrote.c])).rows[0];
  assert.equal(w.outreach_ended, 'replied');
  await db.query(`UPDATE coordinator_config SET enabled = false WHERE key = 'outreach_autosend'`);
});

await check('the Agents tab shows both switches and the API changes them', async () => {
  const web = await import('../src/web.js');
  const d = await web.getDashboard(db);
  assert.equal(d.leadsToCrm, true);
  assert.equal(d.outreachAutosend, false);
  const { PAGE } = await import('../src/page.js');
  assert.match(PAGE, /outreach_autosend/);
  new Function(PAGE.match(/<script>([\s\S]*?)<\/script>/)[1]);
});

await check('Auti reads a whole conversation before replying: who said what, in order', async () => {
  const conv = ID(950);
  const f = {
    async get(path) {
      if (path.startsWith('/conversations?')) return { conversations: [
        { id: conv, contact_id: ID(951), channel: 'whatsapp', last_message: 'Já transferi.', last_message_at: '2026-10-29T16:00:00Z' },
        { id: ID(952), contact_id: ID(999), channel: 'email', last_message: 'other' }] };
      if (path === `/conversations/${conv}`) return {
        conversation: { id: conv, channel: 'whatsapp', status: 'open', company_name: 'Casa Azul', contact_name: 'Rita', contact_id: ID(951), client_id: ID(951), phone: '+351900000000' },
        whatsappWindow: { cloudApi: true, open: true },
        messages: [
          { direction: 'outbound', content: 'Lembrete: a fatura vence amanhã.', sent_at: '2026-10-28T09:00:00Z', status: 'read', sent_by_kind: 'automatic', sent_by_source: 'payment_reminder' },
          { direction: 'outbound', content: 'Olá Rita, obrigado pelo pagamento parcial.', sent_at: '2026-10-28T10:00:00Z', status: 'delivered', sent_by_kind: 'assistant', sent_by_name: 'Auti' },
          { direction: 'outbound', content: 'Qualquer dúvida, diga.', sent_at: '2026-10-28T11:00:00Z', status: 'read', sent_by_kind: 'person', sent_by_name: 'Ana Costa' },
          { direction: 'inbound', content: 'Já transferi o resto, segue o comprovativo.', sent_at: '2026-10-29T16:00:00Z' },
        ] };
      throw new Error('the CRM said: not found');
    },
  };
  const tools = crm.crmTools(db, { client: () => f });
  const list = await tools.call('crm_conversations_for', { clientId: ID(951) });
  assert.deepEqual(list.conversations.map((c) => c.id), [conv]);
  const v = await tools.call('crm_conversation', { conversationId: conv });
  assert.deepEqual(v.messages.map((m) => [m.from, m.who]), [
    ['us', 'automatic (payment reminder)'], ['us', 'Auti'], ['us', 'Ana Costa'], ['them', 'Rita']]);
  assert.match(v.last_from_them.text, /comprovativo/);
  assert.equal(v.conversation.client, 'Casa Azul');
  assert.equal((await tools.call('crm_conversation', { conversationId: conv, last: 1 })).messages.length, 1);
  assert.match((await tools.call('crm_conversation', { conversationId: 'abc' })).error, /CRM id/);
  const chat = await import('../src/chat.js');
  assert.match(await chat.systemFor('assistant', db), /read the conversation first \(crm_conversation\)/);
});

await check('cold emails go out in office hours only, at most five a day per new business a day', async () => {
  // 29 Oct 2026 is a Thursday; Lisbon is on UTC in winter.
  assert.equal(outreach.officeHours(new Date('2026-10-29T04:17:00Z')), false);
  assert.equal(outreach.officeHours(new Date('2026-10-29T12:23:00Z')), true);
  assert.equal(outreach.officeHours(new Date('2026-10-29T17:59:00Z')), true);
  assert.equal(outreach.officeHours(new Date('2026-10-29T18:00:00Z')), false);
  assert.equal(outreach.officeHours(new Date('2026-10-31T12:00:00Z')), false);   // Saturday
  // One new business a day means up to five emails a day: the touches of the sequences under way keep their days.
  await db.query(`UPDATE coordinator_config SET value = '1 a day', enabled = true WHERE key = 'outreach_per_day'`);
  await db.query(`UPDATE coordinator_config SET enabled = true WHERE key = 'outreach_autosend'`);
  for (let i = 0; i < 6; i++) {
    const c = (await db.query(`INSERT INTO clients (name, market, status, crm_id, outreach_step, next_contact_due) VALUES ($1, 'uk', 'lead', $2, 1, current_date) RETURNING id`,
      [`Capped ${i} Ltd`, ID(880 + i)])).rows[0].id;
    await db.query(`INSERT INTO follow_up (client_id, channel, subject, body, created_by_agent, step) VALUES ($1, 'email', 'Hello', 'Hi. If it isn''t for you, just reply no.', 'outreach', 1)`, [c]);
  }
  const sentAlready = Number((await db.query(`SELECT count(*)::int AS n FROM follow_up WHERE sent_via = 'auto' AND decided_at >= date_trunc('day', now())`)).rows[0].n);
  assert.ok(sentAlready < 5, 'the test starts under the cap');
  const out = await outreach.autoSendOutreach(db, fakeCrm(), { now: WORKDAY });
  assert.equal(out.sent, 5 - sentAlready);
  assert.match((await outreach.autoSendOutreach(db, fakeCrm(), { now: WORKDAY })).skipped, /already sent/);
  const waiting = (await db.query(`SELECT count(*)::int AS n FROM follow_up f JOIN clients c ON c.id = f.client_id WHERE c.name LIKE 'Capped %' AND f.status = 'awaiting_approval'`)).rows[0].n;
  assert.equal(waiting, 6 - (5 - sentAlready));                 // the rest wait for tomorrow, or for the owner
  assert.equal(outreach.AUTOSEND_MAX, 50);
  await db.query(`UPDATE coordinator_config SET enabled = false WHERE key = 'outreach_autosend'`);
});

console.log(`\n${passed} passed`);
