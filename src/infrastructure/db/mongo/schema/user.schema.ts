import mongoose, { Types } from 'mongoose';
import { IUser } from '../../../../domain/user/interfaces/user.interface';
import { EUserRole } from '../../../../domain/user/enums/user.role.enum';

/**
 * Persistence shape of the user document: the domain interface plus the
 * Mongo-specific fields. Lives next to the schema (not in the model file)
 * to keep the schema -> model import direction free of cycles.
 */
export interface IMUser extends IUser {
  _id: Types.ObjectId;
  passwordHash: string;
}

export const userSchema = new mongoose.Schema<IMUser>({
  id: {
    type: String,
    required: true,
    unique: true, // Assuming IDs are unique
  },
  passwordHash: {
    required: true,
    type: String,
    select: false, // Exclude passwordHash from query results by default
  },
  name: {
    type: String,
    required: true,
  },
  email: {
    type: String,
    required: true,
    unique: true, // Assuming emails are unique
    lowercase: true, // Store emails in lowercase for consistency
    trim: true, // Remove whitespace from the beginning and end of the email
    match: [
      /^[^\s@]+@[^\s@]+\.[^\s@]+$/,
      'Please provide a valid email address',
    ],
  },
  role: {
    type: String,
    enum: Object.values(EUserRole),
    required: true,
    default: EUserRole.USER,
  },
  createdAt: {
    type: Date,
    required: true,
    default: Date.now, // Automatically set the createdAt field if not provided
  },
});
