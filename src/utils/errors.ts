export class EthSightError extends Error {
  readonly code: string;
  readonly suggestion?: string;

  constructor(code: string, message: string, options: { suggestion?: string; cause?: unknown } = {}) {
    super(message, { cause: options.cause });
    this.name = "EthSightError";
    this.code = code;
    this.suggestion = options.suggestion;
  }
}

export function toEthSightError(error: unknown): EthSightError {
  if (error instanceof EthSightError) return error;
  if (error instanceof Error) {
    return new EthSightError("UNEXPECTED_ERROR", error.message, {
      suggestion: "Run again with --debug for the full stack trace.",
      cause: error
    });
  }
  return new EthSightError("UNEXPECTED_ERROR", "An unknown error occurred.", {
    suggestion: "Run again with --debug for the full stack trace."
  });
}
