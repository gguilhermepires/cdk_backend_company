import { APIGatewayProxyEvent, APIGatewayProxyResult } from 'aws-lambda';
import middy from '@middy/core';
import cors from '@middy/http-cors';
import { CompanyService } from '../services/company.service';
import { CompanyRepository } from '../repository/company.repository';
import { createDynamoDbClient } from '../utils/dynamodb';
import { successResponse, badRequestResponse, notFoundResponse, errorResponse } from '../utils/response';
import { rbacMiddleware } from '../middleware/rbac.middleware';

const companyService = new CompanyService();

const deleteCompanyHandler = async (event: APIGatewayProxyEvent): Promise<APIGatewayProxyResult> => {
  try {
    const companyId = event.pathParameters?.companyId;
    if (!companyId) {
      return badRequestResponse('Company ID is required');
    }

    const deletedCompany = await companyService.remove(companyId);
    
    return successResponse({
      message: 'Company successfully deleted',
      company: deletedCompany
    });
  } catch (error) {
    console.error("Error deleting company:", error);
    if (error instanceof Error && error.message === 'Company not found') {
      return notFoundResponse(error.message);
    }
    return errorResponse('Failed to delete company');
  }
};

export const handler = middy(deleteCompanyHandler)
  .use(cors())
  .use(rbacMiddleware({ permission: 'COMPANY_DELETE' }));