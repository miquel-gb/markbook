/** Files imported with `?asset` resolve to their absolute path at run time (electron-vite). */
declare module '*?asset' {
  const path: string;
  export default path;
}
