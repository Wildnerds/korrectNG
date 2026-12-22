import dotenv from 'dotenv';
dotenv.config();

import mongoose from 'mongoose';
import { connectDB } from './config/db';
import { User } from './models/User';
import { log } from './utils/logger';

const MIN_ADMIN_PASSWORD_LENGTH = 12;

async function createOrResetAdmin() {
  const email = process.env.ADMIN_EMAIL?.trim().toLowerCase();
  const password = process.env.ADMIN_PASSWORD;

  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    throw new Error('Set ADMIN_EMAIL to a valid email address.');
  }
  if (!password || password.length < MIN_ADMIN_PASSWORD_LENGTH) {
    throw new Error(`Set ADMIN_PASSWORD to a password at least ${MIN_ADMIN_PASSWORD_LENGTH} characters long.`);
  }

  await connectDB();
  try {
    const existingUser = await User.findOne({ email });
    if (existingUser) {
      existingUser.role = 'admin';
      existingUser.password = password;
      await existingUser.save();
      log.info('Admin access provisioned', { email });
      console.log('Admin access provisioned for the configured account.');
      return;
    }

    await User.create({
      firstName: process.env.ADMIN_FIRST_NAME?.trim() || 'Admin',
      lastName: process.env.ADMIN_LAST_NAME?.trim() || 'KorrectNG',
      email,
      phone: process.env.ADMIN_PHONE?.trim(),
      password,
      role: 'admin',
      roles: ['admin'],
      isEmailVerified: true,
    });

    log.info('Admin account created', { email });
    console.log('Admin account created for the configured email.');
  } finally {
    await mongoose.disconnect();
  }
}

createOrResetAdmin().catch((error: unknown) => {
  const message = error instanceof Error ? error.message : 'Unknown error';
  log.error('Admin provisioning failed', { error: message });
  process.exitCode = 1;
});
