import { APIGatewayProxyEvent, APIGatewayProxyResult } from 'aws-lambda';
import middy from '@middy/core';
import cors from '@middy/http-cors';
import { RBACService } from '../services/rbac.service';
import { rbacMiddleware } from '../middleware/rbac.middleware';

const rbacService = new RBACService();

interface AuthenticatedEvent extends APIGatewayProxyEvent {
  userContext: {
    userId: string;
    companyId: string;
    permissions: string[];
    role: string;
  };
}

const transferOwnershipHandler = async (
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

    const body = JSON.parse(event.body);
    const { newOwnerId } = body;
    const currentOwnerId = event.userContext.userId;
    const companyId = event.userContext.companyId;

    if (!newOwnerId) {
      return {
        statusCode: 400,
        headers: {
          'Content-Type': 'application/json',
          'Access-Control-Allow-Origin': '*',
        },
        body: JSON.stringify({
          error: 'New owner ID is required',
          code: 'MISSING_NEW_OWNER_ID'
        }),
      };
    }

    if (currentOwnerId === newOwnerId) {
      return {
        statusCode: 400,
        headers: {
          'Content-Type': 'application/json',
          'Access-Control-Allow-Origin': '*',
        },
        body: JSON.stringify({
          error: 'Cannot transfer ownership to yourself',
          code: 'INVALID_TRANSFER'
        }),
      };
    }

    // Transfer ownership
    const result = await rbacService.transferOwnership(currentOwnerId, companyId, newOwnerId);

    if (!result.success) {
      return {
        statusCode: 400,
        headers: {
          'Content-Type': 'application/json',
          'Access-Control-Allow-Origin': '*',
        },
        body: JSON.stringify({
          error: result.error,
          code: 'TRANSFER_ERROR'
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
        message: 'Ownership transferred successfully',
        previousOwner: currentOwnerId,
        newOwner: newOwnerId,
        companyId
      }),
    };
  } catch (error: any) {
    console.error('Error transferring ownership:', error);
    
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

export const handler = middy(transferOwnershipHandler)
  .use(cors())
  .use(rbacMiddleware({ permission: 'COMPANY_TRANSFER_OWNERSHIP' }));