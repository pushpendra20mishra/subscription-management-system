import { pathToFileURL } from 'node:url';

export function isDirectRun(metaUrl: string): boolean {
  return Boolean(process.argv[1] && metaUrl === pathToFileURL(process.argv[1]).href);
}
