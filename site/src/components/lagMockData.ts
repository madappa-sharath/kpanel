// Sample data for the landing page's Lag tab mock (LagMock.astro). The page
// renders the first window on the server and the browser keeps stepping the same
// simulation, so the static and animated versions show the same numbers.

export const SAMPLE_S = 5
export const WINDOW = 36

export interface TopicState {
  topic: string
  lag: number
  in: number
  out: number
}

interface TopicModel {
  topic: string
  baseIn: number
  baseLag: number
  swing: number
  period: number
  phase: number
}

const MODELS: TopicModel[] = [
  { topic: 'clickstream-raw', baseIn: 20, baseLag: 2500, swing: 450, period: 40, phase: -1.4 },
  { topic: 'user-events', baseIn: 29, baseLag: 4200, swing: 350, period: 52, phase: -0.6 },
]

export const CHARTED = 'clickstream-raw'

function rng(seed: number) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

export class LagSim {
  private rand = rng(7)
  step = 0
  topics: TopicState[]
  /** Samples of the charted topic, oldest first. */
  history: TopicState[] = []

  constructor() {
    this.topics = MODELS.map((m) => ({
      topic: m.topic,
      lag: m.baseLag + m.swing * Math.sin(m.phase),
      in: m.baseIn,
      out: m.baseIn,
    }))
    for (let i = 0; i < WINDOW; i++) this.tick()
  }

  tick() {
    this.step++
    this.topics = this.topics.map((t, i) => {
      const m = MODELS[i]
      const noise = () => (this.rand() - 0.5) * 2
      const inRate = Math.max(0, m.baseIn + noise() * 0.8 + Math.sin(this.step / 7 + i) * 0.8)
      const target = m.baseLag + m.swing * Math.sin(this.step / (m.period / (2 * Math.PI)) + m.phase)
      const wanted = (target - t.lag) * 0.06
      const outRate = Math.max(0, inRate * 0.8 - wanted / SAMPLE_S + noise() * 1.2)
      return { topic: t.topic, in: inRate, out: outRate, lag: Math.max(0, t.lag + (inRate - outRate) * SAMPLE_S) }
    })
    this.history.push(this.topics.find((t) => t.topic === CHARTED)!)
    if (this.history.length > WINDOW) this.history.shift()
  }

  view() {
    const totalLag = this.topics.reduce((a, t) => a + t.lag, 0)
    const totalIn = this.topics.reduce((a, t) => a + t.in, 0)
    const totalOut = this.topics.reduce((a, t) => a + t.out, 0)
    const first = this.history[0]
    return {
      lag: fmtInt(totalLag),
      oldest: fmtDuration(totalLag / Math.max(1, totalIn)),
      incoming: fmtRate(totalIn),
      processed: fmtRate(totalOut),
      lagDelta: fmtSignedCount(this.history[this.history.length - 1].lag - first.lag),
      rows: this.topics.map((t) => ({
        topic: t.topic,
        lag: fmtInt(t.lag),
        oldest: fmtDuration(t.lag / Math.max(1, t.in)),
        in: fmtRate(t.in),
        out: fmtRate(t.out),
        backlog: fmtSignedRate(t.in - t.out),
      })),
      lagPoints: points(this.history.map((h) => h.lag), LAG_MAX),
      inPoints: points(smooth(this.history.map((h) => h.in)), RATE_MAX),
      outPoints: points(smooth(this.history.map((h) => h.out)), RATE_MAX),
    }
  }
}

export const LAG_MAX = 4000
export const RATE_MAX = 32
export const VIEW_W = 300
export const VIEW_H = 100

function points(vals: number[], max: number) {
  const step = VIEW_W / (WINDOW - 1)
  const offset = (WINDOW - vals.length) * step
  return vals
    .map((v, i) => `${(offset + i * step).toFixed(1)},${(VIEW_H - (Math.min(v, max) / max) * VIEW_H).toFixed(1)}`)
    .join(' ')
}

// Three-sample moving average, like the app's 15 s average over 5 s samples.
function smooth(vals: number[]) {
  return vals.map((_, i) => {
    const w = vals.slice(Math.max(0, i - 2), i + 1)
    return w.reduce((a, b) => a + b, 0) / w.length
  })
}

const fmtInt = (n: number) => Math.round(n).toLocaleString('en-US')
const fmtRate = (n: number) => `${n < 10 ? n.toFixed(1) : Math.round(n)}/s`
const fmtSignedRate = (n: number) => `${n < 0 ? '−' : '+'}${fmtRate(Math.abs(n))}`
const fmtSignedCount = (n: number) => {
  const a = Math.abs(n)
  const s = a >= 1000 ? `${(a / 1000).toFixed(1)}K` : `${Math.round(a)}`
  return `${n < 0 ? '−' : '+'}${s}`
}
function fmtDuration(seconds: number) {
  const s = Math.round(seconds)
  return s >= 60 ? `${Math.floor(s / 60)}m ${String(s % 60).padStart(2, '0')}s` : `${s}s`
}
