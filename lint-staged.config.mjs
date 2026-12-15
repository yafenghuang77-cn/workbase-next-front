const format = 'oxfmt --write --no-error-on-unmatched-pattern';
const source =
  '!(.agents/**|.claude/**|.next/**|src/generated/**|next-env.d|AGENTS|skills-lock|pnpm-lock)';

export default {
  [`${source}.{js,jsx,mjs,cjs,ts,tsx,mts,cts}`]: ['oxlint --fix --deny-warnings', format],
  [`${source}.{css,less}`]: ['stylelint --fix --max-warnings=0 --allow-empty-input', format],
  [`${source}.{md,markdown}`]: [format, 'markdownlint-cli2 --fix --'],
  [`${source}.{json,jsonc,html,mdx,yml,yaml}`]: format,
};
