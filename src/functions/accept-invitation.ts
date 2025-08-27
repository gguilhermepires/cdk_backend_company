import { APIGatewayProxyEvent, APIGatewayProxyResult } from 'aws-lambda';
import middy from '@middy/core';
import cors from '@middy/http-cors';
import { RBACService } from '../services/rbac.service';

const rbacService = new RBACService();

const acceptInvitationHandler = async (
  event: APIGatewayProxyEvent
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

    const body = JSON.parse(event.body);
    const { token } = body;

    if (!token) {
      return {
        statusCode: 400,
        headers: {
          'Content-Type': 'application/json',
          'Access-Control-Allow-Origin': '*',
        },
        body: JSON.stringify({
          error: 'Invitation token is required',
          code: 'MISSING_TOKEN'
        }),
      };
    }

    // Get user ID from JWT token
    const userId = event.requestContext.authorizer?.claims?.sub;
    if (!userId) {
      return {
        statusCode: 401,
        headers: {
          'Content-Type': 'application/json',
          'Access-Control-Allow-Origin': '*',
        },
        body: JSON.stringify({
          error: 'User not authenticated',
          code: 'UNAUTHENTICATED'
        }),
      };
    }

    // Accept the invitation
    const result = await rbacService.acceptInvitation(token, userId);

    if (!result.success) {
      return {
        statusCode: 400,
        headers: {
          'Content-Type': 'application/json',
          'Access-Control-Allow-Origin': '*',
        },
        body: JSON.stringify({
          error: result.error,
          code: 'INVITATION_ERROR'
        }),
      };
    }

    return {
      statusCode: 200,
      headers: {
        'Content-Type': 'application/json',
        'Access-Control-Allow-Origin': '*',
      },
      body: JSON.stringify({
        message: 'Invitation accepted successfully',
        companyId: result.companyId
      }),
    };
  } catch (error: any) {
    console.error('Error accepting invitation:', error);
    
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

export const handler = middy(acceptInvitationHandler)
  .use(cors());