import { IUser } from '../../user/interfaces/user.interface';
import { IUserService } from '../../user/interfaces/user.service.interface';
import { ITokenService } from './token.service.interface';

export interface IParamsRegister {
  name: string;
  email: string;
  password: string;
}

export interface IParamsLogin {
  email: string;
  password: string;
}

export interface ILoginResult {
  accessToken: string;
  tokenType: 'Bearer';
  expiresIn: number;
}

export interface IAuthService {
  register(params: IParamsRegister): Promise<IUser>;
  login(params: IParamsLogin): Promise<ILoginResult>;
}

export interface IParamsAuthService {
  userService: IUserService;
  tokenService: ITokenService;
}
