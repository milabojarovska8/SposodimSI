# Lasten MCP strežnik kliče REST API z ločenim računom agenta

- Status: predlagano

## Kontekst in problem

Kodirni agent naj aplikacijo SposodimSI ne le razvija, ampak jo tudi uporablja (iskanje opreme, oddaja in preklic zahtevka). Za to potrebuje MCP strežnik z orodji in viri. Odločiti se moramo, kako strežnik dostopa do podatkov, kako se avtenticira in kako ga agent zažene, ne da bi obšli poslovna pravila (ADR 0008), pravice vlog in format napak (ADR 0009) ali shranili poverilnice v repozitorij.

## Obravnavane alternative

* MCP strežnik se poveže neposredno na bazo PostgreSQL
* MCP strežnik kliče obstoječi REST API in se prijavi z ločenim uporabniškim računom agenta (vloga `clan`)
* MCP strežnik kliče REST API z novim API ključem, ki ga dodamo backendu

## Sprejeta odločitev

Izbrana alternativa: "MCP strežnik kliče obstoječi REST API in se prijavi z ločenim uporabniškim računom agenta", ker za agenta samodejno veljajo vsa pravila iz storitev (prekrivanje terminov, prehodi stanj), validacija in pravice vlog, backenda pa ni treba spreminjati. Prijava uporablja obstoječo pot `POST /api/auth/prijava` in sejo (ADR 0007). Račun ima vlogo `clan`, torej najmanjše pravice, ki jih agent za primere uporabe potrebuje. E-naslov in geslo se berejo iz spremenljivk okolja, račun pa ustvari skripta `npm run ustvari-agenta`. Neposreden dostop do baze bi obšel poslovna pravila in pravice, API ključ pa bi zahteval nov način avtentikacije vzporedno s sejo. Strežnik teče lokalno prek transporta stdio, Claude Code ga zažene iz `.mcp.json`.

### Posledice

* Pozitivno, ker agent ne more narediti ničesar, česar ne bi mogel član v aplikaciji.
* Pozitivno, ker se sprememba pravila v storitvi brez dodatnega dela odrazi tudi pri agentu.
* Pozitivno, ker v repozitoriju ni poverilnic.
* Negativno, ker mora za delo s strežnikom teči backend in mora vsak razvijalec enkrat ustvariti račun agenta.
* Negativno, ker je treba ob spremembi poti API-ja posodobiti tudi orodja v `mcp-server/src/streznik.js`.
