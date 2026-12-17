// const format = 'oxfmt --write --no-error-on-unmatched-pattern';
// const source =
//   '!(.agents/**|.claude/**|.next/**|src/generated/**|next-env.d|AGENTS|skills-lock|pnpm-lock)';

// export default {
//   [`${source}.{js,jsx,mjs,cjs,ts,tsx,mts,cts}`]: ['oxlint --fix --deny-warnings', format],
//   [`${source}.{css,less}`]: ['stylelint --fix --max-warnings=0 --allow-empty-input', format],
//   [`${source}.{md,markdown}`]: [format, 'markdownlint-cli2 --fix --'],
//   [`${source}.{json,jsonc,html,mdx,yml,yaml}`]: format,
// };

const format = 'oxfmt --write --no-error-on-unmatched-pattern';
// picomatch 会把扩展组（!(...)）里的 ** 降级为单层匹配，无法排除多级目录；
// 因此按「排除目录首段 + src/generated 二段 + 根目录单段文件」取并集表达忽略范围，
// 与 .oxlintrc.json、.oxfmtrc.json、.markdownlint-cli2.jsonc 的 ignore 列表保持一致。
const source =
  '{!(.agents|.claude|.husky|.next|coverage|out|build|playwright-report|test-results|.cache|node_modules|src)/**/*,src/!(generated)/**/*,src/*,!(next-env.d|AGENTS|skills-lock|pnpm-lock)}';

export default {
  [`${source}.{js,jsx,mjs,cjs,ts,tsx,mts,cts}`]: ['oxlint --fix --deny-warnings', format],
  [`${source}.{css,less}`]: ['stylelint --fix --max-warnings=0 --allow-empty-input', format],
  [`${source}.{md,markdown}`]: [format, 'markdownlint-cli2 --fix --'],
  [`${source}.{json,jsonc,html,mdx,yml,yaml}`]: format,
};
