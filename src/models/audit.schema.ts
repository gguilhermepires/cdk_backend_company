import { z } from 'zod';

export const CompanyAuditLogSchema = z.object({
  id: z.string().optional(),
  companyId: z.string().uuid(),
  userId: z.string().uuid(),
  action: z.enum([
    'COMPANY_CREATED',
    'COMPANY_UPDATED', 
    'COMPANY_DELETED',
    'MEMBER_INVITED',
    'MEMBER_ADDED',
    'MEMBER_REMOVED',
    'MEMBER_ROLE_UPDATED',
    'OWNERSHIP_TRANSFERRED',
    'INVITATION_ACCEPTED',
    'INVITATION_DECLINED',
    'INVITATION_EXPIRED',
    'BULK_INVITATION_SENT',
    'COMPANY_SETTINGS_UPDATED'
  ]),
  resourceType: z.enum(['COMPANY', 'MEMBER', 'INVITATION', 'SETTINGS']),
  resourceId: z.string(),
  description: z.string(),
  oldValue: z.record(z.any()).optional(),
  newValue: z.record(z.any()).optional(),
  ipAddress: z.string().optional(),
  userAgent: z.string().optional(),
  correlationId: z.string().optional(),
  timestamp: z.string().datetime(),
  createdAt: z.string().datetime().optional()
});

export type CompanyAuditLog = z.infer<typeof CompanyAuditLogSchema>;

export const CreateAuditLogDto = z.object({
  companyId: z.string().uuid(),
  userId: z.string().uuid(),
  action: CompanyAuditLogSchema.shape.action,
  resourceType: CompanyAuditLogSchema.shape.resourceType,
  resourceId: z.string(),
  description: z.string(),
  oldValue: z.record(z.any()).optional(),
  newValue: z.record(z.any()).optional(),
  ipAddress: z.string().optional(),
  userAgent: z.string().optional(),
  correlationId: z.string().optional()
});

export type CreateAuditLogDto = z.infer<typeof CreateAuditLogDto>;

export const AuditLogQueryDto = z.object({
  companyId: z.string().uuid(),
  limit: z.number().min(1).max(100).default(20),
  startKey: z.string().optional(),
  action: CompanyAuditLogSchema.shape.action.optional(),
  resourceType: CompanyAuditLogSchema.shape.resourceType.optional(),
  userId: z.string().uuid().optional(),
  fromDate: z.string().datetime().optional(),
  toDate: z.string().datetime().optional()
});

export type AuditLogQueryDto = z.infer<typeof AuditLogQueryDto>;