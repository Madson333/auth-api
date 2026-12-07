import { DomainError } from './domain.error';

/**
 * 403: the caller is authenticated but not allowed to do this.
 * (401 means "we don't know who you are"; 403 means "we know, and the answer is no".)
 */
export class ForbiddenError extends DomainError {
  constructor(message = 'Forbidden') {
    super(message, 403);
  }
}
