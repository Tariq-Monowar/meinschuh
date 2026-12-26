import js from '@eslint/js';
import globals from 'globals';
import hooks from 'eslint-plugin-react-hooks';
import ts from 'typescript-eslint';
import { createRequire } from 'module';

const require = createRequire(import.meta.url);
export default ts.config(
  { ignores: ['dist', 'public'] },
  js.configs.recommended,
  ts.configs.recommended,
  { languageOptions: { globals: globals.browser }, plugins: { 'react-hooks': hooks }, rules: { 'react-hooks/rules-of-hooks': 'error', 'react-hooks/exhaustive-deps': 'warn' } }
);
