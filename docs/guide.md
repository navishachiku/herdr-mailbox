# herdr-mailbox guide

The full reference behind the [README](../README.md): setting up the `mailbox` command and the agent hooks, sending letters, the mailbox screen, how a mailbox follows its receiver, and when letters are delivered.

<p align="center">
  <a href="#the-mailbox-command">mailbox command</a> · <a href="#claude-code-hooks">hooks</a> · <a href="#codex">Codex</a> · <a href="#agy">agy</a> · <a href="#the-skill">skill</a> · <a href="#sending-a-letter">sending a letter</a> · <a href="#the-mailbox-screen">the mailbox screen</a> · <a href="#receiver-identity">receiver identity</a> · <a href="#delivery">delivery</a> · <a href="#limits">limits</a>
</p>

## The `mailbox` command

Agents call `mailbox send …`, so `mailbox` has to be on the `PATH`.

The plugin's setup action (`herdr plugin action invoke setup --plugin herdr-mailbox`, which runs `node <plugin dir>/src/setup.mjs install`) does this, the hooks below and the Codex and agy rules in one go, and `node <plugin dir>/src/setup.mjs uninstall` reverts them. By hand, link the entry file onto your `PATH` yourself (`<plugin dir>` is the `plugin_root` that `herdr plugin list --json` reports for `herdr-mailbox`):

```sh
chmod +x <plugin dir>/src/mailbox.mjs
ln -s <plugin dir>/src/mailbox.mjs ~/.local/bin/mailbox
```

Without a link (on Windows, for example), run it as `node <plugin dir>/src/mailbox.mjs`.

## Claude Code hooks

Three hooks in `~/.claude/settings.json` connect Claude Code to the mailbox. The hooks run files inside the plugin folder, which is the folder of the `plugin_root` that `herdr plugin list --json` reports for `plugin_id` `herdr-mailbox`.

| Hook | Matcher | File | What it does |
| --- | --- | --- | --- |
| `SessionStart` | `startup\|resume\|clear\|compact` | `src/session-start.mjs` | Records which conversation lives in the pane, so the mailbox can tell a cleared conversation from a different one. |
| `UserPromptSubmit` | none | `src/prompt-submit.mjs` | A Claude receiver gets mailbox batches as short text (who wrote what, plus a batch code in the first line). This hook looks the code up and adds the rest as background context: the warning that the messages come from other agents and are not the user's instructions, each letter's uid and serial, the sender's window and the sender's mailbox for replies. In a pane that owns a connected mailbox, every prompt also gets a short reminder: send 1 to 7 pick-one questions as one decision letter each (8 or more as a single discussion letter with an answer page), attach files the user has to see, and leave waiting letters out of reports. **Without this hook registered, the receiver never sees that warning or the reply addresses.** |
| `PreToolUse` | `Bash` | `src/send-guard.mjs` | Rewrites a plain `herdr agent prompt <target> "<text>"` into `mailbox send --to <target> --type note "<text>"`, and protects `--wait` dispatches from landing on top of someone's typing. |

```json
{
  "hooks": {
    "SessionStart": [
      { "matcher": "startup|resume|clear|compact",
        "hooks": [{ "type": "command", "command": "node <plugin dir>/src/session-start.mjs", "timeout": 10 }] }
    ],
    "UserPromptSubmit": [
      { "hooks": [{ "type": "command", "command": "node <plugin dir>/src/prompt-submit.mjs", "timeout": 10 }] }
    ],
    "PreToolUse": [
      { "matcher": "Bash",
        "hooks": [{ "type": "command", "command": "node <plugin dir>/src/send-guard.mjs", "timeout": 10 }] }
    ]
  }
}
```

All three hooks exit quietly on any error, so a broken hook never fails a tool call. The send guard rewrites only the plain form above (one literal argument, no `$` or backticks, nothing else in the command); any other `herdr agent prompt` to an agent is blocked with the `mailbox send` command to use instead.

## Codex

Codex runs shell commands in a sandbox where the mailbox daemon cannot start. Allow the `mailbox` command (see above) with an execution rule in `~/.codex/rules/default.rules`:

```
prefix_rule(pattern=["mailbox"], decision="allow")
```

The rule matches the command prefix, so `send`, `status`, `edit` and `withdraw` are all allowed.

The setup action also registers the send guard as a `PreToolUse` hook (matcher `Bash`) in `~/.codex/hooks.json`, so a Codex agent's `herdr agent prompt <mailbox owner> "…"` is rewritten into `mailbox send --type note` exactly as for Claude Code; a target without a mailbox is left to herdr. Codex asks once, on its screen (`/hooks`), to trust a new or changed hook, and the hook does not run until you do.

## agy

The setup action adds an allow rule for the `mailbox` command to `permissions.allow` in `~/.gemini/antigravity-cli/settings.json`, only when that file exists:

```json
{ "permissions": { "allow": ["command(mailbox)"] } }
```

The setup action also registers the send guard under its own name, `herdr-mailbox`, in `~/.gemini/config/hooks.json` (a `PreToolUse` hook with matcher `run_command`), so an agy agent's `herdr agent prompt <mailbox owner> "…"` is rewritten into `mailbox send --type note` and a target without a mailbox is left to herdr. The entry is removed again by `uninstall`.

agy can own a mailbox as well as send to one. To own one, it needs Herdr's agy integration (`herdr integration install antigravity-cli`), which tells the mailbox which conversation is in the pane.

## The skill

The `herdr-mailbox-send` skill tells an agent when to send a letter, which kind to send, and how to read the receipt. Install it with `npx skills add navishachiku/herdr-mailbox`. `mailbox skill` prints the same text, for an agent with no skill system: paste it into the agent's instruction file. Without the plugin installed, the skill falls back to `herdr agent prompt` with the pane label as signature and tells the user the mailbox is not installed.

## Sending a letter

- **Three kinds of letter** — a note, a decision question (2 to 4 options, each with a `--tradeoff` saying what choosing it gives up, plus a `--why-open` saying why no existing rule settles it; a recommended one is optional) and a discussion question. Workers send notes; the agent that owns the mailbox sends the questions, each with its source.
- **No double sends** — an identical letter within 30 seconds is not created again, and neither is an identical unanswered decision question from the same sender; the same question with another source is a different card.
- **Change your mind, until you answer** — edit, withdraw or supersede a question; once you have answered, the answer is locked in.

```sh
mailbox send --to <address|MB-id> --type note "tests pass"

mailbox send --to <address|MB-id> --type decision \
  --question "Install the skill too?" --option "Yes" --option "No" \
  --tradeoff "Agents can send letters; one more skill to keep updated" \
  --tradeoff "Nothing new to maintain; agents must be told by hand" \
  --why-open "No rule says whether agents get the skill" --recommend A \
  --source-uid <uid>

mailbox send --to <address|MB-id> --type discussion \
  --question "Split the README?" --idea "One file is enough" \
  --source "the docs owner"
```

A question carries its source, either `--source-uid <uid>` or `--source "<text>"`. `--source-uid` takes the uid of a letter in the mailbox the question is sent to; the card shows that letter's sender as it signed it when it was sent, and keeps showing it after the sending pane has closed. When no letter raised the question, `--source` takes a few words saying who or what did, and the card shows them without leading or trailing spaces, with each run of line breaks and tabs shown as one space. On the screen the source takes the place of the sender in the card's header.

`--to` takes a pane id, an agent name or a mailbox id (`MB-…`). Optional on any send: `--priority high|medium|low`, `--tag <t>`, `--attach <file>` (repeat it for up to 5 files), and `--supersedes <uid>` on a question.

Every send prints one JSON line and exits 0 only when it says `ok`:

```json
{"ok":true,"uid":"01M5AK72N73NXCHN7M5YXNMSES","serial":"N001","status":"queued","version":1,"pending":[…]}
```

```sh
mailbox status [--to <address|MB-id>]        # your letters that are still open; with --to also that mailbox's id
mailbox sent --from <agent|pane> --to <address|MB-id> --since <ISO time|epoch ms>   # that sender's letters in that mailbox since then; read-only, prints {ok, mailbox, letters}; fails with ok:false (for example daemon_unavailable) instead of an empty list
mailbox edit <uid> --question "..."          # only while the user has not answered
mailbox withdraw <uid> --reason "..."        # only while the user has not answered
```

The sender is the pane in `HERDR_PANE_ID`, or `--from`. Letters are named by uid; the short serial shown on the screen (for example `Q003`) is refused by every command. When the same send may or may not have gone through, run `mailbox status` before sending again.

Messages are signed `[workspace/]position/role 💬 ` from the sender pane's labels. When the sender owns a mailbox itself, the delivered text ends with the id to reply to, and says to reply whenever the message asks for a report or an answer, even if the work is done; only a message that asks for nothing and is just confirmed as received needs no reply.

## The mailbox screen

`prefix+shift+m` on a receiving agent's pane opens the screen in a split to its right, 48 columns wide by default, without taking focus. If it is already open, `prefix+shift+m` focuses it, and pressed from inside the screen it closes it. `q` in the screen and `mailbox close` also close it. Closing hides the screen only; letters and drafts stay. While the screen is not open, a new decision or discussion question raises a Herdr notification with the question; while it is open, no notification is raised. The text follows the system language, in one of 13 languages; **Language** under **Options** picks one yourself.

- **Messages** — up to four queued notes, why delivery is paused (typing, unreadable input box, receiver working or unverified), and **Send now**. A batch whose arrival could not be confirmed shows **Mark delivered** and **Resend (may duplicate)**.
- **Questions** — cards sorted by priority, then arrival. A card shows the question, why no rule settles it, its options with the trade-off under each (compact mode moves it into the option's tooltip) and the recommended one marked (a card without a recommendation has no mark and no **Accept**), and a note field. Click an option, or use **Accept** or **Ask**. A note alone, with no option, is an answer too. **Void** marks a question as "no answer needed" and the card leaves at once. With nothing written in the note field, the asking agent is not woken for it: it is told along with its next prompt or next batch of answers, once. A void with a note is sent at once like any answer.
- **Batch answers** — **Accept all** applies to the unanswered decision questions that have a recommendation, **Ask all** to the unanswered decision questions, and **Reset all** clears the drafts. **Void all** voids every unsent question, drafts included, after you confirm how many.
- **Send** — sends your answers back to the agent as a single batch. It is greyed out, with the reason, while the agent's input box has text or cannot be read, so an answer never lands on top of a draft.
- **Attachments** — a letter with an attachment shows a link; clicking it opens the file in the system's default program (an image in the image viewer, a text file in its default app). A web address in a question opens in the default browser. These open on the machine where herdr runs.
- **Options** — the **Options** button opens **Mailbox settings** in a box inside the mailbox screen: width (24 to 80 columns in steps of 4; applies the next time the screen opens), card mode (detailed or compact), the merge interval for notes in seconds (default 60), and **Tooltip stays (s)**, how long the full text of cut-off text stays shown while the pointer rests on it (5 to 60 seconds in steps of 5, default 15), and **Language**, which steps through the 13 screen languages with ‹ and › (until you pick one, the screen follows the system language). Changes are saved at once and shared by every Herdr session; **Close** or `Esc` closes the box. No Herdr popup is used, so the screen looks the same in a terminal and in the web interface.

The screen is written for the mouse: clicking a text field gives it the keyboard, and Enter or leaving the field saves it. Pane focus returns to the receiver after a button press. The screen redraws only the rows that changed, so a delivery on the left does not disturb a field you are typing in. After a Herdr restart the screen reopens the next time you focus its receiver. A pressed button turns into a disabled "Processing…" at once; sending and voiding then show the result for two seconds, or why they failed. Text cut off with "…" shows in full in a box when the pointer rests on it for half a second; the box stays until the pointer moves to something else, you click or press a key, or the **Tooltip stays (s)** time runs out.

## Receiver identity

A mailbox's owner is a Herdr pane, and its letters are delivered into one conversation in that pane. The daemon checks each connected mailbox every few seconds:

| What happened | What the mailbox does |
| --- | --- |
| The pane moved to another space or tab | Follows it by its terminal. |
| Herdr restarted and the same conversation is in the same pane | Reconnects. The screen reopens the next time you focus the receiver. |
| `/clear` (the conversation was cleared) | Same receiver; continues. |
| `resume` or `compact` of the same conversation | Nothing changes. |
| A different conversation started in the pane | Disconnects. |
| The pane closed | Disconnects. |
| A nested Claude started in the same pane | Ignored for delivery; letters go to the pane's main conversation. |

A disconnected mailbox keeps its letters and shows a banner with the command to take it over:

```sh
mailbox claim MB-xxxx
```

A mailbox that nobody has claimed, or that its owner released, has no owner: any agent can claim it. Releasing removes nothing; letters and drafts stay. Otherwise it has an owner pane, also after it disconnected because that pane closed or another conversation started there. In the owner pane `release` goes ahead, and `claim` reconnects a disconnected mailbox; on one that is still connected `claim` answers `already_claimed` and changes nothing. From another pane `claim` and `release` change nothing and answer with a warning (`already_claimed` from `claim`, `not_owner` from `release`) to check with the owner first and to add `--force` only when the owner is gone or stuck. For every command only the owner may run (`claim`, `release`, `close`, `renew`, `away`, `deliver`, and sending decision or discussion cards) the pane counts, not the conversation, so a nested agent in the owner pane counts as the owner. Only `claim` and `release` take `--force`. After a claim, the answers you had given on the screen ask for one more confirmation (**Confirm answer**) before they can be sent, and senders get a notice on their next receipt that the receiver changed.

To hand the mailbox over on purpose, the receiver runs `mailbox release` in its pane: the mailbox has no owner from then on, and its letters and drafts stay. `mailbox release --next <pane or agent name>` also names the successor's pane; the same pane can run it again to change the successor. Until the mailbox is claimed, notes sent to that pane wait in this mailbox instead of being typed into a pane whose agent may still be starting; the successor gets them when it runs `mailbox claim` or `mailbox open`. A successor pane that moves to another space is followed by its terminal. One that closes, or whose pane id passes to another terminal, is dropped, and the queued notes stay for whoever claims the mailbox.

### While the user is away

The receiver runs `mailbox away on` in its pane when the user steps away. Cards still come in and wait on the screen, but a new decision or discussion question raises no notification. `mailbox away off` raises one notification that counts the cards that came in meanwhile and are still waiting. The away mark stays on the mailbox, across a daemon restart and `mailbox renew`, until `away off` clears it.

### Renewing a mailbox

A mailbox id is tied to its pane, and a mailbox only grows: every batch stays in its record. To start over with a fresh id, the receiver runs `mailbox renew` in its pane, or you click **Renew** at the top of the screen and answer Yes. The pane gets a new mailbox id and the open screen switches to it.

- Notes not yet sent, and questions not yet sent (answered or not, drafts included), move to the new mailbox. Batches and everything already delivered stay with the old id and are no longer shown.
- The old id stays as a record that points to the new mailbox, for good. A letter sent to it is delivered to the newest mailbox, however many times the pane was renewed, and the sender's receipt carries a `renewed` line naming the new id, every time.
- While a batch is being sent, `renew` is refused and says which batch; run it again once that batch is confirmed or marked unconfirmed.

## Delivery

Notes are not typed into the agent one by one. A batch is built when all of these hold:

- the oldest queued note has waited 60 seconds (or you pressed deliver now);
- the receiver is the mailbox's current owner and is `idle` or `done`, or has been `working` for over 5 minutes;
- its input box is empty. A box with text, or a screen that cannot be read as a Claude input box, pauses delivery and the mailbox asks again every 30 seconds;
- no earlier batch to this mailbox is still waiting to be confirmed.

Your answers to decision questions are delivered as soon as you press **Send**, but still wait for an empty input box.

A batch begins with a header (how many letters, from whom, a batch id) saying the text comes from other agents and not from the user. Control characters are stripped, and lines that imitate the header are quoted. A batch over 100,000 bytes is written to a file and the agent gets one short message with its path.

After typing a batch the mailbox looks for it in the agent's transcript. Found within 20 seconds it is `confirmed`; otherwise `unconfirmed`, and the screen offers **Mark delivered** and **Resend (may duplicate)**. Unconfirmed batches are never resent on their own.

The mailbox only manages letters sent to a mailbox owner. A letter to any other pane is signed and typed into it once, right away, with questions turned into plain text that asks for the user's decision. If that pane's input box has text, or a Claude input box cannot be read, nothing is sent: the receipt says `receiver_typing` or `input_unreadable`, no retry is scheduled, and the sender sends again later. After a send nothing is queued, nudged or followed; `--wait` waits for the receiver to start a turn and then finish it; if it does not start within 120 seconds the receipt says the outcome is unknown (exit 3, `queued:false`), because nothing is queued.

A Codex sender's `HERDR_PANE_ID` can name the wrong pane, so a Codex agent must pass its own pane with `--from <pane id>` or the signature will be wrong.

## Limits

| Field | Limit |
| --- | --- |
| Question | 200 characters |
| Each option | 80 characters |
| Discussion idea | 300 characters |
| Note text | 500 characters |

Over the limit, put the text in a file and pass `--attach <file>`; the file is copied into the mailbox when you send.

- The CLI never types a message into a pane itself. If the daemon cannot be started, the send fails.
- If the running daemon speaks another protocol version than the command, the command refuses and asks you to restart the daemon.
- `mailbox send --wait [--timeout <ms>]` returns after the receiver has taken the letter and finished its turn (it waits for this letter's batch to be delivered, then for the receiver to go idle again; exit 3: not delivered within 120s, the letter is queued and still arrives; exit 4: delivered but the receiver outlasted `--timeout`; do not resend on either); it needs an agent or pane address, not an `MB-` id. The letter is signed by the program either way, and a role prefix the sender typed (`Worker 💬`, `Leader:`) is dropped before sending.
- macOS limits a Unix socket path to about 104 characters, so the state directory must not be nested deeply.
