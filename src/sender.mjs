// Which pane a command runs in. Codex conversations run in one shared background server, so the HERDR_PANE_ID
// they inherit is the pane that started the server, not the pane the user is typing in. A Codex tool call carries
// CODEX_THREAD_ID; herdr has no thread-to-pane map, so the pane is found as the one Codex pane whose working
// directory is this command's. When that is not exactly one pane the sender cannot be told, and the inherited id
// would be a wrong reply address, so the result is null and the caller must ask for --from.
import * as herdr from './herdr.mjs';
import { call } from './ipc.mjs';

export async function senderPane(env = process.env, cwd = process.cwd()) {
  if (!env.CODEX_THREAD_ID) return env.HERDR_PANE_ID;
  const here = await codexPanesIn(cwd);
  return here.length === 1 ? here[0].pane_id : null;
}

// The pane a command only the owner may run goes by. As senderPane, and when several Codex panes share the directory, the one among
// them whose conversation herdr reports as this CODEX_THREAD_ID; still null unless exactly one matches.
export async function claimantPane(env = process.env, cwd = process.cwd()) {
  if (!env.CODEX_THREAD_ID) return env.HERDR_PANE_ID;
  let found = await codexPanesIn(cwd);
  if (found.length > 1) found = found.filter(p => p.agent_session?.value === env.CODEX_THREAD_ID);
  return found.length === 1 ? found[0].pane_id : null;
}

// The caller's pane and the mailbox found for it, for an owner command run without a mailbox id. When the pane cannot
// be told, the inherited pane id only picks the mailbox the command is about: from stays null, so the caller is judged
// as someone other than the owner.
export async function ownMailbox() {
  const from = await claimantPane() ?? null;
  const { mailbox, generation } = await call({ op: 'screen-find', pane: from ?? process.env.HERDR_PANE_ID }).catch(() => ({}));
  return { from, mailbox, generation };
}

// The Codex panes working in this directory; none when herdr cannot be asked.
async function codexPanesIn(cwd) {
  try {
    return (await herdr.listPanes()).filter(p => p.agent === 'codex' && (p.cwd === cwd || p.foreground_cwd === cwd));
  } catch { return []; }
}
