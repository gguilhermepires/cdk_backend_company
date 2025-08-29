import { DEFAULT_ROLE_PERMISSIONS, CompanyInvitation, InviteMemberDto } from '../models/rbac.schema';
import { CompanyRepository } from '../repository/company.repository';
import { CacheService } from './cache.service';
import { v4 as uuidv4 } from 'uuid';
import crypto from 'crypto';

export class RBACService {
  private companyRepository: CompanyRepository;
  private cacheService: CacheService;

  constructor() {
    this.companyRepository = new CompanyRepository();
    this.cacheService = CacheService.getInstance();
  }

  /**
   * Check if a user has a specific permission for a company
   */
  async hasPermission(userId: string, companyId: string, permission: string): Promise<boolean> {
    try {
      // Use cache service for improved performance
      return await this.cacheService.hasPermission(userId, companyId, permission);
    } catch (error) {
      console.error('Error checking permission:', error);
      return false;
    }
  }

  /**
   * Get all permissions for a user's role in a company
   */
  async getUserPermissions(userId: string, companyId: string): Promise<string[]> {
    try {
      // Use cache service for improved performance
      return await this.cacheService.getUserPermissions(userId, companyId);
    } catch (error) {
      console.error('Error getting user permissions:', error);
      return [];
    }
  }

  /**
   * Get user's role in a company
   */
  async getUserRole(userId: string, companyId: string): Promise<string | null> {
    try {
      // Use cache service for improved performance
      return await this.cacheService.getUserRole(userId, companyId);
    } catch (error) {
      console.error('Error getting user role:', error);
      return null;
    }
  }

  /**
   * Check if user can assign a specific role
   */
  async canAssignRole(assignerUserId: string, companyId: string, targetRole: string): Promise<boolean> {
    const assignerRole = await this.getUserRole(assignerUserId, companyId);
    
    if (!assignerRole) return false;

    // Only OWNER can assign OWNER role or transfer ownership
    if (targetRole === 'OWNER') {
      return assignerRole === 'OWNER';
    }

    // OWNER and ADMIN can assign ADMIN and MEMBER roles
    if (targetRole === 'ADMIN') {
      return assignerRole === 'OWNER' || assignerRole === 'ADMIN';
    }

    // Everyone with MEMBER_INVITE permission can assign MEMBER role
    if (targetRole === 'MEMBER') {
      return await this.hasPermission(assignerUserId, companyId, 'MEMBER_INVITE');
    }

    return false;
  }

  /**
   * Validate if user can perform member management action
   */
  async validateMemberAction(
    actorUserId: string, 
    companyId: string, 
    targetUserId: string, 
    action: 'ADD' | 'UPDATE_ROLE' | 'REMOVE',
    targetRole?: string
  ): Promise<{ isValid: boolean; error?: string }> {
    try {
      // Check if actor is member of the company
      const actorRole = await this.getUserRole(actorUserId, companyId);
      if (!actorRole) {
        return { isValid: false, error: 'User is not a member of this company' };
      }

      // Get target user's current role (if they're already a member)
      const targetRole_current = await this.getUserRole(targetUserId, companyId);

      switch (action) {
        case 'ADD':
          if (!await this.hasPermission(actorUserId, companyId, 'MEMBER_INVITE')) {
            return { isValid: false, error: 'Insufficient permissions to invite members' };
          }
          if (targetRole && !await this.canAssignRole(actorUserId, companyId, targetRole)) {
            return { isValid: false, error: `Cannot assign role ${targetRole}` };
          }
          break;

        case 'UPDATE_ROLE':
          if (!await this.hasPermission(actorUserId, companyId, 'MEMBER_UPDATE_ROLE')) {
            return { isValid: false, error: 'Insufficient permissions to update member roles' };
          }
          if (targetRole && !await this.canAssignRole(actorUserId, companyId, targetRole)) {
            return { isValid: false, error: `Cannot assign role ${targetRole}` };
          }
          // Prevent downgrading OWNER unless actor is OWNER
          if (targetRole_current === 'OWNER' && actorRole !== 'OWNER') {
            return { isValid: false, error: 'Only OWNER can change OWNER role' };
          }
          break;

        case 'REMOVE':
          if (!await this.hasPermission(actorUserId, companyId, 'MEMBER_REMOVE')) {
            return { isValid: false, error: 'Insufficient permissions to remove members' };
          }
          // Prevent removing OWNER unless actor is OWNER
          if (targetRole_current === 'OWNER' && actorRole !== 'OWNER') {
            return { isValid: false, error: 'Only OWNER can remove OWNER' };
          }
          // Prevent self-removal of last OWNER
          if (actorUserId === targetUserId && actorRole === 'OWNER') {
            // Check if there are other OWNERS
            const companyMembers = await this.getCompanyMembers(companyId);
            const owners = companyMembers.filter(m => m.role === 'OWNER' && m.userId !== actorUserId);
            if (owners.length === 0) {
              return { isValid: false, error: 'Cannot remove the last OWNER from company' };
            }
          }
          break;

        default:
          return { isValid: false, error: 'Invalid action' };
      }

      return { isValid: true };
    } catch (error) {
      console.error('Error validating member action:', error);
      return { isValid: false, error: 'Internal error validating action' };
    }
  }

  /**
   * Get all members of a company
   */
  async getCompanyMembers(companyId: string): Promise<Array<{
    userId: string;
    role: string;
    status: string;
    joinedAt: string;
  }>> {
    // Use cache service for improved performance
    return await this.cacheService.getCompanyMembers(companyId);
  }

  /**
   * Generate invitation token
   */
  generateInvitationToken(): string {
    return crypto.randomBytes(32).toString('hex');
  }

  /**
   * Create company invitation
   */
  async createInvitation(invitation: Omit<CompanyInvitation, 'id' | 'token' | 'createdAt' | 'updatedAt'>): Promise<CompanyInvitation> {
    const invitationId = uuidv4();
    const token = this.generateInvitationToken();
    const now = new Date().toISOString();

    const newInvitation: CompanyInvitation = {
      id: invitationId,
      ...invitation,
      token,
      createdAt: now,
      updatedAt: now,
      status: 'PENDING'
    };

    await this.companyRepository.createInvitation(newInvitation);
    return newInvitation;
  }

  /**
   * Validate and accept invitation
   */
  async acceptInvitation(token: string, userId: string): Promise<{ success: boolean; error?: string; companyId?: string }> {
    try {
      const invitation = await this.companyRepository.findInvitationByToken(token);
      
      if (!invitation) {
        return { success: false, error: 'Invalid invitation token' };
      }

      if (invitation.status !== 'PENDING') {
        return { success: false, error: 'Invitation already processed' };
      }

      if (new Date(invitation.expiresAt) < new Date()) {
        await this.companyRepository.updateInvitationStatus(invitation.id!, 'EXPIRED');
        return { success: false, error: 'Invitation has expired' };
      }

      // Check if user is already a member
      const currentRole = await this.getUserRole(userId, invitation.companyId);
      if (currentRole) {
        return { success: false, error: 'User is already a member of this company' };
      }

      // Add user to company
      await this.companyRepository.createUserCompanyAssociation({
        userId,
        companyId: invitation.companyId,
        role: invitation.role,
        status: 'ACTIVE'
      });

      // Update invitation status
      await this.companyRepository.updateInvitationStatus(invitation.id!, 'ACCEPTED', new Date().toISOString());

      return { success: true, companyId: invitation.companyId };
    } catch (error) {
      console.error('Error accepting invitation:', error);
      return { success: false, error: 'Internal error processing invitation' };
    }
  }

  /**
   * Transfer company ownership
   */
  async transferOwnership(currentOwnerId: string, companyId: string, newOwnerId: string): Promise<{ success: boolean; error?: string }> {
    try {
      // Validate current owner
      const currentRole = await this.getUserRole(currentOwnerId, companyId);
      if (currentRole !== 'OWNER') {
        return { success: false, error: 'Only current OWNER can transfer ownership' };
      }

      // Validate new owner is a member
      const newOwnerRole = await this.getUserRole(newOwnerId, companyId);
      if (!newOwnerRole) {
        return { success: false, error: 'Target user is not a member of this company' };
      }

      // Perform ownership transfer (atomic transaction)
      await this.companyRepository.transferOwnership(companyId, currentOwnerId, newOwnerId);

      return { success: true };
    } catch (error) {
      console.error('Error transferring ownership:', error);
      return { success: false, error: 'Internal error transferring ownership' };
    }
  }

  /**
   * Cache invalidation methods
   */

  /**
   * Invalidate user permissions cache after role changes
   */
  invalidateUserPermissions(userId: string, companyId: string): void {
    this.cacheService.invalidateUserPermissions(userId, companyId);
  }

  /**
   * Invalidate company members cache after member changes
   */
  invalidateCompanyMembers(companyId: string): void {
    this.cacheService.invalidateCompanyMembers(companyId);
  }

  /**
   * Invalidate all cache entries for a company
   */
  invalidateCompanyCache(companyId: string): void {
    this.cacheService.invalidateCompanyCache(companyId);
  }
}