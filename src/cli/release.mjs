// mailbox release: the receiver hands its mailbox over; it disconnects at once so another agent can claim it.
import { claimantPane, ownMailbox } from '../sender.mjs';

export const options = { next: { type: 'string' }, force: { type: 'boolean' } };

export const usage = '  mailbox release [MB-id] [--next <pane|agent>] [--force]   (--next queues notes for that pane until the mailbox is claimed; --force releases a mailbox another pane owns)';

export async function build(v, positionals, h) {
  if (positionals.length > 1 || (positionals[0] && !positionals[0].startsWith('MB-'))) h.usage('release takes at most one mailbox id (MB-xxxx)');
  let [mailbox] = positionals;
  let from;
  if (mailbox) from = await claimantPane() ?? null;
  else ({ from, mailbox } = await ownMailbox());
  // An older daemon rejects the new operation before it can release without recording the successor.
  if (v.next !== undefined) return { op: 'release-next', mailbox, from, force: v.force, nextPane: await h.target(v.next) };
  return { op: 'release', mailbox, from, force: v.force };
}
