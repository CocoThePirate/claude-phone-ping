#!/usr/bin/env node
// phone-ping: push a notification via ntfy when Claude finishes replying.
// `start` (UserPromptSubmit) records the time; `stop` (Stop) sends the ping.
const fs = require('fs')
const os = require('os')
const path = require('path')

const mode = process.argv[2]
const opt = (k, d) => {
  const v = process.env[`CLAUDE_PLUGIN_OPTION_${k.toUpperCase()}`]
  return v === undefined || v === '' ? d : v
}

let raw = ''
process.stdin.on('data', c => (raw += c))
process.stdin.on('end', () => {
  main().catch(() => {}).finally(() => process.exit(0)) // never disturb the session
})

async function main() {
  const input = JSON.parse(raw || '{}')
  const sid = String(input.session_id || 'unknown').replace(/[^\w-]/g, '')
  const stamp = path.join(os.tmpdir(), `phone-ping-${sid}.start`)

  if (mode === 'start') {
    fs.writeFileSync(stamp, String(Date.now()))
    return
  }
  if (mode !== 'stop' || input.stop_hook_active) return

  const topic = opt('topic', '').trim()
  if (!topic) return

  const minMs = Number(opt('minSeconds', '0')) * 1000
  let started = Date.now()
  try { started = Number(fs.readFileSync(stamp, 'utf8')) } catch {}
  if (Date.now() - started < minMs) return

  let server = opt('server', 'https://ntfy.sh').trim().replace(/\/+$/, '')
  if (!/^https?:\/\//i.test(server)) server = 'https://' + server

  const project = path.basename(input.cwd || process.cwd()) || 'Claude Code'
  const preview = opt('includePreview', 'true') !== 'false' ? lastAnswer(input) : ''

  await fetch(`${server}/${encodeURIComponent(topic)}`, {
    method: 'POST',
    headers: { Title: `Claude - ${project}`, Tags: 'speech_balloon' },
    body: preview || 'Claude replied.',
    signal: AbortSignal.timeout(10000),
  })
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
