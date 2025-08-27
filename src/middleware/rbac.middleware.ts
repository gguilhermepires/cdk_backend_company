import middy from '@middy/core';
import { APIGatewayProxyEvent, APIGatewayProxyResult } from 'aws-lambda';
import { RBACService } from '../services/rbac.service';

interface RBACOptions {
  permission: string;
  companyIdPath?: string; // Path to company ID in event (e.g., 'pathParameters.companyId')
}

interface AuthenticatedEvent extends APIGatewayProxyEvent {
  requestContext: APIGatewayProxyEvent['requestContext'] & {
    authorizer?: {
      claims?: {
        sub?: string;
        [key: string]: any;
      };
    };
  };
}

export const rbacMiddleware = (options: RBACOptions): middy.MiddlewareObj<AuthenticatedEvent, APIGatewayProxyResult> => {
  const rbacService = new RBACService();

  return {
    before: async (request) => {
      try {
        const { permission, companyIdPath = 'pathParameters.companyId' } = options;
        const event = request.event;

        // Extract user ID from JWT token
        const userId = event.requestContext.authorizer?.claims?.sub;
        if (!userId) {
          throw new Error('User not authenticated');
        }

        // Extract company ID from the specified path
        const companyId = getNestedValue(event, companyIdPath);
        if (!companyId) {
          throw new Error('Company ID not provided');
        }

        // Check permission
        const hasPermission = await rbacService.hasPermission(userId, companyId, permission);
        if (!hasPermission) {
          const error = new Error('Insufficient permissions');
          (error as any).statusCode = 403;
          throw error;
        }

        // Add user context to request
        (request.event as any).userContext = {
          userId,
          companyId,
          permissions: await rbacService.getUserPermissions(userId, companyId),
          role: await rbacService.getUserRole(userId, companyId)
        };

      } catch (error: any) {
        const statusCode = error.statusCode || 401;
        const response: APIGatewayProxyResult = {
          statusCode,
          headers: {
            'Content-Type': 'application/json',
            'Access-Control-Allow-Origin': '*',
            'Access-Control-Allow-Methods': 'GET,HEAD,PUT,PATCH,POST,DELETE',
            'Access-Control-Allow-Headers': 'Content-Type,Authorization',
          },
          body: JSON.stringify({
            error: error.message || 'Permission denied',
            code: statusCode === 403 ? 'INSUFFICIENT_PERMISSIONS' : 'UNAUTHORIZED'
          }),
        };
        
        throw new Error(JSON.stringify(response));
      }
    }
  };
};

// Helper function to get nested object values
function getNestedValue(obj: any, path: string): any {
  return path.split('.').reduce((current, key) => current && current[key], obj);
}

/**
 * Middleware to validate member management actions
 */
export const memberActionMiddleware = (): middy.MiddlewareObj<AuthenticatedEvent, APIGatewayProxyResult> => {
  const rbacService = new RBACService();

  return {
    before: async (request) => {
      try {
        const event = request.event;
        const body = typeof event.body === 'string' ? JSON.parse(event.body) : event.body;

        // Extract user ID from JWT token
        const actorUserId = event.requestContext.authorizer?.claims?.sub;
        if (!actorUserId) {
          throw new Error('User not authenticated');
        }

        const { companyId, userId: targetUserId, action, role: targetRole } = body;

        if (!companyId || !targetUserId || !action) {
          throw new Error('Missing required fields: companyId, userId, action');
        }

        // Validate the action
        const validation = await rbacService.validateMemberAction(
          actorUserId,
          companyId,
          targetUserId,
          action,
          targetRole
        );

        if (!validation.isValid) {
          const error = new Error(validation.error || 'Action not permitted');
          (error as any).statusCode = 403;
          throw error;
        }

        // Add context to request
        (request.event as any).memberActionContext = {
          actorUserId,
          targetUserId,
          companyId,
          action,
          targetRole
        };

      } catch (error: any) {
        const statusCode = error.statusCode || 400;
        const response: APIGatewayProxyResult = {
          statusCode,
          headers: {
            'Content-Type': 'application/json',
            'Access-Control-Allow-Origin': '*',
            'Access-Control-Allow-Methods': 'GET,HEAD,PUT,PATCH,POST,DELETE',
            'Access-Control-Allow-Headers': 'Content-Type,Authorization',
          },
          body: JSON.stringify({
            error: error.message || 'Member action validation failed',
            code: statusCode === 403 ? 'ACTION_NOT_PERMITTED' : 'VALIDATION_ERROR'
          }),
        };
        
        throw new Error(JSON.stringify(response));
      }
    }
  };
};