/* takes out imports nothing uses, in the files named: node unused.cjs <app> file… */
const path = require('path'), fs = require('fs'); const APP = process.argv[2], ts = require(APP + '/node_modules/typescript')
const cfg = ts.parseJsonConfigFileContent(ts.readConfigFile(APP + '/tsconfig.json', ts.sys.readFile).config, ts.sys, APP); const options = { ...cfg.options, noUnusedLocals: true, noEmit: true }
const files = process.argv.slice(3).map((f) => path.join(APP, f)); const ver = new Map()
const host = { getScriptFileNames: () => cfg.fileNames, getScriptVersion: (f) => String(ver.get(f) || 0), getScriptSnapshot: (f) => (fs.existsSync(f) ? ts.ScriptSnapshot.fromString(fs.readFileSync(f, 'utf8')) : undefined), getCurrentDirectory: () => APP, getCompilationSettings: () => options, getDefaultLibFileName: (o) => ts.getDefaultLibFilePath(o), fileExists: ts.sys.fileExists, readFile: ts.sys.readFile, readDirectory: ts.sys.readDirectory, directoryExists: ts.sys.directoryExists, getDirectories: ts.sys.getDirectories }
const ls = ts.createLanguageService(host)
for (const f of files) {
  let n = 0
  for (;;) {
    const src = fs.readFileSync(f, 'utf8'), sf = ls.getProgram().getSourceFile(f)
    const d = ls.getSemanticDiagnostics(f).find((x) => [6133, 6192, 6196].includes(x.code) && (() => { let node = sf; const go = (k) => { if (x.start >= k.getStart(sf) && x.start + x.length <= k.getEnd()) { node = k; ts.forEachChild(k, go) } }; go(sf); while (node && node !== sf) { if (ts.isImportDeclaration(node)) return true; node = node.parent } return false })())
    if (!d) break
    const fix = ls.getCodeFixesAtPosition(f, d.start, d.start + d.length, [d.code], {}, {})[0]; if (!fix) break
    let out = src; for (const c of [...fix.changes[0].textChanges].sort((a, b) => b.span.start - a.span.start)) out = out.slice(0, c.span.start) + c.newText + out.slice(c.span.start + c.span.length)
    if (out === src) break
    fs.writeFileSync(f, out); ver.set(f, (ver.get(f) || 0) + 1); n++
  }
  console.log(path.basename(f), n)
}
