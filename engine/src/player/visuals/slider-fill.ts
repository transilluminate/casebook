/** How far along a slider is, for its track to show the part behind the thumb filled in (styles/visuals.css, input[type=range]). */
export const filled = (v: number, min: number, max: number) => ({
  '--fill': `${max > min ? ((v - min) / (max - min)) * 100 : 0}%`,
});
