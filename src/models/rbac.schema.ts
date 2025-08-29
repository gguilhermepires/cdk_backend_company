import { z } from 'zod';

export const RolePermissionSchema = z.object({
  role: z.enum(['OWNER', 'ADMIN', 'MEMBER']),
  permissions: z.array(z.enum([
    // Company Management (4 permissions)
    'COMPANY_READ',
    'COMPANY_UPDATE',
    'COMPANY_DELETE',
    'COMPANY_TRANSFER_OWNERSHIP',
    
    // Member Management (4 permissions)
    'MEMBER_READ',
    'MEMBER_INVITE',
    'MEMBER_REMOVE',
    'MEMBER_UPDATE_ROLE',
    
    // Invitation Management (3 permissions)
    'INVITATION_SEND',
    'INVITATION_CANCEL', 
    'INVITATION_VIEW',
    
    // Administrative (3 permissions)
    'AUDIT_READ',
    'SETTINGS_UPDATE',
    'BULK_OPERATIONS'
  ]))
});

export type RolePermission = z.infer<typeof RolePermissionSchema>;

// Default role permissions
export const DEFAULT_ROLE_PERMISSIONS: Record<string, string[]> = {
  OWNER: [
    // Company Management (4)
    'COMPANY_READ',
    'COMPANY_UPDATE', 
    'COMPANY_DELETE',
    'COMPANY_TRANSFER_OWNERSHIP',
    
    // Member Management (4)
    'MEMBER_READ',
    'MEMBER_INVITE',
    'MEMBER_REMOVE',
    'MEMBER_UPDATE_ROLE',
    
    // Invitation Management (3)
    'INVITATION_SEND',
    'INVITATION_CANCEL',
    'INVITATION_VIEW',
    
    // Administrative (3)
    'AUDIT_READ',
    'SETTINGS_UPDATE',
    'BULK_OPERATIONS'
  ],
  ADMIN: [
    // Company Management (2)
    'COMPANY_READ',
    'COMPANY_UPDATE',
    
    // Member Management (4)
    'MEMBER_READ',
    'MEMBER_INVITE',
    'MEMBER_REMOVE',
    'MEMBER_UPDATE_ROLE',
    
    // Invitation Management (3)
    'INVITATION_SEND',
    'INVITATION_CANCEL',
    'INVITATION_VIEW',
    
    // Administrative (2)
    'SETTINGS_UPDATE',
    'BULK_OPERATIONS'
  ],
  MEMBER: [
    // Company Management (1)
    'COMPANY_READ',
    
    // Member Management (1)
    'MEMBER_READ',
    
    // Invitation Management (1)
    'INVITATION_VIEW'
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

export const BulkInviteMemberDto = z.object({
  companyId: z.string().uuid(),
  invitations: z.array(z.object({
    email: z.string().email(),
    role: z.enum(['ADMIN', 'MEMBER']).default('MEMBER'),
    message: z.string().optional()
  })).min(1).max(50), // Limit bulk invitations
  defaultMessage: z.string().optional()
});

export type BulkInviteMemberDto = z.infer<typeof BulkInviteMemberDto>;