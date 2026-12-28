// pdfmake 0.3 ships no types; the browser build is used only through lesson-pdf-download.ts.
declare module "pdfmake/build/pdfmake.min.js" {
  const pdfMake: unknown;
  export default pdfMake;
}
declare module "pdfmake/build/vfs_fonts.js" {
  const vfs: Record<string, string>;
  export default vfs;
}
