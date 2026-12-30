import { build, context } from 'esbuild'
import { execFile } from 'node:child_process'
import { copyFile, mkdir, readFile, writeFile } from 'node:fs/promises'
import { createServer } from 'node:http'
import { dirname, resolve } from 'node:path'
import { promisify } from 'node:util'
import sharp from 'sharp'

const entryPoint = 'src/game.js'
const stylesheet = 'src/style.css'
const template = 'src/index.html'
const run = promisify(execFile)

async function webp(path) {
  const image = sharp(path)
  if (!path.includes('/pedestrians/')) return image.webp({ quality: 92 }).toBuffer()
  const { width } = await image.metadata()
  return image.resize(width / 2).webp({ quality: 80 }).toBuffer()
}

async function mp3(path) {
  const { stdout } = await run('ffmpeg', [
    '-hide_banner', '-loglevel', 'error', '-i', path,
    '-c:a', 'libmp3lame', '-b:a', '48k', '-fflags', '+bitexact', '-f', 'mp3', 'pipe:1',
  ], { encoding: 'buffer' })
  return stdout
}

const options = {
  entryPoints: [entryPoint],
  bundle: true,
  write: false,
  minify: true,
  legalComments: 'none',
  loader: { '.wav': 'binary' },
  plugins: [
    {
      name: 'images',
      setup(builder) {
        builder.onLoad({ filter: /\.png$/ }, async ({ path }) => ({
          contents: await webp(path),
          loader: 'dataurl',
          watchFiles: [path],
        }))
      },
    },
  ],
}

const standaloneOptions = {
  ...options,
  plugins: [
    ...options.plugins,
    {
      name: 'audio',
      setup(builder) {
        builder.onLoad({ filter: /\.wav$/ }, async ({ path }) => ({ contents: await mp3(path), loader: 'binary' }))
      },
    },
  ],
}

const webOptions = {
  ...options,
  outdir: 'dist',
  banner: { js: '/*! Third-party licenses: licenses.txt */' },
  entryNames: 'game',
  assetNames: 'assets/[name]-[hash]',
  plugins: [
    {
      name: 'web-assets',
      setup(builder) {
        builder.onResolve({ filter: /\.(png|wav)$/ }, ({ path, resolveDir }) => {
          const source = resolve(resolveDir, path)
          return {
            path: source.replace(/\.png$/, '.webp').replace(/\.wav$/, '.mp3'),
            namespace: 'web-assets',
            pluginData: source,
          }
        })
        builder.onLoad({ filter: /\.webp$/, namespace: 'web-assets' }, async ({ pluginData }) => ({
          contents: await webp(pluginData),
          loader: 'file',
        }))
        builder.onLoad({ filter: /\.mp3$/, namespace: 'web-assets' }, async ({ pluginData }) => ({
          contents: await mp3(pluginData),
          loader: 'file',
        }))
      },
    },
  ],
}

async function renderPage(result, reload = '', directory) {
  let css = await readFile(stylesheet, 'utf8')
  let licenses = await readFile('node_modules/three/LICENSE', 'utf8')
  for (const [font, weight] of [
    ['anton', 400],
    ['barlow-condensed', 700],
    ['silkscreen', 400],
  ]) {
    const folder = 'node_modules/@fontsource/' + font
    const data = await readFile(`${folder}/files/${font}-latin-${weight}-normal.woff2`)
    css += `@font-face{font-family:${font};src:url(data:font/woff2;base64,${data.toString('base64')})}`
    licenses += '\n' + (await readFile(folder + '/LICENSE', 'utf8'))
  }
  const page = await readFile(template, 'utf8')
  if (directory) {
    await mkdir(directory, { recursive: true })
    await Promise.all([
      writeFile(`${directory}/style.css`, css),
      writeFile(`${directory}/licenses.txt`, licenses),
      copyFile('assets/preview.jpg', `${directory}/preview.jpg`),
      ...result.outputFiles.map(async ({ path, contents }) => {
        await mkdir(dirname(path), { recursive: true })
        await writeFile(path, contents)
      }),
    ])
    return page
      .replace('<style></style>', '<link rel="stylesheet" href="./style.css" />')
      .replace('<script></script>', '<script src="./game.js"></script>')
  }
  const notices = '<script type="text/plain">' + licenses + '</script>'
  const javascript = result.outputFiles[0].text
  return page
    .replace('<style></style>', () => '<style>' + css + '</style>')
    .replace(
      '<script></script>',
      () =>
        reload +
        notices +
        '<script>' +
        javascript +
        '</script>',
    )
}

async function serve() {
  const reload = (revision) =>
    `<script>new EventSource('/reload').onmessage = ({ data }) => { if (data !== '${revision}') location.reload() }</script>`
  let page = 'Waiting for a successful build. ' + reload(0)
  let revision = 0
  const clients = new Set()
  const server = createServer((request, response) => {
    const pathname = new URL(request.url, 'http://localhost').pathname
    if (pathname === '/reload') {
      response.writeHead(200, {
        'Content-Type': 'text/event-stream',
        'Cache-Control': 'no-cache',
      })
      response.write(`data: ${revision}\n\n`)
      clients.add(response)
      response.on('close', () => clients.delete(response))
    } else if (pathname === '/' || pathname === '/index.html') {
      response.writeHead(revision ? 200 : 503, {
        'Content-Type': 'text/html; charset=utf-8',
        'Cache-Control': 'no-store',
      })
      response.end(page)
    } else {
      response.writeHead(404).end()
    }
  })

  const watcher = await context({
    ...options,
    plugins: [
      ...options.plugins,
      {
        name: 'live-reload',
        setup(builder) {
          builder.onLoad({ filter: /[\\/]src[\\/]game\.js$/ }, async ({ path }) => ({
            contents: await readFile(path, 'utf8'),
            watchFiles: [template, stylesheet],
          }))
          builder.onEnd(async (result) => {
            if (result.errors.length) return
            const nextRevision = revision + 1
            page = await renderPage(result, reload(nextRevision))
            revision = nextRevision
            for (const client of clients) client.write(`data: ${revision}\n\n`)
          })
        },
      },
    ],
  })
  await watcher.watch()
  server.listen(8080, '0.0.0.0', () => console.log('Listening on http://localhost:8080'))
}

if (process.argv.includes('--dev')) {
  await serve()
} else if (process.argv.includes('--web')) {
  await writeFile('dist/index.html', await renderPage(await build(webOptions), '', 'dist'))
} else {
  await writeFile('index.html', await renderPage(await build(standaloneOptions)))
}
