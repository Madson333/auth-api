import { JwtTokenService } from '../../security/jwt.token-service';
import { env } from '../env';

export class TokenServiceFactory {
  static create() {
    return new JwtTokenService(env.jwtSecret, env.jwtExpiresInSeconds);
  }
}
