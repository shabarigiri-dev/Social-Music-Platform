import type { NextFunction, Response } from 'express';
import type { ProfilesService } from './profiles.service';
import type { AuthenticatedRequest } from '../../common/middleware/auth';
import { ValidationError } from '../../common/errors/AppError';

export class ProfilesController {
  constructor(private readonly profilesService: ProfilesService) {}

  public getMe = async (req: AuthenticatedRequest, res: Response, next: NextFunction): Promise<void> => {
    try {
      const profile = await this.profilesService.getMyProfile(req.user!.sub);
      res.status(200).json(profile);
    } catch (err) {
      next(err);
    }
  };

  public updateProfile = async (
    req: AuthenticatedRequest,
    res: Response,
    next: NextFunction,
  ): Promise<void> => {
    try {
      const updated = await this.profilesService.updateProfile(req.user!.sub, req.body);
      res.status(200).json(updated);
    } catch (err) {
      next(err);
    }
  };

  public updateAvatar = async (
    req: AuthenticatedRequest,
    res: Response,
    next: NextFunction,
  ): Promise<void> => {
    try {
      if (!req.file?.buffer) {
        throw new ValidationError('Avatar image file is required');
      }
      const updated = await this.profilesService.updateAvatar(req.user!.sub, req.file.buffer);
      res.status(200).json(updated);
    } catch (err) {
      next(err);
    }
  };

  public updatePins = async (req: AuthenticatedRequest, res: Response, next: NextFunction): Promise<void> => {
    try {
      const updated = await this.profilesService.updatePins(req.user!.sub, req.body);
      res.status(200).json(updated);
    } catch (err) {
      next(err);
    }
  };

  public updatePrivacy = async (
    req: AuthenticatedRequest,
    res: Response,
    next: NextFunction,
  ): Promise<void> => {
    try {
      const updated = await this.profilesService.updatePrivacy(req.user!.sub, req.body);
      res.status(200).json(updated);
    } catch (err) {
      next(err);
    }
  };

  public updatePreferences = async (
    req: AuthenticatedRequest,
    res: Response,
    next: NextFunction,
  ): Promise<void> => {
    try {
      const updated = await this.profilesService.updatePreferences(req.user!.sub, req.body);
      res.status(200).json(updated);
    } catch (err) {
      next(err);
    }
  };

  public getHistory = async (req: AuthenticatedRequest, res: Response, next: NextFunction): Promise<void> => {
    try {
      const entries = await this.profilesService.getHistory(req.user!.sub);
      res.status(200).json({ entries });
    } catch (err) {
      next(err);
    }
  };

  public clearHistory = async (
    req: AuthenticatedRequest,
    res: Response,
    next: NextFunction,
  ): Promise<void> => {
    try {
      const result = await this.profilesService.clearHistory(req.user!.sub);
      res.status(200).json(result);
    } catch (err) {
      next(err);
    }
  };

  public getPublicProfile = async (
    req: AuthenticatedRequest,
    res: Response,
    next: NextFunction,
  ): Promise<void> => {
    try {
      const handle = String(req.params.handle);
      const profile = await this.profilesService.getPublicProfile(req.user!.sub, handle);
      res.status(200).json(profile);
    } catch (err) {
      next(err);
    }
  };
}
