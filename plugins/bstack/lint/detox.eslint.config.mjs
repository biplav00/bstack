// Install: npm i -D eslint eslint-plugin-jest @typescript-eslint/parser
// Use: copy this file to your project as eslint.config.mjs
import jest from 'eslint-plugin-jest';
import tsParser from '@typescript-eslint/parser';

export default [
  {
    files: ['e2e/**/*.ts'],
    languageOptions: { parser: tsParser },
    plugins: { jest },
    rules: {
      'jest/no-focused-tests': 'error',
      'jest/no-disabled-tests': 'warn',
      'jest/expect-expect': 'error',
      'jest/no-conditional-in-test': 'error',
      'jest/valid-title': 'error',
      'no-console': 'error',
      'no-restricted-syntax': [
        'error',
        {
          selector: "CallExpression[callee.name='setTimeout']",
          message: 'Do not use fixed waits. Use waitFor(...).withTimeout().',
        },
        {
          selector: "CallExpression[callee.name='sleep']",
          message: 'Do not use sleep. Use waitFor(...).withTimeout().',
        },
        {
          selector: "CallExpression[callee.object.name='by'][callee.property.name='text']",
          message: 'by.text breaks when the text changes. Ask for a testID and use by.id.',
        },
        {
          selector: "CallExpression[callee.property.name='disableSynchronization']",
          message: 'Disable synchronization only for a short step. Add a reason and enable it again.',
        },
      ],
    },
  },
  {
    files: ['e2e/specs/**/*.ts'],
    rules: {
      'no-restricted-syntax': [
        'error',
        {
          selector: "CallExpression[callee.object.name='by'][callee.property.name='id']",
          message: 'Put matchers in e2e/screens/. Specs call screen object methods.',
        },
        {
          selector: "CallExpression[callee.name='setTimeout']",
          message: 'Do not use fixed waits. Use waitFor(...).withTimeout().',
        },
        {
          selector: "CallExpression[callee.name='sleep']",
          message: 'Do not use sleep. Use waitFor(...).withTimeout().',
        },
      ],
    },
  },
];
