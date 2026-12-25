#!/usr/bin/env node
// Zagon MCP strežnika SposodimSI prek stdio (tako ga zažene Claude Code iz .mcp.json).
// Poverilnice agenta beremo samo iz spremenljivk okolja – nikoli niso v repozitoriju.
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { ApiOdjemalec } from './api.js';
import { ustvariStreznik } from './streznik.js';

const url = process.env.SPOSODIMSI_API_URL || 'http://localhost:3000/api';
const email = process.env.SPOSODIMSI_AGENT_EMAIL;
const geslo = process.env.SPOSODIMSI_AGENT_GESLO;

if (!email || !geslo) {
  // stdout je rezerviran za protokol MCP, zato sporočila pišemo na stderr
  console.error('SposodimSI MCP: nastavi SPOSODIMSI_AGENT_EMAIL in SPOSODIMSI_AGENT_GESLO (glej mcp-server/README.md).');
  process.exit(1);
}

const api = new ApiOdjemalec({ url, email, geslo });
const streznik = ustvariStreznik(api);
await streznik.connect(new StdioServerTransport());
console.error(`SposodimSI MCP strežnik teče (API: ${url}, račun: ${email}).`);
