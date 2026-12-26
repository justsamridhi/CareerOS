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
export {
  CareerRecommendationModel,
  toCareerRecommendationDto,
  type CareerRecommendationDoc,
  type CareerRecommendationDto,
  type ICareerRecommendation,
  type IGuideAnswers,
  type IRecommendedRole,
  type RecommendationFitType,
  type RecommendedRoleDto,
} from "./CareerRecommendation.js";
export {
  UserLearningResourceModel,
  toLearningResourceDto,
  type IUserLearningResource,
  type LearningResourceType,
  type UserLearningResourceDoc,
  type UserLearningResourceDto,
} from "./UserLearningResource.js";
export {
  JobPostingModel,
  toJobPostingDto,
  type ExtractionStatus,
  type IJobPosting,
  type JobPostingDoc,
  type JobPostingDto,
} from "./JobPosting.js";
export {
  SavedApplicationModel,
  toSavedApplicationDto,
  type ISavedApplication,
  type SavedApplicationDoc,
  type SavedApplicationDto,
  type SavedApplicationStatus,
} from "./SavedApplication.js";
