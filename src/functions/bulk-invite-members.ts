import middy from '@middy/core';
import jsonBodyParser from '@middy/http-json-body-parser';
import cors from '@middy/http-cors';
import httpErrorHandler from '@middy/http-error-handler';
import { APIGatewayProxyEvent, APIGatewayProxyResult } from 'aws-lambda';
import { BulkInviteMemberDto } from '../models/rbac.schema';
import { RBACService } from '../services/rbac.service';
import { AuditService } from '../services/audit.service';
import { rbacMiddleware } from '../middleware/rbac.middleware';
import { apiResponse } from '../utils/api-responses';
import { v4 as uuidv4 } from 'uuid';
import { ZodError } from 'zod';

interface BulkInviteEvent extends APIGatewayProxyEvent {
  body: BulkInviteMemberDto;
  userContext: {
    userId: string;
    companyId: string;
    permissions: string[];
    role: string;
  };
}

const bulkInviteMembersHandler = async (
  event: BulkInviteEvent
): Promise<APIGatewayProxyResult> => {
  try {
    const { invitations, defaultMessage } = event.body;
    const { companyId } = event.pathParameters || {};
    const { userId } = event.userContext;

    if (!companyId) {
      return apiResponse(400, {
        error: 'Company ID is required',
        code: 'MISSING_COMPANY_ID'
      });
    }

    // Validate request body
    try {
      BulkInviteMemberDto.parse({ 
        companyId, 
        invitations,
        defaultMessage 
      });
    } catch (error) {
      if (error instanceof ZodError) {
        return apiResponse(400, {
          error: 'Invalid request data',
          details: error.errors,
          code: 'VALIDATION_ERROR'
        });
      }
      throw error;
    }

    const rbacService = new RBACService();
    const auditService = new AuditService();
    
    // Track results
    const results: Array<{
      email: string;
      status: 'success' | 'error';
      error?: string;
      invitationId?: string;
    }> = [];

    // Rate limiting check - prevent abuse
    if (invitations.length > 50) {
      return apiResponse(400, {
        error: 'Bulk invitation limit exceeded. Maximum 50 invitations per request.',
        code: 'BULK_LIMIT_EXCEEDED'
      });
    }

    // Extract metadata for audit logging
    const ipAddress = event.headers['X-Forwarded-For'] || 
                     event.headers['x-forwarded-for'] || 
                     event.requestContext.identity?.sourceIp;
    const userAgent = event.headers['User-Agent'] || event.headers['user-agent'];
    const correlationId = event.headers['X-Correlation-ID'] || 
                         event.headers['x-correlation-id'] || 
                         uuidv4();

    // Process each invitation
    for (const invitation of invitations) {
      try {
        // Validate role assignment permission for each invitation
        const canAssignRole = await rbacService.canAssignRole(userId, companyId, invitation.role);
        if (!canAssignRole) {
          results.push({
            email: invitation.email,
            status: 'error',
            error: `Cannot assign role ${invitation.role} to ${invitation.email}`
          });
          continue;
        }

        // Check if user is already a member
        const existingRole = await rbacService.getUserRole(invitation.email, companyId);
        if (existingRole) {
          results.push({
            email: invitation.email,
            status: 'error',
            error: `User ${invitation.email} is already a member with role ${existingRole}`
          });
          continue;
        }

        // Create invitation
        const newInvitation = await rbacService.createInvitation({
          companyId,
          inviterUserId: userId,
          inviteeEmail: invitation.email,
          role: invitation.role,
          expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString() // 7 days
        });

        results.push({
          email: invitation.email,
          status: 'success',
          invitationId: newInvitation.id
        });

        // Individual audit log for each invitation
        await auditService.logMemberInvited(
          userId,
          companyId,
          invitation.email,
          invitation.role,
          { ipAddress, userAgent, correlationId }
        );

      } catch (error: any) {
        console.error(`Error creating invitation for ${invitation.email}:`, error);
        results.push({
          email: invitation.email,
          status: 'error',
          error: error.message || 'Internal error processing invitation'
        });
      }
    }

    // Log bulk invitation summary
    const successfulInvitations = results.filter(r => r.status === 'success');
    if (successfulInvitations.length > 0) {
      await auditService.logBulkInvitation(
        userId,
        companyId,
        successfulInvitations.map(r => ({ 
          email: r.email, 
          role: invitations.find(inv => inv.email === r.email)?.role || 'MEMBER' 
        })),
        { ipAddress, userAgent, correlationId }
      );
    }

    const successCount = results.filter(r => r.status === 'success').length;
    const errorCount = results.filter(r => r.status === 'error').length;

    return apiResponse(200, {
      message: `Bulk invitation completed. ${successCount} successful, ${errorCount} errors.`,
      results,
      summary: {
        total: invitations.length,
        successful: successCount,
        errors: errorCount
      }
    });

  } catch (error: any) {
    console.error('Error in bulk invite members:', error);
    return apiResponse(500, {
      error: 'Internal server error',
      code: 'INTERNAL_ERROR'
    });
  }
};

export const handler = middy(bulkInviteMembersHandler)
  .use(jsonBodyParser())
  .use(cors())
  .use(httpErrorHandler())
  .use(rbacMiddleware({ 
    permission: 'BULK_OPERATIONS',
    companyIdPath: 'pathParameters.companyId' 
  }));