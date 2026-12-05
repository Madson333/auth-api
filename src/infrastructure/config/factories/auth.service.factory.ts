import { AuthService } from '../../../domain/auth/service/auth.service';
import { UserServiceFactory } from './user.service.factory';

export class AuthServiceFactory {
  static create() {
    const authService = new AuthService({
      userService: UserServiceFactory.create(),
    });

    return authService;
  }
}
