import { IUser } from '../../user/interfaces/user.interface';
import { IUserService } from '../../user/interfaces/user.service.interface';

export interface IParamsRegister {
  name: string;
  email: string;
  password: string;
}

export interface IAuthService {
  register(params: IParamsRegister): Promise<IUser>;
}

export interface IParamsAuthService {
  userService: IUserService;
}
