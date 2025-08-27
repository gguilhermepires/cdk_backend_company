import { z } from 'zod';

export const RolePermissionSchema = z.object({
  role: z.enum(['OWNER', 'ADMIN', 'MEMBER']),
  permissions: z.array(z.enum([
    // Company Management
    'COMPANY_READ',
    'COMPANY_UPDATE',
    'COMPANY_DELETE',
    'COMPANY_TRANSFER_OWNERSHIP',
    
    // Member Management
    'MEMBER_READ',
    'MEMBER_INVITE',
    'MEMBER_REMOVE',
    'MEMBER_UPDATE_ROLE',
    
    // Role Management
    'ROLE_ASSIGN_ADMIN',
    'ROLE_ASSIGN_MEMBER',
    'ROLE_REMOVE_ADMIN',
    
    // System Operations
    'VIEW_AUDIT_LOGS',
    'MANAGE_COMPANY_SETTINGS'
  ]))
});

export type RolePermission = z.infer<typeof RolePermissionSchema>;

// Default role permissions
export const DEFAULT_ROLE_PERMISSIONS: Record<string, string[]> = {
  OWNER: [
    'COMPANY_READ',
    'COMPANY_UPDATE', 
    'COMPANY_DELETE',
    'COMPANY_TRANSFER_OWNERSHIP',
    'MEMBER_READ',
    'MEMBER_INVITE',
    'MEMBER_REMOVE',
    'MEMBER_UPDATE_ROLE',
    'ROLE_ASSIGN_ADMIN',
    'ROLE_ASSIGN_MEMBER',
    'ROLE_REMOVE_ADMIN',
    'VIEW_AUDIT_LOGS',
    'MANAGE_COMPANY_SETTINGS'
  ],
  ADMIN: [
    'COMPANY_READ',
    'COMPANY_UPDATE',
    'MEMBER_READ',
    'MEMBER_INVITE',
    'MEMBER_REMOVE',
    'MEMBER_UPDATE_ROLE',
    'ROLE_ASSIGN_MEMBER',
    'MANAGE_COMPANY_SETTINGS'
  ],
  MEMBER: [
    'COMPANY_READ',
    'MEMBER_READ'
  ]
};

export const CompanyInvitationSchema = z.object({
  id: z.string().optional(),
  companyId: z.string().uuid(),
  inviterUserId: z.string().uuid(),
  inviteeEmail: z.string().email(),
  inviteeUserId: z.string().uuid().optional(),
  role: z.enum(['ADMIN', 'MEMBER']).default('MEMBER'),
  token: z.string(),
  status: z.enum(['PENDING', 'ACCEPTED', 'DECLINED', 'EXPIRED']).default('PENDING'),
  expiresAt: z.string().datetime(),
  createdAt: z.string().datetime().optional(),
  updatedAt: z.string().datetime().optional(),
  acceptedAt: z.string().datetime().optional()
});

export type CompanyInvitation = z.infer<typeof CompanyInvitationSchema>;

export const MemberManagementDto = z.object({
  userId: z.string().uuid(),
  companyId: z.string().uuid(),
  role: z.enum(['ADMIN', 'MEMBER']),
  action: z.enum(['ADD', 'UPDATE_ROLE', 'REMOVE'])
});

export type MemberManagementDto = z.infer<typeof MemberManagementDto>;

export const InviteMemberDto = z.object({
  companyId: z.string().uuid(),
  email: z.string().email(),
  role: z.enum(['ADMIN', 'MEMBER']).default('MEMBER'),
  message: z.string().optional()
});

export type InviteMemberDto = z.infer<typeof InviteMemberDto>;