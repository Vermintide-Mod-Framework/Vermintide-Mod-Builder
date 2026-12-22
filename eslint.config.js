// Recommended rules plus a few that catch bugs. Formatting is Prettier's job.

import js from '@eslint/js';
import globals from 'globals';

export default [
    {
        ignores: ['node_modules/**', 'mods/**', '.template/**', '.template-vmf/**', 'embedded/**']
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
