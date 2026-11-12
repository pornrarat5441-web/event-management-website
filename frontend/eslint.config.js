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
        files: ['**/*.js'],
        extends: [js.configs.recommended],
        languageOptions: {
            ecmaVersion: 'latest',
            sourceType: 'module',
        },
    },
    {
        files: ['**/*.js'],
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