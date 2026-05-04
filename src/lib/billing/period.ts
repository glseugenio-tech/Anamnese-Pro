export function getMonthlyBillingPeriod(referenceDate = new Date()) {
  const periodStart = new Date(
    referenceDate.getFullYear(),
    referenceDate.getMonth(),
    1,
    0,
    0,
    0,
    0
  );
  const periodEnd = new Date(
    referenceDate.getFullYear(),
    referenceDate.getMonth() + 1,
    1,
    0,
    0,
    0,
    0
  );

  return { periodStart, periodEnd };
}
