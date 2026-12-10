# phone-ping

A Claude Code plugin that sends a push notification to your phone (through [ntfy](https://ntfy.sh)) whenever Claude finishes a reply — handy when you've tabbed away from the terminal or desktop app.

## Setup

1. **Phone:** install the [ntfy app](https://ntfy.sh) (iOS / Android) and subscribe to a private, hard-to-guess topic, e.g. `claude-9f3k2x7q`. No account needed.
2. **Install the plugin** by typing this at the Claude Code prompt:
   ```
   /plugin install phone-ping --marketplace CocoThePirate/claude-phone-ping
   ```
   Pick the **user** scope so it works in every project.
3. **Enter your topic** when prompted (change it later in `/config` under plugins → phone-ping).
4. **Already-open chats:** run `/reload-plugins` in each one. New chats pick it up automatically.
5. **Test it:** send Claude any message and wait for the reply. A notification should appear on your phone.

### Troubleshooting

- Nothing arrives: check the topic matches exactly in the app and in the plugin settings, and that the phone has notification permission for ntfy.
- Run `claude --debug` to see any `phone-ping` errors.

## Requirements

[Node.js](https://nodejs.org) 18+ on your PATH (used by the hook script).

## Options

| Option | Default | Meaning |
| --- | --- | --- |
| `topic` | – (required) | Your ntfy topic. Anyone who knows it can read your notifications, so keep it secret. |
| `server` | `https://ntfy.sh` | Use your own server if you self-host. |
| `minSeconds` | `0` | Only notify for replies that took at least this long. |
| `includePreview` | `true` | Include the start of Claude's reply. Turn off to send just "Claude replied." |

## Privacy

With previews on, the first 300 characters of each reply are sent to the ntfy server. Use `includePreview: false` or a self-hosted server if that matters.

## License

MIT
