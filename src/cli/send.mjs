// mailbox send: put a note, decision question or discussion question into a mailbox.
import path from 'node:path';
import { claimantPane } from '../sender.mjs';
import { ownNames, stripOwnPrefix } from '../signature.mjs';

export const options = {
  to: { type: 'string' }, from: { type: 'string' }, type: { type: 'string' }, text: { type: 'string' },
  question: { type: 'string' }, option: { type: 'string', multiple: true }, recommend: { type: 'string' },
  tradeoff: { type: 'string', multiple: true }, 'why-open': { type: 'string' },
  step: { type: 'string', multiple: true }, 'why-not-agent': { type: 'string', multiple: true },
  idea: { type: 'string' }, priority: { type: 'string' }, tag: { type: 'string', multiple: true },
  attach: { type: 'string', multiple: true }, supersedes: { type: 'string' },
  source: { type: 'string' }, 'source-uid': { type: 'string' },
  wait: { type: 'boolean' }, timeout: { type: 'string' },
};

export const usage = `  mailbox send --to <address|MB-id> --type note <text>
  mailbox send --to <address|MB-id> --type decision --question <q> --option <o> --option <o> [--option <o>...] --tradeoff <t> (one per option, in order) --why-open <why> [--recommend <letter>] (--source-uid <uid> | --source <text>)
  mailbox send --to <address|MB-id> --type discussion --question <q> [--idea <text>] (--source-uid <uid> | --source <text>)
    cards (decision, discussion) go only from the receiver of that mailbox; --source-uid names the letter in that mailbox the question came from (the card shows that letter's sender), --source is free text when there is no such letter
    optional: --step <what the owner must do by hand> --why-not-agent <why an agent cannot do it> (one reason per step, in step order; repeat both; cards only)
    optional: --priority high|medium|low  --tag <t>  --attach <file> (up to 5, repeat the flag)  --supersedes <uid>
    --wait [--timeout <ms>]  after the receipt, block until the receiver has taken the letter and finished its turn (exit 3: not delivered in 120s, letter still arrives; exit 4: receiver outlasted --timeout; never resend)`;

export async function build(v, positionals, h) {
  if (!v.to || !v.type) h.usage('--to and --type are required');
  // A card is the owner's to send, so the pane it runs in is told as for the other owner commands; --from names the
  // sender and cannot make another pane the owner. null when that pane cannot be told.
  const card = v.type === 'decision' || v.type === 'discussion';
  const runsIn = card ? await claimantPane() ?? null : undefined;
  const from = (v.from ? null : runsIn) ?? h.from;
  // The signature is added by the program; a role prefix the sender typed itself is dropped first.
  const names = await ownNames(from);
  const strip = t => (t == null ? t : stripOwnPrefix(t, names));
  return {
    op: 'send', to: await h.target(v.to), from, runsIn, type: v.type, text: strip(v.text ?? positionals.join(' ')), question: strip(v.question),
    options: v.option, tradeoffs: v.tradeoff?.map(strip), whyOpen: strip(v['why-open']), steps: v.step?.map(strip), whyNotAgent: v['why-not-agent']?.map(strip), recommend: v.recommend, idea: strip(v.idea), priority: v.priority, tags: v.tag,
    attach: v.attach?.map(f => path.resolve(f)), supersedes: v.supersedes,
    source: v.source, sourceUid: v['source-uid'],
  };
}
