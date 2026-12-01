// 音のしくみ（BGM・効果音・ミュート）
// BGM は public/birthday.mp3。効果音はファイルを使わずコードで作る

const BGM_URL = `${import.meta.env.BASE_URL}birthday.mp3`
const BGM_VOLUME = 0.6
const SFX_VOLUME = 0.5
const SWISH_VOLUME = 1.6   // シュッは雑音をしぼるぶん小さく聞こえるので大きめに

let ctx = null      // Web Audio の本体（最初のタップで作る）
let master = null   // 全体の音量（ミュートはここを0にする）
let bgmGain = null  // BGM だけの音量（フェード用）
let bgm = null      // <audio>
let muted = false

// 最初のタップで準備する（ブラウザは、タップの前に音を出させてくれないため）
function setup() {
  if (ctx) return
  ctx = new (window.AudioContext || window.webkitAudioContext)()
  master = ctx.createGain()
  master.gain.value = muted ? 0 : 1
  master.connect(ctx.destination)

  // BGM も Web Audio を通す（iPhone では <audio> の音量を変えられないため）
  bgm = new Audio(BGM_URL)
  bgm.loop = true
  bgm.preload = 'auto'
  bgmGain = ctx.createGain()
  bgmGain.gain.value = 0
  ctx.createMediaElementSource(bgm).connect(bgmGain).connect(master)
}

// BGM スタート（ふわっと音量を上げる）
export function startMusic() {
  setup()
  ctx.resume()
  const now = ctx.currentTime
  bgmGain.gain.cancelScheduledValues(now)
  bgmGain.gain.setValueAtTime(0, now)
  bgmGain.gain.linearRampToValueAtTime(BGM_VOLUME, now + 0.8)
  bgm.currentTime = 0
  bgm.play().catch(() => {})   // ファイルがなくても止まらないように
}

// BGM ストップ（すーっと小さくしてから止める）
export function stopMusic() {
  if (!ctx) return
  const now = ctx.currentTime
  bgmGain.gain.cancelScheduledValues(now)
  bgmGain.gain.setValueAtTime(bgmGain.gain.value, now)
  bgmGain.gain.linearRampToValueAtTime(0, now + 1.2)
  setTimeout(() => bgm.pause(), 1300)
}

// 「ポン！」：矩形波の音を、高い音から少し下げながら短く鳴らす
export function playPon() {
  setup()
  ctx.resume()
  const now = ctx.currentTime
  const osc = ctx.createOscillator()
  const g = ctx.createGain()
  osc.type = 'square'
  osc.frequency.setValueAtTime(880, now)
  osc.frequency.exponentialRampToValueAtTime(440, now + 0.12)
  g.gain.setValueAtTime(0.0001, now)
  g.gain.exponentialRampToValueAtTime(SFX_VOLUME * 0.35, now + 0.01)  // 矩形波は大きく聞こえるので控えめに
  g.gain.exponentialRampToValueAtTime(0.0001, now + 0.18)
  osc.connect(g).connect(master)
  osc.start(now)
  osc.stop(now + 0.2)
}

// ページめくりの音：ボタンを押してから開き終わるまで、紙がサラサラ…と鳴り続ける
//   lead  ：本が引いていく時間（紙に手をかけて、こすれる小さな音）
//   flip  ：紙がめくれる時間（いちばん大きい「シュッ」）
//   tail  ：ページにズームしていく時間（すーっと消えていく）
// 時間は main.js のアニメーションの長さに合わせる
let noiseBuf = null
export function playPageTurn({ lead = 0.9, flip = 0.8, tail = 0.6 } = {}) {
  if (!ctx) return
  const now = ctx.currentTime
  const dur = lead + flip + tail
  if (!noiseBuf || noiseBuf.duration < dur) {
    noiseBuf = ctx.createBuffer(1, Math.ceil(ctx.sampleRate * dur), ctx.sampleRate)
    const d = noiseBuf.getChannelData(0)
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1
  }
  const src = ctx.createBufferSource()
  src.buffer = noiseBuf

  // 紙っぽい音の高さ：こすれる間は低め → めくれる瞬間に高く → また落ち着く
  const bp = ctx.createBiquadFilter()
  bp.type = 'bandpass'
  bp.Q.value = 0.8
  bp.frequency.setValueAtTime(1200, now)
  bp.frequency.linearRampToValueAtTime(1600, now + lead)
  bp.frequency.exponentialRampToValueAtTime(4000, now + lead + flip * 0.6)
  bp.frequency.exponentialRampToValueAtTime(1500, now + dur)

  // 音量：小さくサラサラ → めくる瞬間に大きく → すーっと消える
  const g = ctx.createGain()
  const t1 = now + lead
  const peak = t1 + flip * 0.5
  g.gain.setValueAtTime(0.0001, now)
  g.gain.exponentialRampToValueAtTime(SWISH_VOLUME * 0.25, now + 0.1)
  g.gain.linearRampToValueAtTime(SWISH_VOLUME * 0.3, t1)
  g.gain.exponentialRampToValueAtTime(SWISH_VOLUME, peak)
  g.gain.exponentialRampToValueAtTime(SWISH_VOLUME * 0.2, t1 + flip)
  g.gain.exponentialRampToValueAtTime(0.0001, now + dur)

  // ゆらぎ：音量を細かく揺らして、紙がこすれる「サラサラ」感を出す
  const flutter = ctx.createGain()
  const step = 0.035
  for (let t = 0; t < dur; t += step) flutter.gain.setValueAtTime(0.55 + Math.random() * 0.45, now + t)

  src.connect(bp).connect(g).connect(flutter).connect(master)
  src.start(now)
  src.stop(now + dur + 0.05)

  // めくっている間だけ、BGM を少し下げて聞こえやすくする
  if (bgm && !bgm.paused) {
    bgmGain.gain.cancelScheduledValues(now)
    bgmGain.gain.setValueAtTime(bgmGain.gain.value, now)
    bgmGain.gain.linearRampToValueAtTime(BGM_VOLUME * 0.6, now + 0.15)
    bgmGain.gain.linearRampToValueAtTime(BGM_VOLUME * 0.5, t1)
    bgmGain.gain.linearRampToValueAtTime(BGM_VOLUME, now + dur + 0.2)
  }
}

// ミュートの切り替え（BGM も効果音もまとめて）
export function toggleMute() {
  muted = !muted
  if (master) master.gain.setTargetAtTime(muted ? 0 : 1, ctx.currentTime, 0.05)
  return muted
}
