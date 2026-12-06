import * as jwt from 'jsonwebtoken';
import {
  ITokenPayload,
  ITokenService,
} from '../../domain/auth/interfaces/token.service.interface';

export class JwtTokenService implements ITokenService {
  constructor(
    private readonly secret: string,
    public readonly expiresInSeconds: number,
  ) {}

  async sign(payload: ITokenPayload): Promise<string> {
    return jwt.sign(payload, this.secret, {
      algorithm: 'HS256',
      expiresIn: this.expiresInSeconds,
    });
  }
}
