const { execFileSync } = require('node:child_process')
const { resolve, posix } = require('node:path')

const root = resolve(__dirname, '..')
const ref = 'refs/heads/release/web'
const internal = new Set(['AGENTS.md', 'DESIGN.md', 'INTERACTIONS.md'])
const forbidden = /^(?:archive|media|results|outputs|local-clips|node_modules|\.env)(?:\/|$)|\.(?:png|jpe?g|gif|bmp|tiff?|svgz?|webp|avif|ico|heic|apng|pdf|pptx?|webm|mov|mp4|m4v|mkv|avi|mpe?g|wmv|wav|mp3|zip|7z|tar|gz|pkl|csv|np[yz]|pt|pth|ckpt|wasm)$/i
const localTest = /(?:^|\/)(?:tests|__tests__)(?:\/|$)|\.(?:test|spec)\.[cm]?js$|(?:^|\/)(?:test_[^/]*|[^/]*_test)\.py$/i
const publicData = /^data\/(?:clips\/(?:(?:index|tsne|analyses|questions|pose\/clip-[ab])\.js|analyses\/[a-z0-9-]+\.json)|db\/clips\/(?:dataset\.json|[a-z_]+\.parquet))$/

function git(args, input) {
  return execFileSync('git', args, {
    cwd: root, input, encoding: 'utf8', maxBuffer: 16 * 1024 * 1024
  }).trimEnd()
}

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
    internal.has(path) || localTest.test(path) || forbidden.test(path) || (path.startsWith('data/') && !publicData.test(path)))
  if (bad.length) throw Error('Private or media files in release:\n' + bad.join('\n'))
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
  const read = path => git(['show', tree + ':' + path])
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
  for (const path of files) {
    if (!path.endsWith('.md')) continue
    const doc = read(path)
    for (const [, target] of doc.matchAll(/\]\(([^)]+)\)/g)) {
      const local = target.split('#')[0]
      if (local && !/^https?:\/\//.test(local)) requireFile(posix.join(posix.dirname(path), local))
    }
  }

  const [results, questions] = read('data/clips/analyses.js').split(/\r?\n/)
  const parse = (line, name) => {
    const prefix = 'window.' + name + '='
    if (!line?.startsWith(prefix)) throw Error('Missing bundled ' + name)
    return JSON.parse(line.slice(prefix.length))
  }
  const reports = parse(results, 'BehaviallResults')
  const annotations = parse(questions, 'BehaviallQuestions')
  if (!annotations.length || annotations.some(q => q.analysis_id && !reports.some(r => r.analysis_id === q.analysis_id))) {
    throw Error('Incomplete research questions in the example')
  }

  const db = JSON.parse(read('data/db/clips/dataset.json'))
  if (db.recordings.length !== 2 || db.recordings.some(r => r.duration_us !== 600000000)) {
    throw Error('Expected two ten-minute example recordings')
  }
  for (const table of Object.keys(db.tables)) requireFile('data/db/clips/' + table + '.parquet')
  console.log('Checked', files.size, 'public files, documentation links and page assets.')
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
