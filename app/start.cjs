const fs = require('node:fs');
const path = require('node:path');
const { spawn, spawnSync } = require('node:child_process');

function findElectron() {
  try {
    return require('electron');
  } catch (error) {
    if (error.code !== 'MODULE_NOT_FOUND') throw error;
  }
  for (const dir of (process.env.PATH || '').split(path.delimiter).filter(Boolean)) {
    let files;
    try {
      files = fs.readdirSync(dir, { withFileTypes: true });
    } catch (error) {
      if (['ENOENT', 'ENOTDIR', 'EACCES'].includes(error.code)) continue;
      throw error;
    }
    const matches = files.map(file => file.name)
      .filter(name => /^electron(?:\d+)?(?:\.exe)?$/i.test(name))
      .sort((a, b) => Number(/\d/.test(a)) - Number(/\d/.test(b)) || b.localeCompare(a, undefined, { numeric: true }));
    for (const name of matches) {
      const file = path.join(dir, name);
      try {
        fs.accessSync(file, fs.constants.X_OK);
        return file;
      } catch {}
    }
  }
}

const executable = findElectron();
if (!executable) {
  console.error('Electron was not found. Use an installed Electron runtime to launch this project.');
  process.exit(1);
}
const environment = { ...process.env };
delete environment.ELECTRON_RUN_AS_NODE;
const root = path.join(__dirname, '..');
const build = spawnSync(process.execPath, [path.join(root, 'scripts', 'build_web.mjs')], { stdio: 'inherit', env: environment });
if (build.error) console.error(build.error.message);
if (build.status !== 0) process.exit(build.status ?? 1);
const child = spawn(executable, [root, ...process.argv.slice(2)], { stdio: 'inherit', env: environment });
child.on('error', error => { console.error(error.message); process.exitCode = 1; });
child.on('exit', (code, signal) => { process.exitCode = code ?? (signal ? 1 : 0); });
