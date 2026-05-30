export function unixSecondsToIso(seconds?: string | number): string | undefined {
  if (seconds === undefined || seconds === null || seconds === "") return undefined;
  const asNumber = typeof seconds === "number" ? seconds : Number(seconds);
  if (!Number.isFinite(asNumber)) return undefined;
  return new Date(asNumber * 1000).toISOString();
}

export function minutesBetween(a: Date, b: Date): number {
  return Math.abs(a.getTime() - b.getTime()) / 60000;
}

export function daysBetween(a: Date, b: Date): number {
  return Math.abs(a.getTime() - b.getTime()) / 86400000;
}

export function addSeconds(date: Date, seconds: number): Date {
  return new Date(date.getTime() + seconds * 1000);
}

export function nowIso(): string {
  return new Date().toISOString();
}
