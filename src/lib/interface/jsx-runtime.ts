import { Fragment, jsx as reactJsx, jsxs as reactJsxs } from 'react/jsx-runtime';
import { inLearnerLanguage } from './inLearnerLanguage';

/** What JSX in `src/` compiles to (vite.config.ts): React's own, with the text in the learner's language. */
export { Fragment };
export const jsx: typeof reactJsx = (type, props, key) => reactJsx(type, inLearnerLanguage(type, props), key);
export const jsxs: typeof reactJsxs = (type, props, key) => reactJsxs(type, inLearnerLanguage(type, props), key);
