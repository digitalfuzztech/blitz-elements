export const mainWebsite = "/contact";
export function asset(path: string) {
  return path.startsWith("/") ? "/portfolio" + path : path;
}
