import { UserController } from '../../../interfaces/http/controllers/user.controller';
import { IController } from '../../../interfaces/http/controllers/controller.interface';
import { createAuthenticate } from '../../../interfaces/http/middlewares/authenticate.middleware';
import { TokenServiceFactory } from './token.service.factory';
import { UserServiceFactory } from './user.service.factory';

export class UserControllerFactory {
  static create(): IController {
    return new UserController(
      UserServiceFactory.create(),
      createAuthenticate(TokenServiceFactory.create()),
    );
  }
}
