type LogLevel = "info" | "warn" | "error" | "debug";

function format(level: LogLevel, message: string, meta?: Record<string, unknown>) {
  return JSON.stringify({ ts: new Date().toISOString(), level, msg: message, ...(meta ?? {}) });
}

export const logger = {
  info(message: string, meta?: Record<string, unknown>) {
    console.log(format("info", message, meta));
  },
  warn(message: string, meta?: Record<string, unknown>) {
    console.warn(format("warn", message, meta));
  },
  error(message: string, meta?: Record<string, unknown>) {
    console.error(format("error", message, meta));
  },
  debug(message: string, meta?: Record<string, unknown>) {
    if (process.env.NODE_ENV !== "production") console.log(format("debug", message, meta));
  },
};
