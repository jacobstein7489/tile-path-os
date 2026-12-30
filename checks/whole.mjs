/* (Dec 29) a video recorded in pieces, made ordinary: every picture and every bit of sound the same, in step, with its length. Made here with ffmpeg */
import { build } from 'esbuild'
import fs from 'fs'
import os from 'os'
import path from 'path'
import { execSync } from 'child_process'
const APP = process.env.APP, dir = fs.mkdtempSync(path.join(os.tmpdir(), 'whole-')), at = (x) => path.join(dir, x + '.mp4')
let ok = 0, bad = 0
const is = (what, got, want) => { if (JSON.stringify(got) === JSON.stringify(want)) ok++; else { bad++; console.log('✗', what, '\n   got ', JSON.stringify(got), '\n   want', JSON.stringify(want)) } }
const load = async (p) => { const f = path.join(APP, `.t-${Math.random().toString(36).slice(2)}.mjs`); await build({ entryPoints: [path.join(APP, p)], bundle: true, format: 'esm', outfile: f, platform: 'neutral', logLevel: 'error' }); try { return await import(f) } finally { fs.rmSync(f, { force: true }) } }
const { wholeMp4 } = await load('src/tileos/lib/mp4whole.ts'), { mp4Sound } = await load('src/tileos/lib/mp4sound.ts')
const sh = (c) => execSync(c + ' 2>/dev/null', { encoding: 'utf8' }), buf = async (b) => Buffer.from(await b.arrayBuffer()), md5 = (f) => sh(`ffmpeg -v error -i ${f} -map 0:v -c copy -f h264 - | md5sum`).slice(0, 12)
const SRC = '-f lavfi -i testsrc2=size=360x640:rate=30 -f lavfi -i sine=frequency=440:sample_rate=48000 -t 5.3 -c:v libx264 -preset veryfast -pix_fmt yuv420p -g 30 -c:a aac -b:a 64k'
const KINDS = { keys: '-bf 2 -movflags frag_keyframe+empty_moov+default_base_moof', every: '-bf 0 -movflags empty_moov+frag_every_frame+default_base_moof', sec: '-bf 0 -frag_duration 1000000 -movflags empty_moov', apart: '-bf 2 -frag_duration 2000000 -movflags empty_moov+separate_moof+default_base_moof+negative_cts_offsets' }
for (const [k, how] of Object.entries(KINDS)) {
  sh(`ffmpeg -v error -y ${SRC} ${how} ${at(k)}`)
  const o = new Blob([fs.readFileSync(at(k))], { type: 'video/mp4' }), w = await wholeMp4(o); fs.writeFileSync(at(k + '-w'), await buf(w))
  is(`${k}: the same pictures, the same sound`, [md5(at(k)) === md5(at(k + '-w')), (await buf(await mp4Sound(o))).equals(await buf(await mp4Sound(w)))], [true, true])
  const i = JSON.parse(sh(`ffprobe -v error -show_entries format=duration -of json ${at(k + '-w')}`)).format.duration; is(`${k}: it says how long it is, and it’s all there without the pieces`, [Math.abs(i - 5.3) < 0.1, (await buf(w)).includes('moof'), (await buf(w)).indexOf('moov') < (await buf(w)).indexOf('mdat')], [true, false, true])
}
is('an ordinary one is left as it is', await (async () => { sh(`ffmpeg -v error -y ${SRC} -movflags +faststart ${at('plain')}`); return wholeMp4(new Blob([fs.readFileSync(at('plain'))])) })(), null)
/* the app closed in the middle of a piece: all of it till there */
{ const raw = fs.readFileSync(at('sec')), w = await wholeMp4(new Blob([raw.subarray(0, Math.round(raw.length * 0.55))])); fs.writeFileSync(at('cut-w'), await buf(w)); const d = Number(JSON.parse(sh(`ffprobe -v error -show_entries format=duration -of json ${at('cut-w')}`)).format.duration); is('cut in the middle: what was there plays', d >= 2 && d <= 3.2, true) }
/* the sound starts a quarter of a second after the picture; a pause in the middle */
const shift = (name, f) => { const r = Buffer.from(fs.readFileSync(at('sec'))); let o = 0, k = 0; while ((o = r.indexOf('tfdt', o + 1)) > 0) { k++; const v1 = r[o + 4] === 1, id = r.readUInt32BE(r.lastIndexOf('tfhd', o) + 8), add = f(id, k); if (v1) r.writeBigUInt64BE(r.readBigUInt64BE(o + 8) + BigInt(add), o + 8); else r.writeUInt32BE(r.readUInt32BE(o + 8) + add, o + 8) } fs.writeFileSync(at(name), r); return r }
{ const r = shift('late', (id) => (id === 2 ? 12000 : 0)); fs.writeFileSync(at('late-w'), await buf(await wholeMp4(new Blob([r])))); is('the sound stays in step', sh(`ffprobe -v error -show_entries stream=codec_type,start_time -of csv=p=0 ${at('late-w')}`).trim().split('\n'), ['video,0.000000', 'audio,0.250000']) }
{ const r = shift('gap', (id, k) => (k > 6 ? (id === 2 ? 48000 : 15360) : 0)); fs.writeFileSync(at('gap-w'), await buf(await wholeMp4(new Blob([r])))); const last = (x) => sh(`ffprobe -v error -select_streams v -show_entries packet=pts_time -of csv=p=0 ${at(x)}`).trim().split('\n').pop(); is('a pause: what’s after it stays where it was', last('gap-w'), last('gap')) }
fs.rmSync(dir, { recursive: true, force: true })
console.log(`${ok} ok, ${bad} failed`); process.exit(bad ? 1 : 0)
