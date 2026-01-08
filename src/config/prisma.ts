import { PrismaClient } from '@prisma/client';

// Singleton Prisma client to share across services
const prisma = new PrismaClient();

export default prisma;
