import { Router } from 'express';
import {
  User,
  ArtisanProfile,
  Review,
  VerificationApplication,
  Subscription,
  SearchLog,
  WarrantyClaim,
  MerchantProfile,
  MerchantVerificationApplication,
  Product,
  MaterialOrder,
  MerchantReview,
  WebPushSubscription,
  FisseConversation,
  JobContract,
  EscrowPayment,
  Quote,
  Dispute,
  MaterialsAdvanceRequest,
  Referral,
} from '../models';
import { protect, authorize, AuthRequest } from '../middleware/auth';
import { AppError } from '../middleware/errorHandler';
import { adminLimiter } from '../middleware/rateLimiter';
import { sendEmail, emailTemplates } from '../utils/email';
import FisseLearningInsight from '../models/FisseLearningInsight';
import Booking from '../models/Booking';
import { z } from 'zod';
import mongoose from 'mongoose';
import { log } from '../utils/logger';

const router = Router();
const fisseLearningReviewSchema = z.object({
  decision: z.enum(['approve', 'reject']),
  guidance: z.string().trim().max(1000).optional(),
});
const userStatusSchema = z.object({
  isActive: z.boolean(),
});
const normalizePhoneDigits = (phone: string) => phone.replace(/\D/g, '');
const userDeletionSchema = z.object({
  confirmEmail: z.string().trim().email().optional(),
  confirmPhone: z.string().trim().optional().refine((phone) => {
    if (phone === undefined) return true;
    const digits = normalizePhoneDigits(phone);
    return digits.length >= 6 && digits.length <= 15;
  }, 'Enter a valid mobile number.'),
}).refine(
  (confirmation) => Boolean(confirmation.confirmEmail) !== Boolean(confirmation.confirmPhone),
  'Confirm deletion with either the account email or mobile number.'
);

// All admin routes require admin role and rate limiting
router.use(adminLimiter, protect, authorize('admin'));

// GET /api/v1/admin/dashboard
router.get('/dashboard', async (_req, res, next) => {
  try {
    const [
      totalUsers,
      totalArtisans,
      totalMerchants,
      totalReviews,
      pendingVerifications,
      pendingMerchantVerifications,
      pendingProducts,
      activeSubscriptions,
      openWarrantyClaims,
      totalMaterialOrders,
    ] = await Promise.all([
      User.countDocuments(),
      ArtisanProfile.countDocuments(),
      MerchantProfile.countDocuments(),
      Review.countDocuments(),
      VerificationApplication.countDocuments({ status: 'in-review' }),
      MerchantVerificationApplication.countDocuments({ status: 'in-review' }),
      Product.countDocuments({ isApproved: false, isActive: true }),
      Subscription.countDocuments({ status: 'active' }),
      WarrantyClaim.countDocuments({ status: { $in: ['open', 'in-progress'] } }),
      MaterialOrder.countDocuments(),
    ]);

    const [revenueAgg, merchantRevenueAgg] = await Promise.all([
      Subscription.aggregate([
        { $match: { status: 'active' } },
        { $group: { _id: null, total: { $sum: '$amount' } } },
      ]),
      MaterialOrder.aggregate([
        { $match: { status: 'completed' } },
        { $group: { _id: null, total: { $sum: '$platformFee' } } },
      ]),
    ]);
    const revenue = revenueAgg[0]?.total || 0;
    const merchantRevenue = merchantRevenueAgg[0]?.total || 0;

    res.status(200).json({
      success: true,
      data: {
        totalUsers,
        totalArtisans,
        totalMerchants,
        totalReviews,
        pendingVerifications,
        pendingMerchantVerifications,
        pendingProducts,
        activeSubscriptions,
        openWarrantyClaims,
        totalMaterialOrders,
        revenue,
        merchantRevenue,
      },
    });
  } catch (error) {
    next(error);
  }
});

// GET /api/v1/admin/verifications
router.get('/verifications', async (req, res, next) => {
  try {
    const status = req.query.status as string || 'in-review';
    const page = parseInt(req.query.page as string) || 1;
    const limit = parseInt(req.query.limit as string) || 20;

    const [applications, total] = await Promise.all([
      VerificationApplication.find({ status })
        .populate({
          path: 'artisan',
          select: 'businessName trade location user',
          populate: { path: 'user', select: 'firstName lastName email phone' },
        })
        .sort({ createdAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit),
      VerificationApplication.countDocuments({ status }),
    ]);

    res.status(200).json({
      success: true,
      data: {
        data: applications,
        pagination: { page, limit, total, pages: Math.ceil(total / limit) },
      },
    });
  } catch (error) {
    next(error);
  }
});

// PATCH /api/v1/admin/verifications/:id
router.patch('/verifications/:id', async (req: AuthRequest, res, next) => {
  try {
    const { status, adminNotes } = req.body;
    if (!['approved', 'rejected'].includes(status)) {
      throw new AppError('Status must be approved or rejected', 400);
    }

    const application = await VerificationApplication.findById(req.params.id);
    if (!application) throw new AppError('Application not found', 404);

    application.status = status;
    application.adminNotes = adminNotes;
    application.reviewedBy = req.user!._id;
    application.reviewedAt = new Date();
    await application.save();

    // Update artisan profile
    const artisan = await ArtisanProfile.findById(application.artisan).populate('user', 'firstName lastName email');
    if (artisan) {
      artisan.verificationStatus = status;
      if (status === 'approved') {
        // Auto-publish verified artisans (subscription check disabled for MVP)
        artisan.isPublished = true;
      }
      await artisan.save();

      // Send email notification
      const user = artisan.user as any;
      if (user?.email) {
        try {
          const displayName = user.firstName || 'there';
          if (status === 'approved') {
            const template = emailTemplates.verificationApproved(displayName, artisan.businessName);
            await sendEmail({ to: user.email, ...template });
          } else {
            const template = emailTemplates.verificationRejected(displayName, adminNotes || 'Your application did not meet our verification requirements.');
            await sendEmail({ to: user.email, ...template });
          }
        } catch (emailError) {
          console.error('Failed to send verification email:', emailError);
        }
      }
    }

    res.status(200).json({ success: true, data: application });
  } catch (error) {
    next(error);
  }
});

// GET /api/v1/admin/users
router.get('/users', async (req, res, next) => {
  try {
    const page = parseInt(req.query.page as string) || 1;
    const limit = parseInt(req.query.limit as string) || 20;
    const role = req.query.role as string;

    const filter: any = {};
    if (role) filter.role = role;

    const [users, total] = await Promise.all([
      User.find(filter).sort({ createdAt: -1 }).skip((page - 1) * limit).limit(limit),
      User.countDocuments(filter),
    ]);

    res.status(200).json({
      success: true,
      data: {
        data: users,
        pagination: { page, limit, total, pages: Math.ceil(total / limit) },
      },
    });
  } catch (error) {
    next(error);
  }
});

router.patch('/users/:id/status', async (req: AuthRequest, res, next) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      throw new AppError('Invalid user ID', 400);
    }
    const validation = userStatusSchema.safeParse(req.body);
    if (!validation.success) {
      throw new AppError(validation.error.errors[0].message, 400);
    }

    const user = await User.findById(req.params.id);
    if (!user) throw new AppError('User not found', 404);
    const { isActive } = validation.data;
    if (user.isActive === isActive) {
      return res.status(200).json({ success: true, data: { isActive } });
    }

    if (!isActive) {
      if (user._id.toString() === req.user!._id.toString()) {
        throw new AppError('You cannot deactivate your own admin account.', 400);
      }
      if (
        user.role === 'admin' &&
        await User.countDocuments({
          role: 'admin',
          $or: [{ isActive: true }, { isActive: { $exists: false } }],
        }) <= 1
      ) {
        throw new AppError('Cannot deactivate the last active admin.', 400);
      }

      const artisanProfile = await ArtisanProfile.findOne({ user: user._id }).select('_id').lean();
      const [activeBookings, pendingPayouts, activeMaterialOrders] = await Promise.all([
        Booking.countDocuments({
          $or: [
            { customer: user._id },
            { artisan: user._id },
            ...(artisanProfile ? [{ artisanProfile: artisanProfile._id }] : []),
          ],
          status: { $in: ['pending', 'open', 'quoted', 'accepted', 'payment_pending', 'paid', 'in_progress', 'disputed'] },
        }),
        Booking.countDocuments({
          $or: [
            { artisan: user._id },
            ...(artisanProfile ? [{ artisanProfile: artisanProfile._id }] : []),
          ],
          status: 'confirmed',
          paymentStatus: { $ne: 'released' },
        }),
        MaterialOrder.countDocuments({
          $or: [{ customer: user._id }, { merchant: user._id }],
          status: { $nin: ['completed', 'cancelled', 'refunded'] },
        }),
      ]);
      if (activeBookings > 0 || pendingPayouts > 0 || activeMaterialOrders > 0) {
        throw new AppError(
          'This account has active bookings, pending payouts, or open material orders. Resolve them before deactivation.',
          409
        );
      }

      user.isActive = false;
      user.deactivatedAt = new Date();
      user.deactivationReason = 'Deactivated by administrator';
      user.deactivationSource = 'admin';
      await user.save();

      const merchantProfile = await MerchantProfile.findOne({ user: user._id }).select('_id').lean();
      const hideListings = [
        ArtisanProfile.updateOne({ user: user._id }, { $set: { isPublished: false } }),
        ...(merchantProfile
          ? [
              MerchantProfile.updateOne({ _id: merchantProfile._id }, { $set: { isPublished: false } }),
              Product.updateMany({ merchant: merchantProfile._id }, { $set: { isActive: false } }),
            ]
          : []),
      ];
      await Promise.all(hideListings);
    } else {
      user.isActive = true;
      user.deactivatedAt = undefined;
      user.deactivationReason = undefined;
      user.deactivationSource = undefined;
      await user.save();
    }

    log.info(isActive ? 'Admin reactivated user' : 'Admin deactivated user', {
      adminId: req.user!._id.toString(),
      targetUserId: user._id.toString(),
    });
    res.status(200).json({
      success: true,
      data: { isActive },
      message: isActive
        ? 'Account reactivated. Any listings remain unpublished until reviewed and republished.'
        : 'Account deactivated and its listings hidden.',
    });
  } catch (error) {
    next(error);
  }
});

router.delete('/users/:id', async (req: AuthRequest, res, next) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      throw new AppError('Invalid user ID', 400);
    }

    const user = await User.findById(req.params.id);
    if (!user) throw new AppError('User not found', 404);
    const validation = userDeletionSchema.safeParse(req.body);
    if (!validation.success) {
      throw new AppError(validation.error.errors[0].message, 400);
    }
    if (user._id.toString() === req.user!._id.toString()) {
      throw new AppError('You cannot delete your own admin account.', 400);
    }
    if (
      user.role === 'admin' &&
      await User.countDocuments({ role: 'admin' }) <= 1
    ) {
      throw new AppError('Cannot delete the last admin.', 400);
    }

    const [artisanProfile, merchantProfile] = await Promise.all([
      ArtisanProfile.findOne({ user: user._id })
        .select('_id phoneNumber totalReviews jobsCompleted totalJobsAccepted totalJobsCancelled totalJobsDisputed totalJobsOnTime')
        .lean(),
      MerchantProfile.findOne({ user: user._id }).select('_id phoneNumber').lean(),
    ]);
    const confirmedByEmail =
      validation.data.confirmEmail?.toLowerCase() === user.email.toLowerCase();
    const confirmationPhone = validation.data.confirmPhone
      ? normalizePhoneDigits(validation.data.confirmPhone)
      : undefined;
    const storedPhoneNumbers = [
      user.phone,
      artisanProfile?.phoneNumber,
      merchantProfile?.phoneNumber,
    ].filter((phone): phone is string => Boolean(phone));
    const confirmedByPhone = Boolean(
      confirmationPhone &&
      storedPhoneNumbers.some((phone) => normalizePhoneDigits(phone) === confirmationPhone)
    );
    if (!confirmedByEmail && !confirmedByPhone) {
      throw new AppError(
        validation.data.confirmPhone
          ? 'Confirmation mobile number does not match this account.'
          : 'Confirmation email does not match this account.',
        400
      );
    }

    const artisanProfileId = artisanProfile?._id;
    const hasArtisanActivity = Boolean(
      artisanProfile &&
      (
        artisanProfile.totalReviews > 0 ||
        artisanProfile.jobsCompleted > 0 ||
        artisanProfile.totalJobsAccepted > 0 ||
        artisanProfile.totalJobsCancelled > 0 ||
        artisanProfile.totalJobsDisputed > 0 ||
        artisanProfile.totalJobsOnTime > 0
      )
    );
    const [bookings, materialOrders, reviews, merchantReviews, warrantyClaims, quotes, contracts, escrows, disputes, materialAdvances, referrals, subscription, verificationApplication] =
      await Promise.all([
        Booking.countDocuments({
          $or: [
            { customer: user._id },
            { artisan: user._id },
            ...(artisanProfileId ? [{ artisanProfile: artisanProfileId }] : []),
          ],
        }),
        MaterialOrder.countDocuments({
          $or: [{ customer: user._id }, { merchant: user._id }, { artisan: user._id }],
        }),
        Review.countDocuments({
          $or: [
            { customer: user._id },
            ...(artisanProfileId ? [{ artisan: artisanProfileId }] : []),
          ],
        }),
        MerchantReview.countDocuments({ customer: user._id }),
        WarrantyClaim.countDocuments({
          $or: [
            { customer: user._id },
            ...(artisanProfileId ? [{ artisan: artisanProfileId }] : []),
          ],
        }),
        Quote.countDocuments({
          $or: [
            { artisan: user._id },
            ...(artisanProfileId ? [{ artisanProfile: artisanProfileId }] : []),
          ],
        }),
        JobContract.countDocuments({
          $or: [
            { artisan: user._id },
            ...(artisanProfileId ? [{ artisanProfile: artisanProfileId }] : []),
          ],
        }),
        EscrowPayment.countDocuments({ artisan: user._id }),
        Dispute.countDocuments({ artisan: user._id }),
        MaterialsAdvanceRequest.countDocuments({
          $or: [{ artisan: user._id }, { customer: user._id }],
        }),
        Referral.countDocuments({
          $or: [
            { referrer: user._id },
            { referred: user._id },
            ...(artisanProfileId ? [{ referrerProfile: artisanProfileId }] : []),
          ],
        }),
        artisanProfileId ? Subscription.exists({ artisan: artisanProfileId }) : null,
        artisanProfileId ? VerificationApplication.exists({ artisan: artisanProfileId }) : null,
      ]);
    if (
      bookings > 0 ||
      materialOrders > 0 ||
      reviews > 0 ||
      merchantReviews > 0 ||
      warrantyClaims > 0 ||
      quotes > 0 ||
      contracts > 0 ||
      escrows > 0 ||
      disputes > 0 ||
      materialAdvances > 0 ||
      referrals > 0 ||
      subscription ||
      verificationApplication ||
      hasArtisanActivity ||
      merchantProfile
    ) {
      throw new AppError(
        'This account has marketplace, payment, referral, or verification history. Deactivate it instead to preserve its records.',
        409
      );
    }

    const conversations = await FisseConversation.find({ user: user._id })
      .select('learningInsightId')
      .lean();
    const insightIds = conversations
      .map((conversation) => conversation.learningInsightId)
      .filter((insightId): insightId is NonNullable<typeof insightId> => Boolean(insightId));
    if (insightIds.length > 0) {
      await FisseLearningInsight.deleteMany({ _id: { $in: insightIds } });
    }
    if (artisanProfileId) {
      await Promise.all([
        User.updateMany(
          { bookmarkedArtisans: artisanProfileId },
          { $pull: { bookmarkedArtisans: artisanProfileId } }
        ),
        ArtisanProfile.deleteOne({ _id: artisanProfileId }),
      ]);
    }
    await Promise.all([
      FisseConversation.deleteMany({ user: user._id }),
      WebPushSubscription.deleteMany({ user: user._id }),
    ]);

    await user.deleteOne();
    log.info('Admin permanently deleted user', {
      adminId: req.user!._id.toString(),
      targetUserId: user._id.toString(),
      artisanProfileId: artisanProfileId?.toString(),
    });
    res.status(200).json({
      success: true,
      message: artisanProfileId
        ? 'Professional profile and user account permanently deleted.'
        : 'User account permanently deleted.',
    });
  } catch (error) {
    next(error);
  }
});

// PATCH /api/v1/admin/users/:id/role - Change user role
router.patch('/users/:id/role', async (req: AuthRequest, res, next) => {
  try {
    const { role } = req.body;
    const validRoles = ['customer', 'artisan', 'merchant', 'admin'];

    if (!role || !validRoles.includes(role)) {
      throw new AppError(`Invalid role. Must be one of: ${validRoles.join(', ')}`, 400);
    }

    const user = await User.findById(req.params.id);
    if (!user) {
      throw new AppError('User not found', 404);
    }

    // Prevent demoting the last admin
    if (user.role === 'admin' && role !== 'admin') {
      const adminCount = await User.countDocuments({ role: 'admin' });
      if (adminCount <= 1) {
        throw new AppError('Cannot change role of the last admin', 400);
      }
    }

    user.role = role;
    await user.save();

    res.status(200).json({
      success: true,
      data: user,
      message: `User role changed to ${role}`,
    });
  } catch (error) {
    next(error);
  }
});

// GET /api/v1/admin/artisans
router.get('/artisans', async (req, res, next) => {
  try {
    const page = parseInt(req.query.page as string) || 1;
    const limit = parseInt(req.query.limit as string) || 20;
    const status = req.query.status as string;
    const phone = typeof req.query.phone === 'string' ? req.query.phone.trim() : '';

    const filter: any = {};
    if (status === 'verified') {
      filter.verificationStatus = 'approved';
    } else if (status === 'pending') {
      filter.verificationStatus = { $in: ['pending', 'in-review'] };
    } else if (status === 'rejected') {
      filter.verificationStatus = 'rejected';
    }
    if (phone) {
      const phoneDigits = phone.replace(/\D/g, '');
      if (phoneDigits.length < 6 || phoneDigits.length > 15) {
        throw new AppError('Enter a mobile number containing 6 to 15 digits.', 400);
      }
      const phonePattern = new RegExp(phoneDigits.split('').join('\\D*'));
      const matchingUsers = await User.find({ phone: phonePattern }).select('_id').lean();
      filter.$or = [
        { phoneNumber: phonePattern },
        { user: { $in: matchingUsers.map((matchingUser) => matchingUser._id) } },
      ];
    }

    const [artisans, total] = await Promise.all([
      ArtisanProfile.find(filter)
        .populate('user', 'firstName lastName email phone isActive')
        .sort({ createdAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit),
      ArtisanProfile.countDocuments(filter),
    ]);

    res.status(200).json({
      success: true,
      data: {
        data: artisans,
        pagination: { page, limit, total, pages: Math.ceil(total / limit) },
      },
    });
  } catch (error) {
    next(error);
  }
});

// POST /api/v1/admin/artisans/:id/verify - Directly verify an artisan (bypass verification process)
router.post('/artisans/:id/verify', async (req: AuthRequest, res, next) => {
  try {
    const artisan = await ArtisanProfile.findById(req.params.id);
    if (!artisan) {
      throw new AppError('Artisan not found', 404);
    }

    const artisanUser = await User.findById(artisan.user).select('firstName lastName email isActive');
    if (!artisanUser || artisanUser.isActive === false) {
      throw new AppError('Cannot verify a deactivated or missing account.', 409);
    }

    if (artisan.verificationStatus === 'approved') {
      throw new AppError('Artisan is already verified', 400);
    }

    // Update artisan profile
    artisan.verificationStatus = 'approved';
    artisan.isPublished = true;
    await artisan.save();

    // Create or update verification application
    let application = await VerificationApplication.findOne({ artisan: artisan._id });
    if (!application) {
      application = new VerificationApplication({
        artisan: artisan._id,
        currentStep: 'review',
        status: 'approved',
        documents: [],
        reviewedBy: req.user!._id,
        reviewedAt: new Date(),
        adminNotes: 'Directly verified by admin',
      });
    } else {
      application.status = 'approved';
      application.reviewedBy = req.user!._id;
      application.reviewedAt = new Date();
      application.adminNotes = 'Directly verified by admin';
    }
    await application.save();

    // Send email notification
    if (artisanUser.email) {
      try {
        const displayName = artisanUser.firstName || 'there';
        const template = emailTemplates.verificationApproved(displayName, artisan.businessName);
        await sendEmail({ to: artisanUser.email, ...template });
      } catch (emailError) {
        console.error('Failed to send verification email:', emailError);
      }
    }

    res.status(200).json({
      success: true,
      data: artisan,
      message: 'Artisan verified successfully',
    });
  } catch (error) {
    next(error);
  }
});

// GET /api/v1/admin/flagged-reviews
router.get('/flagged-reviews', async (req, res, next) => {
  try {
    const reviews = await Review.find({ isFlagged: true })
      .populate('customer', 'firstName lastName')
      .populate('artisan', 'businessName slug')
      .sort({ updatedAt: -1 });

    res.status(200).json({ success: true, data: reviews });
  } catch (error) {
    next(error);
  }
});

// GET /api/v1/admin/analytics
router.get('/analytics', async (_req, res, next) => {
  try {
    const acceptedBookingStatuses = [
      'accepted',
      'payment_pending',
      'paid',
      'in_progress',
      'completed',
      'confirmed',
      'disputed',
      'refunded',
    ];
    const [topTrades, topLocations, recentSearches, bookedProfessionalCounts, merchantOrderCounts] = await Promise.all([
      SearchLog.aggregate([
        { $match: { trade: { $ne: null } } },
        { $group: { _id: '$trade', count: { $sum: 1 } } },
        { $sort: { count: -1 } },
        { $limit: 10 },
      ]),
      SearchLog.aggregate([
        { $match: { location: { $ne: null } } },
        { $group: { _id: '$location', count: { $sum: 1 } } },
        { $sort: { count: -1 } },
        { $limit: 10 },
      ]),
      SearchLog.countDocuments(),
      Booking.aggregate([
        {
          $match: {
            artisan: { $ne: null },
            $or: [
              { status: { $in: acceptedBookingStatuses } },
              { 'statusHistory.status': { $in: acceptedBookingStatuses } },
            ],
          },
        },
        { $group: { _id: '$artisan', count: { $sum: 1 } } },
        { $sort: { count: -1 } },
        { $limit: 10 },
      ]),
      MaterialOrder.aggregate([
        { $match: { merchantProfile: { $ne: null } } },
        { $group: { _id: '$merchantProfile', count: { $sum: 1 } } },
        { $sort: { count: -1 } },
        { $limit: 10 },
      ]),
    ]);

    const artisanIds = bookedProfessionalCounts.map((item) => item._id);
    const merchantProfileIds = merchantOrderCounts.map((item) => item._id);
    const [artisanUsers, artisanProfiles, merchantProfiles] = await Promise.all([
      User.find({ _id: { $in: artisanIds } }).select('firstName lastName').lean(),
      ArtisanProfile.find({ user: { $in: artisanIds } }).select('user businessName').lean(),
      MerchantProfile.find({ _id: { $in: merchantProfileIds } }).select('businessName').lean(),
    ]);

    const artisanUserById = new Map(artisanUsers.map((user) => [user._id.toString(), user] as const));
    const artisanProfileByUserId = new Map(
      artisanProfiles.map((profile) => [profile.user.toString(), profile] as const)
    );
    const merchantProfileById = new Map(
      merchantProfiles.map((profile) => [profile._id.toString(), profile] as const)
    );
    const topBookedProfessionals = bookedProfessionalCounts.map((item) => {
      const artisanId = item._id.toString();
      const artisanUser = artisanUserById.get(artisanId);
      const artisanProfile = artisanProfileByUserId.get(artisanId);
      const fullName = [artisanUser?.firstName, artisanUser?.lastName].filter(Boolean).join(' ');

      return {
        _id: artisanId,
        name: artisanProfile?.businessName || fullName || 'Professional',
        count: item.count,
      };
    });
    const topMerchants = merchantOrderCounts.map((item) => {
      const merchantProfileId = item._id.toString();
      const merchantProfile = merchantProfileById.get(merchantProfileId);

      return {
        _id: merchantProfileId,
        name: merchantProfile?.businessName || 'Merchant',
        count: item.count,
      };
    });

    res.status(200).json({
      success: true,
      data: {
        topTrades,
        topLocations,
        totalSearches: recentSearches,
        topBookedProfessionals,
        topMerchants,
      },
    });
  } catch (error) {
    next(error);
  }
});

// GET /api/v1/admin/warranty
router.get('/warranty', async (req, res, next) => {
  try {
    const status = req.query.status as string;
    const page = parseInt(req.query.page as string) || 1;
    const limit = parseInt(req.query.limit as string) || 20;

    const filter: any = {};
    if (status && status !== 'all') filter.status = status;

    const [claims, total] = await Promise.all([
      WarrantyClaim.find(filter)
        .populate('customer', 'firstName lastName email phone')
        .populate({
          path: 'artisan',
          select: 'businessName trade slug user',
          populate: { path: 'user', select: 'firstName lastName email phone' },
        })
        .sort({ createdAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit),
      WarrantyClaim.countDocuments(filter),
    ]);

    res.status(200).json({
      success: true,
      data: {
        data: claims,
        pagination: { page, limit, total, pages: Math.ceil(total / limit) },
      },
    });
  } catch (error) {
    next(error);
  }
});

// PATCH /api/v1/admin/warranty/:id
router.patch('/warranty/:id', async (req: AuthRequest, res, next) => {
  try {
    const { status, resolution, adminNotes } = req.body;

    const claim = await WarrantyClaim.findById(req.params.id);
    if (!claim) throw new AppError('Warranty claim not found', 404);

    if (status) {
      claim.status = status;
      if (status === 'resolved' || status === 'closed') {
        claim.resolvedAt = new Date();
      }
    }
    if (resolution) claim.resolution = resolution;

    await claim.save();

    res.status(200).json({ success: true, data: claim });
  } catch (error) {
    next(error);
  }
});

// ─── Merchant Admin Routes ───────────────────────────────────────────────────

// GET /api/v1/admin/merchants
router.get('/merchants', async (req, res, next) => {
  try {
    const page = parseInt(req.query.page as string) || 1;
    const limit = parseInt(req.query.limit as string) || 20;
    const status = req.query.status as string;

    const filter: any = {};
    if (status === 'verified') {
      filter.verificationStatus = 'approved';
    } else if (status === 'pending') {
      filter.verificationStatus = { $in: ['pending', 'in-review'] };
    }
    // 'all' - no filter

    const [merchants, total] = await Promise.all([
      MerchantProfile.find(filter)
        .populate('user', 'firstName lastName email phone')
        .sort({ createdAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit),
      MerchantProfile.countDocuments(filter),
    ]);

    res.status(200).json({
      success: true,
      data: {
        data: merchants,
        pagination: { page, limit, total, pages: Math.ceil(total / limit) },
      },
    });
  } catch (error) {
    next(error);
  }
});

// GET /api/v1/admin/merchant-verifications
router.get('/merchant-verifications', async (req, res, next) => {
  try {
    const status = req.query.status as string || 'in-review';
    const page = parseInt(req.query.page as string) || 1;
    const limit = parseInt(req.query.limit as string) || 20;

    const [applications, total] = await Promise.all([
      MerchantVerificationApplication.find({ status })
        .populate({
          path: 'merchant',
          select: 'businessName category location user',
          populate: { path: 'user', select: 'firstName lastName email phone' },
        })
        .sort({ createdAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit),
      MerchantVerificationApplication.countDocuments({ status }),
    ]);

    res.status(200).json({
      success: true,
      data: {
        data: applications,
        pagination: { page, limit, total, pages: Math.ceil(total / limit) },
      },
    });
  } catch (error) {
    next(error);
  }
});

// POST /api/v1/admin/merchant-verifications/:id/approve
router.post('/merchant-verifications/:id/approve', async (req: AuthRequest, res, next) => {
  try {
    const { adminNotes } = req.body;

    const application = await MerchantVerificationApplication.findById(req.params.id);
    if (!application) throw new AppError('Application not found', 404);

    application.status = 'approved';
    application.adminNotes = adminNotes;
    application.reviewedBy = req.user!._id;
    application.reviewedAt = new Date();
    await application.save();

    // Update merchant profile
    const merchant = await MerchantProfile.findById(application.merchant).populate('user', 'firstName lastName email');
    if (merchant) {
      merchant.verificationStatus = 'approved';
      merchant.isPublished = true;
      await merchant.save();

      // Send email notification
      const user = merchant.user as any;
      if (user?.email) {
        try {
          const displayName = user.firstName || 'there';
          const template = emailTemplates.merchantVerificationApproved(displayName, merchant.businessName);
          await sendEmail({ to: user.email, ...template });
        } catch (emailError) {
          console.error('Failed to send merchant verification email:', emailError);
        }
      }
    }

    res.status(200).json({ success: true, data: application });
  } catch (error) {
    next(error);
  }
});

// POST /api/v1/admin/merchant-verifications/:id/reject
router.post('/merchant-verifications/:id/reject', async (req: AuthRequest, res, next) => {
  try {
    const { adminNotes, reason } = req.body;

    if (!reason) {
      throw new AppError('Rejection reason is required', 400);
    }

    const application = await MerchantVerificationApplication.findById(req.params.id);
    if (!application) throw new AppError('Application not found', 404);

    application.status = 'rejected';
    application.adminNotes = adminNotes || reason;
    application.reviewedBy = req.user!._id;
    application.reviewedAt = new Date();
    await application.save();

    // Update merchant profile
    const merchant = await MerchantProfile.findById(application.merchant).populate('user', 'firstName lastName email');
    if (merchant) {
      merchant.verificationStatus = 'rejected';
      await merchant.save();

      // Send email notification
      const user = merchant.user as any;
      if (user?.email) {
        try {
          const displayName = user.firstName || 'there';
          const template = emailTemplates.verificationRejected(displayName, reason);
          await sendEmail({ to: user.email, ...template });
        } catch (emailError) {
          console.error('Failed to send merchant rejection email:', emailError);
        }
      }
    }

    res.status(200).json({ success: true, data: application });
  } catch (error) {
    next(error);
  }
});

// GET /api/v1/admin/products
router.get('/products', async (req, res, next) => {
  try {
    const page = parseInt(req.query.page as string) || 1;
    const limit = parseInt(req.query.limit as string) || 20;
    const approval = req.query.approval as string;

    const filter: any = {};
    if (approval === 'pending') {
      filter.isApproved = false;
      filter.isActive = true;
    } else if (approval === 'approved') {
      filter.isApproved = true;
    }
    // 'all' - no filter

    const [products, total] = await Promise.all([
      Product.find(filter)
        .populate('merchant', 'businessName slug verificationStatus')
        .sort({ createdAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit),
      Product.countDocuments(filter),
    ]);

    res.status(200).json({
      success: true,
      data: {
        data: products,
        pagination: { page, limit, total, pages: Math.ceil(total / limit) },
      },
    });
  } catch (error) {
    next(error);
  }
});

// POST /api/v1/admin/products/:id/approve
router.post('/products/:id/approve', async (req: AuthRequest, res, next) => {
  try {
    const product = await Product.findById(req.params.id);
    if (!product) throw new AppError('Product not found', 404);

    product.isApproved = true;
    await product.save();

    res.status(200).json({ success: true, data: product });
  } catch (error) {
    next(error);
  }
});

// POST /api/v1/admin/products/:id/reject
router.post('/products/:id/reject', async (req: AuthRequest, res, next) => {
  try {
    const { reason } = req.body;

    const product = await Product.findById(req.params.id);
    if (!product) throw new AppError('Product not found', 404);

    product.isApproved = false;
    product.isActive = false;
    await product.save();

    res.status(200).json({ success: true, data: product, message: 'Product rejected' });
  } catch (error) {
    next(error);
  }
});

// GET /api/v1/admin/material-orders
router.get('/material-orders', async (req, res, next) => {
  try {
    const page = parseInt(req.query.page as string) || 1;
    const limit = parseInt(req.query.limit as string) || 20;
    const status = req.query.status as string;

    const filter: any = {};
    if (status && status !== 'all') filter.status = status;

    // Get stats
    const [
      total,
      pending,
      paid,
      completed,
      disputed,
      revenueAgg,
    ] = await Promise.all([
      MaterialOrder.countDocuments(),
      MaterialOrder.countDocuments({ status: 'pending' }),
      MaterialOrder.countDocuments({ status: { $in: ['paid', 'preparing', 'shipped', 'delivered'] } }),
      MaterialOrder.countDocuments({ status: 'completed' }),
      MaterialOrder.countDocuments({ status: 'disputed' }),
      MaterialOrder.aggregate([
        { $match: { status: 'completed' } },
        { $group: { _id: null, totalRevenue: { $sum: '$platformFee' } } },
      ]),
    ]);

    const orders = await MaterialOrder.find(filter)
      .populate('customer', 'firstName lastName email')
      .populate('merchantProfile', 'businessName')
      .sort({ createdAt: -1 })
      .skip((page - 1) * limit)
      .limit(limit);

    res.status(200).json({
      success: true,
      data: {
        data: orders,
        stats: {
          total,
          pending,
          paid,
          completed,
          disputed,
          totalRevenue: revenueAgg[0]?.totalRevenue || 0,
        },
        pagination: { page, limit, total: await MaterialOrder.countDocuments(filter), pages: Math.ceil(total / limit) },
      },
    });
  } catch (error) {
    next(error);
  }
});

// GET /api/v1/admin/merchant-stats
router.get('/merchant-stats', async (_req, res, next) => {
  try {
    const [totalMerchants, verifiedMerchants, pendingVerifications, totalProducts, pendingProducts, totalOrders, completedOrders] =
      await Promise.all([
        MerchantProfile.countDocuments(),
        MerchantProfile.countDocuments({ verificationStatus: 'approved' }),
        MerchantVerificationApplication.countDocuments({ status: 'in-review' }),
        Product.countDocuments(),
        Product.countDocuments({ isApproved: false, isActive: true }),
        MaterialOrder.countDocuments(),
        MaterialOrder.countDocuments({ status: 'completed' }),
      ]);

    // Calculate total merchant earnings from completed orders
    const earningsAgg = await MaterialOrder.aggregate([
      { $match: { status: 'completed' } },
      { $group: { _id: null, totalEarnings: { $sum: '$merchantEarnings' }, platformFees: { $sum: '$platformFee' } } },
    ]);
    const totalEarnings = earningsAgg[0]?.totalEarnings || 0;
    const totalPlatformFees = earningsAgg[0]?.platformFees || 0;

    res.status(200).json({
      success: true,
      data: {
        totalMerchants,
        verifiedMerchants,
        pendingVerifications,
        totalProducts,
        pendingProducts,
        totalOrders,
        completedOrders,
        totalEarnings,
        totalPlatformFees,
      },
    });
  } catch (error) {
    next(error);
  }
});

router.get('/fisse-learning', async (req, res, next) => {
  try {
    const status = req.query.status || 'pending';
    if (status !== 'pending' && status !== 'approved') {
      return res.status(400).json({ success: false, error: 'Invalid Fisse insight status.' });
    }
    const insights = await FisseLearningInsight.find({ status })
      .sort({ createdAt: -1 })
      .limit(50)
      .select('_id category intent messages guidance createdAt')
      .lean();

    res.status(200).json({ success: true, data: insights });
  } catch (error) {
    next(error);
  }
});

router.post('/fisse-learning/:id/review', async (req: AuthRequest, res, next) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(400).json({ success: false, error: 'Invalid Fisse insight ID.' });
    }
    const validation = fisseLearningReviewSchema.safeParse(req.body);
    if (!validation.success) {
      return res.status(400).json({ success: false, error: validation.error.errors[0].message });
    }

    const insight = await FisseLearningInsight.findById(req.params.id);
    if (!insight || insight.status !== 'pending') {
      throw new AppError('Pending Fisse insight not found', 404);
    }

    if (validation.data.decision === 'reject') {
      await insight.deleteOne();
      return res.status(200).json({ success: true, message: 'Insight rejected and removed.' });
    }

    const guidance = validation.data.guidance?.trim();
    if (!guidance || guidance.length < 20) {
      return res.status(400).json({
        success: false,
        error: 'Approved guidance must be at least 20 characters.',
      });
    }

    insight.status = 'approved';
    insight.guidance = guidance;
    insight.messages = [];
    insight.reviewedAt = new Date();
    await insight.save();

    res.status(200).json({ success: true, message: 'Reviewed guidance approved for Fisse.' });
  } catch (error) {
    next(error);
  }
});

export default router;
