import mongoose, { ClientSession, Model, Schema } from 'mongoose';

/**
 * Compiles (or recompiles during Next.js HMR) a Mongoose model whenever schema paths
 * are added, removed, or change required constraints.
 */
export function compileModel<T>(name: string, schema: Schema<T>): Model<T> {
  const existing = mongoose.models[name] as Model<T> | undefined;
  if (existing) {
    const nextPaths = Object.keys(schema.paths);
    const prevPaths = Object.keys(existing.schema.paths);
    const schemaChanged =
      nextPaths.length !== prevPaths.length ||
      nextPaths.some((path) => {
        const prev = existing.schema.path(path) as { isRequired?: boolean } | undefined;
        const next = schema.path(path) as { isRequired?: boolean } | undefined;
        return !prev || Boolean(prev.isRequired) !== Boolean(next?.isRequired);
      });
    if (schemaChanged) {
      mongoose.deleteModel(name);
    }
  }
  return (mongoose.models[name] as Model<T>) || mongoose.model<T>(name, schema);
}

interface MongooseCache {
  conn: typeof mongoose | null;
  promise: Promise<typeof mongoose> | null;
}

declare global {
  var __mongooseCache: MongooseCache | undefined;
}

const cached: MongooseCache = globalThis.__mongooseCache ?? {
  conn: null,
  promise: null,
};
globalThis.__mongooseCache = cached;

export async function connectDB(): Promise<typeof mongoose> {
  if (cached.conn && mongoose.connection.readyState === 1) {
    return cached.conn;
  }

  const uri = process.env.MONGODB_URI;
  if (!uri) {
    throw new Error('MONGODB_URI environment variable is not defined');
  }

  // Clear stale cached promise if a previously active connection later dropped
  if (
    cached.promise &&
    mongoose.connection.readyState !== 1 &&
    mongoose.connection.readyState !== 2
  ) {
    cached.conn = null;
    cached.promise = null;
  }

  if (!cached.promise) {
    mongoose.connection.removeAllListeners('disconnected');
    mongoose.connection.once('disconnected', () => {
      cached.conn = null;
      cached.promise = null;
    });

    cached.promise = mongoose
      .connect(uri, {
        bufferCommands: false,
        autoIndex: process.env.NODE_ENV !== 'production',
        maxPoolSize: 10,
        serverSelectionTimeoutMS: 5000,
        socketTimeoutMS: 30000,
        maxIdleTimeMS: 60000,
      })
      .then((m) => m);
  }

  try {
    cached.conn = await cached.promise;
  } catch (err) {
    cached.promise = null;
    throw err;
  }

  return cached.conn;
}

/**
 * Executes a callback inside a MongoDB ACID transaction when connected to a Replica Set.
 * If running against a standalone local mongod without a replica set in development,
 * executes without a session and logs a warning.
 */
export async function withTransaction<T>(
  fn: (session: ClientSession | null) => Promise<T>
): Promise<T> {
  await connectDB();
  const session = await mongoose.startSession();
  try {
    let result!: T;
    await session.withTransaction(async () => {
      result = await fn(session);
    });
    return result;
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : '';
    const isStandaloneError =
      message.includes('Transaction numbers are only allowed on a replica set member') ||
      message.includes('sessions are not supported');
    if (isStandaloneError && process.env.NODE_ENV !== 'production') {
      console.warn(
        '[db] MongoDB standalone instance detected; running operation without multi-document transaction.'
      );
      return fn(null);
    }
    throw err;
  } finally {
    await session.endSession();
  }
}
