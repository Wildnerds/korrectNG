import { MongoMemoryServer } from 'mongodb-memory-server';
import mongoose from 'mongoose';
import { existsSync } from 'fs';

let mongoServer: MongoMemoryServer;

// Increase timeout for MongoDB Memory Server startup
jest.setTimeout(30000);

beforeAll(async () => {
  const windowsMongoBinary = 'C:\\Program Files\\MongoDB\\Server\\9.0\\bin\\mongod.exe';
  const systemMongoBinary =
    process.platform === 'win32' && existsSync(windowsMongoBinary)
      ? windowsMongoBinary
      : undefined;
  mongoServer = await MongoMemoryServer.create(
    systemMongoBinary
      ? { binary: { systemBinary: systemMongoBinary } }
      : undefined
  );
  const mongoUri = mongoServer.getUri();

  // Connect mongoose to in-memory database
  await mongoose.connect(mongoUri);
});

afterAll(async () => {
  // Clean up connections
  await mongoose.disconnect();
  if (mongoServer) {
    await mongoServer.stop();
  }
});

afterEach(async () => {
  // Clear all collections after each test
  const collections = mongoose.connection.collections;
  for (const key in collections) {
    await collections[key].deleteMany({});
  }
});

// Suppress console logs during tests (optional - comment out for debugging)
beforeAll(() => {
  jest.spyOn(console, 'log').mockImplementation(() => {});
  jest.spyOn(console, 'warn').mockImplementation(() => {});
});

afterAll(() => {
  jest.restoreAllMocks();
});
