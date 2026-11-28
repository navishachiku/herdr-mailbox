// mailbox close: close the mailbox screen only; the mailbox, its questions, drafts and queued messages stay.
import { ownMailbox } from '../sender.mjs';

export const options = {};

export const usage = '  mailbox close';

// The user's shortcut carries the generation shown on screen; the owner agent is checked by pane.
export async function build() {
  return { op: 'close', ...await ownMailbox() };
}
