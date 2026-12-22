import { Request, Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';
import { getJwtSecret } from '@korrect/auth-middleware';
import { User, IUser } from '../models';
import { ArtisanProfile } from '../models/ArtisanProfile';

export interface AuthRequest extends Request {
  user?: IUser;
}

export function optionalProtect(req: AuthRequest, res: Response, next: NextFunction) {
  const hasCookieToken = Boolean(req.cookies?.token);
  const hasBearerToken = req.headers.authorization?.startsWith('Bearer') ?? false;
  if (!hasCookieToken && !hasBearerToken) return next();
  return protect(req, res, next);
}

async function authenticate(
  req: AuthRequest,
  res: Response,
  next: NextFunction,
  allowDeactivated: boolean
) {
  let token: string | undefined;
  let isFromCookie = false;

  // Check cookie first, then Authorization header
  if (req.cookies?.token) {
    token = req.cookies.token;
    isFromCookie = true;
  } else if (req.headers.authorization?.startsWith('Bearer')) {
    token = req.headers.authorization.split(' ')[1];
  }

  if (!token) {
    return res.status(401).json({ success: false, error: 'Not authorized' });
  }

  try {
    const decoded = jwt.verify(token, getJwtSecret()) as { id: string };
    const user = await User.findById(decoded.id);
    if (!user) {
      return res.status(401).json({ success: false, error: 'User not found' });
    }
    if (user.isActive === false && !allowDeactivated) {
      return res.status(403).json({
        success: false,
        error: 'This account has been deactivated.',
        code: 'ACCOUNT_DEACTIVATED',
      });
    }
    req.user = user;

    // Auto-extend session: refresh token on each authenticated request
    // This keeps active users logged in indefinitely
    const newToken = user.getSignedJwtToken();

    if (isFromCookie) {
      // Web: refresh the cookie
      const cookieExpire = parseInt(process.env.COOKIE_EXPIRE || '30', 10);
      res.cookie('token', newToken, {
        httpOnly: true,
        secure: process.env.NODE_ENV === 'production',
        sameSite: 'lax',
        maxAge: cookieExpire * 24 * 60 * 60 * 1000,
      });
    } else {
      // Mobile: send refreshed token in response header
      res.setHeader('X-Refreshed-Token', newToken);
    }

    next();
  } catch {
    return res.status(401).json({ success: false, error: 'Not authorized' });
  }
}

export function protect(req: AuthRequest, res: Response, next: NextFunction) {
  return authenticate(req, res, next, false);
}

export function protectAllowDeactivated(req: AuthRequest, res: Response, next: NextFunction) {
  return authenticate(req, res, next, true);
}

export function authorize(...roles: string[]) {
  return (req: AuthRequest, res: Response, next: NextFunction) => {
    if (!req.user || !roles.includes(req.user.role)) {
      return res.status(403).json({ success: false, error: 'Not authorized for this action' });
    }
    next();
  };
}

// Require verified email for certain actions
export function requireVerifiedEmail(req: AuthRequest, res: Response, next: NextFunction) {
  if (!req.user?.isEmailVerified) {
    return res.status(403).json({
      success: false,
      error: 'Please verify your email address to perform this action',
      code: 'EMAIL_NOT_VERIFIED'
    });
  }
  next();
}

// Require profile to be complete before allowing certain actions
// For customers: Check firstName, lastName, phone, address
// For artisans: Check ArtisanProfile exists with all required fields
// For merchants: Check MerchantProfile exists with all required fields
export function requireProfileComplete(userType?: 'customer' | 'artisan' | 'merchant') {
  return async (req: AuthRequest, res: Response, next: NextFunction) => {
    try {
      const user = req.user;
      if (!user) {
        return res.status(401).json({ success: false, error: 'Not authorized' });
      }

      // If a specific user type is required, check it
      if (userType && user.role !== userType) {
        return res.status(403).json({
          success: false,
          error: `This action requires a ${userType} account`,
          code: 'WRONG_ROLE'
        });
      }

      if (user.role === 'customer') {
        // For customers, check basic profile fields (address collected per booking)
        const isComplete = !!(user.firstName && user.lastName && user.phone);
        if (!isComplete) {
          return res.status(403).json({
            success: false,
            error: 'Please complete your profile (name and phone) before proceeding',
            code: 'PROFILE_INCOMPLETE',
            requiredFields: ['firstName', 'lastName', 'phone']
          });
        }
      } else if (user.role === 'artisan') {
        // For artisans, check ArtisanProfile exists and is complete
        const artisanProfile = await ArtisanProfile.findOne({ user: user._id });
        if (!artisanProfile) {
          return res.status(403).json({
            success: false,
            error: 'Please create your artisan profile before proceeding',
            code: 'PROFILE_INCOMPLETE',
            requiredFields: ['businessName', 'trade', 'description', 'location', 'address', 'whatsappNumber', 'phoneNumber']
          });
        }
        if (!artisanProfile.isProfileComplete) {
          return res.status(403).json({
            success: false,
            error: 'Please complete your artisan profile before proceeding',
            code: 'PROFILE_INCOMPLETE',
            requiredFields: ['businessName', 'trade', 'description', 'location', 'address', 'whatsappNumber', 'phoneNumber']
          });
        }
      } else if (user.role === 'merchant') {
        // For merchants, check MerchantProfile exists and is complete
        const { MerchantProfile } = await import('../models/MerchantProfile');
        const merchantProfile = await MerchantProfile.findOne({ user: user._id });
        if (!merchantProfile) {
          return res.status(403).json({
            success: false,
            error: 'Please create your merchant profile before proceeding',
            code: 'PROFILE_INCOMPLETE',
            requiredFields: ['businessName', 'category', 'description', 'location', 'address', 'whatsappNumber', 'phoneNumber']
          });
        }
        if (!merchantProfile.isProfileComplete) {
          return res.status(403).json({
            success: false,
            error: 'Please complete your merchant profile before proceeding',
            code: 'PROFILE_INCOMPLETE',
            requiredFields: ['businessName', 'category', 'description', 'location', 'address', 'whatsappNumber', 'phoneNumber']
          });
        }
      }

      next();
    } catch (error) {
      next(error);
    }
  };
}

// Aliases used in some route files
export const restrictTo = authorize;
export const auth = protect;
