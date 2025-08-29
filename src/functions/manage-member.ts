import { APIGatewayProxyEvent, APIGatewayProxyResult } from 'aws-lambda';
import middy from '@middy/core';
import cors from '@middy/http-cors';
import { CompanyRepository } from '../repository/company.repository';
import { AuditService } from '../services/audit.service';
import { RBACService } from '../services/rbac.service';
import { memberActionMiddleware } from '../middleware/rbac.middleware';
import { v4 as uuidv4 } from 'uuid';

const companyRepository = new CompanyRepository();

interface MemberActionContext {
  actorUserId: string;
  targetUserId: string;
  companyId: string;
  action: 'ADD' | 'UPDATE_ROLE' | 'REMOVE';
  targetRole?: string;
}

const manageMemberHandler = async (
  event: APIGatewayProxyEvent & { memberActionContext: MemberActionContext }
): Promise<APIGatewayProxyResult> => {
  try {
    const { action, targetUserId, companyId, targetRole } = event.memberActionContext;

    let result;
    
    switch (action) {
      case 'ADD':
        if (!targetRole) {
          return {
            statusCode: 400,
            headers: {
              'Content-Type': 'application/json',
              'Access-Control-Allow-Origin': '*',
            },
            body: JSON.stringify({
              error: 'Role is required for ADD action',
              code: 'MISSING_ROLE'
            }),
          };
        }
        
        await companyRepository.createUserCompanyAssociation({
          userId: targetUserId,
          companyId,
          role: targetRole as any,
          status: 'ACTIVE'
        });
        
        result = { message: 'Member added successfully' };
        break;

      case 'UPDATE_ROLE':
        if (!targetRole) {
          return {
            statusCode: 400,
            headers: {
              'Content-Type': 'application/json',
              'Access-Control-Allow-Origin': '*',
            },
            body: JSON.stringify({
              error: 'Role is required for UPDATE_ROLE action',
              code: 'MISSING_ROLE'
            }),
          };
        }
        
        await companyRepository.updateUserRole(targetUserId, companyId, targetRole);
        result = { message: 'Member role updated successfully' };
        break;

      case 'REMOVE':
        await companyRepository.removeUserFromCompany(targetUserId, companyId);
        result = { message: 'Member removed successfully' };
        break;

      default:
        return {
          statusCode: 400,
          headers: {
            'Content-Type': 'application/json',
            'Access-Control-Allow-Origin': '*',
          },
          body: JSON.stringify({
            error: 'Invalid action',
            code: 'INVALID_ACTION'
          }),
        };
    }

    return {
      statusCode: 200,
      headers: {
        'Content-Type': 'application/json',
        'Access-Control-Allow-Origin': '*',
      },
      body: JSON.stringify(result),
    };
  } catch (error: any) {
    console.error('Error managing member:', error);
    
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

export const handler = middy(manageMemberHandler)
  .use(cors())
  .use(memberActionMiddleware());