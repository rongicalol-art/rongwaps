import { hasInterfaceTable, say, sayAll } from '../../utils/interfaceText';

/** Attributes a learner sees or hears. */
const SPOKEN = ['aria-label', 'aria-description', 'aria-valuetext', 'title', 'placeholder', 'alt'];
const MOTION = Symbol.for('motionComponentSymbol');
/** An element of the page itself. On our own components a `title` is a prop, which ends up on such an element later. */
const isPageElement = (type: unknown) => typeof type === 'string' || (typeof type === 'object' && type !== null && MOTION in type);

/** The props with their text in the learner's language. What a person wrote (a chat line, a name) is marked `translate="no"` and stays. */
export function inLearnerLanguage<P>(type: unknown, props: P): P {
  if (!hasInterfaceTable() || !props || typeof props !== 'object') return props;
  const given = props as Record<string, unknown>;
  if (given.translate === 'no') return props;
  let changed: Record<string, unknown> | null = null;
  const change = (name: string, value: unknown) => { if (value !== given[name]) (changed ??= { ...given })[name] = value; };
  if (typeof given.children === 'string') change('children', say(given.children));
  else if (Array.isArray(given.children)) change('children', sayAll(given.children));
  if (isPageElement(type)) for (const name of SPOKEN) if (typeof given[name] === 'string') change(name, say(given[name]));
  return (changed ?? props) as P;
}
