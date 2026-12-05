import { IUser } from '../../user/interfaces/user.interface';
import { IUserService } from '../../user/interfaces/user.service.interface';
import {
  IAuthService,
  IParamsAuthService,
  IParamsRegister,
} from '../interfaces/auth.service.interface';

export class AuthService implements IAuthService {
  private userService: IUserService;

  constructor({ userService }: IParamsAuthService) {
    this.userService = userService;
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
}
