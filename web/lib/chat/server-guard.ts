/** Runtime guard so secret-reading modules cannot run in the browser. */
export function assertServerOnly(moduleName: string) {
  if (typeof window !== "undefined") {
    throw new Error(`${moduleName} is server-only`);
  }
}
