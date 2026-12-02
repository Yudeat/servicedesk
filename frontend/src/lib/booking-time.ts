export function preferredTimeToUtc(value: string): string {
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(value)) {
    throw new Error("Choose a valid date and time.");
  }

  const date = new Date(value);

  if (!Number.isFinite(date.getTime())) {
    throw new Error("Choose a valid date and time.");
  }

  const pad = (number: number) => String(number).padStart(2, "0");

  const normalizedLocal =
    `${String(date.getFullYear()).padStart(4, "0")}-` +
    `${pad(date.getMonth() + 1)}-${pad(date.getDate())}T` +
    `${pad(date.getHours())}:${pad(date.getMinutes())}`;

  if (normalizedLocal !== value) {
    throw new Error(
      "This local time does not exist. Choose another time.",
    );
  }

  if (date.getTime() <= Date.now()) {
    throw new Error("Choose a date and time in the future.");
  }

  return date.toISOString();
}