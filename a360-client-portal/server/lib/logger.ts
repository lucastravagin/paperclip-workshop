export interface LogContext {
  service: string;
  clientRecordId?: string;
  operatorId?: string;
  shareLinkId?: string;
  requestId?: string;
}

export interface LogEntry {
  timestamp: string;
  level: 'info' | 'warn' | 'error';
  errorType: string;
  context: LogContext;
  message: string;
  stack?: string;
}

class Logger {
  private formatEntry(entry: LogEntry): string {
    return JSON.stringify(entry);
  }

  info(errorType: string, message: string, context: LogContext): void {
    const entry: LogEntry = {
      timestamp: new Date().toISOString(),
      level: 'info',
      errorType,
      context,
      message,
    };
    console.log(this.formatEntry(entry));
  }

  warn(errorType: string, message: string, context: LogContext): void {
    const entry: LogEntry = {
      timestamp: new Date().toISOString(),
      level: 'warn',
      errorType,
      context,
      message,
    };
    console.warn(this.formatEntry(entry));
  }

  error(errorType: string, message: string, context: LogContext, error?: Error): void {
    const entry: LogEntry = {
      timestamp: new Date().toISOString(),
      level: 'error',
      errorType,
      context,
      message,
      stack: error?.stack,
    };
    console.error(this.formatEntry(entry));
  }
}

export const logger = new Logger();
