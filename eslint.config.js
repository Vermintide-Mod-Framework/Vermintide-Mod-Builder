// ESLint's settings for vmb: ESLint's recommended rules, a few more that catch mistakes, and the code style vmb is
// written in. pnpm lint checks the code, and pnpm lint:fix fixes what can be fixed on its own.

import js from '@eslint/js';
import stylistic from '@stylistic/eslint-plugin';
import globals from 'globals';

export default [
    {
        // Installed and vendored code (minimist, kept as it is), the mod templates, and EJS templates, which aren't
        // JavaScript
        ignores: ['node_modules/**', 'src/lib/minimist.js', 'mods/**', '.template/**', '.template-vmf/**', 'embedded/**']
    },
    js.configs.recommended,
    {
        languageOptions: {
            ecmaVersion: 'latest',
            sourceType: 'module',
            globals: globals.node
        },
        plugins: {
            '@stylistic': stylistic
        },
        rules: {
            // Mistakes
            'curly': 'error',
            'eqeqeq': 'error',
            'no-var': 'error',
            'prefer-const': 'error',
            'require-await': 'error',
            'no-unused-vars': ['error', { args: 'none', caughtErrors: 'none' }],

            // Style
            '@stylistic/indent': ['error', 4, { SwitchCase: 1 }],
            '@stylistic/quotes': ['error', 'single', { avoidEscape: true, allowTemplateLiterals: 'always' }],
            '@stylistic/semi': ['error', 'always'],
            '@stylistic/brace-style': ['error', 'stroustrup', { allowSingleLine: true }],
            '@stylistic/comma-dangle': ['error', 'never'],
            '@stylistic/no-trailing-spaces': 'error',
            '@stylistic/eol-last': 'error',
            '@stylistic/arrow-parens': ['error', 'as-needed'],
            '@stylistic/space-before-blocks': 'error',
            '@stylistic/keyword-spacing': 'error'
        }
    }
];
