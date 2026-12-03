const dateTime = new Intl.DateTimeFormat("en-GB", {
  timeZone: "Asia/Tashkent",
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
});
const dateOnly = new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Tashkent", day: "2-digit", month: "2-digit", year: "numeric" });

/** "03/12/2026, 14:05" in Tashkent time. */
export const formatDateTime = (d: Date) => dateTime.format(d);
/** "03/12/2026" in Tashkent time. */
export const formatDate = (d: Date) => dateOnly.format(d);
