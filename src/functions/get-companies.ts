import { APIGatewayProxyEvent, APIGatewayProxyResult } from 'aws-lambda';
import { CompanyService } from '../services/company.service';
import { CompanyRepository } from '../repository/company.repository';
import { createDynamoDbClient } from '../utils/dynamodb';
import { successResponse, errorResponse } from '../utils/response';

const companyService = new CompanyService();

export const handler = async (event: APIGatewayProxyEvent): Promise<APIGatewayProxyResult> => {
  try {
    const companies = await companyService.findAll();
    return successResponse(companies);
  } catch (error) {
    console.error("Error fetching companies:", error);
    return errorResponse('Failed to fetch companies');
  }
};