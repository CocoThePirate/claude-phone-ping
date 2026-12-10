#!/usr/bin/env node
// phone-ping: push notifications to your phone via ntfy.
//   start   (UserPromptSubmit) remember when you last sent a real message
//   stop    (Stop)             Claude finished a reply -> ping, if it has been long enough
//   attention (Notification)   Claude is waiting on you (permission, a question) -> ping
const fs = require('fs')
const os = require('os')
const path = require('path')

const mode = process.argv[2]

// Options arrive as CLAUDE_PLUGIN_OPTION_* env vars; fall back to the saved settings.
let saved = {}
try {
  const s = JSON.parse(fs.readFileSync(path.join(os.homedir(), '.claude', 'settings.json'), 'utf8'))
  const all = s.pluginConfigs || {}
  const key = Object.keys(all).find(k => k.split('@')[0] === 'phone-ping')
  saved = (key && all[key].options) || {}
} catch {}

const opt = (k, d) => {
  const v = process.env[`CLAUDE_PLUGIN_OPTION_${k.toUpperCase()}`] ?? saved[k]
  return v === undefined || v === '' ? d : String(v)
}

// Runtime files live in a private folder, not the shared temp folder: on a shared Linux machine
// another user could plant a symlink there and make the hook overwrite or truncate their target.
const DIR = path.join(os.homedir(), '.claude', 'phone-ping')
const privateDir = () => {
  fs.mkdirSync(DIR, { recursive: true, mode: 0o700 })
  try { fs.chmodSync(DIR, 0o700) } catch {}
}

// Debug log: off unless the `debug` option is on. Capped so it can never grow without bound.
const LOG = path.join(DIR, 'phone-ping.log')
const debug = opt('debug', 'false') === 'true'
const log = m => {
  if (!debug) return
  try {
    privateDir()
    if (fs.existsSync(LOG) && fs.statSync(LOG).size > 200_000) fs.truncateSync(LOG, 0)
    fs.appendFileSync(LOG, `${new Date().toISOString()} ${m}\n`, { mode: 0o600 })
  } catch {}
}

let raw = ''
process.stdin.on('data', c => (raw += c))
process.stdin.on('end', () => {
  main().catch(e => log('error: ' + e)).finally(() => process.exit(0)) // never disturb the session
})

// Background-task wake-ups reach UserPromptSubmit too. They are not messages you typed,
// so they must not restart the clock; otherwise a short update after a long task looks short.
const isSystemWakeup = p => /<task-notification|SYSTEM NOTIFICATION|<system-reminder>/.test(p)

async function main() {
  const input = JSON.parse(raw || '{}')
  const sid = String(input.session_id || 'unknown').replace(/[^\w-]/g, '')
  const stamp = path.join(DIR, `${sid}.start`)

  if (mode === 'start') {
    const prompt = String(input.prompt || '')
    if (isSystemWakeup(prompt)) return log('start: system wake-up, clock not reset')
    privateDir()
    fs.writeFileSync(stamp, String(Date.now()), { mode: 0o600 })
    return log('start: clock reset by your message')
  }

  if (mode === 'stop') {
    log(`stop fired (stop_hook_active=${input.stop_hook_active})`)
    if (input.stop_hook_active) return
    const minMs = Number(opt('minSeconds', '0')) * 1000
    let since = Date.now()
    try { since = Number(fs.readFileSync(stamp, 'utf8')) } catch {}
    const elapsed = Date.now() - since
    if (elapsed < minMs) return log(`stop: skipped, ${elapsed}ms since your last message`)
    const body = opt('includePreview', 'true') !== 'false' ? preview(lastAnswer(input)) : ''
    return send(input, { body: body || 'Claude replied.', tags: 'speech_balloon', priority: level() })
  }

  if (mode === 'attention') {
    if (opt('notifyOnInput', 'true') === 'false') return
    const type = String(input.notification_type || '')
    // Claude's idle reminder comes after the "finished" ping you already got.
    if (type === 'idle_prompt') return log('attention: idle_prompt ignored')
    return send(input, {
      title: 'needs you',
      body: String(input.message || 'Claude needs your attention.').slice(0, 300),
      tags: 'raised_hand',
      priority: Math.max(4, level()), // never quieter than "high"
    })
  }
}

// ntfy priority 1-5 (3 is ntfy's default).
function level() {
  const n = Math.round(Number(opt('priority', '4')))
  return n >= 1 && n <= 5 ? n : 4
}

async function send(input, { title = 'replied', body, tags, priority }) {
  const topic = opt('topic', '').trim()
  if (!topic) return log('no topic configured')

  let server = opt('server', 'https://ntfy.sh').trim().replace(/\/+$/, '')
  if (!/^https?:\/\//i.test(server)) server = 'https://' + server

  const project = path.basename(input.cwd || process.cwd()) || 'Claude Code'
  // HTTP headers must be plain ASCII.
  const header = `Claude ${title} - ${project}`.replace(/[^\x20-\x7e]/g, '')

  const res = await fetch(`${server}/${encodeURIComponent(topic)}`, {
    method: 'POST',
    headers: { Title: header, Tags: tags, Priority: String(priority) },
    body,
    signal: AbortSignal.timeout(10000),
  })
  log(`sent "${header}": HTTP ${res.status}`)
}

function lastAnswer(input) {
  if (typeof input.last_assistant_message === 'string') return input.last_assistant_message
  try {
    const lines = fs.readFileSync(input.transcript_path, 'utf8').trim().split('\n')
    for (let i = lines.length - 1; i >= 0; i--) {
      const m = JSON.parse(lines[i])
      if (m.type !== 'assistant') continue
      const text = (m.message?.content || []).filter(b => b.type === 'text').map(b => b.text).join('\n')
      if (text.trim()) return text
    }
  } catch {}
  return ''
}

// The decision or question is usually at the end, so keep the LAST sentences that fit.
function preview(markdown) {
  const max = Math.max(40, Number(opt('previewChars', '250')) || 250)
  const text = markdown
    .replace(/```[\s\S]*?```/g, ' ')           // fenced code
    .replace(/`([^`]*)`/g, '$1')                // inline code
    .replace(/!?\[([^\]]*)\]\([^)]*\)/g, '$1')  // links and images -> their text
    .replace(/^\s{0,3}#{1,6}\s+/gm, '')         // headings
    .replace(/^\s*[-*+]\s+/gm, '')              // bullets
    .replace(/^\s*\d+[.)]\s+/gm, '')            // numbered items
    .replace(/[*_~]{1,3}([^*_~\n]+)[*_~]{1,3}/g, '$1') // bold / italic / strike
    .replace(/<[^>]+>/g, '')                    // stray html
  // Sentences end at . ! ? or a line break (bullets and headings rarely end in a period).
  const sentences = text.split(/(?<=[.!?])\s+|\n+/).map(s => s.replace(/\s+/g, ' ').trim()).filter(Boolean)

  let out = ''
  for (let i = sentences.length - 1; i >= 0; i--) {
    const next = out ? `${sentences[i]} ${out}` : sentences[i]
    if (next.length > max) break
    out = next
  }
  if (!out && sentences.length) out = '…' + sentences[sentences.length - 1].slice(-(max - 1)) // one huge sentence
  return out
}
