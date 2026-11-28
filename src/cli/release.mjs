// mailbox release: the receiver hands its mailbox over; it disconnects at once so another agent can claim it.
import { claimantPane, ownMailbox } from '../sender.mjs';

export const options = { force: { type: 'boolean' } };

export const usage = '  mailbox release [MB-id] [--force]   (--force releases a mailbox another pane owns)';

export async function build(v, positionals, h) {
  if (positionals.length > 1 || (positionals[0] && !positionals[0].startsWith('MB-'))) h.usage('release takes at most one mailbox id (MB-xxxx)');
  let [mailbox] = positionals;
  let from;
  if (mailbox) from = await claimantPane() ?? null;
  else ({ from, mailbox } = await ownMailbox());
  return { op: 'release', mailbox, from, force: v.force };
}
