import { EUserRole } from './enums/user.role.enum';
import { IUser } from './interfaces/user.interface';

export class User implements IUser {
  constructor(
    public readonly id: string,
    public readonly name: string,
    public readonly email: string,
    public readonly role: EUserRole,
    public readonly createdAt: Date,
  ) {}
}
