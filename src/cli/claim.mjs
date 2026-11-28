// mailbox claim: an agent takes over a mailbox: an empty one freely, one another pane owns only with --force.
import { claimantPane } from '../sender.mjs';

export const options = { force: { type: 'boolean' } };

export const usage = '  mailbox claim <MB-id> [--force]   (--force takes over a mailbox another pane owns)';

export async function build(v, positionals, h) {
  if (positionals.length !== 1 || !positionals[0].startsWith('MB-')) h.usage('claim takes exactly one mailbox id (MB-xxxx)');
  return { op: 'claim', mailbox: positionals[0], from: await claimantPane() ?? null, force: v.force };
}
