# Slack app for Creative Hub

When a request is sent, the worker opens a channel for the project, adds the default people
(Ana and Nabor) and posts the brief with the Monday and Drive links. It never deletes or
archives anything on Slack, and it doesn't read messages.

## Install (once)

1. https://api.slack.com/apps → **Create New App** → **From a manifest** → pick the Vilore
   workspace → paste `app-manifest.json` → **Create**.
2. **Install to Workspace**. If the workspace requires approval, a Slack admin approves it.
3. **OAuth & Permissions** → copy the **Bot User OAuth Token** (`xoxb-…`).
4. Set it as `SLACK_BOT_TOKEN` in `.env` and on Vercel (never paste it in Slack or chat).

## Settings

| Variable                | Meaning                                                              |
| ----------------------- | -------------------------------------------------------------------- |
| `SLACK_BOT_TOKEN`       | Bot token. Empty: the Slack step is off.                             |
| `SLACK_CHANNEL_PRIVATE` | `true` for private channels (default), `false` for public ones.      |
| `SLACK_DEFAULT_MEMBERS` | Emails added to every project channel, comma-separated (Ana, Nabor). |

## Scopes and why

- `channels:manage`, `groups:write`: create public or private channels and invite people.
- `chat:write`: post the brief in the channel the bot made.
- `users:read`, `users:read.email`: find people by email to invite them.

Reading messages (`channels:history`, `groups:history`) is not requested. It would only be
needed later for "Nabor wrote to you on Slack", and that is a separate privacy decision.
