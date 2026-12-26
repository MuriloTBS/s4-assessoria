import js from '@eslint/js'
import tseslint from 'typescript-eslint'

export default tseslint.config(
  { ignores: ['dist/**', 'node_modules/**', 'api/**'] },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    rules: {
      '@typescript-eslint/no-explicit-any': 'warn',
      '@typescript-eslint/no-unused-vars': ['error', { argsIgnorePattern: '^_', varsIgnorePattern: '^_' }],
      'react-hooks/exhaustive-deps': 'off',
    },
  },
  {
    // Scripts de CLI rodam no Node
    files: ['scripts/**/*.mjs'],
    languageOptions: {
      globals: { process: 'readonly', console: 'readonly', URL: 'readonly' },
    },
  },
  {
    // Scripts estáticos da landing rodam no navegador
    files: ['public/**/*.js'],
    languageOptions: {
      globals: { cancelAnimationFrame: 'readonly', document: 'readonly', getComputedStyle: 'readonly', matchMedia: 'readonly', performance: 'readonly', requestAnimationFrame: 'readonly', window: 'readonly' },
    },
  },
)
