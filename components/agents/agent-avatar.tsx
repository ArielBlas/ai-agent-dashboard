import type { AgentAvatarName } from "@/lib/agent-options";

// Code-native characters keep the selected color consistent at every avatar size.
export function AgentAvatar({ avatar = "orbit", color = "#3455e9", size = 48 }: { avatar?: AgentAvatarName; color?: string; size?: number }) {
  const roundEyes = <><circle cx="31" cy="39" r="2.8" fill="currentColor" /><circle cx="49" cy="39" r="2.8" fill="currentColor" /></>;
  return <svg className={`agent-character agent-character-${avatar}`} width={size} height={size} viewBox="0 0 80 80" fill="none" style={{ color }} aria-hidden="true">
    <rect x="2" y="2" width="76" height="76" rx="25" fill="currentColor" opacity=".09" />
    <g stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
      {avatar === "orbit" && <><path d="M40 22v-6" /><circle cx="40" cy="13" r="3" fill="currentColor" stroke="none" /><rect x="15" y="33" width="7" height="14" rx="3.5" fill="currentColor" opacity=".25" stroke="none" /><rect x="58" y="33" width="7" height="14" rx="3.5" fill="currentColor" opacity=".25" stroke="none" /><rect x="21" y="24" width="38" height="33" rx="13" fill="white" />{roundEyes}<path d="M34 47q6 6 12 0" /></>}
      {avatar === "mochi" && <><path d="M20 35 20 19 34 27q6-2 12 0l14-8v16q5 8 0 17-7 12-20 12T20 52q-5-9 0-17Z" fill="white" /><path d="m23 29 1-5 5 5m22 0 5-5 1 5" opacity=".4" />{roundEyes}<path d="m38 46 2 2 2-2m-2 2q-4 6-7 1m7-1q4 6 7 1M22 45l-8-2m8 7-8 1m44-6 8-2m-8 7 8 1" /></>}
      {avatar === "sprout" && <><path d="M40 26v-8" /><path d="M40 22q-14 0-12-10 13-1 12 10Zm1-3q0-12 12-10 1 11-12 10Z" fill="currentColor" opacity=".35" /><path d="M21 41q0-15 19-15t19 15v5q0 15-19 15T21 46Z" fill="white" />{roundEyes}<path d="M34 48q6 5 12 0" /><path d="m28 61-2 5m26-5 2 5" /></>}
      {avatar === "nova" && <><path d="m40 17 9 9 13 2-2 14 3 12-14 4-9 8-10-8-13-4 3-12-2-14 13-2Z" fill="white" />{roundEyes}<path d="M33 47q7 8 14 0" /><path d="m64 16 2-4 2 4 4 2-4 2-2 4-2-4-4-2Z" fill="currentColor" opacity=".4" stroke="none" /></>}
      {avatar === "pixel" && <><path d="M40 23v-7m-3-3h6v5h-6z" /><rect x="20" y="24" width="40" height="35" rx="8" fill="white" /><rect x="28" y="35" width="7" height="7" rx="1.5" fill="currentColor" stroke="none" /><rect x="45" y="35" width="7" height="7" rx="1.5" fill="currentColor" stroke="none" /><path d="M32 48v3h16v-3m-26-4h-6v-9m42 9h6v-9" /><path d="M29 59v5m22-5v5" /></>}
      {avatar === "bear" && <><circle cx="24" cy="26" r="9" fill="white" /><circle cx="56" cy="26" r="9" fill="white" /><circle cx="24" cy="26" r="4" fill="currentColor" opacity=".2" stroke="none" /><circle cx="56" cy="26" r="4" fill="currentColor" opacity=".2" stroke="none" /><path d="M19 43q0-21 21-21t21 21q0 20-21 20T19 43Z" fill="white" />{roundEyes}<ellipse cx="40" cy="49" rx="10" ry="8" fill="currentColor" opacity=".1" stroke="none" /><path d="m37 46 3 3 3-3m-3 3v4m0-1q-4 4-6 0m6 0q4 4 6 0" /></>}
      {avatar === "owl" && <><path d="M20 39 18 22l14 5q8-4 16 0l14-5-2 17v10q0 16-20 16T20 49Z" fill="white" /><circle cx="31" cy="39" r="9" fill="currentColor" opacity=".1" stroke="none" /><circle cx="49" cy="39" r="9" fill="currentColor" opacity=".1" stroke="none" />{roundEyes}<path d="m37 47 3 4 3-4-3-2Z" fill="currentColor" /><path d="m25 52 3 5m27-5-3 5" opacity=".4" /></>}
      {avatar === "cosmo" && <><circle cx="40" cy="39" r="24" fill="white" /><rect x="21" y="25" width="38" height="29" rx="13" fill="currentColor" opacity=".1" stroke="none" />{roundEyes}<path d="M34 47q6 5 12 0m-9 16v4h6v-4" /><circle cx="64" cy="39" r="4" fill="currentColor" opacity=".35" stroke="none" /><path d="M20 31q3-9 12-11" stroke="white" strokeWidth="3" /></>}
    </g>
    <circle cx="26" cy="46" r="3" fill="currentColor" opacity=".15" /><circle cx="54" cy="46" r="3" fill="currentColor" opacity=".15" />
  </svg>;
}
