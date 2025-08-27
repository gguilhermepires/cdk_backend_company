import { APIGatewayProxyEvent, APIGatewayProxyResult } from 'aws-lambda';
import middy from '@middy/core';
import cors from '@middy/http-cors';
import { RBACService } from '../services/rbac.service';
import { rbacMiddleware } from '../middleware/rbac.middleware';

const rbacService = new RBACService();

const getCompanyMembersHandler = async (
  event: APIGatewayProxyEvent
): Promise<APIGatewayProxyResult> => {
  try {
    const companyId = event.pathParameters?.companyId;
    
    if (!companyId) {
      return {
        statusCode: 400,
        headers: {
          'Content-Type': 'application/json',
          'Access-Control-Allow-Origin': '*',
        },
        body: JSON.stringify({
          error: 'Company ID is required',
          code: 'MISSING_COMPANY_ID'
        }),
      };
    }

    // Get company members
    const members = await rbacService.getCompanyMembers(companyId);
    
    // Filter out deleted members
    const activeMembers = members.filter(member => member.status === 'ACTIVE');

    return {
      statusCode: 200,
      headers: {
        'Content-Type': 'application/json',
        'Access-Control-Allow-Origin': '*',
      },
      body: JSON.stringify({
        members: activeMembers,
        total: activeMembers.length
      }),
    };
  } catch (error: any) {
    console.error('Error getting company members:', error);
    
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

export const handler = middy(getCompanyMembersHandler)
  .use(cors())
  .use(rbacMiddleware({ permission: 'MEMBER_READ' }));