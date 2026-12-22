// Builds dist-robot/Code.gs, the one file pasted into Google Apps Script. The accounting rules (GST, ledgers, numbering,
// party matching) are taken out of src/app.html, so the robot posts exactly as the app does.
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const NEEDED = ['fmtD', 'MON', 'esc', 'todayISO', 'daysBetween', 'itemByName', 'nextNo', 'gstinCheck', 'normName', 'isPan', 'panOf', 'findParty', 'isGstin', 'draftFromBill', 'draftVoucher'];

const parses = code => { try { new vm.Script(code); return true; } catch { return false; } };
function take(lines, name) {
  const at = lines.findIndex(l => new RegExp(`^(?:async )?(?:function ${name}\\(|const ${name}=)`).test(l));
  if (at < 0) throw new Error(`"${name}" was not found at the start of a line in src/app.html. The mail robot needs it.`);
  for (let n = 1; n <= 80; n++) { const code = lines.slice(at, at + n).join('\n'); if (parses(code)) return code; }
  throw new Error(`Could not read "${name}" from src/app.html.`);
}
export function robotSource() {
  const app = fs.readFileSync(path.join(root, 'src/app.html'), 'utf8');
  const core = /\/\*CORE-START\*\/([\s\S]*?)\/\*CORE-END\*\//.exec(app);
  if (!core) throw new Error('The CORE section is missing from src/app.html.');
  const cfg = {}; vm.runInNewContext(fs.readFileSync(path.join(root, 'src/config.js'), 'utf8'), { window: cfg });
  const { url, key, company } = cfg.DJ_CLOUD;
  const lines = app.split('\n');
  const code = [
    '/* DJ Impex Books: bill mail robot. Made by scripts/build-mail-robot.mjs, do not edit by hand. */',
    `const BOOKS=${JSON.stringify({ url, key, company: company || 'main' })};`,
    'const S={company:null,ledgers:{},items:{},vouchers:{}};',
    core[1].trim(), ...NEEDED.map(n => take(lines, n)),
    fs.readFileSync(path.join(root, 'mail-robot/robot.js'), 'utf8'),
  ].join('\n');
  new vm.Script(code); // stops the build on a syntax error or a name used twice
  return code;
}
if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const out = path.join(root, 'dist-robot'); fs.mkdirSync(out, { recursive: true });
  fs.writeFileSync(path.join(out, 'Code.gs'), robotSource());
  console.log('dist-robot/Code.gs built');
}
