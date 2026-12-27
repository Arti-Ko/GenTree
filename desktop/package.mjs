import { packager } from '@electron/packager'
import { readFileSync, existsSync, readdirSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import { join, resolve } from 'node:path'
import { homedir } from 'node:os'
const electronVersion = JSON.parse(readFileSync('node_modules/electron/package.json', 'utf8')).version
const cache = join(homedir(), 'Library/Caches/electron')
const electronZipDir = existsSync(cache)
  ? readdirSync(cache)
      .map((parent) => join(cache, parent))
      .find((d) => existsSync(join(d, 'electron-v' + electronVersion + '-darwin-' + process.arch + '.zip')))
  : undefined
const [dir] = await packager({
  dir: '.',
  name: 'GenTree',
  out: 'release',
  platform: 'darwin',
  arch: process.arch,
  icon: resolve('assets/GenTree.icns'),
  appBundleId: 'local.gentree.family',
  electronVersion,
  electronZipDir,
  prune: false,
  overwrite: true,
  ignore: (path) => path !== '' && !/^\/(package\.json$|dist(?:\/|$)|build(?:\/|$))/.test(path),
})
const file = join(dir, 'GenTree.app')
execFileSync('codesign', ['--force', '--deep', '--sign', '-', file], { stdio: 'inherit' })
process.stdout.write(file + '\n')
