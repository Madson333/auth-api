import { AuthService } from '../../../domain/auth/service/auth.service';
import { JwtTokenService } from '../../security/jwt.token-service';
import { env } from '../env';
import { UserServiceFactory } from './user.service.factory';

export class AuthServiceFactory {
  static create() {
    const authService = new AuthService({
      userService: UserServiceFactory.create(),
      tokenService: new JwtTokenService(env.jwtSecret, env.jwtExpiresInSeconds),
    });

    return authService;
  }
}
