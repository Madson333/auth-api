import { EUserRole } from '../../user/enums/user.role.enum';

export interface ITokenPayload {
  sub: string;
  role: EUserRole;
}

export interface ITokenService {
  sign(payload: ITokenPayload): Promise<string>;
  /**
   * @returns The payload of a valid token
   * @throws UnauthorizedError when the token is malformed, forged, expired,
   * signed with another algorithm, or carries an unexpected payload
   */
  verify(token: string): Promise<ITokenPayload>;
  readonly expiresInSeconds: number;
}
