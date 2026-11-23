import fs from 'node:fs';
import path from 'node:path';
import { isSourceFile, type CatalogEntry } from './registry';

export interface CompileCommandEntry {
  directory: string;
  file: string;
  arguments: string[];
}

/**
 * Resolves the local attachment driver .cpp filename inside solutions/<code>/.
 * Uses the attachment driver (e.g., main.cpp, main_dense.cpp) rather than
 * managers/main_grader.cpp so local builds and IDE IntelliSense match
 * what is scaffolded into solutions/<code>/.
 */
export function resolveLocalDriverFilename(entry: CatalogEntry): string {
  if (entry.archetype === 'STANDALONE_CPP' || entry.archetype === 'SINGLE_FILE') {
    return entry.starterFilename;
  }

  const attCpps = entry.attachmentFiles
    .filter((rel) => isSourceFile(rel))
    .map((rel) => path.basename(rel))
    .filter((name) => /\.(cpp|cc|c)$/i.test(name));

  const mainCpp = attCpps.find((name) => /main/i.test(name));
  return mainCpp || attCpps[0] || 'main.cpp';
}

/**
 * Builds a clang/cpptools-compatible compile_commands.json list for all
 * currently scaffolded problems under solutions/<code>/.
 */
export function buildCompileCommands(
  workspaceRoot: string,
  entries: CatalogEntry[]
): CompileCommandEntry[] {
  const solutionsRoot = path.join(workspaceRoot, 'solutions');
  const commands: CompileCommandEntry[] = [];

  for (const entry of entries) {
    const solDir = path.join(solutionsRoot, entry.code);
    const localDriver = resolveLocalDriverFilename(entry);
    const driverFullPath = path.join(solDir, localDriver);

    if (!fs.existsSync(driverFullPath)) continue;

    commands.push({
      directory: solDir,
      file: driverFullPath,
      arguments: ['g++', '-std=c++17', '-I.', '-c', localDriver],
    });
  }

  return commands;
}

/**
 * Cross-platform VS Code Microsoft C/C++ (ms-vscode.cpptools) configuration.
 * Uses solutions/compile_commands.json so every header fragment (student.h,
 * replace.h, shift.h, tree.h) is parsed in the context of its own problem's
 * main.cpp with -std=c++17 and zero cross-problem header collisions.
 */
export function buildVSCodeCppProperties(): Record<string, unknown> {
  return {
    version: 4,
    configurations: [
      {
        name: 'CEDT Local Grader (C++17)',
        compileCommands: '${workspaceFolder}/solutions/compile_commands.json',
        includePath: ['${fileDirname}'],
        cppStandard: 'c++17',
        cStandard: 'c17',
        browse: {
          path: ['${workspaceFolder}/solutions'],
          limitSymbolsToIncludedHeaders: true,
        },
      },
    ],
  };
}

/**
 * Keeps solutions/compile_commands.json and .vscode/c_cpp_properties.json in sync
 * without overwriting an existing user-customized .vscode/c_cpp_properties.json.
 */
export function syncIdeWorkspaceConfig(
  workspaceRoot: string,
  entries: CatalogEntry[]
): { compileCommandsCount: number; createdVSCodeConfig: boolean } {
  const solutionsRoot = path.join(workspaceRoot, 'solutions');
  fs.mkdirSync(solutionsRoot, { recursive: true });

  const commands = buildCompileCommands(workspaceRoot, entries);
  const compileCommandsPath = path.join(solutionsRoot, 'compile_commands.json');
  const nextJson = `${JSON.stringify(commands, null, 2)}\n`;

  const prevJson = fs.existsSync(compileCommandsPath)
    ? fs.readFileSync(compileCommandsPath, 'utf-8')
    : null;
  if (prevJson !== nextJson) {
    fs.writeFileSync(compileCommandsPath, nextJson, 'utf-8');
  }

  const vscodeDir = path.join(workspaceRoot, '.vscode');
  const cppPropsPath = path.join(vscodeDir, 'c_cpp_properties.json');
  let createdVSCodeConfig = false;

  if (!fs.existsSync(cppPropsPath)) {
    fs.mkdirSync(vscodeDir, { recursive: true });
    fs.writeFileSync(
      cppPropsPath,
      `${JSON.stringify(buildVSCodeCppProperties(), null, 2)}\n`,
      'utf-8'
    );
    createdVSCodeConfig = true;
  }

  return {
    compileCommandsCount: commands.length,
    createdVSCodeConfig,
  };
}
