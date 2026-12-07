# Slack app for Creative Hub

When a request is sent, the worker opens a channel for the project, adds the default people
(Ana and Nabor) and whoever asked, and posts the brief with the Monday and Drive links. It never
deletes or archives anything on Slack. It reads messages only in the project channels it opened
itself, to tell the requester on their card in Creative Hub that someone wrote there.

## Install (once)

1. https://api.slack.com/apps → **Create New App** → **From a manifest** → pick the Vilore
   workspace → paste `app-manifest.json` → **Create**.
2. **Install to Workspace**. If the workspace requires approval, a Slack admin approves it.
3. **OAuth & Permissions** → copy the **Bot User OAuth Token** (`xoxb-…`).
4. Set it as `SLACK_BOT_TOKEN` in `.env` and on Vercel (never paste it in Slack or chat).

## Settings

| Variable                 | Meaning                                                              |
| ------------------------ | -------------------------------------------------------------------- |
| `SLACK_BOT_TOKEN`        | Bot token. Empty: the Slack step is off.                             |
| `SLACK_CHANNEL_PRIVATE`  | `true` for private channels (default), `false` for public ones.      |
| `SLACK_DEFAULT_MEMBERS`  | Emails added to every project channel, comma-separated (Ana, Nabor). |
| `SLACK_KICKOFF_MENTIONS` | Emails mentioned in the first message ("this one is for you").       |
| `SLACK_KICKOFF_GIFS`     | GIF links, comma-separated; one per request, empty = no GIF.         |

## Scopes and why

- `channels:manage`, `groups:write`: create public or private channels and invite people.
- `chat:write`: post the brief in the channel the bot made.
- `users:read`, `users:read.email`: find people by email to invite them.
- `files:write`: post the brief as a PDF right under the first message, in the channel. Without it the
  message is posted and the PDF is left out.

The first message follows Ana's hand-written posts: "We have something new from Pedro!", a GIF,
the project line (`01.07 – LC – Title`, as on Monday), type, brand, priority and dates, the
objective and key message, links (Monday, Drive, the brief's Google Doc, Creative Hub), who asked
and who is involved, the mentions and a closing line picked from a few.

- `channels:history`, `groups:history`: read the messages of the project channels the bot is in,
  for the line on the request's card ("Florence asks Ana to confirm the copy", with a link to the
  message). The bot is only in the channels it opened, so it cannot read anything else, and it
  never reads direct messages. Thread replies are not read.

Adding these scopes to an app that is already installed needs **Reinstall to Workspace**
(OAuth & Permissions). Until then Creative Hub works as before and the cards have no Slack line.

What is kept from Slack: for each project channel, the newest message a person other than the
requester wrote (author, time, text up to 4000 characters) and a one-sentence summary of it.
