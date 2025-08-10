import { APIGatewayProxyEvent, APIGatewayProxyResult } from 'aws-lambda';
import { CompanyService } from '../services/company.service';
import { CompanyRepository } from '../repository/company.repository';
import { createDynamoDbClient } from '../utils/dynamodb';
import { successResponse, badRequestResponse, notFoundResponse, errorResponse } from '../utils/response';

const dynamoDb = createDynamoDbClient();
const repository = new CompanyRepository(dynamoDb);
const companyService = new CompanyService(repository);

export const handler = async (event: APIGatewayProxyEvent): Promise<APIGatewayProxyResult> => {
  try {
    const companyId = event.pathParameters?.companyId;
    if (!companyId) {
      return badRequestResponse('Company ID is required');
    }

    const company = await companyService.findOne(companyId);
    if (!company) {
      return notFoundResponse('Company not found');
    }

    return successResponse(company);
  } catch (error) {
    console.error("Error fetching company:", error);
    return errorResponse('Failed to fetch company');
  }
};