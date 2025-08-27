import { z } from 'zod';

export const UserCompanyAssociationSchema = z.object({
  userId: z.string().uuid(),
  companyId: z.string().uuid(),
  role: z.enum(['OWNER', 'ADMIN', 'MEMBER']).default('ADMIN'),
  status: z.enum(['ACTIVE', 'INACTIVE', 'DELETED']).default('ACTIVE'),
  joinedAt: z.string().datetime(),
  createdAt: z.string().datetime().optional(),
  updatedAt: z.string().datetime().optional()
});

export type UserCompanyAssociation = z.infer<typeof UserCompanyAssociationSchema>;

export type CreateUserCompanyAssociationDto = {
  userId: string;
  companyId: string;
  role?: 'OWNER' | 'ADMIN' | 'MEMBER';
  status?: 'ACTIVE' | 'INACTIVE' | 'DELETED';
};