import { APIGatewayProxyEvent, APIGatewayProxyResult } from 'aws-lambda';
import middy from '@middy/core';
import cors from '@middy/http-cors';
import { CompanyService } from '../services/company.service';
import { CompanyRepository } from '../repository/company.repository';
import { createDynamoDbClient } from '../utils/dynamodb';
import { UpdateCompanySchema } from '../models/company.schema';
import { successResponse, badRequestResponse, errorResponse } from '../utils/response';
import { rbacMiddleware } from '../middleware/rbac.middleware';

const companyService = new CompanyService();

const updateCompanyHandler = async (event: APIGatewayProxyEvent): Promise<APIGatewayProxyResult> => {
  try {
    const companyId = event.pathParameters?.companyId;
    if (!companyId) {
      return badRequestResponse('Company ID is required');
    }

    if (!event.body) {
      return badRequestResponse('Request body is required');
    }

    const requestBody = JSON.parse(event.body);
    const updateData = UpdateCompanySchema.parse(requestBody);

    const updatedCompany = await companyService.update(companyId, updateData);
    
    return successResponse(updatedCompany);
  } catch (error) {
    console.error("Error updating company:", error);
    if ((error as any).name === 'ZodError') {
      return badRequestResponse('Invalid company data');
    }
    return errorResponse('Failed to update company');
  }
};

export const handler = middy(updateCompanyHandler)
  .use(cors())
  .use(rbacMiddleware({ permission: 'COMPANY_UPDATE' }));