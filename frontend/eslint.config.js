import js from '@eslint/js';
import globals from 'globals';
import { defineConfig } from 'eslint/config';

export default defineConfig([
    {
        ignores: [
            '**/node_modules/**',
            'dist/**',
            'coverage/**',
        ],
    },
    {
        files: ['**/*.{js,jsx}'],
        extends: [js.configs.recommended],

        languageOptions: {
            ecmaVersion: 'latest',
            sourceType: 'module',

            parserOptions: {
                ecmaFeatures: {
                    jsx: true,
                },
            },
        },
    },
    {
        files: ['**/*.{js,jsx}'],
        ignores: ['vite.config.js', 'eslint.config.js'],

        languageOptions: {
            globals: globals.browser,
        },
    },
    {
        files: ['vite.config.js', 'eslint.config.js'],

        languageOptions: {
            globals: globals.node,
        },
    },
]);