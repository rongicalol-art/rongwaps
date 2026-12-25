import { Fragment, jsxDEV as reactJsxDEV } from 'react/jsx-dev-runtime';
import { inLearnerLanguage } from './inLearnerLanguage';

/** jsx-runtime.ts while developing. */
export { Fragment };
export const jsxDEV: typeof reactJsxDEV = (type, props, ...rest) => reactJsxDEV(type, inLearnerLanguage(type, props), ...rest);
