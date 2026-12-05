// ESLint's settings for vmb: ESLint's recommended rules and a few more that catch mistakes. Prettier formats the code
// (.prettierrc.json). pnpm lint checks the code, and pnpm lint:fix fixes what can be fixed on its own.

import js from '@eslint/js';
import globals from 'globals';

export default [
    {
        // Installed and vendored code (minimist, kept as it is), the mod templates, and EJS templates, which aren't
        // JavaScript
        ignores: [
            'node_modules/**',
            'src/lib/minimist.js',
            'mods/**',
            '.template/**',
            '.template-vmf/**',
            'embedded/**'
        ]
    },
    js.configs.recommended,
    {
        languageOptions: {
            ecmaVersion: 'latest',
            sourceType: 'module',
            globals: globals.node
        },
        rules: {
            curly: 'error',
            eqeqeq: 'error',
            'no-var': 'error',
            'prefer-const': 'error',
            'require-await': 'error',
            'no-unused-vars': ['error', { args: 'none', caughtErrors: 'none' }]
        }
    }
];
