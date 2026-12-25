// Odjemalec za obstoječi REST API backenda SposodimSI.
// MCP strežnik ne dostopa do baze neposredno, ampak kliče iste poti kot frontend,
// zato veljajo vsa poslovna pravila in pravice vlog tudi za agenta.

export class NapakaApi extends Error {
  constructor(status, koda, sporocilo) {
    super(sporocilo);
    this.status = status;
    this.koda = koda;
  }
}

export class ApiOdjemalec {
  // fetchFn lahko podamo v testih, sicer uporabimo vgrajeni fetch (Node 20+)
  constructor({ url, email, geslo, fetchFn = fetch }) {
    this.url = url.replace(/\/$/, '');
    this.email = email;
    this.geslo = geslo;
    this.fetch = fetchFn;
    this.piskotek = null; // sejni piškotek po prijavi
  }

  // Prijava z ločenim uporabniškim računom agenta (obstoječa pot /auth/prijava)
  async prijava() {
    const odgovor = await this.fetch(`${this.url}/auth/prijava`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: this.email, geslo: this.geslo }),
    });
    if (!odgovor.ok) {
      const napaka = await preberiNapako(odgovor);
      throw new NapakaApi(odgovor.status, napaka.koda, `Prijava agenta ni uspela: ${napaka.sporocilo}`);
    }
    const piskotek = odgovor.headers.get('set-cookie');
    if (!piskotek) throw new NapakaApi(500, 'NI_SEJE', 'Backend ni vrnil sejnega piškotka');
    this.piskotek = piskotek.split(';')[0];
    return odgovor.json();
  }

  // Klic API-ja. Če seja poteče (401), se agent enkrat ponovno prijavi.
  async zahteva(pot, { method = 'GET', telo } = {}, ponovniPoskus = true) {
    if (!this.piskotek) await this.prijava();

    const odgovor = await this.fetch(`${this.url}${pot}`, {
      method,
      headers: {
        Cookie: this.piskotek,
        ...(telo !== undefined && { 'Content-Type': 'application/json' }),
      },
      body: telo !== undefined ? JSON.stringify(telo) : undefined,
    });

    if (odgovor.status === 401 && ponovniPoskus) {
      this.piskotek = null;
      return this.zahteva(pot, { method, telo }, false);
    }
    if (!odgovor.ok) {
      const napaka = await preberiNapako(odgovor);
      throw new NapakaApi(odgovor.status, napaka.koda, napaka.sporocilo);
    }
    return odgovor.status === 204 ? null : odgovor.json();
  }
}

// Backend vrača napake v obliki { napaka: { koda, sporocilo } } (ADR 0009)
async function preberiNapako(odgovor) {
  try {
    const telo = await odgovor.json();
    return { koda: telo.napaka?.koda ?? 'NAPAKA', sporocilo: telo.napaka?.sporocilo ?? odgovor.statusText };
  } catch {
    return { koda: 'NAPAKA', sporocilo: `HTTP ${odgovor.status}` };
  }
}
