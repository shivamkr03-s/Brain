const paths = {
  scan: 'M8 3H5a2 2 0 0 0-2 2v3m13-5h3a2 2 0 0 1 2 2v3M3 16v3a2 2 0 0 0 2 2h3m13-5v3a2 2 0 0 1-2 2h-3M3 12h18',
  history: 'M3 5v5h5M3 10a9 9 0 1 1 2 8m7-11v5l3 2',
  help: 'M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0M9 9a3 3 0 1 1 5 2.3q-2 1.1-2 2.7m0 3h.01',
  upload: 'M6 17H5a4 4 0 0 1-.3-8 7.4 7.4 0 0 1 14.4-1 5 5 0 0 1-.1 10h-1.5M12 21V11m-4 4 4-4 4 4',
  file: 'M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8ZM14 2v6h6M12 18v-7m-3 3 3-3 3 3',
  chart: 'M4 3v16a2 2 0 0 0 2 2h15M9 16v-5m5 5V5m5 11V8',
  flask: 'M9 3h6m-5 0v7l-6 9a1.5 1.5 0 0 0 1.3 2h13.4a1.5 1.5 0 0 0 1.3-2l-6-9V3M8 14h8',
  download: 'M12 3v12m-5-5 5 5 5-5M3 15v4a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-4',
  close: 'M6 6l12 12M18 6 6 18',
  shield: 'M12 2q4 3 9 4v5q0 7-9 11-9-4-9-11V6q5-1 9-4Zm-4 10 3 3 5-6',
  info: 'M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0M12 11v6m0-10v.3',
  folder: 'M3 6a2 2 0 0 1 2-2h5l2 2h7a2 2 0 0 1 2 2v1H7l-4 10Zm0 13h16l3-10',
  tick: 'M4 12l5 5L20 6',
}

export function Icon({ name, size = 18 }: { name: keyof typeof paths; size?: number }) {
  return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={paths[name]} /></svg>
}
