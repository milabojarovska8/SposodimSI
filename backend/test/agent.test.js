import 'dotenv/config'; // mora biti prvi, preden se ustvari bazen povezav
import { test, after } from 'node:test';
import assert from 'node:assert';
import { randomUUID } from 'node:crypto';
import { pool } from '../src/db.js';
import { ustvariAgenta } from '../src/ustvari-agenta.js';
import { prijava } from '../src/services/auth.js';

const EMAIL = `agent-${randomUUID().slice(0, 8)}@test.si`;

after(async () => {
  await pool.query('DELETE FROM uporabnik WHERE email = $1', [EMAIL]);
  await pool.end();
});

test('ustvari račun agenta z vlogo clan, ki se lahko prijavi', async () => {
  const agent = await ustvariAgenta({ email: EMAIL, geslo: 'dolgo-testno-geslo-1' });
  assert.strictEqual(agent.vloga, 'clan');
  const prijavljen = await prijava(EMAIL, 'dolgo-testno-geslo-1');
  assert.strictEqual(prijavljen.email, EMAIL);
});

test('ponovni zagon posodobi geslo, staro geslo ne deluje več', async () => {
  await ustvariAgenta({ email: EMAIL, geslo: 'dolgo-testno-geslo-2' });
  await assert.rejects(prijava(EMAIL, 'dolgo-testno-geslo-1'), { status: 401 });
  assert.strictEqual((await prijava(EMAIL, 'dolgo-testno-geslo-2')).email, EMAIL);
});

test('zavrne manjkajoč e-naslov in prekratko geslo', async () => {
  await assert.rejects(ustvariAgenta({ email: '', geslo: 'dolgo-testno-geslo-1' }), /SPOSODIMSI_AGENT_EMAIL/);
  await assert.rejects(ustvariAgenta({ email: EMAIL, geslo: 'kratko' }), /12 znakov/);
});
