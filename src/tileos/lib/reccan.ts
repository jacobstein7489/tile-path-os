/* (Dec 9) can this phone record a video right in Tile OS — and as what (an iPhone: mp4) */
/* (Dec 29) the clearest way first: the same size of file, a sharper picture */
const KINDS = ['video/mp4;codecs=avc1.640028,mp4a.40.2', 'video/mp4;codecs=avc1.4D4028,mp4a.40.2', 'video/mp4;codecs=avc1.42E01E,mp4a.40.2', 'video/mp4', 'video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm']
/** the kind of video this phone records best — '' when it records but doesn't say, null when it can't record here */
export function recKind(): string | null {
  if (typeof window === 'undefined' || typeof MediaRecorder === 'undefined' || !navigator.mediaDevices?.getUserMedia) return null
  for (const k of KINDS) { try { if (MediaRecorder.isTypeSupported(k)) return k } catch { /* the next one */ } }
  return ''
}
export const canRecord = () => recKind() !== null
