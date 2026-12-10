# phone-ping

A Claude Code plugin that sends a push notification to your phone (through [ntfy](https://ntfy.sh)) so you don't have to watch the terminal.

You get a ping when:
- **Claude finishes a reply**, showing the *end* of the reply (usually where the decision or question is).
- **Claude needs you**: a permission prompt or a question is waiting (high priority).
- **A background task reports back**, as long as it's been longer than your minimum time since you last typed a message.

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

- **Notifications show up in the ntfy app but your phone doesn't alert (common on iPhone):** this is a limitation of ntfy's iOS app, which relies on silent pushes that iOS may delay or drop. Turn on Background App Refresh and turn off Low Power Mode, and try `priority` 5.

- Nothing arrives: check the topic matches exactly in the app and in the plugin settings, and that the phone has notification permission for ntfy.
- Turn on the `debug` option, reproduce the problem, then read `~/.claude/phone-ping/phone-ping.log` (`%USERPROFILE%\.claude\phone-ping\phone-ping.log` on Windows).
- After updating the plugin, run `/plugin marketplace update phone-ping`, then `/plugin update phone-ping@phone-ping`, then `/reload-plugins`.

## Requirements

[Node.js](https://nodejs.org) 18+ on your PATH (used by the hook script).

## Options

| Option | Default | Meaning |
| --- | --- | --- |
| `topic` | – (required) | Your ntfy topic. Anyone who knows it can read your notifications, so keep it secret. |
| `server` | `https://ntfy.sh` | Use your own server if you self-host. |
| `minSeconds` | `0` | Only send "finished" pings when at least this long has passed since your last message. Background-task updates count from your last message, not from the update itself. |
| `includePreview` | `true` | Include the end of Claude's reply. Off sends just "Claude replied." |
| `priority` | `4` | ntfy priority for "finished" pings (1 min, 3 default, 4 high, 5 urgent). Higher priorities are more likely to alert reliably, especially on iPhone. "Needs you" pings are always at least 4. |
| `previewChars` | `250` | How much of the end of the reply to include. |
| `notifyOnInput` | `true` | Also ping when Claude is waiting for a permission or an answer. |
| `debug` | `false` | Log what the hook does to `~/.claude/phone-ping/phone-ping.log`, for troubleshooting. |

## Privacy

With previews on, the last `previewChars` characters of each reply are sent to the ntfy server. Use `includePreview: false` or a self-hosted server if that matters.

## License

MIT
