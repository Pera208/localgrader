import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { ProblemRegistry } from './registry';
import { LocalStateStore } from './state';
import {
  buildCompileCommands,
  resolveLocalDriverFilename,
  syncIdeWorkspaceConfig,
} from './ideConfig';

const problemsDir = path.join(process.cwd(), 'problems');

test('resolveLocalDriverFilename picks attachment driver (not manager grader)', () => {
  const registry = new ProblemRegistry(problemsDir);

  const listReplace = registry.get('d58_q3_list_replace');
  assert.ok(listReplace);
  assert.equal(resolveLocalDriverFilename(listReplace), 'main.cpp');

  const dense = registry.get('d57_q1_dense');
  assert.ok(dense);
  assert.equal(resolveLocalDriverFilename(dense), 'main_dense.cpp');

  const zuma = registry.get('d57_q3_zuma');
  assert.ok(zuma);
  assert.equal(resolveLocalDriverFilename(zuma), 'main.cpp');
});

test('scaffolding copies supporting attachment files non-destructively and generates valid IDE config', () => {
  const registry = new ProblemRegistry(problemsDir);
  const tmpWorkspace = fs.mkdtempSync(path.join(os.tmpdir(), 'cedt-ide-test-'));

  try {
    const store = new LocalStateStore(tmpWorkspace);
    const unary = registry.get('d58_q3_unary');
    const qRemove = registry.get('da66_m1_queue_remove_many');
    const zuma = registry.get('d57_q3_zuma');
    assert.ok(unary && qRemove && zuma);

    // Pre-create a user-edited student.h in unary before scaffolding to verify non-destructive backfill
    const unaryDir = path.join(tmpWorkspace, 'solutions', unary.code);
    fs.mkdirSync(unaryDir, { recursive: true });
    const customStudent = fs.readFileSync(unary.starterSourcePath!, 'utf-8') + '\n// user edit\n';
    fs.writeFileSync(path.join(unaryDir, 'student.h'), customStudent, 'utf-8');

    const backfilled = store.syncExistingSolutionAttachments(registry.getAll());
    assert.ok(backfilled >= 2, `Expected main.cpp and map_bst.h to be backfilled, got ${backfilled}`);
    assert.equal(fs.existsSync(path.join(unaryDir, 'main.cpp')), true);
    assert.equal(fs.existsSync(path.join(unaryDir, 'map_bst.h')), true);
    assert.equal(fs.readFileSync(path.join(unaryDir, 'student.h'), 'utf-8'), customStudent);

    // Scaffold nested attachment problem (attachment/student/* -> flattened in solutions/<code>/)
    const qSol = store.ensureSolutionScaffolded(qRemove);
    assert.equal(qSol.scaffolded, true);
    const qDir = path.join(tmpWorkspace, 'solutions', qRemove.code);
    assert.equal(fs.existsSync(path.join(qDir, 'main.cpp')), true);
    assert.equal(fs.existsSync(path.join(qDir, 'queue.h')), true);
    assert.equal(fs.existsSync(path.join(qDir, 'student.h')), true);

    // Scaffold standalone problem
    store.ensureSolutionScaffolded(zuma);

    // Verify local compilation works directly inside solutions/<code>/
    execFileSync('g++', ['-std=c++17', '-I.', '-fsyntax-only', 'main.cpp'], {
      cwd: unaryDir,
      stdio: 'pipe',
    });
    execFileSync('g++', ['-std=c++17', '-I.', '-fsyntax-only', 'main.cpp'], {
      cwd: qDir,
      stdio: 'pipe',
    });

    // Verify compile_commands.json + .vscode/c_cpp_properties.json
    const synced = syncIdeWorkspaceConfig(tmpWorkspace, registry.getAll());
    assert.equal(synced.compileCommandsCount, 3);
    assert.equal(synced.createdVSCodeConfig, true);

    const commands = buildCompileCommands(tmpWorkspace, registry.getAll());
    assert.equal(commands.length, 3);
    for (const cmd of commands) {
      assert.equal(fs.existsSync(cmd.file), true);
      assert.ok(cmd.arguments.includes('-std=c++17'));
      assert.ok(cmd.arguments.includes('-I.'));
    }

    const cppPropsPath = path.join(tmpWorkspace, '.vscode', 'c_cpp_properties.json');
    const cppProps = JSON.parse(fs.readFileSync(cppPropsPath, 'utf-8'));
    assert.equal(cppProps.version, 4);
    assert.equal(
      cppProps.configurations[0].compileCommands,
      '${workspaceFolder}/solutions/compile_commands.json'
    );
    assert.deepEqual(cppProps.configurations[0].includePath, ['${fileDirname}']);

    // Second sync must NOT overwrite existing .vscode/c_cpp_properties.json
    fs.writeFileSync(cppPropsPath, '{"custom":true}\n', 'utf-8');
    const syncedAgain = syncIdeWorkspaceConfig(tmpWorkspace, registry.getAll());
    assert.equal(syncedAgain.createdVSCodeConfig, false);
    assert.equal(fs.readFileSync(cppPropsPath, 'utf-8'), '{"custom":true}\n');
  } finally {
    fs.rmSync(tmpWorkspace, { recursive: true, force: true });
  }
});
