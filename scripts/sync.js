'use strict';

const { spawnSync } = require('node:child_process');
const path = require('node:path');

const root = path.resolve(__dirname, '..');

function run(command, args, options = {}) {
  const result = spawnSync(command, args, {
    cwd: root,
    stdio: 'inherit',
    ...options,
  });

  if (result.error) {
    console.error(`Unable to start ${command}: ${result.error.message}`);
    process.exit(1);
  }

  if (result.status !== 0) {
    process.exit(result.status || 1);
  }
}

function capture(command, args) {
  const result = spawnSync(command, args, {
    cwd: root,
    encoding: 'utf8',
  });

  if (result.error || result.status !== 0) {
    return null;
  }

  return result.stdout.trim();
}

function main() {
  const branch = capture('git', ['branch', '--show-current']);
  if (!branch) {
    console.error('Sync stopped: this folder is not on a named Git branch.');
    process.exit(1);
  }

  const upstream = capture('git', [
    'rev-parse',
    '--abbrev-ref',
    '--symbolic-full-name',
    '@{u}',
  ]);

  if (!upstream) {
    console.error(
      'Sync stopped: this branch has no upstream. Set one with: git push -u origin ' +
        branch
    );
    process.exit(1);
  }

  const workingTree = capture('git', ['status', '--porcelain=v1']);
  if (workingTree === null) {
    console.error('Sync stopped: unable to read Git working-tree status.');
    process.exit(1);
  }

  if (workingTree.length > 0) {
    console.error(
      'Sync stopped: you have uncommitted or untracked changes. Commit or stash them, then run npm run sync again.'
    );
    process.exit(1);
  }

  console.log(`[sync] Updating branch ${branch} from ${upstream}...`);
  run('git', ['pull', '--ff-only']);

  const npmArgs = process.env.npm_execpath
    ? [process.env.npm_execpath]
    : [];
  const npmCommand = process.env.npm_execpath
    ? process.execPath
    : process.platform === 'win32'
      ? 'npm.cmd'
      : 'npm';
  const npmOptions = process.env.npm_execpath
    ? {}
    : { shell: process.platform === 'win32' };

  console.log('[sync] Running syntax checks...');
  run(npmCommand, [...npmArgs, 'run', 'check'], npmOptions);

  console.log('[sync] Running automated tests...');
  run(npmCommand, [...npmArgs, 'test'], npmOptions);

  console.log('[sync] Pushing committed changes to the configured upstream...');
  run('git', ['push']);

  console.log('[sync] Complete: pull, checks, tests, and push succeeded.');
}

main();
