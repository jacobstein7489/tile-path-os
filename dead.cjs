/* takes out what nobody uses in a file: top-level functions, consts and types (with the comment over them), again and
   again until there's none. dead.cjs <app> files… (an export nobody imports counts as unused) */
const [, , app, ...files] = process.argv, path = require('path'), fs = require('fs'), cp = require('child_process')
const ts = require(path.join(app, 'node_modules/typescript'))
const all = cp.execSync(`grep -rlE "" src --include=*.ts --include=*.tsx`, { cwd: app, maxBuffer: 1e9 }).toString().trim().split('\n')
const srcOf = new Map(all.map((f) => [f, fs.readFileSync(path.join(app, f), 'utf8')]))
const names = (st) => ts.isVariableStatement(st) ? st.declarationList.declarations.map((d) => (ts.isIdentifier(d.name) ? d.name.text : null)) : st.name ? [st.name.text] : []
for (const f of files) {
  let n = 0
  for (;;) {
    const text = srcOf.get(f), sf = ts.createSourceFile(f, text, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX)
    /* every name used anywhere in the file, and where */
    const uses = new Map()
    const walk = (node, top) => { if (ts.isIdentifier(node)) { if (!uses.has(node.text)) uses.set(node.text, new Set()); uses.get(node.text).add(top) } ts.forEachChild(node, (c) => walk(c, top)) }
    sf.statements.forEach((st, i) => walk(st, i))
    const gone = []
    sf.statements.forEach((st, i) => {
      if (!(ts.isFunctionDeclaration(st) || ts.isVariableStatement(st) || ts.isTypeAliasDeclaration(st) || ts.isInterfaceDeclaration(st))) return
      const ns = names(st); if (!ns.length || ns.some((x) => !x)) return
      const usedHere = ns.some((x) => [...(uses.get(x) || [])].some((k) => k !== i))
      if (usedHere) return
      const out = st.modifiers?.some((m) => m.kind === ts.SyntaxKind.ExportKeyword) && ns.some((x) => { const re = new RegExp(`\\b${x}\\b`); return all.some((g) => g !== f && re.test(srcOf.get(g))) })
      if (!out) gone.push([st, ns])
    })
    if (!gone.length) break
    let t = text
    for (const [st, ns] of gone.reverse()) { t = t.slice(0, st.getFullStart()) + t.slice(st.getEnd()); n++; if (process.env.SAY) console.log('  -', ns.join(', ')) }
    srcOf.set(f, t)
  }
  fs.writeFileSync(path.join(app, f), srcOf.get(f)); console.log(f, n, 'gone')
}
