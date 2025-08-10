import { APIGatewayProxyEvent, APIGatewayProxyResult } from 'aws-lambda';
import { CompanyService } from '../services/company.service';
import { CompanyRepository } from '../repository/company.repository';
import { createDynamoDbClient } from '../utils/dynamodb';
import { UpdateCompanySchema } from '../models/company.schema';
import { successResponse, badRequestResponse, errorResponse } from '../utils/response';

const dynamoDb = createDynamoDbClient();
const repository = new CompanyRepository(dynamoDb);
const companyService = new CompanyService(repository);

export const handler = async (event: APIGatewayProxyEvent): Promise<APIGatewayProxyResult> => {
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