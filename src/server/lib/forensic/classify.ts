export function sixMonthCutoff(referenceDate: Date = new Date()): Date {
  const cutoffDate = new Date(referenceDate.getTime());
  cutoffDate.setMonth(cutoffDate.getMonth() - 6);
  return cutoffDate;
}

export function isDateBeforeCutoff(isoDate: string, cutoffDate: Date): boolean {
  const parsed = new Date(isoDate);
  if (Number.isNaN(parsed.getTime())) {
    return false;
  }
  return parsed.getTime() < cutoffDate.getTime();
}

export function computeMonthsSince(isoDate: string, referenceDate: Date = new Date()): number {
  const parsed = new Date(isoDate);
  if (Number.isNaN(parsed.getTime()) || parsed.getTime() >= referenceDate.getTime()) {
    return 0;
  }
  let months =
    (referenceDate.getUTCFullYear() - parsed.getUTCFullYear()) * 12 +
    (referenceDate.getUTCMonth() - parsed.getUTCMonth());
  if (referenceDate.getUTCDate() < parsed.getUTCDate()) {
    months -= 1;
  }
  return Math.max(0, months);
}
