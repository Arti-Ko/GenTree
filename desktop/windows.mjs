import { build, Platform, Arch } from 'electron-builder'
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { join, basename, resolve } from 'node:path'

const pkg = JSON.parse(readFileSync('package.json', 'utf8'))
const electronVersion = JSON.parse(readFileSync('node_modules/electron/package.json', 'utf8')).version
const file = 'GenTree-Windows-x64.exe'
const out = resolve('release/windows')
mkdirSync(out, { recursive: true })
const stage = mkdtempSync(resolve('release/win-stage-'))
try {
  // All runtime dependencies are bundled by Vite and esbuild. Include only the runtime files.
  for (const part of ['main', 'preload', 'service', 'layout-worker']) {
    const file = 'build/' + part + '.cjs'
    cpSync(file, join(stage, file))
  }
  cpSync('dist', join(stage, 'dist'), { recursive: true })
  const { name, productName, version, description, main } = pkg
  writeFileSync(
    join(stage, 'package.json'),
    JSON.stringify({ name, productName, version, description, main, author: 'Arti-Ko' }),
  )
  await build({
    targets: Platform.WINDOWS.createTarget(['portable'], Arch.x64),
    publish: 'never',
    config: {
      appId: 'local.gentree.family',
      productName,
      electronVersion,
      directories: { app: stage, output: out, buildResources: 'assets' },
      asar: false,
      // Vite and esbuild already include the libraries. Skip copying the project node_modules.
      beforeBuild: async () => false,
      files: ['build/*.cjs', 'dist/**/*', 'package.json'],
      win: { icon: resolve('assets/windows.png'), signAndEditExecutable: process.platform === 'win32' },
      portable: { artifactName: file, requestExecutionLevel: 'user', unpackDirName: false },
    },
  })
} finally {
  rmSync(stage, { recursive: true, force: true, maxRetries: 3 })
}
const exe = join(out, file)
const sha = createHash('sha256').update(readFileSync(exe)).digest('hex')
writeFileSync(exe + '.sha256', sha + '  ' + basename(exe) + '\n')
process.stdout.write(sha + '  ' + exe + '\n')
