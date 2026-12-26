// Elements become plain objects, which is all the hook stand-in needs.
export const jsx = (type, props) => ({ type, props });
export const jsxs = jsx;
export const Fragment = 'Fragment';
