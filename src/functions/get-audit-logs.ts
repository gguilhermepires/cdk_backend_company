import middy from '@middy/core';
import cors from '@middy/http-cors';
import httpErrorHandler from '@middy/http-error-handler';
import { APIGatewayProxyEvent, APIGatewayProxyResult } from 'aws-lambda';
import { AuditLogQueryDto } from '../models/audit.schema';
import { AuditService } from '../services/audit.service';
import { rbacMiddleware } from '../middleware/rbac.middleware';
import { apiResponse } from '../utils/api-responses';
import { ZodError } from 'zod';

interface AuditLogsEvent extends APIGatewayProxyEvent {
  userContext: {
    userId: string;
    companyId: string;
    permissions: string[];
    role: string;
  };
}

const getAuditLogsHandler = async (
  event: AuditLogsEvent
): Promise<APIGatewayProxyResult> => {
  try {
    const { companyId } = event.pathParameters || {};
    
    if (!companyId) {
      return apiResponse(400, {
        error: 'Company ID is required',
        code: 'MISSING_COMPANY_ID'
      });
    }

    // Parse query parameters
    const queryParams = event.queryStringParameters || {};
    
    const queryDto: AuditLogQueryDto = {
      companyId,
      limit: queryParams.limit ? parseInt(queryParams.limit) : 20,
      startKey: queryParams.startKey,
      action: queryParams.action as any,
      resourceType: queryParams.resourceType as any,
      userId: queryParams.userId,
      fromDate: queryParams.fromDate,
      toDate: queryParams.toDate
    };

    // Validate query parameters
    try {
      AuditLogQueryDto.parse(queryDto);
    } catch (error) {
      if (error instanceof ZodError) {
        return apiResponse(400, {
          error: 'Invalid query parameters',
          details: error.errors,
          code: 'VALIDATION_ERROR'
        });
      }
      throw error;
    }

    const auditService = new AuditService();
    
    // Get audit logs
    const auditLogs = await auditService.getCompanyAuditLogs(queryDto);

    return apiResponse(200, {
      message: 'Audit logs retrieved successfully',
      data: {
        items: auditLogs.items,
        pagination: {
          limit: queryDto.limit,
          count: auditLogs.count,
          lastEvaluatedKey: auditLogs.lastEvaluatedKey
        }
      }
    });

  } catch (error: any) {
    console.error('Error retrieving audit logs:', error);
    return apiResponse(500, {
      error: 'Internal server error',
      code: 'INTERNAL_ERROR'
    });
  }
};

export const handler = middy(getAuditLogsHandler)
  .use(cors())
  .use(httpErrorHandler())
  .use(rbacMiddleware({ 
    permission: 'AUDIT_READ',
    companyIdPath: 'pathParameters.companyId' 
  }));