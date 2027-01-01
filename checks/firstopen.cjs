/* (Dec 25, 15:09, Jacob: "it takes pretty long to open up") the built site, opened the first time on a phone: a phone's speed (4 times slower than this computer), a phone's
   internet. How long till the first screen is there, how much came. PORT: harness/serve-built.mjs */
const { chromium } = require('playwright')
;(async () => {
  const b = await chromium.launch(), out = []
  for (let n = 0; n < Number(process.env.N || 3); n++) {
    const c = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true }), p = await c.newPage(), d = await c.newCDPSession(p); let bytes = 0
    await d.send('Network.enable'); d.on('Network.loadingFinished', (e) => { bytes += e.encodedDataLength })
    await d.send('Emulation.setCPUThrottlingRate', { rate: 4 }); await d.send('Network.emulateNetworkConditions', { offline: false, latency: 60, downloadThroughput: 12e6 / 8, uploadThroughput: 3e6 / 8 })
    const t0 = Date.now(); await p.goto(`http://127.0.0.1:${process.env.PORT}/`, { waitUntil: 'commit' }); await p.waitForFunction(() => /sign in/i.test(document.body?.innerText || ''), null, { timeout: 60000, polling: 50 }); const t1 = Date.now() - t0
    const t2 = Date.now(); await p.reload({ waitUntil: 'commit' }); await p.waitForFunction(() => /sign in/i.test(document.body?.innerText || ''), null, { timeout: 60000, polling: 50 }); out.push([t1, Date.now() - t2, Math.round(bytes / 1024)]); if (process.env.SHOT) await p.screenshot({ path: process.env.SHOT }); await c.close()
  }
  console.log('first time ms, again ms, KB:', JSON.stringify(out)); await b.close()
})().catch((e) => { console.error(e); process.exit(2) })
