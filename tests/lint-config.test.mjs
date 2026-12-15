// @vitest-environment node
import { spawnSync } from 'node:child_process';
import { cpSync, mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterAll, beforeAll, expect, test } from 'vitest';

const root = join(import.meta.dirname, '..');
const cwd = mkdtempSync(join(tmpdir(), 'workbase-lint-'));

function run(tool, args) {
  const result = spawnSync(join(root, 'node_modules/.bin', tool), args, { cwd, encoding: 'utf8' });
  if (result.error) throw result.error;
  return result;
}

beforeAll(() => {
  symlinkSync(join(root, 'node_modules'), join(cwd, 'node_modules'), 'junction');
  for (const file of [
    'config',
    '.oxlintrc.json',
    '.oxfmtrc.json',
    'tsconfig.json',
    'stylelint.config.mjs',
  ]) {
    cpSync(join(root, file), join(cwd, file), { recursive: true });
  }
  mkdirSync(join(cwd, 'src'));
  const examples = {
    'ok.ts': "export const name = 'workbase';\n",
    'bad.ts':
      "import { join } from 'node:path';\nimport { readFileSync } from 'node:fs';\nPromise.resolve(1);\nexport const read = () => readFileSync(join('a','b'));",
    'page.tsx': 'export default function Page() { return <img src="/x" alt="x" />; }',
    'bad.test.tsx':
      "import { screen } from '@testing-library/react';\nscreen.findByText('example');",
    'query.ts':
      "import { useQuery } from '@tanstack/react-query';\nexport const useItem = (id: string) => useQuery({ queryKey: ['item'], queryFn: () => Promise.resolve(id) });",
    'legacy.ts': 'export const equal = (a: number, b: number) => a == b;',
    'only.test.ts': "import { test } from 'vitest';\ntest.only('focused', () => {});",
    'nested-theme.tsx':
      "import { ConfigProvider as Override } from 'antd';\nexport function Invalid() { return <Override />; }",
    'theme.css': '@theme inline {\n  --color-primary: #abc;\n}\n',
  };
  for (const [file, source] of Object.entries(examples))
    writeFileSync(join(cwd, 'src', file), source);
});

afterAll(() => rmSync(cwd, { recursive: true, force: true }));

test('保留 Next.js、类型感知、导入分组和组件测试检查', () => {
  const result = run('oxlint', ['--format', 'json', 'src']);
  const { diagnostics } = JSON.parse(result.stdout);
  const codes = diagnostics.map(({ code }) => code);
  expect(codes).toEqual(
    expect.arrayContaining([
      'eslint(eqeqeq)',
      'vitest(no-focused-tests)',
      '@tanstack/query(exhaustive-deps)',
      'typescript(no-floating-promises)',
      'simple-import-sort(imports)',
      'next(no-img-element)',
      'testing-library(await-async-queries)',
    ]),
  );
  expect(diagnostics.filter(({ filename }) => filename.endsWith('ok.ts'))).toEqual([]);
});

test('业务组件不能通过别名引入第二个 ConfigProvider', () => {
  const result = run('oxlint', ['src/nested-theme.tsx']);
  expect(result.status).toBe(1);
  expect(result.stdout + result.stderr).toContain('no-restricted-imports');
});

test('单引号符合项目格式', () => {
  const result = run('oxfmt', ['--check', 'src/ok.ts']);
  expect(result.status, result.stdout + result.stderr).toBe(0);
});

test('Tailwind 主题指令可通过样式检查', () => {
  const result = run('stylelint', ['src/theme.css', '--max-warnings=0']);
  expect(result.status, result.stdout + result.stderr).toBe(0);
});
