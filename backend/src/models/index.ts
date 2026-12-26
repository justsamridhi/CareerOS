/**
 * Authoritative Mongoose models live exclusively in backend/src/models/.
 */
export {
  UserModel,
  toSafeUser,
  type IUser,
  type IUserProfile,
  type SafeUser,
  type UserDoc,
} from "./User.js";
export {
  CareerRoleModel,
  toCareerRoleDto,
  type CareerExperienceLevel,
  type CareerRoleDoc,
  type CareerRoleDto,
  type ICareerRole,
} from "./CareerRole.js";
