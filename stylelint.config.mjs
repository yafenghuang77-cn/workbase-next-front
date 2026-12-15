import ali from 'stylelint-config-ali';

// Stylelint 18 已移除此规则，保留阿里规约中的其他检查。
const rules = { ...ali.rules };
delete rules['declaration-block-single-line-max-declarations'];

export default {
  defaultSeverity: 'error',
  ignoreFiles: [
    '**/node_modules/**',
    '.agents/**',
    '.claude/**',
    '.next/**',
    'coverage/**',
    'out/**',
    'build/**',
    'src/generated/**',
    'test-results/**',
    'playwright-report/**',
  ],
  rules: {
    ...rules,
    'block-no-empty': true,
    'at-rule-no-unknown': true,
    'declaration-block-no-duplicate-custom-properties': true,
    'font-family-no-missing-generic-family-keyword': true,
  },
  overrides: [
    {
      files: ['**/*.css'],
      rules: {
        'import-notation': 'string',
        'declaration-property-value-no-unknown': true,
        'custom-property-no-missing-var-function': true,
        'media-query-no-invalid': true,
        'no-invalid-position-at-import-rule': true,
        'at-rule-no-unknown': [
          true,
          {
            ignoreAtRules: [
              'theme',
              'source',
              'utility',
              'variant',
              'custom-variant',
              'apply',
              'reference',
              'config',
              'plugin',
              'tailwind',
            ],
          },
        ],
        'function-no-unknown': [
          true,
          { ignoreFunctions: ['theme', '--alpha', '--spacing', '--value', '--modifier'] },
        ],
        'selector-pseudo-class-no-unknown': [true, { ignorePseudoClasses: ['global', 'local'] }],
      },
    },
    {
      files: ['**/*.less'],
      extends: ['stylelint-config-standard-less'],
      customSyntax: 'postcss-less',
    },
  ],
};
