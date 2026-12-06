// PreToolUse hook: blocks dangerous shell commands before they run, also when they are
// written in a way the simple deny rules in settings.json do not catch
// (e.g. "rm -r -f", "git push origin main --force", "cd x && rm -rf y").
// Exit code 2 blocks the command and tells the agent why.
import { readFileSync } from 'node:fs';

const vhod = JSON.parse(readFileSync(0, 'utf8') || '{}');
const ukaz = vhod.tool_input?.command ?? '';

const PREPOVEDANO = [
  [/\brm\s+(-\w*r\w*\s+-\w*f|-\w*f\w*\s+-\w*r|-\w*(rf|fr)\w*|--recursive\b.*--force|--force\b.*--recursive)/i, 'recursive force delete (rm -rf)'],
  [/\bgit\s+push\b.*(\s--force\b|\s-f\b|\s--force-with-lease\b|\s\+\S+)/, 'force push'],
  [/\bgit\s+reset\s+--hard\b/, 'git reset --hard'],
  [/\bgit\s+clean\s+-\w*f/, 'git clean -f'],
  [/\bdocker\s+compose\s+down\b.*\s-v\b/, 'deleting the database volume'],
  [/\b(DROP\s+(TABLE|DATABASE|SCHEMA)|TRUNCATE)\b/i, 'destructive SQL'],
  [/(^|[\s;&|])(cat|type|less|more|head|tail|Get-Content)\s+\S*\.env(\s|$)/i, 'reading a .env file'],
];

for (const [vzorec, opis] of PREPOVEDANO) {
  if (vzorec.test(ukaz)) {
    console.error(`Blocked by .claude/hooks/guard-bash.mjs: ${opis}. Ask the user to run it manually if it is really needed.`);
    process.exit(2);
  }
}
