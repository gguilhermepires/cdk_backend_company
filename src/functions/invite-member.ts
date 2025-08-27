import { APIGatewayProxyEvent, APIGatewayProxyResult } from 'aws-lambda';
import middy from '@middy/core';
import cors from '@middy/http-cors';
import { RBACService } from '../services/rbac.service';
import { rbacMiddleware } from '../middleware/rbac.middleware';
import { InviteMemberDto, InviteMemberSchema } from '../models/rbac.schema';

const rbacService = new RBACService();

interface AuthenticatedEvent extends APIGatewayProxyEvent {
  userContext: {
    userId: string;
    companyId: string;
    permissions: string[];
    role: string;
  };
}

const inviteMemberHandler = async (
  event: AuthenticatedEvent
): Promise<APIGatewayProxyResult> => {
  try {
    if (!event.body) {
      return {
        statusCode: 400,
        headers: {
          'Content-Type': 'application/json',
          'Access-Control-Allow-Origin': '*',
        },
        body: JSON.stringify({
          error: 'Request body is required',
          code: 'MISSING_BODY'
        }),
      };
    }

    // Parse and validate request body
    const body = JSON.parse(event.body);
    const validationResult = InviteMemberSchema.safeParse(body);
    
    if (!validationResult.success) {
      return {
        statusCode: 400,
        headers: {
          'Content-Type': 'application/json',
          'Access-Control-Allow-Origin': '*',
        },
        body: JSON.stringify({
          error: 'Invalid request data',
          code: 'VALIDATION_ERROR',
          details: validationResult.error.errors
        }),
      };
    }

    const inviteData: InviteMemberDto = validationResult.data;
    const inviterUserId = event.userContext.userId;

    // Check if user can assign the requested role
    const canAssign = await rbacService.canAssignRole(inviterUserId, inviteData.companyId, inviteData.role);
    if (!canAssign) {
      return {
        statusCode: 403,
        headers: {
          'Content-Type': 'application/json',
          'Access-Control-Allow-Origin': '*',
        },
        body: JSON.stringify({
          error: `Cannot assign role ${inviteData.role}`,
          code: 'INSUFFICIENT_PERMISSIONS'
        }),
      };
    }

    // Create invitation with 7-day expiration
    const expirationDate = new Date();
    expirationDate.setDate(expirationDate.getDate() + 7);

    const invitation = await rbacService.createInvitation({
      companyId: inviteData.companyId,
      inviterUserId,
      inviteeEmail: inviteData.email,
      role: inviteData.role,
      expiresAt: expirationDate.toISOString(),
      status: 'PENDING'
    });

    // TODO: Send email notification (would integrate with SES)
    // For now, we'll return the invitation token for testing
    console.log(`Invitation created for ${inviteData.email} with token: ${invitation.token}`);

    return {
      statusCode: 201,
      headers: {
        'Content-Type': 'application/json',
        'Access-Control-Allow-Origin': '*',
      },
      body: JSON.stringify({
        message: 'Invitation created successfully',
        invitationId: invitation.id,
        expiresAt: invitation.expiresAt,
        // Include token in response for testing (remove in production)
        invitationToken: invitation.token
      }),
    };
  } catch (error: any) {
    console.error('Error creating invitation:', error);
    
    return {
      statusCode: 500,
      headers: {
        'Content-Type': 'application/json',
        'Access-Control-Allow-Origin': '*',
      },
      body: JSON.stringify({
        error: 'Internal server error',
        code: 'INTERNAL_ERROR',
        details: error.message
      }),
    };
  }
};

export const handler = middy(inviteMemberHandler)
  .use(cors())
  .use(rbacMiddleware({ permission: 'MEMBER_INVITE' }));