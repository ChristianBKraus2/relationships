export class NotFoundError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'NotFoundError';
  }
}

export class BadRequestError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'BadRequestError';
  }
}

export class DataIntegrityError extends Error {
  public violations: string[];
  constructor(violations: string[]) {
    super(`Data integrity violations:\n${violations.join('\n')}`);
    this.name = 'DataIntegrityError';
    this.violations = violations;
  }
}
