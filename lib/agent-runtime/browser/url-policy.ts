import "server-only";
import { lookup } from "node:dns/promises";
import { isIP } from "node:net";
import { AgentRuntimeError } from "../errors";
export function publicAddress(address: string): boolean {
  const value = address.toLowerCase().replace(/^\[|\]$/g, "");
  if (isIP(value) === 4) {
    const [a, b] = value.split(".").map(Number);
    return !(a === 0 || a === 10 || a === 127 || a >= 224 || (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || (a === 100 && b >= 64 && b <= 127));
  }
  if (isIP(value) === 6) return !(/^(::|fc|fd|fe[89ab]|ff)/.test(value) || value.includes("ffff:"));
  return false;
}
export async function browserUrl(raw: string, resolve = lookup): Promise<string> {
  const fail = () => new AgentRuntimeError("INVALID_BROWSER_URL", "Use a public HTTP or HTTPS address without embedded credentials.", 400);
  let url: URL; try { url = new URL(raw); } catch { throw fail(); }
  const hostname = url.hostname.toLowerCase().replace(/^\[|\]$/g, "").replace(/\.$/, "");
  if (raw.length > 2048 || !["http:", "https:"].includes(url.protocol) || url.username || url.password || (url.port && !["80", "443"].includes(url.port)) || !hostname.includes(".") && !isIP(hostname) || /(^|\.)(localhost|local|internal|test|invalid)$/.test(hostname)) throw fail();
  const addresses = isIP(hostname) ? [{ address: hostname }] : await resolve(hostname, { all: true }).catch(() => []);
  if (!addresses.length || addresses.some(item => !publicAddress(item.address))) throw fail();
  return url.href;
}
export function displayBrowserUrl(raw: string) {
  try { const url = new URL(raw); return `${url.origin}${url.pathname}`.slice(0, 2048); } catch { return ""; }
}
