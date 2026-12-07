import {
  Router,
  Request,
  Response,
  NextFunction,
  RequestHandler,
} from 'express';
import { IController } from './controller.interface';
import { IUserService } from '../../../domain/user/interfaces/user.service.interface';
import { EUserRole } from '../../../domain/user/enums/user.role.enum';
import { getAuth } from '../middlewares/authenticate.middleware';
import {
  requireRole,
  requireSelfOrRole,
} from '../middlewares/authorize.middleware';

export class UserController implements IController {
  router: Router;
  private readonly userService: IUserService;
  private readonly authenticate: RequestHandler;

  constructor(userService: IUserService, authenticate: RequestHandler) {
    this.userService = userService;
    this.authenticate = authenticate;
    this.router = Router();
    this.initRoutes();
  }

  initRoutes() {
    // Order matters: authenticate (401) runs before authorize (403).
    const adminOnly = requireRole(EUserRole.ADMIN);
    const selfOrAdmin = requireSelfOrRole(EUserRole.ADMIN);

    this.router.get('/me', this.authenticate, this.getMe);
    this.router.get('/users', this.authenticate, adminOnly, this.getUsers);
    this.router.get(
      '/users/:id',
      this.authenticate,
      selfOrAdmin,
      this.getUserById,
    );
    this.router.put('/users/:id', this.authenticate, selfOrAdmin, this.updateUser);
    this.router.delete(
      '/users/:id',
      this.authenticate,
      selfOrAdmin,
      this.deleteUser,
    );
  }

  /**
   * The authenticated caller's own user (id taken from the token, never from the request)
   */
  getMe = async (
    req: Request,
    res: Response,
    next: NextFunction,
  ): Promise<void> => {
    try {
      const { userId } = getAuth(req);
      const user = await this.userService.getUserById(userId);
      res.status(200).json(user);
    } catch (error) {
      next(error);
    }
  };

  /**
   * Fetch users with pagination (limit/offset coerced by the OpenAPI validator)
   */
  getUsers = async (
    req: Request,
    res: Response,
    next: NextFunction,
  ): Promise<void> => {
    const { limit, offset } = req.query as {
      limit?: number;
      offset?: number;
    };
    try {
      const users = await this.userService.listUsers({}, { limit, offset });
      res.status(200).json(users);
    } catch (error) {
      next(error);
    }
  };

  /**
   * Fetch a user by ID
   */
  getUserById = async (
    req: Request<{ id: string }>,
    res: Response,
    next: NextFunction,
  ): Promise<void> => {
    try {
      const user = await this.userService.getUserById(req.params.id);
      res.status(200).json(user);
    } catch (error) {
      next(error);
    }
  };

  /**
   * Update a user's information by ID
   */
  updateUser = async (
    req: Request<{ id: string }>,
    res: Response,
    next: NextFunction,
  ): Promise<void> => {
    const { name, email } = req.body;
    try {
      const updatedUser = await this.userService.updateUserById({
        id: req.params.id,
        userData: { name, email },
      });
      res.status(200).json(updatedUser);
    } catch (error) {
      next(error);
    }
  };

  /**
   * Delete a user by ID
   */
  deleteUser = async (
    req: Request<{ id: string }>,
    res: Response,
    next: NextFunction,
  ): Promise<void> => {
    try {
      await this.userService.deleteUserById(req.params.id);
      res.status(200).json({ message: 'User deleted successfully' });
    } catch (error) {
      next(error);
    }
  };

  /**
   * Get the router with all routes
   */
  public getRoutes(): Router {
    return this.router;
  }
}
