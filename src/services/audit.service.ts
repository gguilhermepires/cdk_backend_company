import { CompanyAuditLog, CreateAuditLogDto, AuditLogQueryDto } from '../models/audit.schema';
import { CompanyRepository } from '../repository/company.repository';
import { v4 as uuidv4 } from 'uuid';

export class AuditService {
  private companyRepository: CompanyRepository;

  constructor() {
    this.companyRepository = new CompanyRepository();
  }

  /**
   * Create an audit log entry
   */
  async createAuditLog(auditData: CreateAuditLogDto): Promise<CompanyAuditLog> {
    const auditLog: CompanyAuditLog = {
      id: uuidv4(),
      ...auditData,
      timestamp: new Date().toISOString(),
      createdAt: new Date().toISOString()
    };

    await this.companyRepository.createAuditLog(auditLog);
    return auditLog;
  }

  /**
   * Get audit logs for a company with filtering and pagination
   */
  async getCompanyAuditLogs(query: AuditLogQueryDto): Promise<{
    items: CompanyAuditLog[];
    lastEvaluatedKey?: string;
    count: number;
  }> {
    return await this.companyRepository.getAuditLogs(query);
  }

  /**
   * Log company creation
   */
  async logCompanyCreated(
    userId: string,
    companyId: string,
    companyData: any,
    metadata?: { ipAddress?: string; userAgent?: string; correlationId?: string }
  ): Promise<void> {
    await this.createAuditLog({
      companyId,
      userId,
      action: 'COMPANY_CREATED',
      resourceType: 'COMPANY',
      resourceId: companyId,
      description: `Company "${companyData.name}" created`,
      newValue: companyData,
      ...metadata
    });
  }

  /**
   * Log company update
   */
  async logCompanyUpdated(
    userId: string,
    companyId: string,
    oldData: any,
    newData: any,
    metadata?: { ipAddress?: string; userAgent?: string; correlationId?: string }
  ): Promise<void> {
    await this.createAuditLog({
      companyId,
      userId,
      action: 'COMPANY_UPDATED',
      resourceType: 'COMPANY',
      resourceId: companyId,
      description: `Company "${newData.name || oldData.name}" updated`,
      oldValue: oldData,
      newValue: newData,
      ...metadata
    });
  }

  /**
   * Log company deletion
   */
  async logCompanyDeleted(
    userId: string,
    companyId: string,
    companyData: any,
    metadata?: { ipAddress?: string; userAgent?: string; correlationId?: string }
  ): Promise<void> {
    await this.createAuditLog({
      companyId,
      userId,
      action: 'COMPANY_DELETED',
      resourceType: 'COMPANY',
      resourceId: companyId,
      description: `Company "${companyData.name}" deleted`,
      oldValue: companyData,
      ...metadata
    });
  }

  /**
   * Log member invitation
   */
  async logMemberInvited(
    userId: string,
    companyId: string,
    inviteeEmail: string,
    role: string,
    metadata?: { ipAddress?: string; userAgent?: string; correlationId?: string }
  ): Promise<void> {
    await this.createAuditLog({
      companyId,
      userId,
      action: 'MEMBER_INVITED',
      resourceType: 'MEMBER',
      resourceId: inviteeEmail,
      description: `User "${inviteeEmail}" invited as ${role}`,
      newValue: { email: inviteeEmail, role },
      ...metadata
    });
  }

  /**
   * Log bulk member invitation
   */
  async logBulkInvitation(
    userId: string,
    companyId: string,
    invitations: Array<{ email: string; role: string }>,
    metadata?: { ipAddress?: string; userAgent?: string; correlationId?: string }
  ): Promise<void> {
    await this.createAuditLog({
      companyId,
      userId,
      action: 'BULK_INVITATION_SENT',
      resourceType: 'MEMBER',
      resourceId: `bulk-${Date.now()}`,
      description: `Bulk invitation sent to ${invitations.length} users`,
      newValue: { invitations, count: invitations.length },
      ...metadata
    });
  }

  /**
   * Log member role update
   */
  async logMemberRoleUpdated(
    userId: string,
    companyId: string,
    targetUserId: string,
    oldRole: string,
    newRole: string,
    metadata?: { ipAddress?: string; userAgent?: string; correlationId?: string }
  ): Promise<void> {
    await this.createAuditLog({
      companyId,
      userId,
      action: 'MEMBER_ROLE_UPDATED',
      resourceType: 'MEMBER',
      resourceId: targetUserId,
      description: `Member role updated from ${oldRole} to ${newRole}`,
      oldValue: { role: oldRole },
      newValue: { role: newRole },
      ...metadata
    });
  }

  /**
   * Log member removal
   */
  async logMemberRemoved(
    userId: string,
    companyId: string,
    targetUserId: string,
    role: string,
    metadata?: { ipAddress?: string; userAgent?: string; correlationId?: string }
  ): Promise<void> {
    await this.createAuditLog({
      companyId,
      userId,
      action: 'MEMBER_REMOVED',
      resourceType: 'MEMBER',
      resourceId: targetUserId,
      description: `Member with role ${role} removed from company`,
      oldValue: { userId: targetUserId, role },
      ...metadata
    });
  }

  /**
   * Log ownership transfer
   */
  async logOwnershipTransferred(
    userId: string,
    companyId: string,
    newOwnerId: string,
    metadata?: { ipAddress?: string; userAgent?: string; correlationId?: string }
  ): Promise<void> {
    await this.createAuditLog({
      companyId,
      userId,
      action: 'OWNERSHIP_TRANSFERRED',
      resourceType: 'COMPANY',
      resourceId: companyId,
      description: `Company ownership transferred to new owner`,
      oldValue: { ownerId: userId },
      newValue: { ownerId: newOwnerId },
      ...metadata
    });
  }

  /**
   * Log invitation acceptance
   */
  async logInvitationAccepted(
    userId: string,
    companyId: string,
    invitationId: string,
    role: string,
    metadata?: { ipAddress?: string; userAgent?: string; correlationId?: string }
  ): Promise<void> {
    await this.createAuditLog({
      companyId,
      userId,
      action: 'INVITATION_ACCEPTED',
      resourceType: 'INVITATION',
      resourceId: invitationId,
      description: `Invitation accepted, user joined as ${role}`,
      newValue: { role },
      ...metadata
    });
  }
}