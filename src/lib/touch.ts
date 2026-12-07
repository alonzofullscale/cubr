/** A phone or tablet: no mouse, no keyboard shortcuts, usually held in one hand. */
export const isTouch = () => typeof matchMedia !== 'undefined' && matchMedia('(pointer: coarse)').matches;
