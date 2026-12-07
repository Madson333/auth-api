import { UnauthorizedError } from '../../errors/unauthorized.error';
import { IUser } from '../../user/interfaces/user.interface';
import { IUserService } from '../../user/interfaces/user.service.interface';
import {
  IAuthService,
  ILoginResult,
  IParamsAuthService,
  IParamsLogin,
  IParamsRegister,
} from '../interfaces/auth.service.interface';
import { ITokenService } from '../interfaces/token.service.interface';

// Same message for unknown email and wrong password: a different one would
// tell an attacker which emails have an account.
export const INVALID_CREDENTIALS_MESSAGE = 'Invalid email or password';

export class AuthService implements IAuthService {
  private userService: IUserService;
  private tokenService: ITokenService;

  constructor({ userService, tokenService }: IParamsAuthService) {
    this.userService = userService;
    this.tokenService = tokenService;
  }

  /**
   * Public self sign-up. Delegates to UserService so the creation rules
   * (email normalization, duplicate check, hashing, id/createdAt) live in one place.
   * @param params - The account data sent by the client
   * @returns The created user, without the password hash
   * @throws ConflictError when the email is already in use
   */
  async register({ name, email, password }: IParamsRegister): Promise<IUser> {
    return this.userService.createUser({ name, email, password });
  }

  /**
   * Exchange valid credentials for a short-lived access token.
   * @param params - The email and password sent by the client
   * @returns The signed token, its type and its lifetime in seconds
   * @throws UnauthorizedError when the email is unknown or the password is wrong
   */
  async login({ email, password }: IParamsLogin): Promise<ILoginResult> {
    const user = await this.userService.verifyCredentials(email, password);
    if (!user) {
      throw new UnauthorizedError(INVALID_CREDENTIALS_MESSAGE);
    }

    const accessToken = await this.tokenService.sign({
      sub: user.id,
      role: user.role,
    });
    return {
      accessToken,
      tokenType: 'Bearer',
      expiresIn: this.tokenService.expiresInSeconds,
    };
  }
}
