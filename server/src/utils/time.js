export const minute = 60000;
const dayMs = 1440 * minute;
const offset = 330 * minute;
export const localDay = (value = new Date()) => new Date(+value + offset).toISOString().slice(0, 10);
export const localTime = (value = new Date()) => new Date(+value + offset).toISOString().slice(11, 16);
export const localInstant = (day, time = '00:00') => new Date(Date.parse(`${day}T${time}:00.000Z`) - offset);
export const nextDay = (day, offsetDays = 1) => localDay(new Date(+localInstant(day) + offsetDays * dayMs));
export const weekday = (day) => ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'][new Date(day).getUTCDay()];
