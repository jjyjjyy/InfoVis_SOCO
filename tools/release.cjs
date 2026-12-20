const { execFileSync } = require('node:child_process')
const { createHash } = require('node:crypto')
const { deepStrictEqual } = require('node:assert')
const { resolve, posix } = require('node:path')

const root = resolve(__dirname, '..')
const ref = 'refs/heads/release/web'
const internal = new Set(['AGENTS.md', 'DESIGN.md', 'INTERACTIONS.md'])
const privateFile = /(?:^|\/)(?:node_modules|__pycache__|\.env(?:\.[^/]*)?|\.venv|\.pytest_cache|\.vscode|\.idea|\.codex|\.DS_Store|Thumbs\.db)(?:\/|$)|\.(?:log|py[cod])$/i
const forbidden = /^(?:archive|media|results|outputs|local-clips)(?:\/|$)|\.(?:png|jpe?g|gif|bmp|tiff?|svgz?|webp|avif|ico|heic|apng|pdf|pptx?|webm|mov|mp4|m4v|mkv|avi|mpe?g|wmv|wav|mp3|zip|7z|tar|gz|pkl|csv|np[yz]|pt|pth|ckpt|wasm)$/i
const localTest = /(?:^|\/)(?:tests|__tests__)(?:\/|$)|\.(?:test|spec)\.[cm]?js$|(?:^|\/)(?:test_[^/]*|[^/]*_test)\.py$/i
const publicData = /^data\/(?:clips\/(?:(?:index|tsne|analyses|questions|pose\/clip-[ab])\.js|analyses\/[a-z0-9-]+\.json)|db\/clips\/(?:dataset\.json|[a-z_]+\.parquet))$/

function gitRaw(args, input) {
  return execFileSync('git', args, {
    cwd: root, input, encoding: 'utf8', maxBuffer: 16 * 1024 * 1024
  })
}

const git = (args, input) => gitRaw(args, input).trimEnd()

function entries(tree, recursive = false) {
  const flags = recursive ? ['-r', '-z'] : ['-z']
  return git(['ls-tree', ...flags, tree]).split('\0').filter(Boolean)
}

const filename = entry => entry.slice(entry.indexOf('\t') + 1)

function publicTree(tree) {
  const files = entries(tree).filter(entry => !internal.has(filename(entry)))
  return git(['mktree', '-z'], files.join('\0') + '\0')
}

function check(files) {
  const bad = files.filter(path =>
    internal.has(path) || privateFile.test(path) || localTest.test(path) || forbidden.test(path) || (path.startsWith('data/') && !publicData.test(path)))
  if (bad.length) throw Error('Private or media files in release:\n' + bad.join('\n'))
}

function checkDocs(files, read) {
  const docs = new Map()
  for (const file of files) {
    if (file.endsWith('.md')) docs.set(file, read(file))
  }
  for (const [file, doc] of docs) {
    for (const [, target] of doc.matchAll(/\]\(([^)]+)\)/g)) {
      if (/^https?:\/\//.test(target)) continue
      const [local, anchor] = target.split('#')
      const path = local ? posix.join(posix.dirname(file), local) : file
      if (!files.has(path)) throw Error(file + ' links to missing ' + target)
      if (!anchor || !docs.has(path)) continue
      const headings = Array.from(docs.get(path).matchAll(/^#+ +(.+)$/gm),
        m => m[1].toLowerCase().replace(/[^\p{L}\p{N}_ -]/gu, '').replace(/ /g, '-'))
      if (!headings.includes(anchor)) throw Error(file + ' links to missing ' + target)
    }
  }
}

function checkCatalog(files, read) {
  const { modules } = JSON.parse(read('registry/catalog.json'))
  const builtins = read('registry/builtins.js').match(/^const SocoCatalog=(.+)$/m)
  if (builtins?.[1] !== JSON.stringify(modules)) throw Error('Rebuild the dashboard catalog')
  const bundle = read('registry/offline.js').trim().match(/^SocoOffline\((.+)\)$/)
  if (!bundle) throw Error('Invalid offline dashboard bundle')
  const offline = JSON.parse(bundle[1])
  const packages = new Set()
  for (const entry of modules.flatMap(m => [m, ...m.history])) {
    const { url, sha256 } = entry
    if (!files.has(url)) throw Error('Missing ' + url)
    const source = read(url)
    if (offline[sha256] !== source || createHash('sha256').update(source).digest('hex') !== sha256) {
      throw Error('Package mismatch for ' + url)
    }
    packages.add(url)
  }
  for (const path of files) {
    if (path.startsWith('registry/packages/') && !packages.has(path)) throw Error('Unlisted package ' + path)
  }
}

function verify(tree, preview) {
  const files = new Set()
  for (const entry of entries(tree, true)) {
    const path = filename(entry)
    if (preview && internal.has(path)) continue
    if (!/^100(?:644|755) blob /.test(entry)) throw Error('Unexpected entry ' + entry)
    files.add(path)
  }
  check([...files])
  const read = path => gitRaw(['show', tree + ':' + path])
  const requireFile = path => {
    if (!files.has(path)) throw Error('Missing ' + path)
  }
  for (const path of ['index.html', '.nojekyll', 'README.md', 'registry/offline.js', 'data/clips/analyses.js', 'data/clips/pose/clip-a.js',
    'data/clips/pose/clip-b.js', 'data/db/clips/dataset.json']) requireFile(path)

  for (const [, path] of read('index.html').matchAll(/<(?:script|link)\b[^>]*\b(?:src|href)="([^"]+)"/g)) {
    if (path.startsWith('data:')) continue
    if (path.startsWith('/') || path.split('/').includes('..')) throw Error('Use a site-relative URL for ' + path)
    requireFile(path)
  }
  checkDocs(files, read)
  checkCatalog(files, read)

  const [results, questions] = read('data/clips/analyses.js').split(/\r?\n/)
  const parse = (line, name) => {
    const prefix = 'window.' + name + '='
    if (!line?.startsWith(prefix)) throw Error('Missing bundled ' + name)
    return JSON.parse(line.slice(prefix.length))
  }
  const reports = parse(results, 'BehaviallResults')
  const annotations = parse(questions, 'BehaviallQuestions')
  const resultFiles = new Set([...files].filter(path => path.startsWith('data/clips/analyses/')))
  for (const report of reports) {
    const path = 'data/clips/analyses/' + report.analysis_id + '.json'
    if (!resultFiles.delete(path)) throw Error('Missing or duplicate report ' + path)
    deepStrictEqual(JSON.parse(read(path)), report, 'Stale bundled report ' + path)
  }
  if (resultFiles.size) throw Error('Unbundled reports: ' + [...resultFiles].join(', '))
  if (!annotations.length || annotations.some(q => q.analysis_id && !reports.some(r => r.analysis_id === q.analysis_id))) {
    throw Error('Incomplete research questions in the example')
  }

  const db = JSON.parse(read('data/db/clips/dataset.json'))
  if (db.recordings.length !== 2 || db.recordings.some(r => r.duration_us !== 600000000)) {
    throw Error('Expected two ten-minute example recordings')
  }
  for (const table of Object.keys(db.tables)) requireFile('data/db/clips/' + table + '.parquet')
  console.log('Checked', files.size, 'public files,', reports.length, 'reports, dashboard packages, links and page assets.')
}

function snapshot(tree) {
  const last = git(['for-each-ref', '--format=%(objectname)', ref])
  if (last) {
    check(git(['log', '--pretty=format:', '--name-only', ref]).split('\n'))
    if (git(['rev-parse', ref + '^{tree}']) === tree) return
  }
  const parents = last ? ['-p', last] : []
  const commit = git(['commit-tree', tree, ...parents, '-m', 'behaviall web release'])
  git(['update-ref', ref, commit, last || '0'.repeat(commit.length)])
  console.log('Updated local', ref, 'to', commit.slice(0, 10))
}

const mode = process.argv[2] || '--check'
if (!['--check', '--staged', '--snapshot'].includes(mode)) throw Error('Unknown release operation')
const source = mode === '--staged' ? git(['write-tree']) : git(['rev-parse', 'HEAD^{tree}'])
const publish = mode === '--snapshot'
const tree = publish ? publicTree(source) : source
verify(tree, !publish)
if (publish) snapshot(tree)
