import { APIGatewayProxyEvent, APIGatewayProxyResult } from 'aws-lambda';
import { CompanyService } from '../services/company.service';
import { CompanySchema } from '../models/company.schema';
import { createdResponse, badRequestResponse, errorResponse } from '../utils/response';
import { CompanyRepository } from '../repository/company.repository';

import { createDynamoDbClient } from '../utils/dynamodb';
const dynamoDb = createDynamoDbClient();
const repository = new CompanyRepository(dynamoDb);
const companyService = new CompanyService(repository);

export const handler = async (event: APIGatewayProxyEvent): Promise<APIGatewayProxyResult> => {
  try {
    if (!event.body) {
      return badRequestResponse('Request body is required');
    }

    let requestBody;
    try {
      requestBody = JSON.parse(event.body);
    } catch (e) {
      return badRequestResponse('Invalid JSON format in request body');
    }

    const parsedCompany = CompanySchema.parse(requestBody);
    const newCompany = await companyService.create(parsedCompany);

    return createdResponse(newCompany);
  } catch (error) {
    console.error("Error creating company:", error);
    if (error instanceof Error && error.name === 'ZodError') {
      return badRequestResponse('Invalid company data: ' + error.message);
    }
    return errorResponse('Failed to create company: ' + (error instanceof Error ? error.message : 'Unknown error'));
  }
};