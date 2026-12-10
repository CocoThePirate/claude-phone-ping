import type { Register } from 'claude-code'

const PREVIEW_CHARS = 300

export const register: Register = (on, options) => {
  const topic = String(options.topic ?? '').trim()
  const server = String(options.server ?? 'https://ntfy.sh').replace(/\/+$/, '')
  const minMs = Number(options.minSeconds ?? 0) * 1000
  const includePreview = options.includePreview !== false

  on('turn.complete', async ($, e, next) => {
    const result = await next(e)

    // Main conversation only; skip subagents, interrupts and failures.
    if (!topic || e.agentId !== undefined) return result
    if (e.reason !== 'answer' || e.durationMs < minMs) return result

    try {
      const cwd = await $.session.cwd()
      const project = cwd.split(/[\\/]/).filter(Boolean).pop() ?? 'Claude Code'
      const preview = e.answer.replace(/\s+/g, ' ').trim().slice(0, PREVIEW_CHARS)

      await $.http.fetch(`${server}/${encodeURIComponent(topic)}`, {
        method: 'POST',
        headers: { Title: `Claude · ${project}`, Tags: 'speech_balloon' },
        body: includePreview && preview ? preview : 'Claude replied.',
        timeoutMs: 10_000,
      })
    } catch {
      // A failed ping must never disturb the session.
    }

    return result
  })
}
