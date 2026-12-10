#!/usr/bin/env node
// phone-ping: push a notification via ntfy when Claude finishes replying.
// `start` (UserPromptSubmit) records the time; `stop` (Stop) sends the ping.
const fs = require('fs')
const os = require('os')
const path = require('path')

const mode = process.argv[2]
const LOG = path.join(os.tmpdir(), 'phone-ping.log')
const log = m => { try { fs.appendFileSync(LOG, `${new Date().toISOString()} ${m}\n`) } catch {} }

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

let raw = ''
process.stdin.on('data', c => (raw += c))
process.stdin.on('end', () => {
  main().catch(e => log('error: ' + e)).finally(() => process.exit(0)) // never disturb the session
})

async function main() {
  const input = JSON.parse(raw || '{}')
  const sid = String(input.session_id || 'unknown').replace(/[^\w-]/g, '')
  const stamp = path.join(os.tmpdir(), `phone-ping-${sid}.start`)

  if (mode === 'start') {
    fs.writeFileSync(stamp, String(Date.now()))
    return
  }
  log(`stop hook fired (stop_hook_active=${input.stop_hook_active})`)
  if (mode !== 'stop' || input.stop_hook_active) return

  const topic = opt('topic', '').trim()
  if (!topic) return log('no topic configured')

  const minMs = Number(opt('minSeconds', '0')) * 1000
  let started = Date.now()
  try { started = Number(fs.readFileSync(stamp, 'utf8')) } catch {}
  if (Date.now() - started < minMs) return log(`skipped: reply took ${Date.now() - started}ms`)

  let server = opt('server', 'https://ntfy.sh').trim().replace(/\/+$/, '')
  if (!/^https?:\/\//i.test(server)) server = 'https://' + server

  const project = path.basename(input.cwd || process.cwd()) || 'Claude Code'
  const preview = opt('includePreview', 'true') !== 'false' ? lastAnswer(input) : ''

  const res = await fetch(`${server}/${encodeURIComponent(topic)}`, {
    method: 'POST',
    headers: { Title: `Claude - ${project}`, Tags: 'speech_balloon' },
    body: preview || 'Claude replied.',
    signal: AbortSignal.timeout(10000),
  })
  log(`sent: HTTP ${res.status}`)
}

function lastAnswer(input) {
  if (typeof input.last_assistant_message === 'string') return clean(input.last_assistant_message)
  try {
    const lines = fs.readFileSync(input.transcript_path, 'utf8').trim().split('\n')
    for (let i = lines.length - 1; i >= 0; i--) {
      const m = JSON.parse(lines[i])
      if (m.type !== 'assistant') continue
      const text = (m.message?.content || []).filter(b => b.type === 'text').map(b => b.text).join(' ')
      if (text.trim()) return clean(text)
    }
  } catch {}
  return ''
}

const clean = s => s.replace(/\s+/g, ' ').trim().slice(0, 300)
