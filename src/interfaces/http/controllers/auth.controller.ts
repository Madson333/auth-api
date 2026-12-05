import { IController } from './controller.interface';
import { IAuthService } from '../../../domain/auth/interfaces/auth.service.interface';
import { Router, Request, Response, NextFunction } from 'express';

export class AuthController implements IController {
  router: Router;
  private readonly authService: IAuthService;

  constructor(authService: IAuthService) {
    this.authService = authService;
    this.router = Router();
    this.initRoutes();
  }

  initRoutes() {
    this.router.post('/auth/register', this.register);
  }

  register = async (
    req: Request,
    res: Response,
    next: NextFunction,
  ): Promise<void> => {
    try {
      const { name, email, password } = req.body;
      const user = await this.authService.register({ name, email, password });
      res.status(201).json(user);
    } catch (error) {
      next(error);
    }
  };

  public getRoutes(): Router {
    return this.router;
  }
}
