/**
 * 拦截 TypeScript 的 `export =` 导出（原 ESLint no-restricted-syntax 对 TSExportAssignment
 * 的约束）。Oxlint 暂无对应内置规则，以 JS Plugin 补齐。
 */
export default {
  rules: {
    'no-export-assign': {
      meta: {
        type: 'problem',
        docs: { description: 'Disallow TypeScript export = assignments; use ESM exports.' },
        schema: [],
      },
      create(context) {
        return {
          TSExportAssignment(node) {
            context.report({ node, message: 'Use ESM export instead of export =.' });
          },
        };
      },
    },
  },
};
