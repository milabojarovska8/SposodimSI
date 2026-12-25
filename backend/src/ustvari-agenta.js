// Ustvari (ali posodobi) ločen uporabniški račun za MCP strežnik / kodirnega agenta.
// Račun ima vlogo "clan" (najmanjše pravice). E-naslov in geslo se bereta iz spremenljivk
// okolja, zato nista nikoli v repozitoriju:
//   SPOSODIMSI_AGENT_EMAIL=agent@sposodimsi.si SPOSODIMSI_AGENT_GESLO=... npm run ustvari-agenta
import 'dotenv/config';
import bcrypt from 'bcrypt';
import { pathToFileURL } from 'node:url';
import { pool } from './db.js';

export async function ustvariAgenta({ email, geslo }) {
  if (!email || !/^\S+@\S+\.\S+$/.test(email)) {
    throw new Error('Nastavi veljaven SPOSODIMSI_AGENT_EMAIL');
  }
  if (!geslo || geslo.length < 12) {
    throw new Error('SPOSODIMSI_AGENT_GESLO mora imeti vsaj 12 znakov');
  }
  const gesloHash = await bcrypt.hash(geslo, 10);
  const rezultat = await pool.query(
    `INSERT INTO uporabnik (email, ime, priimek, geslo_hash, vloga)
     VALUES ($1, 'MCP', 'Agent', $2, 'clan')
     ON CONFLICT (email) DO UPDATE SET geslo_hash = EXCLUDED.geslo_hash, aktiven = true
     RETURNING id, email, vloga`,
    [email, gesloHash]
  );
  return rezultat.rows[0];
}

// Zagon iz ukazne vrstice (npm run ustvari-agenta)
if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    const agent = await ustvariAgenta({
      email: process.env.SPOSODIMSI_AGENT_EMAIL,
      geslo: process.env.SPOSODIMSI_AGENT_GESLO,
    });
    console.log(`Račun agenta je pripravljen: ${agent.email} (id ${agent.id}, vloga ${agent.vloga})`);
  } catch (e) {
    console.error(e.message);
    process.exitCode = 1;
  } finally {
    await pool.end();
  }
}
