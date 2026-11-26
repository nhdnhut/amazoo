export type LogLevel = 'info' | 'warn' | 'error';

export function logEvent(
  level: LogLevel,
  message: string,
  meta: Record<string, unknown> = {}
) {
  const payload = {
    timestamp: new Date().toISOString(),
    level,
    service: 'amazoo-commerce',
    message,
    ...meta,
  };
  if (process.env.NODE_ENV === 'test') return;
  const line = JSON.stringify(payload);
  if (level === 'error') {
    console.error(line);
  } else if (level === 'warn') {
    console.warn(line);
  } else {
    console.log(line);
  }
}
