import { AuthService } from '../../../domain/auth/service/auth.service';
import { TokenServiceFactory } from './token.service.factory';
import { UserServiceFactory } from './user.service.factory';

export class AuthServiceFactory {
  static create() {
    const authService = new AuthService({
      userService: UserServiceFactory.create(),
      tokenService: TokenServiceFactory.create(),
    });

    return authService;
  }
}
